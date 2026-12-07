import * as React from "react";
import { useSearchParams } from "react-router-dom";
import {
  ArrowPathIcon,
  CheckIcon,
  ClipboardDocumentIcon,
  ClockIcon,
  DocumentTextIcon,
  ExclamationCircleIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  MagnifyingGlassIcon,
  PrinterIcon,
  StopIcon,
} from "@heroicons/react/16/solid";
import { briefToMarkdown } from "@shared/markdown";
import { FICTIONAL_SAMPLE_BRIEF, SAMPLE_TOPIC_SUGGESTIONS } from "@shared/sampleBrief";
import type {
  BriefSourceEntry,
  ResearchBrief,
  ResearchRequestInput,
  SseEvent,
  VerifiedClaim,
} from "@shared/types";
import { BriefSheet } from "@/components/BriefSheet";
import { EvidenceTable } from "@/components/EvidenceTable";
import { ExhibitSheet } from "@/components/ExhibitSheet";
import {
  PipelineProgressPanel,
  createInitialProgress,
  type LiveProgressState,
} from "@/components/PipelineProgressPanel";
import { RecentBriefsSheet } from "@/components/RecentBriefsSheet";
import { RejectedClaimsList } from "@/components/RejectedClaimsList";
import { SiteHeader } from "@/components/SiteHeader";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { streamResearchRun } from "@/lib/sse";
import {
  clearRecentBriefs,
  deleteRecentBrief,
  loadRecentBriefs,
  saveRecentBrief,
} from "@/lib/storage";
import { formatShortDate } from "@/lib/utils";

interface HealthResponse {
  configured: {
    groq: boolean;
    tavily: boolean;
  };
}

interface ErrorState {
  code: "RATE_LIMITED" | "MISSING_KEYS" | "INVALID_INPUT" | "PIPELINE_ERROR" | "CANCELLED";
  message: string;
  provider?: "groq" | "tavily";
  retryAfterSeconds?: number;
}

function buildCancelledPartialBrief(
  input: ResearchRequestInput,
  progress: LiveProgressState
): ResearchBrief {
  const sourceMap = new Map<string, BriefSourceEntry>();
  for (const vc of progress.verifiedClaims) {
    let entry = sourceMap.get(vc.url);
    if (!entry) {
      entry = {
        sourceNumber: vc.sourceNumber,
        exhibitCode: vc.exhibitCode,
        url: vc.url,
        title: vc.title,
        publisher: vc.publisher,
        tier: vc.tier,
        dateAccessed: vc.dateAccessed,
        claimIds: [],
      };
      sourceMap.set(vc.url, entry);
    }
    entry.claimIds.push(vc.id);
  }

  return {
    id: crypto.randomUUID(),
    status: "partial",
    statusReason: "Run cancelled before completion; showing verified claims streamed prior to stop.",
    title: `${input.topic}${input.period ? ` (${input.period})` : ""}`,
    topic: input.topic,
    region: input.region,
    period: input.period,
    generatedAt: new Date().toISOString(),
    model: "openai/gpt-oss-120b",
    temperature: 0,
    queries: progress.queries,
    sourcesConsulted: progress.sourcesRead,
    sections: {
      summary: progress.verifiedClaims.slice(0, 5).map((vc: VerifiedClaim, idx: number) => ({
        id: `cancel-sum-${idx + 1}`,
        text: `${vc.claim} [Exhibit ${vc.exhibitCode}]`,
        evidenceIds: [vc.id],
      })),
      marketSizeAndGrowth: [],
      keyPlayers: [],
      trends: [],
      risks: [],
      gapsAndConflicts: [
        {
          id: "cancel-gap-1",
          text: "Run stopped early by user before full brief synthesis; only already-verified claims are shown.",
          evidenceIds: [],
        },
      ],
    },
    verifiedClaims: progress.verifiedClaims,
    rejectedClaims: progress.rejectedClaims,
    sources: Array.from(sourceMap.values()).sort((a, b) => a.sourceNumber - b.sourceNumber),
    metrics: {
      queriesExecuted: progress.metrics.queriesExecuted ?? progress.queries.length,
      gapRoundsExecuted: progress.gapRounds,
      pagesRead: progress.metrics.pagesRead ?? progress.sourcesRead.length,
      blockedUrlsCount: progress.metrics.blockedUrlsCount ?? 0,
      tokensUsed: progress.metrics.tokensUsed ?? 0,
      tavilyCreditsEstimated: progress.metrics.tavilyCreditsEstimated ?? 0,
      durationMs: progress.metrics.durationMs ?? 0,
      extractedClaims: progress.extractedCount,
      verifiedClaimsCount: progress.verifiedClaims.length,
      rejectedClaimsCount: progress.rejectedClaims.length,
      uncitedNumbersStripped: 0,
      citationCoverage: 100,
      quoteMatchRate: 100,
    },
  };
}

export function ResearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const isSampleParam = searchParams.get("sample") === "1";

  const [topic, setTopic] = React.useState(() =>
    isSampleParam ? FICTIONAL_SAMPLE_BRIEF.topic : (searchParams.get("topic") ?? "")
  );
  const [region, setRegion] = React.useState(() =>
    isSampleParam ? FICTIONAL_SAMPLE_BRIEF.region : (searchParams.get("region") ?? "")
  );
  const [period, setPeriod] = React.useState(() =>
    isSampleParam ? FICTIONAL_SAMPLE_BRIEF.period : (searchParams.get("period") ?? "")
  );
  const [validationError, setValidationError] = React.useState<string | null>(null);

  const [health, setHealth] = React.useState<HealthResponse | null>(null);
  const [running, setRunning] = React.useState(false);
  const [progress, setProgress] = React.useState<LiveProgressState>(createInitialProgress);
  const [rateLimitWait, setRateLimitWait] = React.useState<{
    provider: "groq" | "tavily";
    secondsRemaining: number;
    reason?: "throttle" | "rate_limit";
  } | null>(null);

  const initialBrief = isSampleParam ? FICTIONAL_SAMPLE_BRIEF : null;
  const tabParam = searchParams.get("tab");
  const initialTab: "brief" | "evidence" | "rejected" =
    tabParam === "evidence" || tabParam === "rejected" ? tabParam : "brief";
  const exhibitParam = searchParams.get("exhibit")?.toUpperCase();
  const initialClaim =
    initialBrief && exhibitParam
      ? initialBrief.verifiedClaims.find((c) => c.exhibitCode === exhibitParam) ?? null
      : null;

  const [brief, setBrief] = React.useState<ResearchBrief | null>(() => initialBrief);
  const [errorState, setErrorState] = React.useState<ErrorState | null>(null);
  const [activeTab, setActiveTab] = React.useState<"brief" | "evidence" | "rejected">(
    initialTab
  );

  const [selectedClaimId, setSelectedClaimId] = React.useState<string | null>(
    initialClaim?.id ?? null
  );
  const [exhibitSheetOpen, setExhibitSheetOpen] = React.useState<boolean>(
    Boolean(initialClaim)
  );

  const [recentBriefs, setRecentBriefs] = React.useState<ResearchBrief[]>(() =>
    loadRecentBriefs()
  );
  const [recentOpen, setRecentOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const abortRef = React.useRef<AbortController | null>(null);
  const lastInputRef = React.useRef<ResearchRequestInput | null>(null);
  const progressRef = React.useRef<LiveProgressState>(createInitialProgress());
  const intentionalCancelRef = React.useRef(false);
  const receivedFinalBriefRef = React.useRef(false);
  const receivedErrorRef = React.useRef(false);

  React.useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((res) => (res.ok ? (res.json() as Promise<HealthResponse>) : null))
      .then((data) => {
        if (active && data) setHealth(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Countdown tick while backing off on 429
  React.useEffect(() => {
    if (!rateLimitWait || rateLimitWait.secondsRemaining <= 0) return;
    const timer = window.setInterval(() => {
      setRateLimitWait((prev) =>
        prev && prev.secondsRemaining > 1
          ? { ...prev, secondsRemaining: prev.secondsRemaining - 1 }
          : null
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [rateLimitWait]);

  React.useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const updateProgress = React.useCallback(
    (updater: (prev: LiveProgressState) => LiveProgressState) => {
      setProgress((prev) => {
        const next = updater(prev);
        progressRef.current = next;
        return next;
      });
    },
    []
  );

  const handleSseEvent = React.useCallback((event: SseEvent) => {
    switch (event.type) {
      case "step":
        setRateLimitWait(null);
        updateProgress((prev) => ({
          ...prev,
          steps: {
            ...prev.steps,
            [event.stepId]: { status: event.status, detail: event.detail },
          },
        }));
        break;
      case "query":
        updateProgress((prev) => ({
          ...prev,
          queries: [...prev.queries, event.query],
        }));
        break;
      case "source_read":
        updateProgress((prev) => ({
          ...prev,
          sourcesRead: prev.sourcesRead.some((s) => s.url === event.url)
            ? prev.sourcesRead
            : [
                ...prev.sourcesRead,
                {
                  url: event.url,
                  title: event.title,
                  publisher: event.publisher,
                  tier: event.tier,
                },
              ],
        }));
        break;
      case "gap_check":
        setRateLimitWait(null);
        if (event.needsMore) {
          updateProgress((prev) => ({ ...prev, gapRounds: event.round }));
        }
        break;
      case "evidence_extracted":
        setRateLimitWait(null);
        updateProgress((prev) => ({ ...prev, extractedCount: event.count }));
        break;
      case "claim_verified":
        updateProgress((prev) => {
          if (prev.verifiedClaims.some((c) => c.id === event.claim.id)) return prev;
          return {
            ...prev,
            verifiedCount: prev.verifiedCount + 1,
            verifiedClaims: [...prev.verifiedClaims, event.claim],
          };
        });
        break;
      case "claim_rejected":
        updateProgress((prev) => {
          if (prev.rejectedClaims.some((c) => c.id === event.claim.id)) return prev;
          return {
            ...prev,
            rejectedCount: prev.rejectedCount + 1,
            rejectedClaims: [...prev.rejectedClaims, event.claim],
          };
        });
        break;
      case "rate_limited":
        setRateLimitWait({
          provider: event.provider,
          secondsRemaining: Math.max(1, Math.ceil(event.retryInMs / 1000)),
          reason: event.reason,
        });
        break;
      case "budget_update":
        setRateLimitWait(null);
        updateProgress((prev) => ({
          ...prev,
          metrics: { ...prev.metrics, ...event.metrics },
        }));
        break;
      case "brief_ready":
        receivedFinalBriefRef.current = true;
        setRateLimitWait(null);
        setBrief(event.brief);
        setActiveTab("brief");
        setSelectedClaimId(null);
        setExhibitSheetOpen(false);
        if (!event.brief.isSample) {
          setRecentBriefs(saveRecentBrief(event.brief));
        }
        break;
      case "error":
        receivedErrorRef.current = true;
        setRateLimitWait(null);
        setErrorState({
          code: event.code,
          message: event.message,
          provider: event.provider,
          retryAfterSeconds: event.retryAfterSeconds,
        });
        break;
      default:
        break;
    }
  }, [updateProgress]);

  const startResearch = React.useCallback(
    async (input: ResearchRequestInput) => {
      const cleanedTopic = input.topic.trim();
      if (cleanedTopic.length < 3) {
        setValidationError("Enter a market topic of at least 3 characters.");
        return;
      }

      setValidationError(null);
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const normalizedInput: ResearchRequestInput = {
        topic: cleanedTopic,
        region: input.region.trim(),
        period: input.period.trim(),
      };
      lastInputRef.current = normalizedInput;
      intentionalCancelRef.current = false;
      receivedFinalBriefRef.current = false;
      receivedErrorRef.current = false;

      const freshProgress = createInitialProgress();
      progressRef.current = freshProgress;
      setProgress(freshProgress);
      setRunning(true);
      setErrorState(null);
      setRateLimitWait(null);
      setBrief(null);
      setSelectedClaimId(null);
      setExhibitSheetOpen(false);
      setActiveTab("brief");

      const nextParams = new URLSearchParams();
      nextParams.set("topic", normalizedInput.topic);
      if (normalizedInput.region) nextParams.set("region", normalizedInput.region);
      if (normalizedInput.period) nextParams.set("period", normalizedInput.period);
      setSearchParams(nextParams, { replace: true });

      await streamResearchRun(normalizedInput, {
        signal: controller.signal,
        onEvent: handleSseEvent,
      });

      if (
        intentionalCancelRef.current &&
        !receivedFinalBriefRef.current &&
        !receivedErrorRef.current
      ) {
        const snapshot = progressRef.current;
        if (snapshot.verifiedClaims.length > 0) {
          const partialBrief = buildCancelledPartialBrief(normalizedInput, snapshot);
          setBrief(partialBrief);
          setRecentBriefs(saveRecentBrief(partialBrief));
        } else {
          setErrorState({
            code: "CANCELLED",
            message:
              "Research run cancelled before any verified claims completed. Your inputs have been preserved.",
          });
        }
      }

      setRunning(false);
      setRateLimitWait(null);
    },
    [handleSseEvent, setSearchParams]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (running) {
      intentionalCancelRef.current = true;
      abortRef.current?.abort();
      return;
    }
    void startResearch({ topic, region, period });
  };

  const handleLoadSample = () => {
    setValidationError(null);
    setErrorState(null);
    setRateLimitWait(null);
    setBrief(FICTIONAL_SAMPLE_BRIEF);
    setTopic(FICTIONAL_SAMPLE_BRIEF.topic);
    setRegion(FICTIONAL_SAMPLE_BRIEF.region);
    setPeriod(FICTIONAL_SAMPLE_BRIEF.period);
    setActiveTab("brief");
    setSelectedClaimId(null);
    setExhibitSheetOpen(false);
    setSearchParams({ sample: "1" }, { replace: true });
  };

  const handleSelectClaim = (claimId: string) => {
    setSelectedClaimId(claimId);
    setExhibitSheetOpen(true);
  };

  const handleCopyMarkdown = async () => {
    if (!brief) return;
    const md = briefToMarkdown(brief);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(md);
      } else {
        const ta = document.createElement("textarea");
        ta.value = md;
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors gracefully
    }
  };

  const handleRetry = () => {
    const target = lastInputRef.current ?? { topic, region, period };
    if (brief?.isSample) {
      handleLoadSample();
      return;
    }
    void startResearch(target);
  };

  const activeClaim = React.useMemo(() => {
    if (!brief || !selectedClaimId) return null;
    return brief.verifiedClaims.find((c) => c.id === selectedClaimId) ?? null;
  }, [brief, selectedClaimId]);

  const keysMissing =
    health !== null && (!health.configured.groq || !health.configured.tavily);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--canvas)] text-[var(--ink)]">
      <SiteHeader
        mode="research"
        recentCount={recentBriefs.length}
        onOpenRecent={() => setRecentOpen(true)}
      />

      <main
        id="main-content"
        aria-busy={running}
        className="flex-1 mx-auto w-full max-w-[1120px] px-4 sm:px-6 py-6 space-y-5 print:p-0 print:max-w-none"
      >
        {/* Missing Server Keys Informational Notice */}
        {keysMissing && (
          <div className="no-print rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 py-3 flex items-start gap-2.5 text-sm">
            <InformationCircleIcon
              className="h-4 w-4 shrink-0 text-[var(--accent)] mt-0.5"
              aria-hidden="true"
            />
            <p className="text-[var(--ink-muted)]">
              Server API keys (<span className="font-mono text-xs text-[var(--ink)]">GROQ_API_KEY</span> and{" "}
              <span className="font-mono text-xs text-[var(--ink)]">TAVILY_API_KEY</span>) are not set in{" "}
              <span className="font-mono text-xs text-[var(--ink)]">.env</span> yet.{" "}
              {brief?.isSample
                ? "You are viewing the fictional sample brief below; add keys to run live web research."
                : "Add them to run live web research, or load the fictional sample brief below to inspect the full UI."}
            </p>
          </div>
        )}

        {/* Research Scope Form */}
        <section
          aria-label="Research parameters"
          className="no-print rounded-md border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
        >
          <form onSubmit={handleSubmit} noValidate>
            <div className="grid md:grid-cols-[1.6fr_1.4fr_0.85fr_auto] gap-3 items-end">
              <div>
                <label
                  htmlFor="topic-input"
                  className="block text-xs font-semibold text-[var(--ink-muted)] mb-1"
                >
                  Market topic
                </label>
                <Input
                  id="topic-input"
                  value={topic}
                  onChange={(e) => {
                    setTopic(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  disabled={running}
                  required
                  maxLength={180}
                  title={topic || undefined}
                  placeholder="e.g. Global grid-scale battery storage"
                  aria-invalid={Boolean(validationError)}
                  aria-describedby={validationError ? "topic-error" : undefined}
                />
              </div>

              <div>
                <label
                  htmlFor="region-input"
                  className="block text-xs font-semibold text-[var(--ink-muted)] mb-1"
                >
                  Region (optional)
                </label>
                <Input
                  id="region-input"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  disabled={running}
                  maxLength={80}
                  title={region || undefined}
                  placeholder="e.g. Global, Europe, India"
                />
              </div>

              <div>
                <label
                  htmlFor="period-input"
                  className="block text-xs font-semibold text-[var(--ink-muted)] mb-1"
                >
                  Time period (optional)
                </label>
                <Input
                  id="period-input"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  disabled={running}
                  maxLength={40}
                  placeholder="e.g. 2024–2026"
                />
              </div>

              <div className="flex gap-2">
                {running ? (
                  <Button type="submit" variant="destructive" className="w-full md:w-auto">
                    <StopIcon className="h-4 w-4" aria-hidden="true" />
                    <span>Cancel</span>
                  </Button>
                ) : (
                  <Button type="submit" className="w-full md:w-auto">
                    <MagnifyingGlassIcon className="h-4 w-4" aria-hidden="true" />
                    <span>Run research</span>
                  </Button>
                )}
              </div>
            </div>

            {validationError && (
              <p
                id="topic-error"
                role="alert"
                className="mt-2 text-xs font-medium text-[var(--rejected)]"
              >
                {validationError}
              </p>
            )}
          </form>
        </section>

        {/* Live Rate-Limit Backoff Countdown Banner */}
        {rateLimitWait && (
          <div
            role="status"
            aria-live="polite"
            className="no-print rounded-md border border-[var(--conflict-border)] bg-[var(--conflict-tint)] px-4 py-3 flex items-center justify-between gap-3 text-sm"
          >
            <div className="flex items-center gap-2.5">
              <ClockIcon
                className="h-4 w-4 shrink-0 text-[var(--conflict)]"
                aria-hidden="true"
              />
              <span>
                <strong>Waiting for rate limit</strong> —{" "}
                {rateLimitWait.reason === "throttle"
                  ? `pacing ${rateLimitWait.provider === "groq" ? "Groq" : "Tavily"} token budget (`
                  : `${rateLimitWait.provider === "groq" ? "Groq" : "Tavily"} rate limited, retrying (`}
                <span className="font-mono tabular-nums">
                  {rateLimitWait.secondsRemaining}s
                </span>
                ).
              </span>
            </div>
            <StatusBadge status="rate_limited" labelOverride="Waiting for rate limit" />
          </div>
        )}

        {/* Running State: SSE Progress + Structured A4 Skeleton */}
        {running && (
          <div className="space-y-5">
            <h1 className="sr-only">Running verified market research</h1>
            <PipelineProgressPanel running={true} progress={progress} rateLimitWait={rateLimitWait} />

            <div
              aria-hidden="true"
              className="mx-auto max-w-[210mm] rounded-md border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 space-y-5"
            >
              <div className="space-y-2 border-b border-[var(--border)] pb-4">
                <div className="h-7 w-3/4 rounded bg-[var(--surface-subtle)] animate-pulse motion-reduce:animate-none" />
                <div className="h-4 w-1/2 rounded bg-[var(--surface-subtle)] animate-pulse motion-reduce:animate-none" />
              </div>
              <div className="space-y-2.5">
                <div className="h-4 w-28 rounded bg-[var(--surface-subtle)]" />
                <div className="h-4 w-full rounded bg-[var(--surface-subtle)] animate-pulse motion-reduce:animate-none" />
                <div className="h-4 w-11/12 rounded bg-[var(--surface-subtle)] animate-pulse motion-reduce:animate-none" />
              </div>
              <div className="space-y-2.5 border-t border-[var(--border)] pt-4">
                <div className="h-4 w-40 rounded bg-[var(--surface-subtle)]" />
                <div className="h-4 w-full rounded bg-[var(--surface-subtle)] animate-pulse motion-reduce:animate-none" />
                <div className="h-4 w-4/5 rounded bg-[var(--surface-subtle)] animate-pulse motion-reduce:animate-none" />
              </div>
            </div>
          </div>
        )}

        {/* Error / Rate-Limited Terminal Banner */}
        {!running && errorState && (
          <div
            role="alert"
            className="no-print rounded-md border border-[var(--rejected-border)] bg-[var(--surface)] p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-[var(--rejected)]">
                {errorState.code === "RATE_LIMITED" ? (
                  <ClockIcon className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <ExclamationCircleIcon className="h-5 w-5" aria-hidden="true" />
                )}
                <h1 className="text-base font-semibold">
                  {errorState.code === "RATE_LIMITED"
                    ? "Rate limit reached"
                    : errorState.code === "CANCELLED"
                      ? "Research run cancelled"
                      : "Research run failed"}
                </h1>
              </div>
              <StatusBadge
                status={errorState.code === "RATE_LIMITED" ? "rate_limited" : "error"}
              />
            </div>

            <p className="text-sm text-[var(--ink-muted)]">
              {errorState.message}
              {errorState.retryAfterSeconds
                ? ` Suggested wait: ${errorState.retryAfterSeconds}s.`
                : ""}
            </p>

            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={handleRetry} size="sm">
                <ArrowPathIcon className="h-4 w-4" aria-hidden="true" />
                <span>Retry</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleLoadSample}
              >
                <DocumentTextIcon className="h-4 w-4" aria-hidden="true" />
                <span>Load fictional sample brief</span>
              </Button>
            </div>
          </div>
        )}

        {/* Empty State */}
        {!running && !brief && !errorState && (
          <section className="no-print rounded-md border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 space-y-6">
            <div className="max-w-2xl space-y-2">
              <h1 className="text-xl sm:text-2xl font-semibold text-[var(--ink)]">
                Start a verified market brief
              </h1>
              <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
                Enter any market topic above or choose one of the live-research suggestions below. Every numeric claim will be verified against fetched source quotes before publication.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-[var(--ink-muted)]">
                Suggested live topics
              </div>
              <div className="flex flex-wrap gap-2">
                {SAMPLE_TOPIC_SUGGESTIONS.map((item) => (
                  <Button
                    key={item.topic}
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setTopic(item.topic);
                      setRegion(item.region);
                      setPeriod(item.period);
                      void startResearch({
                        topic: item.topic,
                        region: item.region,
                        period: item.period,
                      });
                    }}
                  >
                    <span>
                      {item.topic} ({item.period})
                    </span>
                  </Button>
                ))}
              </div>
            </div>

            <div className="border-t border-[var(--border)] pt-5 flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-[var(--ink-muted)]">
                Want to test citations, the source side Sheet, and A4 print without spending API credits?
              </div>
              <Button type="button" variant="secondary" onClick={handleLoadSample}>
                <DocumentTextIcon className="h-4 w-4" aria-hidden="true" />
                <span>Load fictional sample brief</span>
              </Button>
            </div>

            {recentBriefs.length > 0 && (
              <div className="border-t border-[var(--border)] pt-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--ink-muted)]">
                    Recent local briefs
                  </span>
                  {recentBriefs.length > 5 && (
                    <button
                      type="button"
                      onClick={() => setRecentOpen(true)}
                      className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      View all ({recentBriefs.length})
                    </button>
                  )}
                </div>
                <ul className="border-t border-[var(--border)] divide-y divide-[var(--border)]">
                  {recentBriefs.slice(0, 5).map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setBrief(item);
                          setTopic(item.topic);
                          setRegion(item.region);
                          setPeriod(item.period);
                          setActiveTab("brief");
                        }}
                        className="w-full flex flex-wrap items-center justify-between gap-2 px-1 py-2.5 text-left hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                      >
                        <span className="text-sm font-medium text-[var(--ink)]">
                          {item.title}
                        </span>
                        <span className="font-mono text-xs text-[var(--ink-muted)] tabular-nums">
                          {formatShortDate(item.generatedAt)} ·{" "}
                          {item.metrics.verifiedClaimsCount} verified
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* Active Brief / Partial / Insufficient-Evidence Workspace */}
        {!running && brief && (
          <div className="space-y-5">
            {!brief.isSample && progress.queries.length > 0 && (
              <PipelineProgressPanel
                running={false}
                progress={progress}
                finalDurationMs={brief.metrics.durationMs}
              />
            )}

            {/* Partial or Insufficient Evidence Alert Banners */}
            {brief.status === "partial" && (
              <div
                role="status"
                className="no-print rounded-md border border-[var(--conflict-border)] bg-[var(--conflict-tint)] p-4 flex flex-wrap items-start justify-between gap-3 text-sm"
              >
                <div className="flex items-start gap-2.5">
                  <ExclamationTriangleIcon
                    className="h-5 w-5 shrink-0 text-[var(--conflict)] mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <div className="font-semibold text-[var(--conflict)]">Partial brief</div>
                    <p className="mt-0.5 text-[var(--ink)]">{brief.statusReason}</p>
                  </div>
                </div>
                <Button type="button" variant="secondary" size="sm" onClick={handleRetry}>
                  <ArrowPathIcon className="h-4 w-4" aria-hidden="true" />
                  <span>Retry run</span>
                </Button>
              </div>
            )}

            {brief.status === "insufficient_evidence" && (
              <div
                role="status"
                className="no-print rounded-md border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-2.5 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-[var(--ink)]">
                    <InformationCircleIcon
                      className="h-5 w-5 text-[var(--accent)]"
                      aria-hidden="true"
                    />
                    <span>Insufficient verified evidence</span>
                  </div>
                  <Button type="button" variant="secondary" size="sm" onClick={handleRetry}>
                    <ArrowPathIcon className="h-4 w-4" aria-hidden="true" />
                    <span>Retry</span>
                  </Button>
                </div>
                <p className="text-[var(--ink-muted)]">{brief.statusReason}</p>
                {brief.queries.length > 0 && (
                  <p className="font-mono text-xs text-[var(--ink-muted)]">
                    Queries executed: {brief.queries.join(" · ")}
                  </p>
                )}
              </div>
            )}

            {activeTab !== "brief" && (
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em] leading-tight text-[var(--ink)]">
                {brief.title}
              </h1>
            )}

            <Tabs
              value={activeTab}
              onValueChange={(val) =>
                setActiveTab(val as "brief" | "evidence" | "rejected")
              }
            >
              <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <TabsList>
                  <TabsTrigger value="brief">Brief</TabsTrigger>
                  <TabsTrigger value="evidence" className="tabular-nums">
                    Evidence table ({brief.verifiedClaims.length})
                  </TabsTrigger>
                  <TabsTrigger value="rejected" className="tabular-nums">
                    Rejected claims ({brief.rejectedClaims.length})
                  </TabsTrigger>
                </TabsList>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleCopyMarkdown}
                  >
                    {copied ? (
                      <CheckIcon className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                    ) : (
                      <ClipboardDocumentIcon className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{copied ? "Copied Markdown" : "Copy Markdown"}</span>
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => window.print()}
                  >
                    <PrinterIcon className="h-4 w-4" aria-hidden="true" />
                    <span>Print / Save PDF</span>
                  </Button>

                  {!brief.isSample && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleRetry}
                    >
                      <ArrowPathIcon className="h-4 w-4" aria-hidden="true" />
                      <span>Retry</span>
                    </Button>
                  )}

                  <span className="sr-only" aria-live="polite">
                    {copied ? "Brief Markdown copied to clipboard." : ""}
                  </span>
                </div>
              </div>

              <TabsContent value="brief">
                <BriefSheet
                  brief={brief}
                  headingAs="h1"
                  activeClaimId={exhibitSheetOpen ? selectedClaimId : null}
                  onSelectClaim={handleSelectClaim}
                />
              </TabsContent>

              <TabsContent value="evidence" className="no-print">
                <EvidenceTable
                  claims={brief.verifiedClaims}
                  onSelectClaim={handleSelectClaim}
                />
              </TabsContent>

              <TabsContent value="rejected" className="no-print">
                <RejectedClaimsList claims={brief.rejectedClaims} />
              </TabsContent>
            </Tabs>

            {/* Ensure printing from Evidence or Rejected tab still prints the one-page A4 Brief */}
            {activeTab !== "brief" && (
              <div className="hidden print:block">
                <BriefSheet
                  brief={brief}
                  activeClaimId={null}
                  onSelectClaim={handleSelectClaim}
                />
              </div>
            )}
          </div>
        )}
      </main>

      <ExhibitSheet
        open={exhibitSheetOpen}
        onOpenChange={setExhibitSheetOpen}
        claim={activeClaim}
        allClaims={brief?.verifiedClaims ?? []}
        onSelectClaim={setSelectedClaimId}
      />

      <RecentBriefsSheet
        open={recentOpen}
        onOpenChange={setRecentOpen}
        briefs={recentBriefs}
        onSelectBrief={(loaded) => {
          setErrorState(null);
          setRateLimitWait(null);
          setBrief(loaded);
          setTopic(loaded.topic);
          setRegion(loaded.region);
          setPeriod(loaded.period);
          setActiveTab("brief");
          setSelectedClaimId(null);
        }}
        onDeleteBrief={(id) => {
          setRecentBriefs(deleteRecentBrief(id));
        }}
        onClearAll={() => {
          clearRecentBriefs();
          setRecentBriefs([]);
        }}
      />
    </div>
  );
}
