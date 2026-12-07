import {
  ArrowTopRightOnSquareIcon,
  InformationCircleIcon,
  ScaleIcon,
} from "@heroicons/react/16/solid";
import type { BriefBullet, ResearchBrief, VerifiedClaim } from "@shared/types";
import { StatusBadge } from "@/components/StatusBadge";
import { parseBulletSegments } from "@/lib/bulletText";
import { cn, formatShortDate, safeExternalUrl, sourceTierLabel } from "@/lib/utils";

function renderStatusForBrief(brief: ResearchBrief) {
  if (brief.status === "partial") return <StatusBadge status="partial" />;
  if (brief.status === "insufficient_evidence") return <StatusBadge status="insufficient" />;
  return <StatusBadge status="verified" labelOverride="All figures cited" />;
}

export function BriefSheet({
  brief,
  activeClaimId,
  onSelectClaim,
  headingAs = "h2",
}: {
  brief: ResearchBrief;
  activeClaimId: string | null;
  onSelectClaim: (claimId: string) => void;
  headingAs?: "h1" | "h2";
}) {
  const TitleTag = headingAs;
  const claimsById = new Map<string, VerifiedClaim>(
    brief.verifiedClaims.map((c) => [c.id, c])
  );
  const claimsByExhibit = new Map<string, VerifiedClaim[]>();
  for (const claim of brief.verifiedClaims) {
    const existing = claimsByExhibit.get(claim.exhibitCode) ?? [];
    existing.push(claim);
    claimsByExhibit.set(claim.exhibitCode, existing);
  }

  const renderBulletList = (bullets: BriefBullet[]) => {
    if (bullets.length === 0) {
      return (
        <p className="text-sm text-[var(--ink-muted)]">
          No verified claims met inclusion criteria for this section.
        </p>
      );
    }

    return (
      <ul className="space-y-2.5">
        {bullets.map((bullet) => {
          const segments = parseBulletSegments(bullet, claimsById, claimsByExhibit);
          return (
            <li key={bullet.id} className="text-[15px] leading-relaxed text-[var(--ink)]">
              <div className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="mt-2.5 h-1.5 w-1.5 rounded-full bg-[var(--ink-muted)] shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p>
                    {segments.map((seg, idx) => {
                      if (seg.kind === "text") {
                        return <span key={idx}>{seg.text}</span>;
                      }
                      if (seg.kind === "figure") {
                        return (
                          <span
                            key={idx}
                            className={
                              seg.status === "conflicting" ? "mark-conflict" : "mark-verified"
                            }
                          >
                            {seg.text}
                          </span>
                        );
                      }
                      if (seg.kind === "redacted") {
                        return (
                          <span
                            key={idx}
                            className="font-mono text-xs text-[var(--rejected)] bg-[var(--rejected-tint)] px-1.5 py-0.5 rounded"
                          >
                            {seg.text}
                          </span>
                        );
                      }
                      const isActive = activeClaimId === seg.claimId;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => onSelectClaim(seg.claimId)}
                          aria-label={`Inspect Exhibit ${seg.exhibitCode} from ${seg.publisher}`}
                          aria-pressed={isActive}
                          className={cn(
                            "ms-1 inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none align-baseline whitespace-nowrap transition-colors cursor-pointer",
                            isActive
                              ? "border-[var(--accent-btn)] bg-[var(--accent-btn)] text-[var(--accent-ink)]"
                              : seg.status === "conflicting"
                                ? "border-[var(--conflict-border)] bg-[var(--conflict-tint)] text-[var(--conflict)] hover:opacity-90"
                                : "border-[var(--border)] bg-[var(--accent-tint)] text-[var(--accent)] hover:border-[var(--accent)]"
                          )}
                        >
                          Exhibit {seg.exhibitCode}
                        </button>
                      );
                    })}
                  </p>

                  {bullet.conflictPair && (
                    <div className="mt-2.5 border-y border-[var(--conflict-border)] bg-[var(--conflict-tint)] text-xs">
                      <div className="flex items-center gap-1.5 border-b border-[var(--conflict-border)] px-3 py-1.5 font-semibold text-[var(--conflict)]">
                        <ScaleIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Conflicting sources shown side by side</span>
                      </div>
                      <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[var(--conflict-border)] bg-[var(--surface)]">
                        {bullet.conflictPair.map((side) => (
                          <button
                            key={side.evidenceId}
                            type="button"
                            onClick={() => onSelectClaim(side.evidenceId)}
                            className="flex items-baseline justify-between gap-2 px-3 py-2 text-left hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                          >
                            <span className="min-w-0 break-words leading-snug text-[var(--ink-muted)]">
                              {side.publisher}
                            </span>
                            <span className="shrink-0 font-semibold tabular-nums text-[var(--ink)]">
                              {side.value}{" "}
                              <span className="font-mono text-[11px] text-[var(--accent)]">
                                [Exhibit {side.exhibitCode}]
                              </span>
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <article className="a4-sheet mx-auto max-w-[210mm] rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)]">
      {brief.isSample && brief.sampleNotice && (
        <div className="flex items-start gap-2.5 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-5 py-3 text-xs sm:text-sm text-[var(--ink)]">
          <InformationCircleIcon
            className="h-4 w-4 shrink-0 text-[var(--accent)] mt-0.5"
            aria-hidden="true"
          />
          <p className="font-medium">{brief.sampleNotice}</p>
        </div>
      )}

      <div className="p-5 sm:p-8 print:p-0 space-y-5 print:space-y-3">
        {/* 1. Title, scope and date */}
        <header className="border-b-2 border-[var(--border-strong)] pb-4 print:pb-2.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <TitleTag className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em] leading-tight text-[var(--ink)]">
              {brief.title}
            </TitleTag>
            {renderStatusForBrief(brief)}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[var(--ink-muted)]">
            <span>
              Scope: <strong className="font-medium text-[var(--ink)]">{brief.region || "Global"}</strong>
            </span>
            <span className="tabular-nums">
              Period: <strong className="font-medium text-[var(--ink)]">{brief.period || "Latest available"}</strong>
            </span>
            <span className="tabular-nums">
              Accessed: <strong className="font-medium text-[var(--ink)]">{formatShortDate(brief.generatedAt)}</strong>
            </span>
            <span className="font-mono text-xs tabular-nums">
              {brief.metrics.verifiedClaimsCount} verified · {brief.metrics.rejectedClaimsCount} rejected · {brief.metrics.citationCoverage}% cited
            </span>
          </div>
        </header>

        {/* 2. Summary */}
        <section className="a4-section">
          <h3 className="text-base font-semibold text-[var(--ink)] mb-2">Summary</h3>
          {renderBulletList(brief.sections.summary)}
        </section>

        {/* 3. Market size and growth */}
        <section className="a4-section border-t border-[var(--border)] pt-4 print:pt-2.5">
          <h3 className="text-base font-semibold text-[var(--ink)] mb-2">
            Market size and growth
          </h3>
          {renderBulletList(brief.sections.marketSizeAndGrowth)}
        </section>

        {/* 4. Key players */}
        <section className="a4-section border-t border-[var(--border)] pt-4 print:pt-2.5">
          <h3 className="text-base font-semibold text-[var(--ink)] mb-2">Key players</h3>
          {renderBulletList(brief.sections.keyPlayers)}
        </section>

        {/* 5 & 6. Trends & Risks */}
        <div className="space-y-5 print:space-y-0 a4-two-col-print border-t border-[var(--border)] pt-4 print:pt-2.5">
          <section className="a4-section">
            <h3 className="text-base font-semibold text-[var(--ink)] mb-2">Trends</h3>
            {renderBulletList(brief.sections.trends)}
          </section>

          <section className="a4-section border-t border-[var(--border)] pt-4 print:border-t-0 print:pt-0">
            <h3 className="text-base font-semibold text-[var(--ink)] mb-2">Risks</h3>
            {renderBulletList(brief.sections.risks)}
          </section>
        </div>

        {/* 7. Gaps and conflicting data */}
        <section className="a4-section border-t border-[var(--border)] pt-4 print:pt-2.5">
          <h3 className="text-base font-semibold text-[var(--ink)] mb-2">
            Gaps and conflicting data
          </h3>
          {renderBulletList(brief.sections.gapsAndConflicts)}
        </section>

        {/* 8. Numbered sources */}
        <section className="a4-section border-t border-[var(--border)] pt-4 print:pt-2.5">
          <h3 className="text-base font-semibold text-[var(--ink)] mb-2.5">
            Numbered sources
          </h3>
          {brief.sources.length === 0 ? (
            <p className="text-sm text-[var(--ink-muted)]">
              No sources passed quote and semantic verification.
            </p>
          ) : (
            <ol className="space-y-2 text-xs sm:text-sm">
              {brief.sources.map((src) => {
                const safeUrl = safeExternalUrl(src.url);
                const firstClaimId = src.claimIds[0];
                return (
                  <li
                    key={src.exhibitCode}
                    className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-[var(--border)]/60 pb-2 last:border-b-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-mono text-xs font-semibold tabular-nums mr-1.5">
                        {src.sourceNumber}. Exhibit {src.exhibitCode}
                      </span>
                      <span className="font-semibold text-[var(--ink)]">{src.publisher}</span>
                      <span className="text-[var(--ink-muted)]">
                        {" "}
                        — “{src.title}” ({sourceTierLabel(src.tier)}, accessed {src.dateAccessed})
                      </span>
                      {safeUrl && (
                        <div className="mt-0.5 font-mono text-[11px] text-[var(--ink-muted)]">
                          {safeUrl.isExampleInvalid ? (
                            <>
                              <span className="[overflow-wrap:anywhere]">{safeUrl.href}</span>{" "}
                              <span className="whitespace-nowrap">(fictional sample URL)</span>
                            </>
                          ) : (
                            <a
                              href={safeUrl.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline [overflow-wrap:anywhere]"
                            >
                              <span>{safeUrl.href}</span>
                              <ArrowTopRightOnSquareIcon
                                className="h-3 w-3 shrink-0 no-print"
                                aria-hidden="true"
                              />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                    {firstClaimId && (
                      <button
                        type="button"
                        onClick={() => onSelectClaim(firstClaimId)}
                        className="no-print shrink-0 font-mono text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        Inspect Exhibit {src.exhibitCode}
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <footer className="border-t border-[var(--border)] pt-3 font-mono text-[11px] text-[var(--ink-muted)] flex flex-wrap justify-between gap-x-6 gap-y-1.5 tabular-nums">
          <span>
            Model: {brief.model} · Temp: {brief.temperature} · Tavily web grounded
          </span>
          <span>
            Verified: {brief.metrics.verifiedClaimsCount} · Rejected: {brief.metrics.rejectedClaimsCount} · Citation coverage: {brief.metrics.citationCoverage}%
          </span>
        </footer>
      </div>
    </article>
  );
}
