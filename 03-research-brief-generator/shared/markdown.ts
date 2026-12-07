import type { BriefBullet, ResearchBrief } from "./types.js";

function renderSection(heading: string, bullets: BriefBullet[]): string {
  const lines = [`## ${heading}`, ""];
  if (bullets.length === 0) {
    lines.push("- No verified claims met inclusion criteria for this section.");
  } else {
    for (const bullet of bullets) {
      lines.push(`- ${bullet.text}`);
    }
  }
  lines.push("");
  return lines.join("\n");
}

export function briefToMarkdown(brief: ResearchBrief): string {
  const lines: string[] = [];

  if (brief.isSample && brief.sampleNotice) {
    lines.push(`> **${brief.sampleNotice}**`, "");
  }

  lines.push(`# ${brief.title}`, "");
  const scopeParts = [
    `**Region:** ${brief.region || "Global / unspecified"}`,
    `**Period:** ${brief.period || "Latest available"}`,
    `**Date accessed:** ${brief.generatedAt.slice(0, 10)}`,
    `**Status:** ${brief.status}`,
  ];
  lines.push(scopeParts.join(" · "), "");

  if (brief.statusReason) {
    lines.push(`> ${brief.statusReason}`, "");
  }

  lines.push(
    renderSection("Summary", brief.sections.summary),
    renderSection("Market size and growth", brief.sections.marketSizeAndGrowth),
    renderSection("Key players", brief.sections.keyPlayers),
    renderSection("Trends", brief.sections.trends),
    renderSection("Risks", brief.sections.risks),
    renderSection("Gaps and conflicting data", brief.sections.gapsAndConflicts)
  );

  lines.push("## Numbered sources", "");
  if (brief.sources.length === 0) {
    lines.push("No verified sources retained.", "");
  } else {
    for (const source of brief.sources) {
      lines.push(
        `${source.sourceNumber}. **Exhibit ${source.exhibitCode}** — ${source.publisher}, "${source.title}", ${source.url} (Accessed ${source.dateAccessed})`
      );
    }
    lines.push("");
  }

  lines.push(
    "---",
    `Model: ${brief.model} (temperature=${brief.temperature}) · Verified claims: ${brief.metrics.verifiedClaimsCount} · Rejected claims: ${brief.metrics.rejectedClaimsCount} · Citation coverage: ${brief.metrics.citationCoverage}%`
  );

  return lines.join("\n");
}
