export interface QuoteSlice {
  text: string;
  highlighted: boolean;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSearchCandidates(value: string): string[] {
  const trimmed = value.trim();
  if (!trimmed) return [];

  const candidates = new Set<string>([trimmed]);

  // Expand compact abbreviations (€410M <-> €410 million, $18.4B <-> $18.4 billion)
  const magExpanded = trimmed
    .replace(/([0-9])M\b/gi, "$1 million")
    .replace(/([0-9])B\b/gi, "$1 billion")
    .replace(/([0-9])K\b/gi, "$1 thousand")
    .replace(/([0-9])bn\b/gi, "$1 billion")
    .replace(/([0-9])mn\b/gi, "$1 million");
  candidates.add(magExpanded);

  const magCompacted = trimmed
    .replace(/\s+million\b/gi, "M")
    .replace(/\s+billion\b/gi, "B")
    .replace(/\s+thousand\b/gi, "K");
  candidates.add(magCompacted);

  // Also add numeric-core fallback (e.g. "410 million" or "18.4%")
  const coreMatch = /(\d[\d,.]*(?:\s*(?:million|billion|thousand|%|GW|GWh|MW|MWh|months))?)/i.exec(
    trimmed
  );
  if (coreMatch?.[1]) {
    candidates.add(coreMatch[1].trim());
  }

  return Array.from(candidates).sort((a, b) => b.length - a.length);
}

/**
 * Splits a verbatim source quote into plain-text segments highlighting the matched figure.
 */
export function splitQuoteAroundValue(quote: string, value: string): QuoteSlice[] {
  if (!quote) return [];
  const candidates = buildSearchCandidates(value);

  for (const candidate of candidates) {
    if (!candidate) continue;
    const regex = new RegExp(`(?<![0-9.])${escapeRegExp(candidate)}(?![0-9])`, "i");
    const match = regex.exec(quote);
    if (!match || match.index === undefined) continue;

    const start = match.index;
    const end = start + match[0].length;
    const slices: QuoteSlice[] = [];
    if (start > 0) slices.push({ text: quote.slice(0, start), highlighted: false });
    slices.push({ text: quote.slice(start, end), highlighted: true });
    if (end < quote.length) slices.push({ text: quote.slice(end), highlighted: false });
    return slices;
  }

  return [{ text: quote, highlighted: false }];
}
