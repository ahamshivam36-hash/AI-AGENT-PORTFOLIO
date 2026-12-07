import fs from 'node:fs';
import { config } from './config.js';
import type { VectorIndex } from '../shared/types.js';

export type VectorStoreResult =
  | { status: 'ready'; index: VectorIndex }
  | { status: 'missing' }
  | { status: 'invalid'; message: string };

let cachedMtimeMs = -1;
let cachedIndex: VectorIndex | null = null;

export function loadVectorIndex(indexPath = config.indexPath): VectorStoreResult {
  if (!fs.existsSync(indexPath)) {
    cachedMtimeMs = -1;
    cachedIndex = null;
    return { status: 'missing' };
  }

  try {
    const stat = fs.statSync(indexPath);
    if (cachedIndex && stat.mtimeMs === cachedMtimeMs) {
      return { status: 'ready', index: cachedIndex };
    }

    const raw = fs.readFileSync(indexPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<VectorIndex>;

    if (
      !parsed ||
      !Array.isArray(parsed.documents) ||
      !Array.isArray(parsed.chunks)
    ) {
      return {
        status: 'invalid',
        message: 'Vector index file has an unexpected structure. Re-run `npm run ingest`.',
      };
    }

    if (parsed.chunks.length === 0) {
      return {
        status: 'invalid',
        message: 'Vector index contains zero chunks. Add documents and run `npm run ingest`.',
      };
    }

    const expectedDim = parsed.chunks[0]?.embedding?.length ?? 0;
    if (expectedDim === 0) {
      return {
        status: 'invalid',
        message: 'Vector index embeddings are empty. Re-run `npm run ingest`.',
      };
    }

    cachedMtimeMs = stat.mtimeMs;
    cachedIndex = parsed as VectorIndex;
    return { status: 'ready', index: cachedIndex };
  } catch (err) {
    cachedMtimeMs = -1;
    cachedIndex = null;
    const message = err instanceof Error ? err.message : 'Unable to parse vector index.';
    return { status: 'invalid', message };
  }
}

export function clearVectorIndexCache(): void {
  cachedMtimeMs = -1;
  cachedIndex = null;
}
