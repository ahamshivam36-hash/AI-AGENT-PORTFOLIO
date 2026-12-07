import path from 'node:path';
import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';

export const EMBEDDING_MODEL = 'Xenova/all-MiniLM-L6-v2';
export const MODEL_MAX_SEQ_LENGTH = 256;
// Leave 2 slots for [CLS] and [SEP] special tokens inside MiniLM's 256-token window.
export const MAX_CHUNK_CONTENT_TOKENS = 252;
export const CHUNK_TARGET_TOKENS = 200;
export const CHUNK_OVERLAP_TOKENS = 40;

env.cacheDir = path.resolve(process.cwd(), '.cache/transformers');
env.allowLocalModels = true;

let extractorPromise: Promise<FeatureExtractionPipeline> | null = null;

export async function getEmbedder(): Promise<FeatureExtractionPipeline> {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      const extractor = (await pipeline(
        'feature-extraction',
        EMBEDDING_MODEL
      )) as unknown as FeatureExtractionPipeline;
      return extractor;
    })().catch((err) => {
      extractorPromise = null;
      throw err;
    });
  }
  return extractorPromise;
}

export async function countTokens(text: string): Promise<number> {
  if (!text.trim()) return 0;
  const extractor = await getEmbedder();
  const encoded = extractor.tokenizer(text, {
    add_special_tokens: false,
    truncation: false,
  }) as { input_ids?: { size?: number; data?: ArrayLike<number> } };

  if (encoded?.input_ids?.size !== undefined) {
    return encoded.input_ids.size;
  }
  if (encoded?.input_ids?.data !== undefined) {
    return encoded.input_ids.data.length;
  }
  return Math.ceil(text.trim().split(/\s+/).length * 1.35);
}

export async function embedText(text: string): Promise<number[]> {
  const extractor = await getEmbedder();
  const output = await extractor(text, {
    pooling: 'mean',
    normalize: true,
  });
  const data = output.data as Float32Array;
  return Array.from(data, (value) => Number(value.toFixed(6)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  if (normA === 0 || normB === 0) return 0;
  const score = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  return Number(Math.max(-1, Math.min(1, score)).toFixed(4));
}
