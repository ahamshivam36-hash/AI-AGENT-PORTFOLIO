import {
  ArrowTopRightOnSquareIcon,
  CheckCircleIcon,
  ScaleIcon,
} from "@heroicons/react/16/solid";
import type { VerifiedClaim } from "@shared/types";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { splitQuoteAroundValue } from "@/lib/quoteHighlight";
import { cn, safeExternalUrl, sourceTierLabel } from "@/lib/utils";

export function ExhibitInspectorContent({
  claim,
  allClaims,
  onSelectClaim,
}: {
  claim: VerifiedClaim;
  allClaims: VerifiedClaim[];
  onSelectClaim?: (claimId: string) => void;
}) {
  const sameExhibitClaims = allClaims.filter((c) => c.exhibitCode === claim.exhibitCode);
  const conflictPeers = claim.conflictWithIds
    .map((id) => allClaims.find((c) => c.id === id))
    .filter((c): c is VerifiedClaim => Boolean(c));

  const quoteSlices = splitQuoteAroundValue(claim.quote, claim.value);
  const safeUrl = safeExternalUrl(claim.url);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-semibold text-[var(--ink)]">
            Exhibit {claim.exhibitCode}
          </span>
          <span className="font-mono text-xs text-[var(--ink-muted)] tabular-nums">
            Source {claim.sourceNumber}
          </span>
        </div>
        <StatusBadge status={claim.status} />
      </div>

      {sameExhibitClaims.length > 1 && onSelectClaim && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Claims from this exhibit">
          <span className="text-xs text-[var(--ink-muted)] mr-1">Cited claims:</span>
          {sameExhibitClaims.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectClaim(item.id)}
              aria-pressed={item.id === claim.id}
              className={cn(
                "rounded border px-2 py-0.5 font-mono text-xs tabular-nums transition-colors cursor-pointer",
                item.id === claim.id
                  ? "border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent)] font-semibold"
                  : "border-[var(--border-control)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              )}
            >
              #{idx + 1} · {item.value}
            </button>
          ))}
        </div>
      )}

      <div>
        <div className="text-xs font-semibold text-[var(--ink-muted)] mb-1.5">
          Verbatim supporting quote
        </div>
        <blockquote className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] p-4 text-[15px] leading-relaxed text-[var(--ink)]">
          “
          {quoteSlices.map((slice, idx) =>
            slice.highlighted ? (
              <mark key={idx} className="quote-highlight">
                {slice.text}
              </mark>
            ) : (
              <span key={idx}>{slice.text}</span>
            )
          )}
          ”
        </blockquote>
      </div>

      {claim.status === "conflicting" && conflictPeers.length > 0 && (
        <div className="rounded-md border border-[var(--conflict-border)] bg-[var(--conflict-tint)] p-3.5 text-sm">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--conflict)]">
            <ScaleIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Conflicting source figure preserved</span>
          </div>
          <p className="mt-1 text-xs text-[var(--ink)]">
            Another verified source reports a different value for this metric. Neither value is averaged or removed.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {conflictPeers.map((peer) => (
              <Button
                key={peer.id}
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onSelectClaim?.(peer.id)}
              >
                <span className="font-mono">Exhibit {peer.exhibitCode}</span>
                <span className="tabular-nums">({peer.value})</span>
              </Button>
            ))}
          </div>
        </div>
      )}

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 border-t border-[var(--border)] pt-4 text-sm">
        <div>
          <dt className="text-xs text-[var(--ink-muted)]">Figure</dt>
          <dd className="font-semibold tabular-nums text-[var(--ink)]">{claim.value}</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--ink-muted)]">Unit</dt>
          <dd className="text-[var(--ink)]">{claim.unit || "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--ink-muted)]">Period</dt>
          <dd className="tabular-nums text-[var(--ink)]">{claim.period || "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--ink-muted)]">Geography</dt>
          <dd className="text-[var(--ink)]">{claim.geography || "—"}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-xs text-[var(--ink-muted)]">Extracted claim</dt>
          <dd className="text-[var(--ink)] mt-0.5">{claim.claim}</dd>
        </div>
      </dl>

      <div className="border-t border-[var(--border)] pt-4">
        <div className="text-xs font-semibold text-[var(--ink-muted)] mb-2">
          Verification trail
        </div>
        <ul className="space-y-1.5 text-xs text-[var(--ink)]">
          <li className="flex items-start gap-2">
            <CheckCircleIcon className="h-4 w-4 shrink-0 text-[var(--accent)] mt-0.5" aria-hidden="true" />
            <span>Code check: quote matched verbatim in extracted page text.</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircleIcon className="h-4 w-4 shrink-0 text-[var(--accent)] mt-0.5" aria-hidden="true" />
            <span>Code check: numeric value, scale, and currency confirmed inside quote.</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircleIcon className="h-4 w-4 shrink-0 text-[var(--accent)] mt-0.5" aria-hidden="true" />
            <span>Semantic check: {claim.semanticReason}</span>
          </li>
        </ul>
      </div>

      <div className="border-t border-[var(--border)] pt-4 space-y-2 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[var(--ink)]">{claim.publisher}</span>
          <span className="font-mono text-xs text-[var(--ink-muted)]">
            {sourceTierLabel(claim.tier)} · Accessed {claim.dateAccessed}
          </span>
        </div>
        <p className="text-xs text-[var(--ink-muted)]">{claim.title}</p>

        {safeUrl ? (
          safeUrl.isExampleInvalid ? (
            <div className="pt-1">
              <div className="font-mono text-xs text-[var(--ink-muted)] [overflow-wrap:anywhere]">
                {safeUrl.href}
              </div>
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                Fictional <span className="font-mono">.invalid</span> demonstration URL (non-navigable).
              </p>
            </div>
          ) : (
            <div className="pt-1">
              <a
                href={safeUrl.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline [overflow-wrap:anywhere]"
              >
                <span>Open original source</span>
                <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </a>
              <div className="mt-1 font-mono text-[11px] text-[var(--ink-muted)] [overflow-wrap:anywhere]">
                {safeUrl.href}
              </div>
            </div>
          )
        ) : (
          <p className="text-xs text-[var(--rejected)]">Source URL could not be validated as http/https.</p>
        )}
      </div>
    </div>
  );
}
