import type { RunBudgetConfig } from "../config.js";
import type { SearchSource } from "../../shared/types.js";
import { GroqClient, type BudgetState, type GroqJsonCallParams } from "../clients/groq.js";
import { TavilyClient, type ExtractedRawResult } from "../clients/tavily.js";
import type { RateLimitNotification } from "../utils/rateLimiter.js";

export interface SearchProvider {
  search(query: string, signal?: AbortSignal): Promise<SearchSource[]>;
  extract(urls: string[], signal?: AbortSignal): Promise<ExtractedRawResult[]>;
}

export interface LlmProvider {
  completeJson<T>(params: GroqJsonCallParams<T>): Promise<T>;
}

export function createLiveProviders(
  config: RunBudgetConfig,
  budget: BudgetState,
  onRateLimit?: (info: RateLimitNotification) => void
): { search: SearchProvider; llm: LlmProvider } {
  return {
    search: new TavilyClient(config, budget, onRateLimit),
    llm: new GroqClient(config, budget, onRateLimit),
  };
}
