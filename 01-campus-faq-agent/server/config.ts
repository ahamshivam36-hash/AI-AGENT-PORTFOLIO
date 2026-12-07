import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ quiet: true } as dotenv.DotenvConfigOptions);

function parseNumber(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

const rawApiKey = (process.env.GROQ_API_KEY ?? '').trim();
const groqApiKey =
  rawApiKey && rawApiKey !== 'your_groq_api_key_here' ? rawApiKey : '';

export const config = {
  port: Math.trunc(parseNumber(process.env.PORT, 3001, 1, 65535)),
  groqApiKey,
  groqModel: (process.env.GROQ_MODEL ?? 'openai/gpt-oss-120b').trim() || 'openai/gpt-oss-120b',
  similarityThreshold: parseNumber(process.env.SIMILARITY_THRESHOLD, 0.52, 0, 1),
  topK: Math.trunc(parseNumber(process.env.TOP_K, 4, 1, 10)),
  maxQuestionLength: Math.trunc(parseNumber(process.env.MAX_QUESTION_LENGTH, 500, 50, 2000)),
  rateLimitWindowMs: Math.trunc(parseNumber(process.env.RATE_LIMIT_WINDOW_MS, 60_000, 1000, 3_600_000)),
  rateLimitMax: Math.trunc(parseNumber(process.env.RATE_LIMIT_MAX, 20, 1, 500)),
  allowedOrigin: (process.env.ALLOWED_ORIGIN ?? 'http://localhost:5173').trim(),
  trustProxy: process.env.TRUST_PROXY === 'true',
  indexPath: path.resolve(process.cwd(), 'data/vector-index.json'),
  documentsDir: path.resolve(process.cwd(), 'documents'),
};
