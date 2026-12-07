import { describe, expect, it } from "vitest";
import { indexToExhibitCode } from "../shared/exhibit.js";
import type { SearchSource, SseEvent } from "../shared/types.js";
import type { RunBudgetConfig } from "../server/config.js";
import { chunkText, retrieveTopChunks, trimAtSentenceBoundary } from "../server/pipeline/chunker.js";
import { runResearchPipeline } from "../server/pipeline/orchestrator.js";
import type { LlmProvider, SearchProvider } from "../server/pipeline/providers.js";
import {
  canonicalizeUrl,
  classifySourceTier,
  deduplicateAndRankSources,
} from "../server/pipeline/ranking.js";
import { GroqClient } from "../server/clients/groq.js";
import { planQueriesJsonSchema, planQueriesZodSchema } from "../server/pipeline/prompts.js";
import { RateLimitError, withBackoff } from "../server/utils/backoff.js";
import {
  DailyLimitError,
  GroqRateLimiter,
  estimateGroqRequestTokens,
} from "../server/utils/rateLimiter.js";

const TEST_CONFIG: RunBudgetConfig = {
  groqApiKey: "test-key",
  tavilyApiKey: "test-key",
  port: 3001,
  maxSearches: 8,
  maxGapRounds: 2,
  maxGapQueriesPerRound: 2,
  maxPages: 10,
  maxCharsPerPage: 40_000,
  maxTokens: 60_000,
  timeoutMs: 30_000,
  retryDelaysMs: [10, 20, 40],
  groqModel: "openai/gpt-oss-120b",
  temperature: 0,
  groqMaxRequestTokens: 6_000,
  groqTpmLimit: 7_200,
  groqRpmLimit: 24,
  groqTpdLimit: 190_000,
  groqRpdLimit: 900,
};

describe("Exhibit codes, URL ranking, chunker, and backoff", () => {
  it("maps source indices to Exhibit A..Z, AA, AB", () => {
    expect(indexToExhibitCode(0)).toBe("A");
    expect(indexToExhibitCode(25)).toBe("Z");
    expect(indexToExhibitCode(26)).toBe("AA");
    expect(indexToExhibitCode(27)).toBe("AB");
  });

  it("deduplicates tracking params and prefers official/gov/filing sources over blogs", () => {
    const s1: SearchSource = {
      url: "https://www.iea.org/reports/grid-batteries/?utm_source=x#summary",
      canonicalUrl: canonicalizeUrl("https://www.iea.org/reports/grid-batteries/?utm_source=x#summary"),
      title: "IEA Grid Batteries",
      publisher: "iea.org",
      snippet: "Official report",
      ...classifySourceTier("https://www.iea.org/reports/grid-batteries/"),
      query: "q",
    };
    const s2: SearchSource = {
      url: "https://iea.org/reports/grid-batteries",
      canonicalUrl: canonicalizeUrl("https://iea.org/reports/grid-batteries"),
      title: "IEA Grid Batteries Duplicate",
      publisher: "iea.org",
      snippet: "Duplicate",
      ...classifySourceTier("https://iea.org/reports/grid-batteries"),
      query: "q",
    };
    const s3: SearchSource = {
      url: "https://medium.com/random-blog/batteries",
      canonicalUrl: canonicalizeUrl("https://medium.com/random-blog/batteries"),
      title: "Blog post",
      publisher: "medium.com",
      snippet: "Opinion",
      ...classifySourceTier("https://medium.com/random-blog/batteries"),
      query: "q",
    };

    const ranked = deduplicateAndRankSources([s3, s2, s1], 2);
    expect(ranked).toHaveLength(2);
    expect(ranked[0].publisher).toBe("iea.org");
    expect(ranked[0].tier).toBe("official");
  });

  it("chunks text with exact offsets and ranks numeric passages higher", () => {
    const text =
      "Introduction paragraph with qualitative background only and no numbers at all.\n\n".repeat(16) +
      "According to EIA 2025 filings, US battery capacity grew by 64% to 28.4 GW in 2025.";
    const chunks = chunkText(text, "https://eia.gov/report", 0, 500, 80);
    expect(chunks.length).toBeGreaterThan(1);
    const top = retrieveTopChunks(chunks, "US battery capacity GW", 1);
    expect(top[0].text).toContain("28.4 GW");
  });

  it("retries HTTP 429 with Retry-After callback before succeeding", async () => {
    let attempts = 0;
    const rateEvents: number[] = [];
    const result = await withBackoff(
      async () => {
        attempts += 1;
        if (attempts < 2) {
          throw new RateLimitError("tavily", "Rate limited", 25);
        }
        return "ok";
      },
      {
        provider: "tavily",
        delaysMs: [10, 20],
        sleepFn: async () => {},
        onRateLimit: (info) => rateEvents.push(info.attempt),
      }
    );
    expect(result).toBe("ok");
    expect(attempts).toBe(2);
    expect(rateEvents).toEqual([1]);
  });
});

function sourceIndicesFromPrompt(prompt: string): Map<string, number> {
  const map = new Map<string, number>();
  const regex = /<untrusted_source_text\s+source_id="(\d+)"[^>]*\burl="([^"]+)"/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(prompt)) !== null) {
    map.set(match[2], Number.parseInt(match[1], 10));
  }
  return map;
}

describe("End-to-end 9-step orchestrator on saved fixtures", () => {
  it("completes full pipeline, filters bad figures + semantic mismatches, strips uncited numbers, and flags conflicts", async () => {
    const pages: Record<string, string> = {
      "https://iea.org/storage-2025":
        "Global utility-scale battery deployments added 42 GW in 2025 across major power grids. Total capital investment in utility-scale battery storage reached $38 billion in 2025.",
      "https://eia.gov/storage-outlook":
        "Government grid trackers recorded utility-scale battery capacity additions of 36 GW in 2025 worldwide. Interconnection delays affected 19 GW of pending grid storage queues in 2025.",
    };

    const search: SearchProvider = {
      async search(query) {
        return Object.keys(pages).map((url) => ({
          url,
          canonicalUrl: url,
          title: url.includes("iea") ? "IEA Storage Report" : "EIA Storage Outlook",
          publisher: url.includes("iea") ? "iea.org" : "eia.gov",
          snippet: pages[url].slice(0, 80),
          ...classifySourceTier(url),
          query,
        }));
      },
      async extract(urls) {
        return urls.filter((u) => pages[u]).map((u) => ({ url: u, text: pages[u] }));
      },
    };

    const llm: LlmProvider = {
      async completeJson(params) {
        if (params.schemaName === "plan_queries") {
          return {
            queries: [
              "utility scale battery deployments 2025 GW",
              "utility scale battery capital investment 2025",
              "battery storage grid interconnection queue 2025",
            ],
          } as never;
        }
        if (params.schemaName === "gap_check") {
          return { needsMore: false, missingAreas: [], followUpQueries: [] } as never;
        }
        if (params.schemaName === "extract_evidence") {
          const idxByUrl = sourceIndicesFromPrompt(params.userPrompt);
          return {
            claims: [
              {
                claim: "Utility-scale battery deployments added 42 GW in 2025.",
                value: "42 GW",
                unit: "GW additions",
                period: "2025",
                geography: "Global",
                quote: "Global utility-scale battery deployments added 42 GW in 2025 across major power grids.",
                sourceIndex: idxByUrl.get("https://iea.org/storage-2025") ?? 0,
              },
              {
                claim: "Utility-scale battery deployments added 36 GW in 2025.",
                value: "36 GW",
                unit: "GW additions",
                period: "2025",
                geography: "Global",
                quote: "Government grid trackers recorded utility-scale battery capacity additions of 36 GW in 2025 worldwide.",
                sourceIndex: idxByUrl.get("https://eia.gov/storage-outlook") ?? 1,
              },
              {
                // Planted wrong figure: $99B when page says $38 billion
                claim: "Total capital investment reached $99 billion in 2025.",
                value: "$99 billion",
                unit: "USD",
                period: "2025",
                geography: "Global",
                quote: "Total capital investment in utility-scale battery storage reached $38 billion in 2025.",
                sourceIndex: idxByUrl.get("https://iea.org/storage-2025") ?? 0,
              },
              {
                // Planted semantic mismatch (passes code quote, fails semantic period)
                claim: "Interconnection delays hit 19 GW in 2021.",
                value: "19 GW",
                unit: "GW",
                period: "2021",
                geography: "Global",
                quote: "Interconnection delays affected 19 GW of pending grid storage queues in 2025.",
                sourceIndex: idxByUrl.get("https://eia.gov/storage-outlook") ?? 1,
              },
            ],
          } as never;
        }
        if (params.schemaName === "semantic_check") {
          return {
            assessments: [
              {
                claimId: "CAND-1",
                supported: true,
                unitMatch: true,
                periodMatch: true,
                geographyMatch: true,
                reason: "Exact match.",
              },
              {
                claimId: "CAND-2",
                supported: true,
                unitMatch: true,
                periodMatch: true,
                geographyMatch: true,
                reason: "Exact match.",
              },
              {
                claimId: "CAND-4",
                supported: false,
                unitMatch: true,
                periodMatch: false,
                geographyMatch: true,
                reason: "Quote states 2025, not 2021.",
              },
            ],
          } as never;
        }
        // write_brief includes an intentional uncited $77B to verify Step 9 removes it!
        return {
          title: "Global Utility-Scale Battery Storage (2025)",
          falsePremiseDetected: false,
          falsePremiseExplanation: "",
          summary: [
            {
              text: "Sources diverge on 2025 additions: 42 GW [EV-1] vs 36 GW [EV-2], while an unverified forecast mentioned $77 billion.",
              evidenceIds: ["EV-1", "EV-2"],
            },
          ],
          marketSizeAndGrowth: [
            { text: "Additions totaled 42 GW [EV-1] versus 36 GW [EV-2].", evidenceIds: ["EV-1", "EV-2"] },
          ],
          keyPlayers: [],
          trends: [],
          risks: [],
          gapsAndConflicts: [],
        } as never;
      },
    };

    const events: SseEvent[] = [];
    const brief = await runResearchPipeline(
      { topic: "Global utility-scale battery storage", region: "Global", period: "2025" },
      { config: TEST_CONFIG, search, llm, onEvent: (e) => events.push(e) }
    );

    expect(brief.status).toBe("complete");
    expect(brief.verifiedClaims).toHaveLength(2);
    expect(brief.verifiedClaims.every((c) => c.status === "conflicting")).toBe(true);
    expect(brief.rejectedClaims.map((r) => r.stage)).toEqual([
      "code_figure_match",
      "semantic_check",
      "final_scan",
    ]);
    expect(brief.sections.summary[0].text).not.toContain("$77 billion");
    expect(brief.metrics.citationCoverage).toBe(100);
    expect(brief.metrics.quoteMatchRate).toBe(100);
    expect(events.some((e) => e.type === "brief_ready")).toBe(true);
  });

  it("returns insufficient_evidence honestly when < 2 claims survive verification", async () => {
    const search: SearchProvider = {
      async search() {
        return [];
      },
      async extract() {
        return [];
      },
    };
    const llm: LlmProvider = {
      async completeJson() {
        return { queries: ["q1", "q2", "q3"] } as never;
      },
    };

    const brief = await runResearchPipeline(
      { topic: "Commercial fusion airlines", region: "Global", period: "2024–2026" },
      { config: TEST_CONFIG, search, llm }
    );

    expect(brief.status).toBe("insufficient_evidence");
    expect(brief.verifiedClaims).toHaveLength(0);
  });

  it("returns partial brief if aborted after verification completes", async () => {
    const abortController = new AbortController();
    const pages: Record<string, string> = {
      "https://iea.org/a": "Utility storage grew by 42 GW in 2025 across monitored grids.",
      "https://eia.gov/b": "Installed capacity reached 88 GWh in 2025 across reporting regions.",
    };
    const search: SearchProvider = {
      async search(q) {
        return Object.keys(pages).map((url) => ({
          url,
          canonicalUrl: url,
          title: url,
          publisher: url,
          snippet: pages[url],
          ...classifySourceTier(url),
          query: q,
        }));
      },
      async extract(urls) {
        return urls.map((u) => ({ url: u, text: pages[u] }));
      },
    };
    const llm: LlmProvider = {
      async completeJson(params) {
        if (params.schemaName === "plan_queries") {
          return { queries: ["q1", "q2", "q3"] } as never;
        }
        if (params.schemaName === "gap_check") {
          return { needsMore: false, missingAreas: [], followUpQueries: [] } as never;
        }
        if (params.schemaName === "extract_evidence") {
          const idxByUrl = sourceIndicesFromPrompt(params.userPrompt);
          return {
            claims: [
              {
                claim: "Storage grew 42 GW in 2025.",
                value: "42 GW",
                unit: "GW",
                period: "2025",
                geography: "Global",
                quote: "Utility storage grew by 42 GW in 2025 across monitored grids.",
                sourceIndex: idxByUrl.get("https://iea.org/a") ?? 0,
              },
              {
                claim: "Installed capacity hit 88 GWh in 2025.",
                value: "88 GWh",
                unit: "GWh",
                period: "2025",
                geography: "Reporting regions",
                quote: "Installed capacity reached 88 GWh in 2025 across reporting regions.",
                sourceIndex: idxByUrl.get("https://eia.gov/b") ?? 1,
              },
            ],
          } as never;
        }
        if (params.schemaName === "semantic_check") {
          return {
            assessments: [
              { claimId: "CAND-1", supported: true, unitMatch: true, periodMatch: true, geographyMatch: true, reason: "ok" },
              { claimId: "CAND-2", supported: true, unitMatch: true, periodMatch: true, geographyMatch: true, reason: "ok" },
            ],
          } as never;
        }
        // Simulate cancellation during Step 8 write_brief
        abortController.abort();
        throw new DOMException("Aborted", "AbortError");
      },
    };

    const brief = await runResearchPipeline(
      { topic: "Battery storage", region: "Global", period: "2025" },
      { config: TEST_CONFIG, search, llm, signal: abortController.signal }
    );

    expect(brief.status).toBe("partial");
    expect(brief.verifiedClaims).toHaveLength(2);
    expect(brief.sections.summary.length).toBeGreaterThan(0);
  });

  it("splits large evidence extraction and semantic checks into batches under 6,000 tokens", async () => {
    const pages: Record<string, string> = {};
    for (let i = 0; i < 8; i++) {
      pages[`https://energy-agency-${i}.org/report-${i}`] = [
        `Market disclosure ${i} covers utility-scale battery capacity across grid regions.`,
        `In 2025, region ${i} installed ${20 + i} GW of grid-scale battery storage.`,
        `Capital expenditure in region ${i} totaled $${10 + i} billion during 2025.`,
        "Additional background context without specific figures ".repeat(14) + ".",
      ].join(" ");
    }

    const search: SearchProvider = {
      async search(q) {
        return Object.keys(pages).map((url, idx) => ({
          url,
          canonicalUrl: url,
          title: `Report ${idx}`,
          publisher: `energy-agency-${idx}.org`,
          snippet: pages[url].slice(0, 80),
          ...classifySourceTier(url),
          query: q,
        }));
      },
      async extract(urls) {
        return urls.filter((u) => pages[u]).map((u) => ({ url: u, text: pages[u] }));
      },
    };

    const callStats: Array<{ schema: string; totalReserved: number }> = [];

    const llm: LlmProvider = {
      async completeJson(params) {
        const est = estimateGroqRequestTokens({
          systemPrompt: params.systemPrompt,
          userPrompt: params.userPrompt,
          jsonSchema: params.jsonSchema,
          maxCompletionTokens: params.maxCompletionTokens ?? 1_400,
        });
        callStats.push({ schema: params.schemaName, totalReserved: est.totalReservedTokens });

        if (params.schemaName === "plan_queries") {
          return { queries: ["q1", "q2", "q3"] } as never;
        }
        if (params.schemaName === "gap_check") {
          return { needsMore: false, missingAreas: [], followUpQueries: [] } as never;
        }
        if (params.schemaName === "extract_evidence") {
          const idxByUrl = sourceIndicesFromPrompt(params.userPrompt);
          const claims = Array.from(idxByUrl.entries()).map(([url, sourceIndex]) => {
            const idx = Number(url.split("-").pop());
            return {
              claim: `Region ${idx} installed ${20 + idx} GW in 2025.`,
              value: `${20 + idx} GW`,
              unit: "GW",
              period: "2025",
              geography: `Region ${idx}`,
              quote: `In 2025, region ${idx} installed ${20 + idx} GW of grid-scale battery storage.`,
              sourceIndex,
            };
          });
          return { claims } as never;
        }
        if (params.schemaName === "semantic_check") {
          const parsed = JSON.parse(
            params.userPrompt.slice(params.userPrompt.indexOf("["))
          ) as Array<{ claimId: string }>;
          return {
            assessments: parsed.map((item) => ({
              claimId: item.claimId,
              supported: true,
              unitMatch: true,
              periodMatch: true,
              geographyMatch: true,
              reason: "Matched quote.",
            })),
          } as never;
        }

        return {
          title: "Batched Storage Brief",
          falsePremiseDetected: false,
          falsePremiseExplanation: "",
          summary: [{ text: "Region 0 installed 20 GW [EV-1].", evidenceIds: ["EV-1"] }],
          marketSizeAndGrowth: [],
          keyPlayers: [],
          trends: [],
          risks: [],
          gapsAndConflicts: [],
        } as never;
      },
    };

    const brief = await runResearchPipeline(
      { topic: "Utility-scale battery storage", region: "Global", period: "2025" },
      { config: TEST_CONFIG, search, llm }
    );

    expect(brief.status).toBe("complete");
    expect(brief.verifiedClaims.length).toBe(8);
    expect(callStats.filter((c) => c.schema === "extract_evidence").length).toBeGreaterThanOrEqual(2);
    expect(callStats.filter((c) => c.schema === "semantic_check").length).toBeGreaterThanOrEqual(2);
    expect(callStats.every((c) => c.totalReserved <= 6_000)).toBe(true);
  });
});

describe("Groq TPM throttle, daily quota guard, and sentence-safe trimming", () => {
  it("throttles rolling TPM window and refunds unused reserved tokens on release", async () => {
    let now = 1_000;
    const sleeps: number[] = [];
    const notifications: Array<{ retryInMs: number; reason?: string }> = [];

    const limiter = new GroqRateLimiter({
      nowFn: () => now,
      sleepFn: async (ms) => {
        sleeps.push(ms);
        now += ms;
      },
    });

    const limits = {
      tpmLimit: 7_200,
      rpmLimit: 24,
      tpdLimit: 190_000,
      rpdLimit: 900,
    };

    const lease1 = await limiter.acquire(5_000, limits);
    lease1.release(2_000); // Refund 3,000 tokens -> window now holds 2,000

    // 4,500 + 2,000 = 6,500 <= 7,200 -> proceeds without waiting
    const lease2 = await limiter.acquire(4_500, limits);
    expect(sleeps).toEqual([]);
    lease2.release(4_500); // window holds 6,500

    // Next request needs 3,000 -> 6,500 + 3,000 = 9,500 > 7,200 -> must wait for window expiry
    const lease3 = await limiter.acquire(3_000, limits, {
      onRateLimit: (info) => notifications.push({ retryInMs: info.retryInMs, reason: info.reason }),
    });
    expect(sleeps.length).toBe(1);
    expect(sleeps[0]).toBeGreaterThan(0);
    expect(notifications[0].reason).toBe("throttle");
    lease3.release(2_000);
  });

  it("throws DailyLimitError immediately when TPD or RPD budget is exhausted", async () => {
    const limiter = new GroqRateLimiter({ nowFn: () => 10_000 });
    await expect(
      limiter.acquire(2_000, {
        tpmLimit: 7_200,
        rpmLimit: 24,
        tpdLimit: 1_500,
        rpdLimit: 900,
      })
    ).rejects.toBeInstanceOf(DailyLimitError);
  });

  it("rejects oversized single Groq requests before calling fetch", async () => {
    const client = new GroqClient(TEST_CONFIG, {
      tokensUsed: 0,
      queriesExecuted: 0,
      pagesRead: 0,
      blockedUrlsCount: 0,
      tavilyCreditsEstimated: 0,
    });

    await expect(
      client.completeJson({
        schemaName: "plan_queries",
        jsonSchema: planQueriesJsonSchema,
        zodSchema: planQueriesZodSchema,
        systemPrompt: "System",
        userPrompt: "x".repeat(25_000),
        maxCompletionTokens: 1_000,
      })
    ).rejects.toThrow(/per-request limit/i);
  });

  it("trims passages at complete sentence boundaries without cutting quotes mid-sentence", () => {
    const passage =
      "First sentence reports $12 billion in 2024. Second sentence adds 18.4% growth in 2025. Third sentence starts a long trailing explanation that would exceed the cap.";
    const trimmed = trimAtSentenceBoundary(passage, 95);
    expect(trimmed).toBe("First sentence reports $12 billion in 2024. Second sentence adds 18.4% growth in 2025.");
  });
});
