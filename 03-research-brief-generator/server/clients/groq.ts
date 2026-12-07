import { z } from "zod";
import type { RunBudgetConfig } from "../config.js";
import { HttpResponseError, RateLimitError, parseRetryAfterMs, withBackoff } from "../utils/backoff.js";
import {
  DailyLimitError,
  GroqRateLimiter,
  type RateLimitNotification,
  estimateGroqRequestTokens,
  isGroqDailyLimitMessage,
  parseGroqDurationMs,
  sharedGroqRateLimiter,
} from "../utils/rateLimiter.js";

export class BudgetExceededError extends Error {
  readonly resource: "tokens" | "searches" | "pages" | "time";

  constructor(resource: "tokens" | "searches" | "pages" | "time", message: string) {
    super(message);
    this.name = "BudgetExceededError";
    this.resource = resource;
  }
}

export interface GroqJsonCallParams<T> {
  schemaName: string;
  jsonSchema: Record<string, unknown>;
  zodSchema: z.ZodType<T>;
  systemPrompt: string;
  userPrompt: string;
  reasoningEffort?: "low" | "medium" | "high";
  maxCompletionTokens?: number;
  signal?: AbortSignal;
}

export interface BudgetState {
  tokensUsed: number;
  queriesExecuted: number;
  pagesRead: number;
  blockedUrlsCount: number;
  tavilyCreditsEstimated: number;
}

interface GroqChatResponse {
  choices?: Array<{
    finish_reason?: string | null;
    message?: {
      content?: string | null;
    };
  }>;
  usage?: {
    total_tokens?: number;
  };
  error?: {
    message?: string;
  };
}

export class GroqClient {
  private readonly config: RunBudgetConfig;
  private readonly budget: BudgetState;
  private readonly onRateLimit?: (info: RateLimitNotification) => void;
  private readonly rateLimiter: GroqRateLimiter;

  constructor(
    config: RunBudgetConfig,
    budget: BudgetState,
    onRateLimit?: (info: RateLimitNotification) => void,
    rateLimiter: GroqRateLimiter = sharedGroqRateLimiter
  ) {
    this.config = config;
    this.budget = budget;
    this.onRateLimit = onRateLimit;
    this.rateLimiter = rateLimiter;
  }

  async completeJson<T>(params: GroqJsonCallParams<T>): Promise<T> {
    if (!this.config.groqApiKey) {
      throw new Error("GROQ_API_KEY is missing from server .env.");
    }
    if (this.budget.tokensUsed >= this.config.maxTokens) {
      throw new BudgetExceededError(
        "tokens",
        `Token budget (${this.config.maxTokens}) reached before ${params.schemaName}.`
      );
    }

    const maxRequestTokens = this.config.groqMaxRequestTokens ?? 6_000;
    const maxCompletionTokens = params.maxCompletionTokens ?? 1_400;
    const estimate = estimateGroqRequestTokens({
      systemPrompt: params.systemPrompt,
      userPrompt: params.userPrompt,
      jsonSchema: params.jsonSchema,
      maxCompletionTokens,
    });

    if (estimate.totalReservedTokens > maxRequestTokens) {
      throw new Error(
        `Groq request ${params.schemaName} estimated at ${estimate.totalReservedTokens} tokens (${estimate.inputTokens} input + ${maxCompletionTokens} reserved output), exceeding the ${maxRequestTokens}-token per-request limit.`
      );
    }

    const rateLimitConfig = {
      tpmLimit: this.config.groqTpmLimit ?? 7_200,
      rpmLimit: this.config.groqRpmLimit ?? 24,
      tpdLimit: this.config.groqTpdLimit ?? 190_000,
      rpdLimit: this.config.groqRpdLimit ?? 900,
    };

    const executeRequest = async (includeReasoningFormat: boolean): Promise<GroqChatResponse> => {
      const lease = await this.rateLimiter.acquire(estimate.totalReservedTokens, rateLimitConfig, {
        signal: params.signal,
        onRateLimit: this.onRateLimit,
      });

      try {
        const reasoningEffort =
          this.config.groqModel === "openai/gpt-oss-120b"
            ? "low"
            : (params.reasoningEffort ?? "low");

        const payload: Record<string, unknown> = {
          model: this.config.groqModel,
          temperature: 0, // Converted internally to 1e-8 by Groq for near-deterministic decoding
          reasoning_effort: reasoningEffort,
          max_completion_tokens: maxCompletionTokens,
          messages: [
            { role: "system", content: params.systemPrompt },
            { role: "user", content: params.userPrompt },
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: params.schemaName,
              strict: true,
              schema: params.jsonSchema,
            },
          },
        };

        if (includeReasoningFormat) {
          payload.reasoning_format = "hidden";
        }

        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.config.groqApiKey}`,
          },
          body: JSON.stringify(payload),
          signal: params.signal,
        });

        const retryAfterMs =
          parseRetryAfterMs(response.headers.get("retry-after")) ??
          parseGroqDurationMs(response.headers.get("x-ratelimit-reset-tokens"));

        const rawBody = await response.text();
        let parsedBody: GroqChatResponse = {};
        try {
          parsedBody = rawBody ? (JSON.parse(rawBody) as GroqChatResponse) : {};
        } catch {
          parsedBody = {};
        }

        if (response.status === 429) {
          const message = parsedBody.error?.message ?? "Groq rate limit exceeded (HTTP 429).";
          const isDaily =
            isGroqDailyLimitMessage(message) ||
            (retryAfterMs !== undefined && retryAfterMs > 120_000);
          lease.abort();
          this.rateLimiter.markRateLimited(retryAfterMs, isDaily);
          if (isDaily) {
            throw new DailyLimitError(message, retryAfterMs);
          }
          throw new RateLimitError("groq", message, retryAfterMs);
        }

        if (!response.ok) {
          lease.abort();
          const message = parsedBody.error?.message ?? `Groq request failed with HTTP ${response.status}.`;
          throw new HttpResponseError("groq", response.status, message, retryAfterMs);
        }

        lease.release(parsedBody.usage?.total_tokens, response.headers);
        return parsedBody;
      } catch (err) {
        lease.abort();
        throw err;
      }
    };

    const data = await withBackoff(
      async () => {
        try {
          return await executeRequest(true);
        } catch (err) {
          if (
            err instanceof HttpResponseError &&
            err.status === 400 &&
            /reasoning_format/i.test(err.message)
          ) {
            return executeRequest(false);
          }
          throw err;
        }
      },
      {
        provider: "groq",
        delaysMs: this.config.retryDelaysMs,
        signal: params.signal,
        onRateLimit: this.onRateLimit,
      }
    );

    const totalTokens = data.usage?.total_tokens ?? 0;
    this.budget.tokensUsed += totalTokens;

    const firstChoice = data.choices?.[0];
    if (firstChoice?.finish_reason === "length") {
      throw new Error(
        `Groq structured output truncated at max_completion_tokens=${maxCompletionTokens} for ${params.schemaName}.`
      );
    }

    const rawContent = firstChoice?.message?.content;
    if (!rawContent || typeof rawContent !== "string") {
      throw new Error(`Groq returned empty structured output for ${params.schemaName}.`);
    }

    const jsonText = rawContent.trim().replace(/^```json\s*/i, "").replace(/```$/, "").trim();
    const parsedJson = JSON.parse(jsonText) as unknown;
    return params.zodSchema.parse(parsedJson);
  }
}
