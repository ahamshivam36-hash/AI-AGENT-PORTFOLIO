import * as React from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRightIcon,
  InformationCircleIcon,
} from "@heroicons/react/16/solid";
import { FICTIONAL_SAMPLE_BRIEF } from "@shared/sampleBrief";
import type { BriefBullet, VerifiedClaim } from "@shared/types";
import { ExhibitInspectorContent } from "@/components/ExhibitInspectorContent";
import { ExhibitSheet } from "@/components/ExhibitSheet";
import { SiteHeader } from "@/components/SiteHeader";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseBulletSegments } from "@/lib/bulletText";
import { cn } from "@/lib/utils";

const HOW_IT_WORKS = [
  {
    step: "1. Plan",
    body: "Turns your market topic, region, and time period into 3–5 search queries aimed at official statistics, filings, and established research reports.",
  },
  {
    step: "2. Search",
    body: "Deduplicates URLs, blocks private/local networks, extracts up to 10 public pages, chunks passages, and runs up to 2 gap-check rounds when facts are missing.",
  },
  {
    step: "3. Verify",
    body: "Checks every quote verbatim in code, confirms exact digits, scale, and currency, then runs a second zero-temperature pass on unit, year, and geography.",
  },
  {
    step: "4. Write",
    body: "Composes one A4 brief strictly from verified exhibit IDs, then scans the finished text to strip any number lacking a valid citation.",
  },
] as const;

const LIMITATIONS = [
  {
    title: "No estimation or derived math",
    detail: "If two sources do not report a growth rate or market total directly, the agent leaves it out instead of calculating or interpolating.",
  },
  {
    title: "Public web access only",
    detail: "Paywalled industry reports, login-gated portals, and offline subscription databases cannot be read.",
  },
  {
    title: "Strict free-tier run caps",
    detail: "Each run stops at 8 search queries, 10 extracted pages, 60,000 LLM tokens, or 360 seconds to protect free-tier credits.",
  },
  {
    title: "Zero temperature is not upstream infallibility",
    detail: "Groq runs openai/gpt-oss-120b at temperature 0 (1e-8) to minimize randomness, but an error published by an upstream source remains that publisher's claim.",
  },
  {
    title: "Untrusted-web filtering",
    detail: "Extracted web text is isolated inside data tags and screened for prompt injections; suspect claims are rejected rather than followed.",
  },
  {
    title: "Thin evidence stays thin",
    detail: "Obscure niches or false premises trigger an insufficient-evidence report instead of a padded summary.",
  },
] as const;

export function LandingPage() {
  const navigate = useNavigate();
  const [topicInput, setTopicInput] = React.useState("");
  const [activeClaimId, setActiveClaimId] = React.useState<string>(
    FICTIONAL_SAMPLE_BRIEF.verifiedClaims[0].id
  );
  const [mobileSheetOpen, setMobileSheetOpen] = React.useState(false);

  const claimsById = React.useMemo(
    () => new Map(FICTIONAL_SAMPLE_BRIEF.verifiedClaims.map((c) => [c.id, c])),
    []
  );
  const claimsByExhibit = React.useMemo(() => {
    const map = new Map<string, VerifiedClaim[]>();
    for (const c of FICTIONAL_SAMPLE_BRIEF.verifiedClaims) {
      const list = map.get(c.exhibitCode) ?? [];
      list.push(c);
      map.set(c.exhibitCode, list);
    }
    return map;
  }, []);

  const activeClaim =
    claimsById.get(activeClaimId) ?? FICTIONAL_SAMPLE_BRIEF.verifiedClaims[0];

  const sampleBullets: BriefBullet[] = React.useMemo(
    () => [
      FICTIONAL_SAMPLE_BRIEF.sections.summary[0],
      FICTIONAL_SAMPLE_BRIEF.sections.summary[1],
      FICTIONAL_SAMPLE_BRIEF.sections.keyPlayers[0],
      FICTIONAL_SAMPLE_BRIEF.sections.risks[0],
    ],
    []
  );

  const handleLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = topicInput.trim();
    if (!cleaned) {
      navigate("/research");
      return;
    }
    navigate(`/research?topic=${encodeURIComponent(cleaned)}`);
  };

  const handleSelectExhibit = (claimId: string) => {
    setActiveClaimId(claimId);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileSheetOpen(true);
    }
  };

  const rejectedSamples = FICTIONAL_SAMPLE_BRIEF.rejectedClaims;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--canvas)] text-[var(--ink)]">
      <SiteHeader mode="landing" />

      <main id="main-content" className="flex-1">
        {/* Opening Band + Working Topic Launcher */}
        <section className="mx-auto max-w-[1120px] px-4 sm:px-6 pt-8 sm:pt-12 pb-7">
          <h1 className="max-w-3xl text-3xl sm:text-5xl font-semibold tracking-[-0.025em] leading-[1.08] text-balance text-[var(--ink)]">
            Market briefs where every figure opens its source.
          </h1>
          <p className="mt-3 max-w-2xl text-base sm:text-lg text-[var(--ink-muted)] leading-relaxed">
            Zero-temperature live web research. Every number is matched to a verbatim quote in code, checked for unit, year, and geography, and formatted as one printable A4 brief.
          </p>

          <form
            onSubmit={handleLaunch}
            className="mt-5 flex flex-col sm:flex-row gap-2.5 max-w-2xl"
          >
            <label htmlFor="landing-topic" className="sr-only">
              Enter a market topic to research
            </label>
            <Input
              id="landing-topic"
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value)}
              maxLength={180}
              placeholder="Enter a market topic, e.g. Global grid-scale battery storage"
              className="h-11 bg-[var(--surface)]"
            />
            <Button type="submit" className="h-11 px-5 shrink-0">
              <span>Start research</span>
              <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>
        </section>

        {/* Interactive Fictional Sample Excerpt (Focal Moment in First Viewport) */}
        <section
          aria-label="Interactive fictional sample brief demonstration"
          className="mx-auto max-w-[1120px] px-4 sm:px-6 pb-8"
        >
          <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-4 sm:px-6 py-2.5 text-xs sm:text-sm">
              <div className="flex items-start sm:items-center gap-2 text-[var(--ink)] font-medium">
                <InformationCircleIcon
                  className="h-4 w-4 shrink-0 text-[var(--accent)] mt-0.5 sm:mt-0"
                  aria-hidden="true"
                />
                <span>{FICTIONAL_SAMPLE_BRIEF.sampleNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => navigate("/research?sample=1")}
                className="font-semibold text-[var(--accent)] hover:underline whitespace-nowrap cursor-pointer"
              >
                Open full sample in workspace
              </button>
            </div>

            <div className="grid lg:grid-cols-[1.3fr_1fr]">
              {/* Excerpt Column */}
              <article className="p-5 sm:p-6 lg:border-r lg:border-[var(--border)] space-y-5">
                <div className="space-y-4">
                  <div className="border-b border-[var(--border)] pb-3">
                    <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-2">
                      <h2 className="text-lg sm:text-[19px] leading-snug font-semibold tracking-[-0.015em] text-[var(--ink)]">
                        {(() => {
                          const titleMatch = /^(.*?)\s+(\([^)]+\))$/.exec(
                            FICTIONAL_SAMPLE_BRIEF.title
                          );
                          return titleMatch ? (
                            <>
                              {titleMatch[1]}{" "}
                              <span className="whitespace-nowrap">{titleMatch[2]}</span>
                            </>
                          ) : (
                            FICTIONAL_SAMPLE_BRIEF.title
                          );
                        })()}
                      </h2>
                      <span className="mt-0.5 font-mono text-[11px] font-semibold text-[var(--ink-muted)] border border-[var(--border)] bg-[var(--surface-subtle)] rounded px-2 py-0.5 shrink-0">
                        Fictional sample
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-xs text-[var(--ink-muted)] tabular-nums">
                      Scope: {FICTIONAL_SAMPLE_BRIEF.region} · Accessed 2026-12-07
                    </p>
                  </div>

                  {/* Verification Marks Legend (Always icon + text, never color alone) */}
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--ink-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <StatusBadge status="verified" />
                      <span className="mark-verified text-[var(--ink)]">cobalt underline</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <StatusBadge status="conflicting" />
                      <span className="mark-conflict text-[var(--ink)]">dashed underline</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <StatusBadge status="rejected" />
                      <span className="mark-rejected text-[var(--ink)]">struck claim</span>
                    </span>
                  </div>

                  <p className="text-xs text-[var(--ink-muted)]">
                    Click any Exhibit tag below to inspect its exact verbatim quote.
                  </p>

                  <ul className="space-y-3">
                    {sampleBullets.map((bullet) => {
                      const segments = parseBulletSegments(
                        bullet,
                        claimsById,
                        claimsByExhibit
                      );
                      return (
                        <li
                          key={bullet.id}
                          className="flex items-start gap-2.5 text-[15px] leading-relaxed text-[var(--ink)]"
                        >
                          <span
                            aria-hidden="true"
                            className="mt-2.5 h-1.5 w-1.5 rounded-full bg-[var(--ink-muted)] shrink-0"
                          />
                          <div>
                            {segments.map((seg, idx) => {
                              if (seg.kind === "text") {
                                return <span key={idx}>{seg.text}</span>;
                              }
                              if (seg.kind === "figure") {
                                return (
                                  <span
                                    key={idx}
                                    className={
                                      seg.status === "conflicting"
                                        ? "mark-conflict"
                                        : "mark-verified"
                                    }
                                  >
                                    {seg.text}
                                  </span>
                                );
                              }
                              if (seg.kind === "redacted") {
                                return <span key={idx}>{seg.text}</span>;
                              }
                              const isActive = activeClaim.id === seg.claimId;
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => handleSelectExhibit(seg.claimId)}
                                  aria-pressed={isActive}
                                  aria-label={`Inspect Exhibit ${seg.exhibitCode} from ${seg.publisher}`}
                                  className={cn(
                                    "ms-1 inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none whitespace-nowrap transition-colors cursor-pointer",
                                    isActive
                                      ? "border-[var(--accent-btn)] bg-[var(--accent-btn)] text-[var(--accent-ink)]"
                                      : seg.status === "conflicting"
                                        ? "border-[var(--conflict-border)] bg-[var(--conflict-tint)] text-[var(--conflict)]"
                                        : "border-[var(--border)] bg-[var(--accent-tint)] text-[var(--accent)] hover:border-[var(--accent)]"
                                  )}
                                >
                                  Exhibit {seg.exhibitCode}
                                </button>
                              );
                            })}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* Struck Rejected Draft Examples */}
                <div className="border-t border-[var(--border)] pt-3.5 space-y-2.5">
                  <div className="text-xs font-semibold text-[var(--ink-muted)]">
                    Sample claims rejected by pipeline (fictional)
                  </div>
                  <ul className="divide-y divide-[var(--border)]/70">
                    {rejectedSamples.map((rj) => (
                      <li
                        key={rj.id}
                        className="grid grid-cols-[auto_1fr] sm:grid-cols-[auto_auto_1fr] items-baseline justify-items-start gap-x-2.5 gap-y-1 py-2 first:pt-0 last:pb-0 text-xs sm:text-sm"
                      >
                        <StatusBadge status="rejected" className="w-fit shrink-0" />
                        <span className="mark-rejected font-semibold text-[var(--ink)]">
                          {rj.value}
                        </span>
                        <span className="col-span-2 sm:col-span-1 text-[var(--ink-muted)]">
                          {rj.reason}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>

              {/* Desktop Docked Live Exhibit Inspector */}
              <aside
                aria-label="Fictional sample source quote inspector"
                aria-live="polite"
                className="hidden lg:block p-6 bg-[var(--surface)]"
              >
                <div className="mb-3 flex items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
                  <span>Fictional sample quote</span>
                  <span className="font-mono text-[11px]">example.invalid</span>
                </div>
                <ExhibitInspectorContent
                  claim={activeClaim}
                  allClaims={FICTIONAL_SAMPLE_BRIEF.verifiedClaims}
                  onSelectClaim={setActiveClaimId}
                />
              </aside>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section
          id="how-it-works"
          className="mx-auto max-w-[1120px] px-4 sm:px-6 pt-14 pb-6"
        >
          <h2 className="text-2xl font-semibold tracking-[-0.015em] text-[var(--ink)] mb-5">
            How it works
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8 border-t border-[var(--border)] pt-6">
            {HOW_IT_WORKS.map((item) => (
              <div key={item.step} className="space-y-1.5">
                <h3 className="text-base font-semibold text-[var(--ink)]">{item.step}</h3>
                <p className="text-sm leading-relaxed text-[var(--ink-muted)]">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Honest limitations */}
        <section
          id="limitations"
          className="mx-auto max-w-[1120px] px-4 sm:px-6 pt-12 pb-10"
        >
          <h2 className="text-2xl font-semibold tracking-[-0.015em] text-[var(--ink)] mb-5">
            Honest limitations
          </h2>
          <dl className="grid md:grid-cols-2 gap-x-10 gap-y-5 border-t border-[var(--border)] pt-6">
            {LIMITATIONS.map((item) => (
              <div
                key={item.title}
                className="border-b border-[var(--border)]/70 pb-4"
              >
                <dt className="text-sm font-semibold text-[var(--ink)]">{item.title}</dt>
                <dd className="mt-1 text-sm text-[var(--ink-muted)] leading-relaxed">
                  {item.detail}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Closing Action Strip */}
        <section className="mx-auto max-w-[1120px] px-4 sm:px-6 pt-6 pb-14">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[var(--border)] pt-8">
            <div>
              <h2 className="text-xl font-semibold text-[var(--ink)]">
                Verify a market topic with openable sources.
              </h2>
              <p className="mt-1 text-sm text-[var(--ink-muted)]">
                Inspect every kept claim, every rejected claim, and print as one A4 page.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => navigate("/research")}
              className="shrink-0"
            >
              <span>Start research</span>
              <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-[1120px] px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-[var(--ink-muted)]">
          <span>Research Brief Agent · Groq openai/gpt-oss-120b · Temperature 0</span>
          <span>Tavily search &amp; extract · Printable one-page A4</span>
        </div>
      </footer>

      {/* Mobile/Tablet Slide-Over Sheet when clicking Exhibits below lg */}
      <ExhibitSheet
        open={mobileSheetOpen}
        onOpenChange={setMobileSheetOpen}
        claim={activeClaim}
        allClaims={FICTIONAL_SAMPLE_BRIEF.verifiedClaims}
        onSelectClaim={setActiveClaimId}
      />
    </div>
  );
}
