import * as React from "react";
import {
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  MinusCircleIcon,
  XCircleIcon,
} from "@heroicons/react/16/solid";
import {
  PIPELINE_STEPS,
  type PipelineStepId,
  type PipelineStepStatus,
  type RejectedClaim,
  type RunMetrics,
  type SourceTier,
  type VerifiedClaim,
} from "@shared/types";
import { cn, formatDuration, sourceTierLabel } from "@/lib/utils";

export interface LiveProgressState {
  steps: Record<PipelineStepId, { status: PipelineStepStatus; detail?: string }>;
  queries: string[];
  sourcesRead: Array<{ url: string; title: string; publisher: string; tier: SourceTier }>;
  gapRounds: number;
  extractedCount: number;
  verifiedCount: number;
  rejectedCount: number;
  verifiedClaims: VerifiedClaim[];
  rejectedClaims: RejectedClaim[];
  metrics: Partial<RunMetrics>;
}

export function createInitialProgress(): LiveProgressState {
  const steps = {} as Record<PipelineStepId, { status: PipelineStepStatus; detail?: string }>;
  for (const def of PIPELINE_STEPS) {
    steps[def.id] = { status: "pending" };
  }
  return {
    steps,
    queries: [],
    sourcesRead: [],
    gapRounds: 0,
    extractedCount: 0,
    verifiedCount: 0,
    rejectedCount: 0,
    verifiedClaims: [],
    rejectedClaims: [],
    metrics: {},
  };
}

export function PipelineProgressPanel({
  running,
  progress,
  finalDurationMs,
  rateLimitWait,
}: {
  running: boolean;
  progress: LiveProgressState;
  finalDurationMs?: number;
  rateLimitWait?: {
    provider: "groq" | "tavily";
    secondsRemaining: number;
    reason?: "throttle" | "rate_limit";
  } | null;
}) {
  const [expanded, setExpanded] = React.useState(running);

  React.useEffect(() => {
    setExpanded(running);
  }, [running]);

  const queriesCount = progress.metrics.queriesExecuted ?? progress.queries.length;
  const sourcesCount = progress.metrics.pagesRead ?? progress.sourcesRead.length;
  const tokensUsed = progress.metrics.tokensUsed ?? 0;
  const creditsEst = progress.metrics.tavilyCreditsEstimated ?? 0;

  return (
    <section
      aria-label="Verification pipeline progress"
      className="no-print rounded-md border border-[var(--border)] bg-[var(--surface)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm tabular-nums">
          <span className="inline-flex items-center gap-2 font-semibold text-[var(--ink)]">
            {running && (
              <span
                aria-hidden="true"
                className={cn(
                  "h-2 w-2 rounded-full animate-pulse motion-reduce:animate-none",
                  rateLimitWait ? "bg-[var(--conflict)]" : "bg-[var(--accent)]"
                )}
              />
            )}
            <span>
              {running
                ? rateLimitWait
                  ? `Waiting for rate limit (${rateLimitWait.secondsRemaining}s)`
                  : "Research running"
                : "Pipeline trace"}
            </span>
          </span>
          <span className="font-mono text-xs text-[var(--ink-muted)]">
            {queriesCount} queries · {sourcesCount} pages · {progress.verifiedCount} verified ·{" "}
            {progress.rejectedCount} rejected
            {finalDurationMs !== undefined ? ` · ${formatDuration(finalDurationMs)}` : ""}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
        >
          <span>{expanded ? "Hide details" : "Inspect log"}</span>
          {expanded ? (
            <ChevronUpIcon className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDownIcon className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {expanded && (
        <div className="border-t border-[var(--border)] p-4 space-y-4">
          {/* Uniform counter sweep strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 border-b border-[var(--border)] pb-3 text-xs tabular-nums">
            <div>
              <div className="text-[var(--ink-muted)]">Queries</div>
              <div className="font-mono text-sm font-semibold">{queriesCount} / 8</div>
            </div>
            <div>
              <div className="text-[var(--ink-muted)]">Pages read</div>
              <div className="font-mono text-sm font-semibold">{sourcesCount} / 10</div>
            </div>
            <div>
              <div className="text-[var(--ink-muted)]">Gap rounds</div>
              <div className="font-mono text-sm font-semibold">{progress.gapRounds} / 2</div>
            </div>
            <div>
              <div className="text-[var(--ink-muted)]">Kept / Rejected</div>
              <div className="font-mono text-sm font-semibold">
                {progress.verifiedCount} / {progress.rejectedCount}
              </div>
            </div>
            <div>
              <div className="text-[var(--ink-muted)]">Tokens</div>
              <div className="font-mono text-sm font-semibold">{tokensUsed.toLocaleString()}</div>
            </div>
            <div>
              <div className="text-[var(--ink-muted)]">Tavily est.</div>
              <div className="font-mono text-sm font-semibold">{creditsEst} cr</div>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div>
              <h3 className="text-xs font-semibold text-[var(--ink-muted)] mb-2">
                9-step verification pipeline
              </h3>
              <ol className="space-y-1.5 text-xs sm:text-sm">
                {PIPELINE_STEPS.map((def) => {
                  const state = progress.steps[def.id];
                  return (
                    <li key={def.id} className="flex items-start gap-2.5">
                      <span className="font-mono text-xs text-[var(--ink-muted)] w-4 tabular-nums pt-0.5">
                        {def.id}.
                      </span>
                      {state.status === "completed" ? (
                        <CheckCircleIcon
                          className="h-4 w-4 shrink-0 text-[var(--accent)] mt-0.5"
                          aria-hidden="true"
                        />
                      ) : state.status === "failed" ? (
                        <XCircleIcon
                          className="h-4 w-4 shrink-0 text-[var(--rejected)] mt-0.5"
                          aria-hidden="true"
                        />
                      ) : state.status === "skipped" ? (
                        <MinusCircleIcon
                          className="h-4 w-4 shrink-0 text-[var(--ink-muted)] mt-0.5"
                          aria-hidden="true"
                        />
                      ) : state.status === "active" ? (
                        <span
                          aria-hidden="true"
                          className="mt-1.5 h-2.5 w-2.5 mx-[3px] rounded-full bg-[var(--accent)] animate-pulse motion-reduce:animate-none shrink-0"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="mt-1.5 h-2.5 w-2.5 mx-[3px] rounded-full border border-[var(--border)] shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <span
                          className={cn(
                            state.status === "active"
                              ? "font-semibold text-[var(--ink)]"
                              : state.status === "pending" || state.status === "skipped"
                                ? "text-[var(--ink-muted)]"
                                : "text-[var(--ink)]"
                          )}
                        >
                          {def.label}
                        </span>
                        {state.detail && (
                          <span className="ml-2 font-mono text-xs text-[var(--ink-muted)]">
                            — {state.detail}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>

            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-semibold text-[var(--ink-muted)] mb-1.5">
                  Executed queries
                </h3>
                {progress.queries.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)]">Planning initial search queries...</p>
                ) : (
                  <ul className="space-y-1 text-xs font-mono text-[var(--ink)]">
                    {progress.queries.map((q, idx) => (
                      <li key={idx} className="truncate" title={q}>
                        {idx + 1}. {q}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[var(--ink-muted)] mb-1.5">
                  Sources extracted
                </h3>
                {progress.sourcesRead.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)]">Waiting for source extraction...</p>
                ) : (
                  <ul className="space-y-1 text-xs">
                    {progress.sourcesRead.map((src) => (
                      <li key={src.url} className="flex items-center justify-between gap-2">
                        <span className="truncate text-[var(--ink)]" title={src.title}>
                          {src.publisher} — {src.title}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--ink-muted)] shrink-0">
                          {sourceTierLabel(src.tier)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
