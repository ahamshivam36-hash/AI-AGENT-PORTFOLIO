import type { RunBudgetConfig } from "../config.js";
import type { SearchSource } from "../../shared/types.js";
import { canonicalizeUrl, classifySourceTier, extractPublisher } from "../pipeline/ranking.js";
import { validatePublicUrl } from "../security/ssrf.js";
import { sanitizeUntrustedText } from "../security/untrusted.js";
import { HttpResponseError, RateLimitError, parseRetryAfterMs, withBackoff } from "../utils/backoff.js";
import { BudgetExceededError, type BudgetState } from "./groq.js";

interface TavilySearchResultItem {
  url?: string;
  title?: string;
  content?: string;
  score?: number;
}

interface TavilySearchResponse {
  results?: TavilySearchResultItem[];
  detail?: { error?: string };
  error?: string;
}

interface TavilyExtractResultItem {
  url?: string;
  raw_content?: string;
}

interface TavilyExtractResponse {
  results?: TavilyExtractResultItem[];
  failed_results?: Array<{ url?: string; error?: string }>;
  error?: string;
}

export interface ExtractedRawResult {
  url: string;
  text: string;
}

export class TavilyClient {
  private readonly config: RunBudgetConfig;
  private readonly budget: BudgetState;
  private readonly onRateLimit?: (info: { provider: "groq" | "tavily"; retryInMs: number; attempt: number }) => void;
  private successfulExtractions = 0;
  private billedExtractCredits = 0;

  constructor(
    config: RunBudgetConfig,
    budget: BudgetState,
    onRateLimit?: (info: { provider: "groq" | "tavily"; retryInMs: number; attempt: number }) => void
  ) {
    this.config = config;
    this.budget = budget;
    this.onRateLimit = onRateLimit;
  }

  async search(query: string, signal?: AbortSignal): Promise<SearchSource[]> {
    if (!this.config.tavilyApiKey) {
      throw new Error("TAVILY_API_KEY is missing from server .env.");
    }
    if (this.budget.queriesExecuted >= this.config.maxSearches) {
      throw new BudgetExceededError("searches", `Search query budget (${this.config.maxSearches}) reached.`);
    }

    this.budget.queriesExecuted += 1;
    this.budget.tavilyCreditsEstimated += 1; // basic search costs 1 credit

    const data = await withBackoff(
      async () => {
        const response = await fetch("https://api.tavily.com/search", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.config.tavilyApiKey}`,
          },
          body: JSON.stringify({
            query,
            search_depth: "basic",
            max_results: 6,
            topic: "general",
            include_raw_content: false,
          }),
          signal,
        });

        const retryAfterMs = parseRetryAfterMs(response.headers.get("retry-after"));
        const raw = await response.text();
        let parsed: TavilySearchResponse = {};
        try {
          parsed = raw ? (JSON.parse(raw) as TavilySearchResponse) : {};
        } catch {
          parsed = {};
        }

        if (response.status === 429) {
          throw new RateLimitError(
            "tavily",
            parsed.error ?? parsed.detail?.error ?? "Tavily rate limit exceeded (HTTP 429).",
            retryAfterMs
          );
        }

        if (!response.ok) {
          throw new HttpResponseError(
            "tavily",
            response.status,
            parsed.error ?? parsed.detail?.error ?? `Tavily search failed (HTTP ${response.status}).`,
            retryAfterMs
          );
        }

        return parsed;
      },
      {
        provider: "tavily",
        delaysMs: this.config.retryDelaysMs,
        signal,
        onRateLimit: this.onRateLimit,
      }
    );

    const out: SearchSource[] = [];
    for (const item of data.results ?? []) {
      if (!item.url) continue;
      const tierInfo = classifySourceTier(item.url);
      out.push({
        url: item.url,
        canonicalUrl: canonicalizeUrl(item.url),
        title: (item.title ?? item.url).trim(),
        publisher: extractPublisher(item.url),
        snippet: sanitizeUntrustedText(item.content ?? "", 800),
        tier: tierInfo.tier,
        score: tierInfo.score + (item.score ?? 0) * 10,
        query,
      });
    }
    return out;
  }

  async extract(urls: string[], signal?: AbortSignal): Promise<ExtractedRawResult[]> {
    if (!this.config.tavilyApiKey) {
      throw new Error("TAVILY_API_KEY is missing from server .env.");
    }

    const remainingCapacity = this.config.maxPages - this.budget.pagesRead;
    if (remainingCapacity <= 0 || urls.length === 0) {
      return [];
    }

    // SSRF guard on every candidate URL prior to calling Tavily extract
    const publicUrls: string[] = [];
    for (const url of urls) {
      if (publicUrls.length >= remainingCapacity) break;
      const validation = await validatePublicUrl(url);
      if (!validation.ok) {
        this.budget.blockedUrlsCount += 1;
        continue;
      }
      publicUrls.push(validation.url.toString());
    }

    if (publicUrls.length === 0) {
      return [];
    }

    const batch = publicUrls.slice(0, 20); // Tavily /extract max batch size is 20
    const data = await withBackoff(
      async () => {
        const response = await fetch("https://api.tavily.com/extract", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.config.tavilyApiKey}`,
          },
          body: JSON.stringify({
            urls: batch,
            extract_depth: "basic",
            format: "text",
          }),
          signal,
        });

        const retryAfterMs = parseRetryAfterMs(response.headers.get("retry-after"));
        const raw = await response.text();
        let parsed: TavilyExtractResponse = {};
        try {
          parsed = raw ? (JSON.parse(raw) as TavilyExtractResponse) : {};
        } catch {
          parsed = {};
        }

        if (response.status === 429) {
          throw new RateLimitError(
            "tavily",
            parsed.error ?? "Tavily extract rate limit exceeded (HTTP 429).",
            retryAfterMs
          );
        }

        if (!response.ok) {
          throw new HttpResponseError(
            "tavily",
            response.status,
            parsed.error ?? `Tavily extract failed (HTTP ${response.status}).`,
            retryAfterMs
          );
        }

        return parsed;
      },
      {
        provider: "tavily",
        delaysMs: this.config.retryDelaysMs,
        signal,
        onRateLimit: this.onRateLimit,
      }
    );

    const results: ExtractedRawResult[] = [];
    for (const item of data.results ?? []) {
      if (!item.url || !item.raw_content) continue;
      const sanitized = sanitizeUntrustedText(item.raw_content, this.config.maxCharsPerPage);
      if (sanitized.length < 40) continue;
      results.push({ url: item.url, text: sanitized });
    }

    this.budget.pagesRead += results.length;
    this.successfulExtractions += results.length;
    // Researcher free tier charges 1 credit per 5 successful basic URL extractions (failed cost 0)
    const nextBilled = Math.ceil(this.successfulExtractions / 5);
    const deltaCredits = Math.max(0, nextBilled - this.billedExtractCredits);
    this.billedExtractCredits = nextBilled;
    this.budget.tavilyCreditsEstimated += deltaCredits;

    return results;
  }
}
