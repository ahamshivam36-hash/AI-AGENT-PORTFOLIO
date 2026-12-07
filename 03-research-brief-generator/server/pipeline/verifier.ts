import type {
  BriefBullet,
  BriefSections,
  CandidateClaim,
  RejectionStage,
  RejectedClaim,
  VerifiedClaim,
} from "../../shared/types.js";
import { detectPromptInjection } from "../security/untrusted.js";

export type NumericMagnitude = "none" | "thousand" | "million" | "billion" | "trillion";

export interface NumericToken {
  raw: string;
  normalizedNumber: string;
  numericValue: number;
  magnitude: NumericMagnitude;
  isPercent: boolean;
  currency: string | null;
  index: number;
  endIndex: number;
}

export interface NormalizedTextWithMap {
  normalized: string;
  indexMap: number[];
}

const CURRENCY_MAP: Record<string, string> = {
  $: "USD",
  USD: "USD",
  "€": "EUR",
  EUR: "EUR",
  "£": "GBP",
  GBP: "GBP",
  "₹": "INR",
  INR: "INR",
  "¥": "JPY",
  JPY: "JPY",
  CNY: "CNY",
};

const MAGNITUDE_MAP: Record<string, NumericMagnitude> = {
  k: "thousand",
  thousand: "thousand",
  m: "million",
  mn: "million",
  million: "million",
  b: "billion",
  bn: "billion",
  billion: "billion",
  t: "trillion",
  tn: "trillion",
  trillion: "trillion",
};

const STOP_SUBJECT_WORDS = new Set([
  "global",
  "market",
  "total",
  "annual",
  "growth",
  "rate",
  "size",
  "revenue",
  "capacity",
  "reported",
  "estimated",
  "reached",
  "projected",
  "for",
  "the",
  "and",
  "in",
  "of",
  "to",
  "by",
  "across",
]);

function normalizeChar(ch: string): string | null {
  if (/[\u200B-\u200D\uFEFF\u00AD]/.test(ch)) return null;
  if ("‘’‚‛".includes(ch)) return "'";
  if ("“”„‟".includes(ch)) return '"';
  if ("‐‑‒–—―−".includes(ch)) return "-";
  if (/[\s\u00A0\u2009\u202F]/.test(ch)) return " ";
  return ch;
}

/**
 * Normalizes typography (smart quotes, dashes, collapsed spaces) while keeping
 * an exact character-index map back to the original page string.
 */
export function normalizeForQuoteMatch(text: string): NormalizedTextWithMap {
  const chars: string[] = [];
  const indexMap: number[] = [];
  let prevWasSpace = true;

  for (let i = 0; i < text.length; i++) {
    const mapped = normalizeChar(text[i]);
    if (mapped === null) continue;
    if (mapped === " ") {
      if (prevWasSpace) continue;
      chars.push(" ");
      indexMap.push(i);
      prevWasSpace = true;
    } else {
      chars.push(mapped);
      indexMap.push(i);
      prevWasSpace = false;
    }
  }

  if (chars.length > 0 && chars[chars.length - 1] === " ") {
    chars.pop();
    indexMap.pop();
  }

  return { normalized: chars.join(""), indexMap };
}

/**
 * Verifies in code that a quote appears verbatim (up to whitespace/punctuation normalization
 * and optional leading sentence capitalization) inside the fetched page text.
 */
export function verifyQuoteInPage(
  quote: string,
  pageText: string
): { matched: boolean; matchStart: number; matchEnd: number; reason?: string } {
  const { normalized: normQuote } = normalizeForQuoteMatch(quote);
  if (normQuote.length < 15) {
    return {
      matched: false,
      matchStart: -1,
      matchEnd: -1,
      reason: "Quote is too short (< 15 chars) to verify reliably against source text.",
    };
  }

  const { normalized: normPage, indexMap } = normalizeForQuoteMatch(pageText);
  let idx = normPage.indexOf(normQuote);

  // Permit only sentence-initial case fold if exact case wasn't found
  if (idx === -1 && normQuote.length > 1) {
    const loweredStart = normQuote[0].toLowerCase() + normQuote.slice(1);
    const upperStart = normQuote[0].toUpperCase() + normQuote.slice(1);
    idx = normPage.indexOf(loweredStart);
    if (idx === -1) idx = normPage.indexOf(upperStart);
  }

  if (idx === -1) {
    return {
      matched: false,
      matchStart: -1,
      matchEnd: -1,
      reason: "Supporting quote was not found verbatim in the fetched source text.",
    };
  }

  const matchStart = indexMap[idx] ?? 0;
  const lastNormIdx = idx + normQuote.length - 1;
  const matchEnd = (indexMap[lastNormIdx] ?? matchStart) + 1;

  return { matched: true, matchStart, matchEnd };
}

function normalizeCurrency(raw?: string): string | null {
  if (!raw) return null;
  const upper = raw.toUpperCase();
  return CURRENCY_MAP[raw] ?? CURRENCY_MAP[upper] ?? null;
}

function detectCurrencyInString(text: string): string | null {
  const match = /(?:[$€£¥₹]|\b(?:USD|EUR|GBP|INR|JPY|CNY|dollars?|euros?|pounds?)\b)/i.exec(text);
  if (!match) return null;
  const word = match[0].toLowerCase();
  if (word.startsWith("dollar")) return "USD";
  if (word.startsWith("euro")) return "EUR";
  if (word.startsWith("pound")) return "GBP";
  return normalizeCurrency(match[0]);
}

const SPECIFIC_MEASURE_UNITS = [
  "gwh",
  "mwh",
  "twh",
  "kwh",
  "gw",
  "mw",
  "tw",
  "kw",
  "tonnes",
  "tons",
  "kg",
  "km",
  "tb",
  "gb",
] as const;

function extractMeasureUnits(text: string): string[] {
  const lower = text.toLowerCase();
  return SPECIFIC_MEASURE_UNITS.filter((unit) => new RegExp(`\\b${unit}\\b`, "i").test(lower));
}

function detectMagnitudeInString(text: string): NumericMagnitude {
  const match = /\b(thousand|million|billion|trillion|mn|bn|tn)\b/i.exec(text);
  if (!match) return "none";
  return MAGNITUDE_MAP[match[1].toLowerCase()] ?? "none";
}

/**
 * Extracts normalized numeric tokens including currency, decimal precision,
 * percent flag, and magnitude scale (thousand/million/billion/trillion).
 */
export function extractNumericTokens(input: string): NumericToken[] {
  const tokens: NumericToken[] = [];
  const regex =
    /(?:(?<preCurr>[$€£¥₹]|\b(?:USD|EUR|GBP|INR|JPY|CNY)\b)\s*)?(?<num>(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(?:(?<attachedMag>[kmbt]|mn|bn|tn)(?![a-z])|\s+(?<wordMag>thousand|million|billion|trillion|mn|bn|tn)(?![a-z])|\s*(?<pct>%|percent\b|percentage\b))?(?:\s*(?<postCurr>USD|EUR|GBP|INR|JPY|CNY)\b)?/gi;

  let match: RegExpExecArray | null;
  while ((match = regex.exec(input)) !== null) {
    const groups = match.groups ?? {};
    const numRaw = groups.num;
    if (!numRaw) continue;

    // Avoid matching partial digits inside larger alphanumeric identifiers
    const startIdx = match.index;
    const endIdx = startIdx + match[0].length;
    const prevChar = startIdx > 0 ? input[startIdx - 1] : "";
    const nextChar = endIdx < input.length ? input[endIdx] : "";
    if (/[0-9.]/.test(prevChar) && !groups.preCurr) continue;
    if (/[0-9]/.test(nextChar)) continue;

    const normalizedNumber = numRaw.replace(/,/g, "");
    const numericValue = Number(normalizedNumber);
    if (!Number.isFinite(numericValue)) continue;

    const magKey = (groups.attachedMag ?? groups.wordMag ?? "").toLowerCase();
    const magnitude: NumericMagnitude = MAGNITUDE_MAP[magKey] ?? "none";
    const isPercent = Boolean(groups.pct);
    const currency = normalizeCurrency(groups.preCurr ?? groups.postCurr);

    tokens.push({
      raw: match[0].trim(),
      normalizedNumber,
      numericValue,
      magnitude,
      isPercent,
      currency,
      index: startIdx,
      endIndex: endIdx,
    });
  }

  return tokens;
}

/**
 * Confirms in code that every numeric figure in a candidate claim (plus its unit/currency/scale)
 * appears cleanly inside the matched verbatim quote without magnitude, currency, or decimal drift.
 */
export function verifyFigureInQuote(
  value: string,
  unit: string,
  quote: string
): { matched: boolean; reason?: string } {
  const { normalized: normValue } = normalizeForQuoteMatch(value);
  const { normalized: normQuote } = normalizeForQuoteMatch(quote);

  const valueTokens = extractNumericTokens(normValue);
  if (valueTokens.length === 0) {
    if (!normValue) {
      return { matched: false, reason: "Claim value is empty." };
    }
    const foundLiteral = normQuote.toLowerCase().includes(normValue.toLowerCase());
    return foundLiteral
      ? { matched: true }
      : { matched: false, reason: `Qualitative value "${value}" not found inside quote.` };
  }

  const quoteTokens = extractNumericTokens(normQuote);
  const unitCurrency = detectCurrencyInString(unit);
  const unitMagnitude = detectMagnitudeInString(unit);
  const unitIsPercent = /%|percent/i.test(unit);
  const quoteHasPercentWord = /%|percent/i.test(normQuote);

  const expectedMeasureUnits = Array.from(
    new Set([...extractMeasureUnits(normValue), ...extractMeasureUnits(unit)])
  );
  const quoteMeasureUnits = new Set(extractMeasureUnits(normQuote));
  for (const measureUnit of expectedMeasureUnits) {
    if (!quoteMeasureUnits.has(measureUnit)) {
      return {
        matched: false,
        reason: `Expected unit "${measureUnit}" not found inside quote.`,
      };
    }
  }

  for (const vToken of valueTokens) {
    const expectedCurrency = vToken.currency ?? unitCurrency;
    const expectedMagnitude =
      vToken.magnitude !== "none" ? vToken.magnitude : unitMagnitude;
    const expectedPercent = vToken.isPercent || unitIsPercent;

    const matchingQuoteToken = quoteTokens.find((qToken) => {
      // Exact numeric string after comma removal prevents 18.4 matching 18.5 or 41 matching 410
      if (qToken.normalizedNumber !== vToken.normalizedNumber) {
        return false;
      }

      if (expectedCurrency && qToken.currency && qToken.currency !== expectedCurrency) {
        return false;
      }
      if (expectedCurrency && !qToken.currency) {
        const quoteCurrency = detectCurrencyInString(normQuote);
        if (quoteCurrency && quoteCurrency !== expectedCurrency) return false;
        if (!quoteCurrency) return false;
      }

      if (expectedMagnitude !== "none") {
        if (qToken.magnitude !== expectedMagnitude) return false;
      } else if (qToken.magnitude !== "none") {
        // Quote states e.g. "410 million" while value claimed bare "410" without million
        return false;
      }

      if (expectedPercent && !(qToken.isPercent || quoteHasPercentWord)) {
        return false;
      }

      return true;
    });

    if (!matchingQuoteToken) {
      return {
        matched: false,
        reason: `Figure "${vToken.raw}" (unit: "${unit || "none"}") failed exact number/scale/currency check inside quote.`,
      };
    }
  }

  return { matched: true };
}

/**
 * Step 6 deterministic check: rejects prompt injections, non-verbatim quotes,
 * and figure/unit/currency mismatches before any second LLM semantic pass runs.
 */
export function verifyCandidateClaim(
  claim: CandidateClaim,
  pageText: string
):
  | { ok: true; matchStart: number; matchEnd: number }
  | { ok: false; stage: RejectionStage; reason: string } {
  const injectionInClaim = detectPromptInjection(claim.claim);
  const injectionInQuote = detectPromptInjection(claim.quote);
  const detected = injectionInClaim ?? injectionInQuote;
  if (detected) {
    return {
      ok: false,
      stage: "injection_filter",
      reason: `Rejected potential prompt injection (${detected}) inside candidate claim or quote.`,
    };
  }

  const quoteMatch = verifyQuoteInPage(claim.quote, pageText);
  if (!quoteMatch.matched) {
    return {
      ok: false,
      stage: "code_quote_match",
      reason: quoteMatch.reason ?? "Quote not found verbatim in source text.",
    };
  }

  const figureMatch = verifyFigureInQuote(claim.value, claim.unit, claim.quote);
  if (!figureMatch.matched) {
    return {
      ok: false,
      stage: "code_figure_match",
      reason: figureMatch.reason ?? "Claim figure did not match the quote.",
    };
  }

  return {
    ok: true,
    matchStart: quoteMatch.matchStart,
    matchEnd: quoteMatch.matchEnd,
  };
}

function subjectTokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter((w) => w.length >= 3 && !STOP_SUBJECT_WORDS.has(w))
  );
}

function jaccardOverlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const item of a) {
    if (b.has(item)) shared++;
  }
  return shared / (a.size + b.size - shared);
}

function normalizeScaleNumeric(token: NumericToken): number {
  const multipliers: Record<NumericMagnitude, number> = {
    none: 1,
    thousand: 1e3,
    million: 1e6,
    billion: 1e9,
    trillion: 1e12,
  };
  return token.numericValue * multipliers[token.magnitude];
}

/**
 * Marks pairs of verified claims from distinct sources that report incompatible figures
 * (>2% difference) for the same unit, period, geography, and subject so both appear side by side.
 */
export function detectConflictingClaims(claims: VerifiedClaim[]): VerifiedClaim[] {
  const cloned = claims.map((c) => ({ ...c, conflictWithIds: [...c.conflictWithIds] }));

  for (let i = 0; i < cloned.length; i++) {
    for (let j = i + 1; j < cloned.length; j++) {
      const a = cloned[i];
      const b = cloned[j];
      if (a.url === b.url && a.publisher === b.publisher) continue;

      const unitA = a.unit.trim().toLowerCase();
      const unitB = b.unit.trim().toLowerCase();
      if (!unitA || !unitB || unitA !== unitB) continue;

      const periodA = a.period.trim().toLowerCase();
      const periodB = b.period.trim().toLowerCase();
      if (periodA && periodB && periodA !== periodB && !periodA.includes(periodB) && !periodB.includes(periodA)) {
        continue;
      }

      const geoA = a.geography.trim().toLowerCase();
      const geoB = b.geography.trim().toLowerCase();
      if (geoA && geoB && geoA !== geoB && !geoA.includes(geoB) && !geoB.includes(geoA)) {
        continue;
      }

      const overlap = jaccardOverlap(subjectTokens(a.claim), subjectTokens(b.claim));
      if (overlap < 0.25) continue;

      const tokA = extractNumericTokens(a.value)[0];
      const tokB = extractNumericTokens(b.value)[0];
      if (!tokA || !tokB) continue;

      const valA = normalizeScaleNumeric(tokA);
      const valB = normalizeScaleNumeric(tokB);
      const denom = Math.max(Math.abs(valA), Math.abs(valB), 1e-9);
      const relDiff = Math.abs(valA - valB) / denom;

      if (relDiff > 0.02) {
        a.status = "conflicting";
        b.status = "conflicting";
        if (!a.conflictWithIds.includes(b.id)) a.conflictWithIds.push(b.id);
        if (!b.conflictWithIds.includes(a.id)) b.conflictWithIds.push(a.id);
      }
    }
  }

  return cloned;
}

function buildAllowedTokenSet(claims: VerifiedClaim[]): NumericToken[] {
  const tokens: NumericToken[] = [];
  for (const claim of claims) {
    tokens.push(...extractNumericTokens(claim.quote));
    tokens.push(...extractNumericTokens(claim.value));
    tokens.push(...extractNumericTokens(claim.period));
  }
  return tokens;
}

function tokenIsBackedByExhibits(token: NumericToken, allowed: NumericToken[]): boolean {
  return allowed.some((ref) => {
    if (ref.normalizedNumber !== token.normalizedNumber) return false;
    if (token.magnitude !== "none" && ref.magnitude !== "none" && token.magnitude !== ref.magnitude) {
      return false;
    }
    if (token.currency && ref.currency && token.currency !== ref.currency) {
      return false;
    }
    return true;
  });
}

function stripBulletUncitedNumbers(
  bullet: BriefBullet,
  verifiedById: Map<string, VerifiedClaim>,
  counterOffset: number
): {
  cleanedBullet: BriefBullet;
  stripped: RejectedClaim[];
  totalNumericTokens: number;
  citedNumericTokens: number;
} {
  const validIds = bullet.evidenceIds.filter((id) => verifiedById.has(id));
  const citedClaims = validIds
    .map((id) => verifiedById.get(id))
    .filter((c): c is VerifiedClaim => Boolean(c));

  // Mask [Exhibit ...] citation brackets with spaces of equal length so indices align 1:1
  const maskedText = bullet.text.replace(/\[Exhibit\s+[A-Z]+\]/g, (m) => " ".repeat(m.length));
  const tokens = extractNumericTokens(maskedText);

  if (tokens.length === 0) {
    return {
      cleanedBullet: { ...bullet, evidenceIds: validIds },
      stripped: [],
      totalNumericTokens: 0,
      citedNumericTokens: 0,
    };
  }

  const allowedTokens = validIds.length > 0 ? buildAllowedTokenSet(citedClaims) : [];
  const toRedact: NumericToken[] = [];
  const stripped: RejectedClaim[] = [];
  let citedCount = 0;

  for (const token of tokens) {
    const backed = validIds.length > 0 && tokenIsBackedByExhibits(token, allowedTokens);
    if (backed) {
      citedCount += 1;
      continue;
    }

    toRedact.push(token);
    const fallbackClaim = citedClaims[0];
    stripped.push({
      id: `RJ-SCAN-${counterOffset + stripped.length + 1}`,
      claim: bullet.text,
      value: token.raw,
      unit: "",
      period: "",
      geography: "",
      quote: "",
      url: fallbackClaim?.url ?? "",
      title: fallbackClaim?.title ?? "Draft brief text",
      publisher: fallbackClaim?.publisher ?? "Brief composer",
      dateAccessed: new Date().toISOString().slice(0, 10),
      stage: "final_scan",
      reason:
        validIds.length === 0
          ? `Uncited number "${token.raw}" lacked any valid verified citation ID and was removed.`
          : `Number "${token.raw}" was absent from the cited exhibit quote(s) and was removed.`,
    });
  }

  // Splice strictly from right to left so offsets stay exact and never corrupt adjacent numbers
  let updatedText = bullet.text;
  for (let i = toRedact.length - 1; i >= 0; i--) {
    const tok = toRedact[i];
    updatedText =
      updatedText.slice(0, tok.index) +
      "[uncited figure removed]" +
      updatedText.slice(tok.endIndex);
  }

  return {
    cleanedBullet: {
      ...bullet,
      text: updatedText.replace(/\s{2,}/g, " ").trim(),
      evidenceIds: validIds,
    },
    stripped,
    totalNumericTokens: tokens.length - stripped.length,
    citedNumericTokens: citedCount,
  };
}

/**
 * Step 9 safety scanner: checks every bullet across all sections, drops hallucinated
 * evidence IDs, and removes any numeric token not backed by a cited verified exhibit.
 */
export function scanAndStripUncitedNumbers(
  sections: BriefSections,
  verifiedById: Map<string, VerifiedClaim>
): {
  sections: BriefSections;
  stripped: RejectedClaim[];
  totalNumericClauses: number;
  citedNumericClauses: number;
} {
  const sectionKeys = [
    "summary",
    "marketSizeAndGrowth",
    "keyPlayers",
    "trends",
    "risks",
    "gapsAndConflicts",
  ] as const;

  const nextSections: BriefSections = {
    summary: [],
    marketSizeAndGrowth: [],
    keyPlayers: [],
    trends: [],
    risks: [],
    gapsAndConflicts: [],
  };

  const allStripped: RejectedClaim[] = [];
  let totalNumericClauses = 0;
  let citedNumericClauses = 0;

  for (const key of sectionKeys) {
    for (const bullet of sections[key]) {
      const result = stripBulletUncitedNumbers(bullet, verifiedById, allStripped.length);
      allStripped.push(...result.stripped);
      totalNumericClauses += result.totalNumericTokens;
      citedNumericClauses += result.citedNumericTokens;
      nextSections[key].push(result.cleanedBullet);
    }
  }

  return {
    sections: nextSections,
    stripped: allStripped,
    totalNumericClauses,
    citedNumericClauses,
  };
}
