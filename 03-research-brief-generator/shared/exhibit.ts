/**
 * Converts a zero-based source index to an exhibit code (`0 -> "A"`, `26 -> "AA"`).
 */
export function indexToExhibitCode(index: number): string {
  if (!Number.isInteger(index) || index < 0) {
    throw new RangeError(`Exhibit index must be a non-negative integer, got ${index}`);
  }
  let n = index;
  let code = "";
  while (n >= 0) {
    code = String.fromCharCode(65 + (n % 26)) + code;
    n = Math.floor(n / 26) - 1;
  }
  return code;
}

/**
 * Formats a zero-based source index as `"Exhibit A"`, `"Exhibit B"`, etc.
 */
export function formatExhibitLabel(index: number): string {
  return `Exhibit ${indexToExhibitCode(index)}`;
}
