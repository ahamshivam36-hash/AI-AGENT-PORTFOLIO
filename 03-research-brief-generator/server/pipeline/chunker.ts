import type { TextChunk } from "../../shared/types.js";

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "into",
  "over",
  "across",
  "about",
  "market",
  "global",
  "what",
  "were",
  "have",
  "has",
  "are",
  "was",
  "in",
  "of",
  "to",
  "on",
  "at",
  "by",
  "as",
  "or",
  "is",
  "be",
  "it",
  "an",
]);

function findLastSentenceBoundary(slice: string): number {
  const candidates = [
    slice.lastIndexOf("\n\n"),
    slice.lastIndexOf(". "),
    slice.lastIndexOf("! "),
    slice.lastIndexOf("? "),
    slice.lastIndexOf(".\n"),
    slice.lastIndexOf("\n"),
  ];
  return Math.max(...candidates);
}

function findNextSentenceStart(text: string, fromIdx: number, limitIdx: number): number | null {
  const slice = text.slice(fromIdx, limitIdx);
  const candidates = [
    slice.indexOf("\n\n"),
    slice.indexOf(". "),
    slice.indexOf("! "),
    slice.indexOf("? "),
    slice.indexOf(".\n"),
    slice.indexOf("\n"),
  ].filter((idx) => idx !== -1);

  if (candidates.length === 0) return null;
  const earliest = Math.min(...candidates);
  let start = fromIdx + earliest;
  while (start < limitIdx && ".!?\n\r \t".includes(text[start])) {
    start += 1;
  }
  return start < limitIdx ? start : null;
}

/**
 * Trims text to <= maxChars on a complete sentence/paragraph boundary when possible,
 * never cutting a quote mid-sentence or mid-word.
 */
export function trimAtSentenceBoundary(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const minAccepted = Math.floor(maxChars * 0.45);
  const slice = text.slice(0, maxChars);
  const sentenceIdx = findLastSentenceBoundary(slice);
  if (sentenceIdx >= minAccepted) {
    return slice.slice(0, sentenceIdx + 1).trimEnd();
  }
  const spaceIdx = slice.lastIndexOf(" ");
  if (spaceIdx >= minAccepted) {
    return slice.slice(0, spaceIdx).trimEnd();
  }
  return slice.trimEnd();
}

/**
 * Splits extracted page text into overlapping chunks aligned to sentence/paragraph boundaries
 * while tracking exact offsets inside the source text.
 */
export function chunkText(
  text: string,
  sourceUrl: string,
  sourceIndex: number,
  chunkSize = 900,
  overlap = 180
): TextChunk[] {
  if (!text) return [];
  if (text.length <= chunkSize) {
    return [
      {
        sourceUrl,
        sourceIndex,
        chunkIndex: 0,
        text,
        startOffset: 0,
        endOffset: text.length,
      },
    ];
  }

  const chunks: TextChunk[] = [];
  let start = 0;
  let chunkIndex = 0;
  const safeOverlap = Math.min(overlap, Math.floor(chunkSize / 2));

  while (start < text.length) {
    let end = Math.min(text.length, start + chunkSize);

    if (end < text.length) {
      const searchWindowStart = Math.max(start + Math.floor(chunkSize * 0.5), start + 1);
      const slice = text.slice(searchWindowStart, end);
      const lastBoundary = findLastSentenceBoundary(slice);
      if (lastBoundary !== -1) {
        end = searchWindowStart + lastBoundary + 1;
      } else {
        const lastSpace = slice.lastIndexOf(" ");
        if (lastSpace !== -1) {
          end = searchWindowStart + lastSpace;
        }
      }
    }

    chunks.push({
      sourceUrl,
      sourceIndex,
      chunkIndex,
      text: text.slice(start, end),
      startOffset: start,
      endOffset: end,
    });

    if (end >= text.length) break;
    const rawNextStart = Math.max(start + 1, end - safeOverlap);
    const alignedStart = findNextSentenceStart(text, rawNextStart, end);
    if (alignedStart !== null) {
      start = alignedStart;
    } else {
      const nextSpace = text.indexOf(" ", rawNextStart);
      start = nextSpace !== -1 && nextSpace + 1 < end ? nextSpace + 1 : end;
    }
    chunkIndex += 1;
  }

  return chunks;
}

function tokenizeKeywords(input: string): string[] {
  return input
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

/**
 * Scores and retrieves the most relevant passages for a topic/query, boosting passages
 * that contain numeric evidence (percentages, currencies, capacities, years).
 */
export function retrieveTopChunks(
  chunks: TextChunk[],
  queryTerms: string,
  topK = 4
): TextChunk[] {
  const keywords = Array.from(new Set(tokenizeKeywords(queryTerms)));

  const scored = chunks.map((chunk) => {
    const lower = chunk.text.toLowerCase();
    let keywordScore = 0;
    for (const kw of keywords) {
      if (lower.includes(kw)) {
        keywordScore += 2.5;
      }
    }

    const numericMatches = chunk.text.match(
      /[$€£¥₹]?\d+(?:[.,]\d+)?\s*(?:%|percent|million|billion|trillion|gw|mw|gwh|mwh|twh|bn|mn)?/gi
    );
    const rawNumericBoost = Math.min(3.5, (numericMatches?.length ?? 0) * 0.45);
    const numericDensityBoost =
      keywords.length > 0 && keywordScore === 0 ? rawNumericBoost * 0.2 : rawNumericBoost;
    const totalScore = keywordScore + numericDensityBoost;

    return {
      ...chunk,
      score: Number(totalScore.toFixed(2)),
    };
  });

  scored.sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || a.chunkIndex - b.chunkIndex);
  return scored.slice(0, topK);
}
