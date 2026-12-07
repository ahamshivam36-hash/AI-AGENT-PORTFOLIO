import { abortableSleep, parseRetryAfterMs, RateLimitError } from "./backoff.js";

export interface GroqRateLimitConfig {
  tpmLimit: number;
  rpmLimit: number;
  tpdLimit: number;
  rpdLimit: number;
  windowMs?: number;
}

export interface RateLimitNotification {
  provider: "groq" | "tavily";
  retryInMs: number;
  attempt: number;
  reason?: "throttle" | "rate_limit";
}

export interface TokenEstimate {
  inputTokens: number;
  maxCompletionTokens: number;
  totalReservedTokens: number;
}

export interface RateLimitLease {
  release: (actualTotalTokens?: number, headers?: Headers) => void;
  abort: () => void;
}

export interface GroqQuotaSnapshot {
  dayKey: string;
  dailyRequestsUsed: number;
  dailyTokensUsed: number;
  windowTokensUsed: number;
  windowRequestsUsed: number;
  serverRemainingTokens?: number;
  serverLimitTokens?: number;
  serverRemainingRequests?: number;
  serverLimitRequests?: number;
  serverResetRequestsAt?: number;
}

export class DailyLimitError extends RateLimitError {
  constructor(message: string, retryAfterMs?: number) {
    super("groq", message, retryAfterMs, 429);
    this.name = "DailyLimitError";
  }
}

const CHARS_PER_TOKEN_CONSERVATIVE = 3.2;
const MESSAGE_FRAMING_TOKENS = 80;

export function estimateTokensFromText(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / CHARS_PER_TOKEN_CONSERVATIVE);
}

export function estimateGroqRequestTokens(params: {
  systemPrompt: string;
  userPrompt: string;
  jsonSchema: Record<string, unknown>;
  maxCompletionTokens: number;
}): TokenEstimate {
  const schemaText = JSON.stringify(params.jsonSchema);
  const inputTokens =
    estimateTokensFromText(params.systemPrompt) +
    estimateTokensFromText(params.userPrompt) +
    estimateTokensFromText(schemaText) +
    MESSAGE_FRAMING_TOKENS;

  return {
    inputTokens,
    maxCompletionTokens: params.maxCompletionTokens,
    totalReservedTokens: inputTokens + params.maxCompletionTokens,
  };
}

export function parseGroqDurationMs(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (!trimmed) return undefined;

  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    return Math.round(Number(trimmed) * 1000);
  }

  let totalMs = 0;
  let matchedAny = false;
  const regex = /(\d+(?:\.\d+)?)(ms|h|m|s)/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(trimmed)) !== null) {
    matchedAny = true;
    const value = Number(match[1]);
    const unit = match[2].toLowerCase();
    if (!Number.isFinite(value)) continue;
    if (unit === "ms") totalMs += value;
    else if (unit === "s") totalMs += value * 1000;
    else if (unit === "m") totalMs += value * 60_000;
    else if (unit === "h") totalMs += value * 3_600_000;
  }

  return matchedAny ? Math.ceil(totalMs) : parseRetryAfterMs(trimmed);
}

export function isGroqDailyLimitMessage(message: string): boolean {
  return /\b(TPD|RPD|tokens per day|requests per day|daily limit)\b/i.test(message);
}

interface WindowEntry {
  id: number;
  timestamp: number;
  tokens: number;
}

/**
 * Shared rolling-window TPM/RPM + daily TPD/RPD throttle for Groq API requests.
 * Serializes concurrent acquisitions so parallel runs stay within free-tier quotas.
 */
export class GroqRateLimiter {
  private readonly nowFn: () => number;
  private readonly sleepFn: (ms: number, signal?: AbortSignal) => Promise<void>;
  private readonly entries: WindowEntry[] = [];
  private nextEntryId = 1;
  private mutexChain: Promise<void> = Promise.resolve();

  private blockedUntilMs = 0;
  private serverRemainingTokens?: number;
  private serverLimitTokens?: number;
  private serverTokensResetAt = 0;

  private serverRemainingRequests?: number;
  private serverLimitRequests?: number;
  private serverRequestsResetAt = 0;

  private dayKey: string;
  private dailyTokensUsed = 0;
  private dailyRequestsUsed = 0;

  constructor(options?: {
    nowFn?: () => number;
    sleepFn?: (ms: number, signal?: AbortSignal) => Promise<void>;
  }) {
    this.nowFn = options?.nowFn ?? (() => Date.now());
    this.sleepFn = options?.sleepFn ?? abortableSleep;
    this.dayKey = new Date(this.nowFn()).toISOString().slice(0, 10);
  }

  private refreshDayIfNeeded(now: number): void {
    const currentDay = new Date(now).toISOString().slice(0, 10);
    if (currentDay !== this.dayKey) {
      this.dayKey = currentDay;
      this.dailyTokensUsed = 0;
      this.dailyRequestsUsed = 0;
      this.serverRemainingRequests = undefined;
      this.serverRequestsResetAt = 0;
    }
    if (this.serverRequestsResetAt > 0 && now >= this.serverRequestsResetAt) {
      this.serverRemainingRequests = undefined;
      this.serverRequestsResetAt = 0;
    }
    if (this.serverTokensResetAt > 0 && now >= this.serverTokensResetAt) {
      this.serverRemainingTokens = undefined;
      this.serverTokensResetAt = 0;
    }
  }

  private pruneWindow(now: number, windowMs: number): void {
    const cutoff = now - windowMs;
    while (this.entries.length > 0 && this.entries[0].timestamp <= cutoff) {
      this.entries.shift();
    }
  }

  private computeWaitMs(
    now: number,
    estimatedTokens: number,
    limits: GroqRateLimitConfig,
    windowMs: number
  ): number {
    this.pruneWindow(now, windowMs);

    let waitMs = Math.max(0, this.blockedUntilMs - now);

    // Honor Groq's server-reported remaining tokens for the current minute window
    if (
      this.serverRemainingTokens !== undefined &&
      this.serverTokensResetAt > now &&
      this.serverRemainingTokens < estimatedTokens
    ) {
      waitMs = Math.max(waitMs, this.serverTokensResetAt - now + 250);
    }

    const windowTokens = this.entries.reduce((sum, entry) => sum + entry.tokens, 0);
    if (windowTokens + estimatedTokens > limits.tpmLimit && this.entries.length > 0) {
      let projectedTokens = windowTokens;
      for (const entry of this.entries) {
        projectedTokens -= entry.tokens;
        if (projectedTokens + estimatedTokens <= limits.tpmLimit) {
          waitMs = Math.max(waitMs, entry.timestamp + windowMs - now);
          break;
        }
      }
      if (projectedTokens + estimatedTokens > limits.tpmLimit) {
        const lastEntry = this.entries[this.entries.length - 1];
        waitMs = Math.max(waitMs, lastEntry.timestamp + windowMs - now);
      }
    }

    if (this.entries.length >= limits.rpmLimit && this.entries.length > 0) {
      const oldest = this.entries[0];
      waitMs = Math.max(waitMs, oldest.timestamp + windowMs - now);
    }

    return Math.max(0, Math.ceil(waitMs));
  }

  private checkDailyQuota(now: number, estimatedTokens: number, limits: GroqRateLimitConfig): void {
    this.refreshDayIfNeeded(now);

    if (this.serverRemainingRequests !== undefined && this.serverRemainingRequests <= 0) {
      const resetMs = Math.max(0, this.serverRequestsResetAt - now);
      throw new DailyLimitError(
        `Groq daily request limit (RPD) reached. Resets in ${Math.max(1, Math.ceil(resetMs / 1000))}s.`,
        resetMs || undefined
      );
    }

    if (this.dailyRequestsUsed + 1 > limits.rpdLimit) {
      throw new DailyLimitError(
        `Groq daily request budget (${limits.rpdLimit} RPD) reached for ${this.dayKey}.`
      );
    }

    if (this.dailyTokensUsed + estimatedTokens > limits.tpdLimit) {
      throw new DailyLimitError(
        `Groq daily token budget (${limits.tpdLimit} TPD) would be exceeded (${this.dailyTokensUsed} used).`
      );
    }
  }

  markRateLimited(retryAfterMs?: number, isDaily = false): void {
    const now = this.nowFn();
    if (isDaily) {
      this.serverRemainingRequests = 0;
      if (retryAfterMs && retryAfterMs > 0) {
        this.serverRequestsResetAt = now + retryAfterMs;
      }
      return;
    }
    const backoffMs = Math.max(1000, retryAfterMs ?? 15_000);
    this.blockedUntilMs = Math.max(this.blockedUntilMs, now + backoffMs);
  }

  getSnapshot(windowMs = 61_000): GroqQuotaSnapshot {
    const now = this.nowFn();
    this.refreshDayIfNeeded(now);
    this.pruneWindow(now, windowMs);
    return {
      dayKey: this.dayKey,
      dailyRequestsUsed: this.dailyRequestsUsed,
      dailyTokensUsed: this.dailyTokensUsed,
      windowTokensUsed: this.entries.reduce((sum, e) => sum + e.tokens, 0),
      windowRequestsUsed: this.entries.length,
      serverRemainingTokens: this.serverRemainingTokens,
      serverLimitTokens: this.serverLimitTokens,
      serverRemainingRequests: this.serverRemainingRequests,
      serverLimitRequests: this.serverLimitRequests,
      serverResetRequestsAt: this.serverRequestsResetAt || undefined,
    };
  }

  async acquire(
    estimatedTokens: number,
    limits: GroqRateLimitConfig,
    options?: {
      signal?: AbortSignal;
      onRateLimit?: (info: RateLimitNotification) => void;
    }
  ): Promise<RateLimitLease> {
    if (estimatedTokens > limits.tpmLimit) {
      throw new Error(
        `Single Groq request estimate (${estimatedTokens} tokens) exceeds configured TPM limit (${limits.tpmLimit}).`
      );
    }

    const windowMs = limits.windowMs ?? 61_000;

    // Serialize through mutex so concurrent requests never double-spend TPM headroom
    const runExclusive = async (): Promise<RateLimitLease> => {
      let attempt = 0;

      while (true) {
        if (options?.signal?.aborted) {
          throw new DOMException("Aborted", "AbortError");
        }

        const now = this.nowFn();
        this.checkDailyQuota(now, estimatedTokens, limits);

        const waitMs = this.computeWaitMs(now, estimatedTokens, limits, windowMs);
        if (waitMs <= 0) {
          const entry: WindowEntry = {
            id: this.nextEntryId++,
            timestamp: now,
            tokens: estimatedTokens,
          };
          this.entries.push(entry);
          this.dailyRequestsUsed += 1;
          if (this.serverRemainingTokens !== undefined) {
            this.serverRemainingTokens = Math.max(0, this.serverRemainingTokens - estimatedTokens);
          }

          let settled = false;
          return {
            release: (actualTotalTokens?: number, headers?: Headers) => {
              if (settled) return;
              settled = true;
              const releaseNow = this.nowFn();
              this.refreshDayIfNeeded(releaseNow);

              const recordedTokens =
                typeof actualTotalTokens === "number" && actualTotalTokens > 0
                  ? actualTotalTokens
                  : estimatedTokens;
              entry.tokens = recordedTokens;
              entry.timestamp = releaseNow;
              this.dailyTokensUsed += recordedTokens;

              if (headers) {
                this.ingestHeaders(headers, releaseNow);
              }
            },
            abort: () => {
              if (settled) return;
              settled = true;
              const idx = this.entries.indexOf(entry);
              if (idx !== -1) {
                this.entries.splice(idx, 1);
              }
            },
          };
        }

        attempt += 1;
        options?.onRateLimit?.({
          provider: "groq",
          retryInMs: waitMs,
          attempt,
          reason: "throttle",
        });

        await this.sleepFn(waitMs, options?.signal);
      }
    };

    const next = this.mutexChain.then(runExclusive, runExclusive);
    this.mutexChain = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private ingestHeaders(headers: Headers, now: number): void {
    const limitTokens = Number.parseInt(headers.get("x-ratelimit-limit-tokens") ?? "", 10);
    const remainingTokens = Number.parseInt(headers.get("x-ratelimit-remaining-tokens") ?? "", 10);
    const resetTokensMs = parseGroqDurationMs(headers.get("x-ratelimit-reset-tokens"));

    if (Number.isFinite(limitTokens) && limitTokens > 0) {
      this.serverLimitTokens = limitTokens;
    }
    if (Number.isFinite(remainingTokens) && remainingTokens >= 0) {
      this.serverRemainingTokens = remainingTokens;
      if (resetTokensMs !== undefined && resetTokensMs > 0) {
        this.serverTokensResetAt = now + resetTokensMs;
      }
    }

    const limitRequests = Number.parseInt(headers.get("x-ratelimit-limit-requests") ?? "", 10);
    const remainingRequests = Number.parseInt(headers.get("x-ratelimit-remaining-requests") ?? "", 10);
    const resetRequestsMs = parseGroqDurationMs(headers.get("x-ratelimit-reset-requests"));

    if (Number.isFinite(limitRequests) && limitRequests > 0) {
      this.serverLimitRequests = limitRequests;
    }
    if (Number.isFinite(remainingRequests) && remainingRequests >= 0) {
      this.serverRemainingRequests = remainingRequests;
      if (resetRequestsMs !== undefined && resetRequestsMs > 0) {
        this.serverRequestsResetAt = now + resetRequestsMs;
      }
    }
  }
}

export const sharedGroqRateLimiter = new GroqRateLimiter();
