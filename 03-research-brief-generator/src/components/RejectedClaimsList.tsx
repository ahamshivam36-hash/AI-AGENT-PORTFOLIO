import * as React from "react";
import { ArrowTopRightOnSquareIcon } from "@heroicons/react/16/solid";
import type { RejectionStage, RejectedClaim } from "@shared/types";
import { StatusBadge } from "@/components/StatusBadge";
import { cn, rejectionStageLabel, safeExternalUrl } from "@/lib/utils";

export function RejectedClaimsList({ claims }: { claims: RejectedClaim[] }) {
  const [stageFilter, setStageFilter] = React.useState<"all" | RejectionStage>("all");

  const stageCounts = React.useMemo(() => {
    const counts = new Map<RejectionStage, number>();
    for (const c of claims) {
      counts.set(c.stage, (counts.get(c.stage) ?? 0) + 1);
    }
    return counts;
  }, [claims]);

  const filtered = React.useMemo(() => {
    if (stageFilter === "all") return claims;
    return claims.filter((c) => c.stage === stageFilter);
  }, [claims, stageFilter]);

  if (claims.length === 0) {
    return (
      <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--ink-muted)]">
        Zero claims were rejected during verification in this run.
      </div>
    );
  }

  const activeStages = Array.from(stageCounts.entries());

  return (
    <div className="rounded-md border border-[var(--border)] bg-[var(--surface)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] p-4">
        <p className="text-xs sm:text-sm text-[var(--ink-muted)]">
          Claims dropped by code quote matching, numeric/unit checks, semantic review, or final scan.
        </p>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter rejected claims by stage">
          <button
            type="button"
            onClick={() => setStageFilter("all")}
            aria-pressed={stageFilter === "all"}
            className={cn(
              "min-h-8 rounded border px-2.5 py-1.5 text-xs font-semibold tabular-nums cursor-pointer",
              stageFilter === "all"
                ? "border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent)]"
                : "border-[var(--border-control)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
            )}
          >
            All ({claims.length})
          </button>
          {activeStages.map(([stage, count]) => (
            <button
              key={stage}
              type="button"
              onClick={() => setStageFilter(stage)}
              aria-pressed={stageFilter === stage}
              className={cn(
                "min-h-8 rounded border px-2.5 py-1.5 text-xs font-semibold tabular-nums cursor-pointer",
                stageFilter === stage
                  ? "border-[var(--rejected)] bg-[var(--rejected-tint)] text-[var(--rejected)]"
                  : "border-[var(--border-control)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              )}
            >
              {rejectionStageLabel(stage)} ({count})
            </button>
          ))}
        </div>
      </div>

      <ul className="divide-y divide-[var(--border)]">
        {filtered.map((item) => {
          const safeUrl = item.url ? safeExternalUrl(item.url) : null;
          return (
            <li key={item.id} className="p-4 sm:p-5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status="rejected" />
                  <span className="font-mono text-xs text-[var(--ink-muted)]">
                    {rejectionStageLabel(item.stage)}
                  </span>
                  {item.value && (
                    <span className="mark-rejected font-semibold text-sm text-[var(--ink)]">
                      {item.value}
                    </span>
                  )}
                </div>
                <span className="font-mono text-xs text-[var(--ink-muted)]">{item.id}</span>
              </div>

              <p className="text-sm font-medium text-[var(--rejected)]">{item.reason}</p>

              <p className="text-sm text-[var(--ink)]">
                Attempted claim: <span className="text-[var(--ink-muted)]">{item.claim}</span>
              </p>

              {item.quote && (
                <p className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--ink-muted)]">
                  Attempted quote: “{item.quote}”
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ink-muted)]">
                <span>{item.publisher}</span>
                {safeUrl &&
                  (safeUrl.isExampleInvalid ? (
                    <span className="font-mono text-[11px] break-all">{safeUrl.href}</span>
                  ) : (
                    <a
                      href={safeUrl.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--accent)] hover:underline break-all"
                    >
                      <span>{safeUrl.href}</span>
                      <ArrowTopRightOnSquareIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </a>
                  ))}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
