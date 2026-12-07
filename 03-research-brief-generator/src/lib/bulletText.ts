import type { BriefBullet, ClaimStatus, VerifiedClaim } from "@shared/types";

export type BulletSegment =
  | { kind: "text"; text: string }
  | { kind: "figure"; text: string; status: ClaimStatus }
  | {
      kind: "exhibit";
      exhibitCode: string;
      claimId: string;
      status: ClaimStatus;
      publisher: string;
    }
  | { kind: "redacted"; text: string };

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function candidateSurfaceForms(claim: VerifiedClaim): string[] {
  const val = claim.value.trim();
  if (!val) return [];
  const forms = new Set<string>([val]);

  forms.add(
    val
      .replace(/([0-9])M\b/gi, "$1 million")
      .replace(/([0-9])B\b/gi, "$1 billion")
      .replace(/([0-9])K\b/gi, "$1 thousand")
  );
  forms.add(
    val
      .replace(/\s+million\b/gi, "M")
      .replace(/\s+billion\b/gi, "B")
      .replace(/\s+thousand\b/gi, "K")
  );

  // Also highlight secondary verified quantitative measures explicitly stated in the claim's verbatim quote
  const secondaryMatches = claim.quote.match(
    /\b\d+(?:[.,]\d+)?(?:-hour\b|\s*(?:%|percent|GW|GWh|MW|MWh|TWh|kWh|port sites|months|years)\b)/gi
  );
  if (secondaryMatches) {
    for (const m of secondaryMatches) {
      forms.add(m.trim());
    }
  }

  // Counted measures with 1-2 intervening modifiers (e.g. "14 North Sea port sites" -> "14 port sites")
  const modifiedCountRegex =
    /\b(\d+(?:[.,]\d+)?)\s+(?:[A-Za-z][A-Za-z-]*\s+){1,2}(port sites|sites|months|years)\b/gi;
  for (const m of claim.quote.matchAll(modifiedCountRegex)) {
    const num = m[1];
    const unit = m[2];
    if (/^(?:19|20)\d{2}$/.test(num)) continue;
    forms.add(m[0].trim());
    forms.add(`${num} ${unit}`);
  }

  return Array.from(forms).filter(Boolean);
}

function splitTextWithFigureMarks(
  text: string,
  citedClaims: VerifiedClaim[]
): BulletSegment[] {
  if (!text || citedClaims.length === 0) {
    return text ? [{ kind: "text", text }] : [];
  }

  const targets: Array<{ surface: string; status: ClaimStatus }> = [];
  for (const claim of citedClaims) {
    for (const surface of candidateSurfaceForms(claim)) {
      targets.push({ surface, status: claim.status });
    }
  }
  targets.sort((a, b) => b.surface.length - a.surface.length);

  const segments: BulletSegment[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    let earliestIdx = -1;
    let earliestMatchLen = 0;
    let earliestStatus: ClaimStatus = "verified";

    for (const target of targets) {
      const regex = new RegExp(`(?<![0-9.])${escapeRegExp(target.surface)}(?![0-9])`, "gi");
      regex.lastIndex = cursor;
      const match = regex.exec(text);
      if (match && (earliestIdx === -1 || match.index < earliestIdx)) {
        earliestIdx = match.index;
        earliestMatchLen = match[0].length;
        earliestStatus = target.status;
      }
    }

    if (earliestIdx === -1) {
      segments.push({ kind: "text", text: text.slice(cursor) });
      break;
    }

    if (earliestIdx > cursor) {
      segments.push({ kind: "text", text: text.slice(cursor, earliestIdx) });
    }
    segments.push({
      kind: "figure",
      text: text.slice(earliestIdx, earliestIdx + earliestMatchLen),
      status: earliestStatus,
    });
    cursor = earliestIdx + earliestMatchLen;
  }

  return segments;
}

/**
 * Parses a brief bullet string into plain prose, Blue-Pencil underlined figures,
 * clickable [Exhibit A] citation markers, and redacted-figure tags.
 */
export function parseBulletSegments(
  bullet: BriefBullet,
  claimsById: Map<string, VerifiedClaim>,
  claimsByExhibitCode: Map<string, VerifiedClaim[]>
): BulletSegment[] {
  const citedClaims = bullet.evidenceIds
    .map((id) => claimsById.get(id))
    .filter((c): c is VerifiedClaim => Boolean(c));

  const tokenRegex = /(\[Exhibit\s+([A-Z]+)\]|\[uncited figure removed\])/g;
  const out: BulletSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(bullet.text)) !== null) {
    if (match.index > lastIndex) {
      out.push(...splitTextWithFigureMarks(bullet.text.slice(lastIndex, match.index), citedClaims));
    }

    if (match[1] === "[uncited figure removed]") {
      out.push({ kind: "redacted", text: "[uncited figure removed]" });
    } else if (match[2]) {
      const exhibitCode = match[2];
      const matchingInBullet = citedClaims.filter((c) => c.exhibitCode === exhibitCode);
      const fallbackList = claimsByExhibitCode.get(exhibitCode) ?? [];
      const chosen = matchingInBullet[0] ?? fallbackList[0];
      const anyConflict = (matchingInBullet.length > 0 ? matchingInBullet : fallbackList).some(
        (c) => c.status === "conflicting"
      );

      if (chosen) {
        // Trim a single literal space right before the chip so `ms-1` spacing never doubles
        const prev = out[out.length - 1];
        if (prev && prev.kind === "text" && prev.text.endsWith(" ")) {
          const trimmed = prev.text.slice(0, -1);
          if (trimmed.length === 0) out.pop();
          else out[out.length - 1] = { kind: "text", text: trimmed };
        }
        out.push({
          kind: "exhibit",
          exhibitCode,
          claimId: chosen.id,
          status: anyConflict ? "conflicting" : "verified",
          publisher: chosen.publisher,
        });
      } else {
        out.push({ kind: "text", text: match[0] });
      }
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < bullet.text.length) {
    out.push(...splitTextWithFigureMarks(bullet.text.slice(lastIndex), citedClaims));
  }

  return out;
}
