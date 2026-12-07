export type ApiProviderName = "groq" | "tavily";

export class RateLimitError extends Error {
  readonly provider: ApiProviderName;
  readonly retryAfterMs?: number;
  readonly status: number;

  constructor(provider: ApiProviderName, message: string, retryAfterMs?: number, status = 429) {
    super(message);
    this.name = "RateLimitError";
    this.provider = provider;
    this.retryAfterMs = retryAfterMs;
    this.status = status;
  }
}

export class HttpResponseError extends Error {
  readonly status: number;
  readonly provider: ApiProviderName;
  readonly retryAfterMs?: number;

  constructor(provider: ApiProviderName, status: number, message: string, retryAfterMs?: number) {
    super(message);
    this.name = "HttpResponseError";
    this.provider = provider;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

export function parseRetryAfterMs(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (!trimmed) return undefined;

  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }

  const targetDateMs = Date.parse(trimmed);
  if (!Number.isNaN(targetDateMs)) {
    return Math.max(0, targetDateMs - Date.now());
  }

  return undefined;
}

export function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  if (signal?.aborted) {
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      cleanup();
      reject(new DOMException("Aborted", "AbortError"));
    };

    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
    };

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

export interface BackoffOptions {
  provider: ApiProviderName;
  delaysMs: readonly number[];
  signal?: AbortSignal;
  onRateLimit?: (info: {
    provider: ApiProviderName;
    retryInMs: number;
    attempt: number;
    reason?: "throttle" | "rate_limit";
  }) => void;
  sleepFn?: (ms: number, signal?: AbortSignal) => Promise<void>;
  jitterFactor?: number;
}

/**
 * Retries HTTP 429 and transient 502/503/504 responses using capped exponential backoff
 * while honoring Retry-After headers and abort signals.
 */
export async function withBackoff<T>(
  operation: () => Promise<T>,
  options: BackoffOptions
): Promise<T> {
  const sleep = options.sleepFn ?? abortableSleep;
  const maxRetries = options.delaysMs.length;
  const jitterRange = options.jitterFactor ?? 0.2;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options.signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    try {
      return await operation();
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        throw error;
      }

      if (error instanceof RateLimitError && error.name === "DailyLimitError") {
        throw error;
      }

      const isRateOrTransient =
        error instanceof RateLimitError ||
        (error instanceof HttpResponseError && isRetryableStatus(error.status));

      if (!isRateOrTransient) {
        throw error;
      }

      const status = error.status;
      const retryAfterMs = error.retryAfterMs;

      if (attempt >= maxRetries) {
        if (status === 429 || error instanceof RateLimitError) {
          throw new RateLimitError(
            options.provider,
            `${options.provider} rate limit persisted after ${maxRetries} retries.`,
            retryAfterMs
          );
        }
        throw error;
      }

      const baseDelay = options.delaysMs[attempt] ?? 3000;
      const jitterMultiplier = 1 + (Math.random() * 2 - 1) * jitterRange;
      const jitteredDelay = Math.round(baseDelay * jitterMultiplier);
      const waitMs = Math.min(65_000, Math.max(jitteredDelay, retryAfterMs ?? 0));

      if (status === 429 || error instanceof RateLimitError) {
        options.onRateLimit?.({
          provider: options.provider,
          retryInMs: waitMs,
          attempt: attempt + 1,
          reason: "rate_limit",
        });
      }

      await sleep(waitMs, options.signal);
    }
  }

  throw new Error("Unreachable backoff termination.");
}
