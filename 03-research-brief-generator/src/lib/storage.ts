import { researchBriefSchema, storedBriefsSchema } from "@shared/schemas";
import type { ResearchBrief } from "@shared/types";

const STORAGE_KEY = "rba-recent-briefs-v1";
const MAX_STORED_BRIEFS = 15;

export function loadRecentBriefs(): ResearchBrief[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    const strict = storedBriefsSchema.safeParse(parsed);
    if (strict.success) {
      return strict.data.slice(0, MAX_STORED_BRIEFS);
    }
    if (!Array.isArray(parsed)) return [];
    const salvaged: ResearchBrief[] = [];
    for (const item of parsed) {
      const one = researchBriefSchema.safeParse(item);
      if (one.success) salvaged.push(one.data);
      if (salvaged.length >= MAX_STORED_BRIEFS) break;
    }
    return salvaged;
  } catch {
    return [];
  }
}

function writeBriefs(briefs: ResearchBrief[]): ResearchBrief[] {
  const list = briefs.slice(0, MAX_STORED_BRIEFS);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    return list;
  } catch {
    // Handle QuotaExceededError by trimming oldest entries
    for (let keep = list.length - 1; keep >= 1; keep--) {
      try {
        const trimmed = list.slice(0, keep);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
        return trimmed;
      } catch {
        // continue pruning
      }
    }
    return list;
  }
}

export function saveRecentBrief(brief: ResearchBrief): ResearchBrief[] {
  if (brief.isSample) {
    return loadRecentBriefs();
  }
  const existing = loadRecentBriefs().filter((b) => b.id !== brief.id);
  return writeBriefs([brief, ...existing]);
}

export function deleteRecentBrief(id: string): ResearchBrief[] {
  const remaining = loadRecentBriefs().filter((b) => b.id !== id);
  return writeBriefs(remaining);
}

export function clearRecentBriefs(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
