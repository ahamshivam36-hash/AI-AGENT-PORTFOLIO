const CURRENCY_INT_FORMAT = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const CURRENCY_DEC_FORMAT = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Format a numeric INR value using Indian digit grouping (e.g. ₹1,20,000). */
export function formatINR(amount: number): string {
  if (!Number.isFinite(amount)) {
    return "₹0";
  }
  const rounded = Math.round(amount * 100) / 100;
  if (Number.isInteger(rounded)) {
    return CURRENCY_INT_FORMAT.format(rounded);
  }
  return CURRENCY_DEC_FORMAT.format(rounded);
}

/** Parse numeric cells or INR-formatted strings ("₹1,20,000", "INR 50000") into non-negative finite numbers. */
export function parseINR(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw >= 0 ? Math.round(raw * 100) / 100 : null;
  }
  if (typeof raw !== "string") {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const cleaned = trimmed
    .replace(/^(INR|Rs\.?|₹)\s*/i, "")
    .replace(/\s*(INR|Rs\.?|₹)$/i, "")
    .replace(/,/g, "")
    .trim();

  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) / 100 : null;
}

/** Verify YYYY-MM-DD represents a real Gregorian calendar date (rejects e.g. 2026-02-30). */
export function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [yStr, mStr, dStr] = value.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/** Return today's local calendar date in YYYY-MM-DD format. */
export function todayISODate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Normalize untrusted spreadsheet text as inert single-line data.
 * Strips control characters, collapses line breaks, and caps length so cell text
 * cannot smuggle multi-line instructions or bloat prompt budgets.
 */
export function sanitizeCellText(value: unknown, maxLength = 140): string {
  if (value === null || value === undefined) {
    return "";
  }
  const raw = String(value);
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= maxLength) {
    return cleaned;
  }
  return `${cleaned.slice(0, maxLength - 1)}…`;
}

/** Conservative upper-bound token estimator (~3.2 chars/token) to enforce <6000 token budgets. */
export function estimateTokens(payload: unknown): number {
  const serialized = typeof payload === "string" ? payload : JSON.stringify(payload);
  return Math.ceil(serialized.length / 3.2);
}

/** Extract normalized integer/decimal numeric values from INR-formatted text substrings. */
export function normalizeNumericString(raw: string): number | null {
  const cleaned = raw.replace(/,/g, "").trim();
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : null;
}
