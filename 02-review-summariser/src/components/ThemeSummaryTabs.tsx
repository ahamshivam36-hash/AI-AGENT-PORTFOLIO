import { StarIcon } from '@heroicons/react/24/solid'
import { SparklesIcon } from '@heroicons/react/24/outline'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import {
  THEME_META,
  type AnalysedReview,
  type ReviewTheme,
  type SentimentFilter,
  type ThemeSummary,
} from '@/types/review'

interface ThemeSummaryTabsProps {
  reviews: AnalysedReview[]
  summaries: ThemeSummary[]
  activeTheme: 'all' | ReviewTheme
  onSelectTheme: (theme: 'all' | ReviewTheme) => void
  onFilterBySentiment: (sentiment: SentimentFilter) => void
}

function buildOverallSummary(reviews: AnalysedReview[], summaries: ThemeSummary[]): ThemeSummary {
  const count = reviews.length
  const positiveCount = reviews.filter((r) => r.sentiment === 'positive').length
  const mixedCount = reviews.filter((r) => r.sentiment === 'mixed').length
  const negativeCount = reviews.filter((r) => r.sentiment === 'negative').length
  const sarcasticCount = reviews.filter((r) => r.isSarcastic).length
  const edgeCaseCount = reviews.filter((r) => r.edgeCase !== null).length
  const pendingCount = reviews.filter((r) => r.approvalStatus === 'pending').length
  const approvedCount = reviews.filter((r) => r.approvalStatus === 'approved').length
  const rejectedCount = reviews.filter((r) => r.approvalStatus === 'rejected').length

  const avgRating =
    count > 0
      ? Number((reviews.reduce((s, r) => s + r.rating, 0) / count).toFixed(2))
      : 0
  const avgSentimentScore =
    count > 0
      ? Number((reviews.reduce((s, r) => s + r.sentimentScore, 0) / count).toFixed(2))
      : 0

  const rankedThemes = [...summaries].sort((a, b) => b.count - a.count)
  const lead = rankedThemes[0]
  const lowestTheme = [...summaries]
    .filter((s) => s.count > 0)
    .sort((a, b) => a.avgSentimentScore - b.avgSentimentScore)[0]

  const allPraise = summaries.flatMap((s) => s.topPraiseSignals).slice(0, 3)
  const allIssues = summaries.flatMap((s) => s.topIssueSignals).slice(0, 3)

  const summaryText =
    count === 0
      ? 'No reviews loaded. Upload a CSV/JSON batch or restore the default 100-review dataset.'
      : `Across ${count} guest reviews (${avgRating}★ avg), ${
          lead ? `${lead.theme} carries the highest volume (${lead.count} reviews, ${lead.sharePercent}%)` : 'feedback spans five themes'
        }${
          lowestTheme
            ? `, while ${lowestTheme.theme} posts the sharpest friction (${lowestTheme.avgSentimentScore.toFixed(
                2,
              )} sentiment)`
            : ''
        }. Detected ${sarcasticCount} sarcastic reviews and ${edgeCaseCount} edge cases requiring careful human sign-off before sending.`

  return {
    theme: 'Service & Staff',
    count,
    sharePercent: 100,
    avgRating,
    avgSentimentScore,
    positiveCount,
    mixedCount,
    negativeCount,
    sarcasticCount,
    edgeCaseCount,
    pendingCount,
    approvedCount,
    rejectedCount,
    topPraiseSignals: allPraise,
    topIssueSignals: allIssues,
    executiveSummary: summaryText,
  }
}

export function ThemeSummaryTabs({
  reviews,
  summaries,
  activeTheme,
  onSelectTheme,
  onFilterBySentiment,
}: ThemeSummaryTabsProps) {
  const overall = buildOverallSummary(reviews, summaries)

  function renderPanel(summary: ThemeSummary, isAll: boolean) {
    const total = summary.count || 1
    const posPct = Math.round((summary.positiveCount / total) * 100)
    const mixPct = Math.round((summary.mixedCount / total) * 100)
    const negPct = Math.max(0, 100 - posPct - mixPct)
    const meta = isAll ? null : THEME_META[summary.theme]

    return (
      <Card className="border border-border bg-white ring-0">
        <CardContent className="space-y-4">
          {/* Header metrics row */}
          <div className="flex flex-col gap-3 border-b border-border/70 pb-3.5 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {meta ? (
                  <span
                    className="size-2.5 rounded-full"
                    style={{ backgroundColor: meta.color }}
                    aria-hidden="true"
                  />
                ) : null}
                <h2 className="font-display text-lg font-semibold text-[#10211C]">
                  {isAll ? 'Portfolio Executive Summary' : summary.theme}
                </h2>
                <Badge
                  variant="outline"
                  className="border-border bg-[#F4F6F4] font-mono text-[11px] text-[#3E524B] tabular-nums"
                >
                  {summary.count} reviews · {summary.sharePercent}%
                </Badge>
              </div>
              <p className="text-xs text-[#4D625A]">
                {meta
                  ? meta.description
                  : 'Cross-property synthesis across all five recurring hospitality themes.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
              <div className="rounded-lg border border-border bg-[#F8FAF8] px-3 py-1.5">
                <span className="text-[#4D625A]">Avg Rating </span>
                <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#10211C]">
                  {summary.avgRating.toFixed(2)}
                  <StarIcon className="size-3.5 text-[#C48A22]" aria-hidden="true" />
                </span>
              </div>
              <div className="rounded-lg border border-border bg-[#F8FAF8] px-3 py-1.5">
                <span className="text-[#4D625A]">Sentiment </span>
                <span
                  className={cn(
                    'font-mono font-semibold',
                    summary.avgSentimentScore >= 0.15
                      ? 'text-[#146C43]'
                      : summary.avgSentimentScore <= -0.15
                        ? 'text-[#9B2226]'
                        : 'text-[#7A510D]',
                  )}
                >
                  {summary.avgSentimentScore >= 0
                    ? `+${summary.avgSentimentScore.toFixed(2)}`
                    : summary.avgSentimentScore.toFixed(2)}
                </span>
              </div>
              <div className="rounded-lg border border-border bg-[#F8FAF8] px-3 py-1.5">
                <span className="text-[#4D625A]">Approved </span>
                <span className="font-mono font-semibold text-[#10211C]">
                  {summary.approvedCount}/{summary.count}
                </span>
              </div>
            </div>
          </div>

          {/* Two-column body: AI Executive Summary + Sentiment Breakdown Bar */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-2.5 lg:col-span-7">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#11382F]">
                <SparklesIcon className="size-3.5" aria-hidden="true" />
                AI-Synthesized Executive Summary
              </div>
              <p className="max-w-[72ch] text-sm leading-relaxed text-[#10211C]">
                {summary.executiveSummary}
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                {summary.topPraiseSignals.map((sig) => (
                  <span
                    key={`praise-${sig}`}
                    className="inline-flex items-center rounded-full border border-[#B7DFC8] bg-[#E6F4EC] px-2.5 py-0.5 text-[11px] font-medium text-[#146C43]"
                  >
                    + {sig}
                  </span>
                ))}
                {summary.topIssueSignals.map((sig) => (
                  <span
                    key={`issue-${sig}`}
                    className="inline-flex items-center rounded-full border border-[#F1C1C4] bg-[#FCEBEC] px-2.5 py-0.5 text-[11px] font-medium text-[#9B2226]"
                  >
                    − {sig}
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 rounded-lg border border-border/80 bg-[#F8FAF8] p-3.5 lg:col-span-5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#10211C]">
                  Sentiment Breakdown
                </span>
                <span className="text-[11px] text-[#4D625A]">
                  Click a segment to filter queue
                </span>
              </div>

              {/* Proportional Stacked Bar */}
              <div
                className="flex h-3 w-full overflow-hidden rounded-full bg-[#E2E8E4]"
                role="group"
                aria-label="Sentiment distribution bar"
              >
                {summary.positiveCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => onFilterBySentiment('positive')}
                    title={`Filter to ${summary.positiveCount} positive reviews`}
                    className="h-full bg-[#146C43] transition-opacity hover:opacity-85"
                    style={{ width: `${posPct}%` }}
                    aria-label={`${summary.positiveCount} positive reviews (${posPct}%)`}
                  />
                ) : null}
                {summary.mixedCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => onFilterBySentiment('mixed')}
                    title={`Filter to ${summary.mixedCount} mixed reviews`}
                    className="h-full bg-[#C48A22] transition-opacity hover:opacity-85"
                    style={{ width: `${mixPct}%` }}
                    aria-label={`${summary.mixedCount} mixed reviews (${mixPct}%)`}
                  />
                ) : null}
                {summary.negativeCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => onFilterBySentiment('negative')}
                    title={`Filter to ${summary.negativeCount} negative reviews`}
                    className="h-full bg-[#9B2226] transition-opacity hover:opacity-85"
                    style={{ width: `${negPct}%` }}
                    aria-label={`${summary.negativeCount} negative reviews (${negPct}%)`}
                  />
                ) : null}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 text-xs tabular-nums">
                <button
                  type="button"
                  onClick={() => onFilterBySentiment('positive')}
                  className="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-white"
                >
                  <span className="size-2 shrink-0 rounded-full bg-[#146C43]" aria-hidden="true" />
                  <span className="text-[#3E524B]">Pos</span>
                  <span className="font-mono font-semibold text-[#10211C]">
                    {summary.positiveCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onFilterBySentiment('mixed')}
                  className="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-white"
                >
                  <span className="size-2 shrink-0 rounded-full bg-[#C48A22]" aria-hidden="true" />
                  <span className="text-[#3E524B]">Mix</span>
                  <span className="font-mono font-semibold text-[#10211C]">
                    {summary.mixedCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onFilterBySentiment('negative')}
                  className="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-white"
                >
                  <span className="size-2 shrink-0 rounded-full bg-[#9B2226]" aria-hidden="true" />
                  <span className="text-[#3E524B]">Neg</span>
                  <span className="font-mono font-semibold text-[#10211C]">
                    {summary.negativeCount}
                  </span>
                </button>
              </div>

              {summary.sarcasticCount > 0 || summary.edgeCaseCount > 0 ? (
                <div className="flex flex-wrap gap-2 border-t border-border/70 pt-2 text-[11px] tabular-nums">
                  {summary.sarcasticCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => onFilterBySentiment('sarcastic')}
                      className="rounded-full border border-[#C4D0EB] bg-[#EBF0FA] px-2 py-0.5 font-medium text-[#36497A] hover:bg-[#DFE7F7]"
                    >
                      {summary.sarcasticCount} sarcastic
                    </button>
                  ) : null}
                  {summary.edgeCaseCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => onFilterBySentiment('edge_case')}
                      className="rounded-full border border-[#EED49B] bg-[#FDF4DF] px-2 py-0.5 font-medium text-[#7A510D] hover:bg-[#FAEBCA]"
                    >
                      {summary.edgeCaseCount} edge cases
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <section aria-label="Theme summary breakdown">
      <Tabs
        value={activeTheme}
        onValueChange={(val) => onSelectTheme(val as 'all' | ReviewTheme)}
      >
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 rounded-xl border border-border bg-[#E8EDE9] p-1.5">
          <TabsTrigger
            value="all"
            className="h-8 flex-none rounded-lg px-3 text-xs font-semibold data-active:bg-white data-active:text-[#11382F]"
          >
            All Themes
            <span className="ml-1 rounded-full bg-[#E5EFEA] px-1.5 py-0.5 font-mono text-[11px] text-[#11382F] tabular-nums">
              {reviews.length}
            </span>
          </TabsTrigger>

          {summaries.map((s) => {
            const meta = THEME_META[s.theme]
            return (
              <TabsTrigger
                key={s.theme}
                value={s.theme}
                className="h-8 flex-none rounded-lg px-3 text-xs font-semibold data-active:bg-white data-active:text-[#10211C]"
              >
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: meta.color }}
                  aria-hidden="true"
                />
                <span>{s.theme}</span>
                <span className="ml-1 rounded-full bg-[#F4F6F4] px-1.5 py-0.5 font-mono text-[11px] text-[#3E524B] tabular-nums">
                  {s.count}
                </span>
              </TabsTrigger>
            )
          })}
        </TabsList>

        <TabsContent value="all" className="mt-3">
          {renderPanel(overall, true)}
        </TabsContent>

        {summaries.map((s) => (
          <TabsContent key={s.theme} value={s.theme} className="mt-3">
            {renderPanel(s, false)}
          </TabsContent>
        ))}
      </Tabs>
    </section>
  )
}
