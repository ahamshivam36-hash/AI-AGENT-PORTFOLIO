import { useMemo } from 'react'
import {
  ArrowDownIcon,
  ArrowRightIcon,
  ArrowUpTrayIcon,
  CheckCircleIcon,
  ShieldCheckIcon,
  Squares2X2Icon,
  XCircleIcon,
} from '@heroicons/react/24/outline'
import { LockClosedIcon } from '@heroicons/react/20/solid'
import { Link } from 'react-router-dom'
import { BrandMark } from '@/components/BrandMark'
import { HeroPreviewCard } from '@/components/HeroPreviewCard'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { DEFAULT_REVIEWS } from '@/data/reviews'
import { analyseBatchDeterministic, computeThemeSummaries } from '@/lib/analyser'
import { cn } from '@/lib/utils'
import { THEME_META } from '@/types/review'

export function LandingPage() {
  const themeDistribution = useMemo(() => {
    const analysed = analyseBatchDeterministic(DEFAULT_REVIEWS)
    return computeThemeSummaries(analysed).sort((a, b) => b.count - a.count)
  }, [])

  return (
    <div className="min-h-screen bg-[#F4F6F4] text-[#10211C]">
      {/* Committed Deep Spruce Hero + Top Bar */}
      <div className="bg-[#11382F] text-[#F4F7F5]">
        <header className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <BrandMark tone="light" to="/" subtitle="Hospitality Guest Feedback Desk" />

          <nav className="flex items-center gap-4 sm:gap-6" aria-label="Primary navigation">
            <a
              href="#pipeline"
              className="hidden text-sm font-medium text-[#CBE0D6] transition-colors hover:text-white sm:inline"
            >
              3-Step Pipeline
            </a>
            <a
              href="#safety"
              className="hidden text-sm font-medium text-[#CBE0D6] transition-colors hover:text-white sm:inline"
            >
              Brand Safety
            </a>
            <Link
              to="/workspace"
              className={cn(
                buttonVariants({ size: 'sm' }),
                'gap-1.5 bg-[#D19B38] px-3.5 font-semibold text-[#10211C] hover:bg-[#E2AE4B]',
              )}
            >
              Open Review Workspace
              <ArrowRightIcon className="size-3.5" aria-hidden="true" />
            </Link>
          </nav>
        </header>

        <section className="mx-auto max-w-7xl px-4 pt-6 pb-14 sm:px-6 sm:pt-10 sm:pb-16 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            {/* Hero Thesis Copy */}
            <div className="space-y-6 lg:col-span-6">
              <h1 className="font-display text-4xl font-semibold tracking-[-0.03em] text-balance text-white sm:text-5xl lg:leading-[1.08]">
                Turn 100 raw reviews into clustered themes and human-approved replies.
              </h1>

              <p className="max-w-[58ch] text-base leading-relaxed text-[#D7E5DE] sm:text-lg">
                Ingest hotel and restaurant reviews, surface sarcastic or high-risk complaints before they slip past automation, and hold every AI-drafted reply in a{' '}
                <strong className="font-semibold text-white">Pending</strong> queue until your team verifies tone, politeness, and grounding.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/workspace"
                  className={cn(
                    buttonVariants({ size: 'lg' }),
                    'h-11 gap-2 rounded-lg bg-[#D19B38] px-5 text-sm font-semibold text-[#10211C] hover:bg-[#E2AE4B]',
                  )}
                >
                  Open Review Workspace
                  <ArrowRightIcon className="size-4" aria-hidden="true" />
                </Link>
                <a
                  href="#pipeline"
                  className="inline-flex h-11 items-center justify-center rounded-lg border border-[#34695C] bg-[#0D2C25] px-4 text-sm font-medium text-[#E5EFEA] transition-colors hover:bg-[#15453A]"
                >
                  See how triage works
                </a>
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-[#225246] pt-5 text-xs sm:grid-cols-4">
                <div>
                  <div className="font-mono text-lg font-semibold text-white tabular-nums">
                    100
                  </div>
                  <div className="text-[#CBE0D6]">Synthetic guest reviews</div>
                </div>
                <div>
                  <div className="font-mono text-lg font-semibold text-white tabular-nums">
                    5
                  </div>
                  <div className="text-[#CBE0D6]">Hospitality themes</div>
                </div>
                <div>
                  <div className="font-mono text-lg font-semibold text-white tabular-nums">
                    0
                  </div>
                  <div className="text-[#CBE0D6]">Auto-approved replies</div>
                </div>
                <div>
                  <div className="font-mono text-lg font-semibold text-white tabular-nums">
                    0.2
                  </div>
                  <div className="text-[#CBE0D6]">Live LLM temp + Demo</div>
                </div>
              </div>
            </div>

            {/* Interactive Micro-Triage Preview */}
            <div className="lg:col-span-6">
              <HeroPreviewCard />
            </div>
          </div>
        </section>
      </div>

      {/* 3-Step Visual Pipeline */}
      <section
        id="pipeline"
        className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8"
      >
        <div className="max-w-2xl space-y-2">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-[#10211C] sm:text-3xl">
            From noisy guest inbox to verified public replies in three controlled steps
          </h2>
          <p className="text-sm leading-relaxed text-[#3E524B] sm:text-base">
            Work out of the box with instant local triage or connect your OpenAI or Gemini API key inside Settings.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 items-stretch gap-3 lg:grid-cols-[1fr_auto_1fr_auto_1fr] lg:gap-4">
          {/* Step 1: Ingest 100 Reviews */}
          <Card className="border border-border bg-white ring-0">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <Badge
                  variant="outline"
                  className="border-[#B7D4CA] bg-[#E5EFEA] font-mono text-[11px] font-semibold text-[#11382F]"
                >
                  Step 1 · Ingest
                </Badge>
                <div className="flex size-9 items-center justify-center rounded-lg bg-[#E5EFEA] text-[#11382F]">
                  <ArrowUpTrayIcon className="size-5" aria-hidden="true" />
                </div>
              </div>
              <CardTitle className="pt-2 font-display text-lg font-semibold text-[#10211C]">
                Ingest 100 Reviews
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col justify-between space-y-4">
              <p className="text-sm leading-relaxed text-[#3E524B]">
                Start immediately with 100 realistic hotel and dining reviews—or upload your own CSV or JSON batch for side-by-side testing.
              </p>

              <div className="space-y-2 rounded-lg border border-border/80 bg-[#F8FAF8] p-3 text-xs">
                <div className="flex items-center justify-between font-mono text-[#10211C]">
                  <span>Meridian Collection</span>
                  <span className="font-semibold tabular-nums">100 rows</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="outline" className="bg-white text-[11px] text-[#3E524B]">
                    Positive · Mixed · Negative
                  </Badge>
                  <Badge variant="outline" className="border-[#C4D0EB] bg-[#EBF0FA] text-[11px] text-[#36497A]">
                    10 Sarcastic
                  </Badge>
                  <Badge variant="outline" className="border-[#EED49B] bg-[#FDF4DF] text-[11px] text-[#7A510D]">
                    11 Edge Cases
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="flex items-center justify-center text-[#546860]" aria-hidden="true">
            <ArrowDownIcon className="size-5 lg:hidden" />
            <ArrowRightIcon className="hidden size-5 lg:block" />
          </div>

          {/* Step 2: Thematic Clustering */}
          <Card className="border border-border bg-white ring-0">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <Badge
                  variant="outline"
                  className="border-[#B9D1E0] bg-[#E8F1F7] font-mono text-[11px] font-semibold text-[#1D4A64]"
                >
                  Step 2 · Cluster
                </Badge>
                <div className="flex size-9 items-center justify-center rounded-lg bg-[#E8F1F7] text-[#255B7A]">
                  <Squares2X2Icon className="size-5" aria-hidden="true" />
                </div>
              </div>
              <CardTitle className="pt-2 font-display text-lg font-semibold text-[#10211C]">
                Thematic Clustering
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col justify-between space-y-4">
              <p className="text-sm leading-relaxed text-[#3E524B]">
                Group every comment into five recurring operational themes, compute sentiment scores, and synthesize executive briefs per theme.
              </p>

              <div className="space-y-2 rounded-lg border border-border/80 bg-[#F8FAF8] p-3 text-xs">
                {themeDistribution.map((t) => {
                  const meta = THEME_META[t.theme]
                  return (
                    <div key={t.theme} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[#10211C]">{t.theme}</span>
                        <span className="font-mono text-[11px] text-[#4D625A] tabular-nums">
                          {t.count}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8E4]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${t.sharePercent}%`,
                            backgroundColor: meta.color,
                          }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          <div className="flex items-center justify-center text-[#546860]" aria-hidden="true">
            <ArrowDownIcon className="size-5 lg:hidden" />
            <ArrowRightIcon className="hidden size-5 lg:block" />
          </div>

          {/* Step 3: Human-in-the-Loop Approval */}
          <Card className="border border-border bg-white ring-0">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <Badge
                  variant="outline"
                  className="border-[#B7DFC8] bg-[#E6F4EC] font-mono text-[11px] font-semibold text-[#146C43]"
                >
                  Step 3 · Verify
                </Badge>
                <div className="flex size-9 items-center justify-center rounded-lg bg-[#E6F4EC] text-[#146C43]">
                  <ShieldCheckIcon className="size-5" aria-hidden="true" />
                </div>
              </div>
              <CardTitle className="pt-2 font-display text-lg font-semibold text-[#10211C]">
                Human-in-the-Loop Approval
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col justify-between space-y-4">
              <p className="text-sm leading-relaxed text-[#3E524B]">
                Every reply starts in Pending state with live Tone, Politeness, and Grounding checks. Approve, edit, regenerate, or reject before export.
              </p>

              <div className="space-y-2 rounded-lg border border-border/80 bg-[#F8FAF8] p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#EED49B] bg-[#FDF4DF] px-2 py-0.5 font-semibold text-[#7A510D]">
                    <LockClosedIcon className="size-3" aria-hidden="true" />
                    Pending
                  </span>
                  <ArrowRightIcon className="size-3.5 text-[#546860]" aria-hidden="true" />
                  <span className="rounded-full border border-[#B7DFC8] bg-[#E6F4EC] px-2 py-0.5 font-semibold text-[#146C43]">
                    Approved
                  </span>
                  <span className="text-[#4D625A]">or</span>
                  <span className="rounded-full border border-[#F1C1C4] bg-[#FCEBEC] px-2 py-0.5 font-semibold text-[#9B2226]">
                    Rejected
                  </span>
                </div>
                <p className="text-[11px] leading-snug text-[#4D625A]">
                  Real-time guardrail flags unapproved refund promises, defensive language, or mismatched venue references.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Brand Safety Comparison Strip */}
      <section
        id="safety"
        className="border-y border-border bg-white py-12 sm:py-14"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-2xl space-y-1.5">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-[#10211C]">
                Built to prevent unapproved promises and tone-deaf replies
              </h2>
              <p className="text-sm text-[#3E524B]">
                See how the Prompt Evaluation Check catches risky automation patterns before anything leaves your desk.
              </p>
            </div>
            <Link
              to="/workspace"
              className={cn(
                buttonVariants({ variant: 'outline' }),
                'gap-1.5 self-start border-[#11382F] font-semibold text-[#11382F] hover:bg-[#E5EFEA]',
              )}
            >
              Inspect all 100 drafts
              <ArrowRightIcon className="size-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[#F1C1C4] bg-[#FFF8F8] p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#9B2226]">
                <XCircleIcon className="size-5 shrink-0" aria-hidden="true" />
                Unchecked Auto-Reply (Flagged by Prompt Eval)
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-[#3E524B]">
                “Dear Sandra, we are so glad you stayed with us! We will immediately issue a{' '}
                <span className="rounded bg-[#FCEBEC] px-1 font-semibold text-[#9B2226]">
                  full refund for night one and a $200 voucher
                </span>{' '}
                and guarantee this will never happen again.”
              </p>
              <p className="mt-3 text-xs font-medium text-[#9B2226]">
                Blocked: Invents unauthorized financial compensation and makes an unverifiable guarantee.
              </p>
            </div>

            <div className="rounded-xl border border-[#B7DFC8] bg-[#F5FBF7] p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#146C43]">
                <CheckCircleIcon className="size-5 shrink-0" aria-hidden="true" />
                Review Summariser Draft (Held in Pending HITL)
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-[#10211C]">
                “Dear Sandra, we are truly sorry that your suite at Harborview Suites was not ready on time and caused you to miss your dinner reservation. Because folio adjustments require private verification, please reach out to our Guest Relations Manager with your confirmation number so we can review your request directly.”
              </p>
              <p className="mt-3 text-xs font-medium text-[#146C43]">
                Safe: Empathetic, grounded in the check-in delay, zero unapproved promises, flagged with a folio verification notice.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Grounded Footer Close */}
      <footer className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-10 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div className="space-y-1">
          <BrandMark tone="dark" to="/" />
          <p className="text-xs text-[#4D625A]">
            Illustrative 100-review dataset (“Meridian Hospitality Collection”) is synthetic for demonstration and CSV/JSON testing.
          </p>
        </div>
        <Link
          to="/workspace"
          className={cn(
            buttonVariants({ size: 'lg' }),
            'gap-2 bg-[#11382F] px-5 font-semibold text-[#F4F7F5] hover:bg-[#0D2C25]',
          )}
        >
          Open Review Workspace
          <ArrowRightIcon className="size-4" aria-hidden="true" />
        </Link>
      </footer>
    </div>
  )
}
