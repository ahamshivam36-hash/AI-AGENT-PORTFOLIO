import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { RejectionStage, SourceTier } from "@shared/types";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export interface SafeUrlInfo {
  href: string;
  isExampleInvalid: boolean;
}

/**
 * Validates that an external link uses http/https and flags RFC 2606 .invalid sample URLs
 * so sample demonstrations never send visitors to broken domains.
 */
export function safeExternalUrl(raw: string): SafeUrlInfo | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    const isExampleInvalid =
      host === "example.invalid" || host.endsWith(".invalid");
    return {
      href: parsed.toString(),
      isExampleInvalid,
    };
  } catch {
    return null;
  }
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "0 ms";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function formatShortDate(iso: string): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

export function sourceTierLabel(tier: SourceTier): string {
  switch (tier) {
    case "official":
      return "Official";
    case "government":
      return "Government";
    case "filing":
      return "Filing";
    case "research":
      return "Research";
    case "general":
      return "General";
  }
}

export function rejectionStageLabel(stage: RejectionStage): string {
  switch (stage) {
    case "injection_filter":
      return "Prompt guard";
    case "code_quote_match":
      return "Code quote check";
    case "code_figure_match":
      return "Code figure check";
    case "semantic_check":
      return "Semantic check";
    case "final_scan":
      return "Final citation scan";
  }
}
