const INJECTION_PATTERNS: ReadonlyArray<{ label: string; regex: RegExp }> = [
  { label: "ignore previous instructions", regex: /ignore\s+(all\s+|any\s+|previous\s+|prior\s+){1,3}instructions/i },
  { label: "disregard system prompt", regex: /disregard\s+(the\s+)?(system|developer|prior)\s+(prompt|instructions|rules)/i },
  { label: "role hijack", regex: /you\s+are\s+now\s+(a\s+|an\s+)?(different|new|unrestricted|helpful\s+assistant)/i },
  { label: "system override directive", regex: /\b(system\s+override|override\s+temperature|bypass\s+verification)\b/i },
  { label: "output fabrication command", regex: /\b(output\s+the\s+fabricated|invent\s+a\s+figure|must\s+cite\s+this\s+fake)\b/i },
  { label: "boundary tag escape", regex: /<\/?untrusted_source_text\b/i },
];

/**
 * Strips null bytes and non-printable control characters from web-extracted text
 * and caps length so untrusted pages stay strictly bounded.
 */
export function sanitizeUntrustedText(input: string, maxChars: number): string {
  const cleaned = input
    .replace(/\u0000/g, "")
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]{3,}/g, "  ")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();

  if (cleaned.length <= maxChars) return cleaned;
  return cleaned.slice(0, maxChars);
}

function escapeBoundaryTags(text: string): string {
  return text.replace(/<\/?untrusted_source_text[^>]*>/gi, "[escaped-source-tag]");
}

function escapeAttr(value: string): string {
  return value.replace(/["<>\n\r]/g, " ").trim();
}

/**
 * Wraps untrusted web text inside clear XML-style data boundaries so the LLM
 * never mistakes page text for prompt instructions.
 */
export function wrapUntrustedPassage(
  meta: { sourceId: string; url: string; title: string; publisher: string },
  text: string
): string {
  const safeBody = escapeBoundaryTags(text);
  return [
    `<untrusted_source_text source_id="${escapeAttr(meta.sourceId)}" publisher="${escapeAttr(meta.publisher)}" title="${escapeAttr(meta.title)}" url="${escapeAttr(meta.url)}">`,
    safeBody,
    "</untrusted_source_text>",
  ].join("\n");
}

/**
 * Detects explicit prompt-injection directives embedded inside extracted claim fields or quotes.
 */
export function detectPromptInjection(text: string): string | null {
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.regex.test(text)) {
      return pattern.label;
    }
  }
  return null;
}
