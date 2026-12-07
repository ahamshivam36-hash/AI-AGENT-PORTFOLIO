import "dotenv/config";

export interface RunBudgetConfig {
  groqApiKey: string;
  tavilyApiKey: string;
  port: number;
  maxSearches: number;
  maxGapRounds: number;
  maxGapQueriesPerRound: number;
  maxPages: number;
  maxCharsPerPage: number;
  maxTokens: number;
  timeoutMs: number;
  retryDelaysMs: readonly number[];
  groqModel: string;
  temperature: number;
  groqMaxRequestTokens?: number;
  groqTpmLimit?: number;
  groqRpmLimit?: number;
  groqTpdLimit?: number;
  groqRpdLimit?: number;
}

function readBoundedInt(envName: string, fallback: number, min: number, max: number): number {
  const raw = process.env[envName];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function loadConfig(): RunBudgetConfig {
  return {
    groqApiKey: (process.env.GROQ_API_KEY ?? "").trim(),
    tavilyApiKey: (process.env.TAVILY_API_KEY ?? "").trim(),
    port: readBoundedInt("PORT", 3001, 1, 65535),
    maxSearches: readBoundedInt("MAX_SEARCHES_PER_RUN", 8, 1, 15),
    maxGapRounds: readBoundedInt("MAX_GAP_ROUNDS", 2, 0, 2),
    maxGapQueriesPerRound: readBoundedInt("MAX_GAP_QUERIES_PER_ROUND", 2, 1, 3),
    maxPages: readBoundedInt("MAX_PAGES_PER_RUN", 10, 1, 20),
    maxCharsPerPage: readBoundedInt("MAX_CHARS_PER_PAGE", 40_000, 2_000, 100_000),
    maxTokens: readBoundedInt("MAX_TOKENS_PER_RUN", 60_000, 4_000, 150_000),
    timeoutMs: readBoundedInt("RUN_TIMEOUT_MS", 360_000, 5_000, 900_000),
    retryDelaysMs: [2000, 5000, 12000] as const,
    groqModel: "openai/gpt-oss-120b",
    temperature: 0,
    groqMaxRequestTokens: readBoundedInt("GROQ_MAX_REQUEST_TOKENS", 6_000, 1_500, 8_000),
    groqTpmLimit: readBoundedInt("GROQ_TPM_LIMIT", 7_200, 2_000, 100_000),
    groqRpmLimit: readBoundedInt("GROQ_RPM_LIMIT", 24, 1, 1_000),
    groqTpdLimit: readBoundedInt("GROQ_TPD_LIMIT", 190_000, 10_000, 10_000_000),
    groqRpdLimit: readBoundedInt("GROQ_RPD_LIMIT", 900, 10, 100_000),
  };
}
