import {
  AdjustmentsHorizontalIcon,
  CheckBadgeIcon,
  ExclamationTriangleIcon,
  PlayIcon,
  SparklesIcon,
  StopIcon,
} from '@heroicons/react/24/outline'
import { StarIcon } from '@heroicons/react/24/solid'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import {
  THEME_META,
  type AnalysedReview,
  type DatasetMeta,
  type LLMSettings,
  type ThemeSummary,
} from '@/types/review'

interface KpiHeaderProps {
  reviews: AnalysedReview[]
  summaries: ThemeSummary[]
  datasetMeta: DatasetMeta
  settings: LLMSettings
  isRunning: boolean
  progressDone: number
  progressTotal: number
  onRunBatch: () => void
  onCancelBatch: () => void
  onOpenSettings: () => void
}

export function KpiHeader({
  reviews,
  summaries,
  datasetMeta,
  settings,
  isRunning,
  progressDone,
  progressTotal,
  onRunBatch,
  onCancelBatch,
  onOpenSettings,
}: KpiHeaderProps) {
  const total = reviews.length
  const analysedCount = reviews.filter((r) => r.isAnalysed).length
  const approvedCount = reviews.filter((r) => r.approvalStatus === 'approved').length
  const pendingCount = reviews.filter((r) => r.approvalStatus === 'pending').length
  const rejectedCount = reviews.filter((r) => r.approvalStatus === 'rejected').length

  const posCount = reviews.filter((r) => r.isAnalysed && r.sentiment === 'positive').length
  const mixCount = reviews.filter((r) => r.isAnalysed && r.sentiment === 'mixed').length
  const negCount = reviews.filter((r) => r.isAnalysed && r.sentiment === 'negative').length

  const topThemeSummary = [...summaries].sort((a, b) => b.count - a.count)[0]
  const topThemeMeta = topThemeSummary ? THEME_META[topThemeSummary.theme] : null

  const approvalPercent = total > 0 ? Math.round((approvedCount / total) * 100) : 0
  const avgRating =
    total > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / total).toFixed(2)
      : '0.00'
  const avgSentiment =
    analysedCount > 0
      ? reviews
          .filter((r) => r.isAnalysed)
          .reduce((sum, r) => sum + r.sentimentScore, 0) / analysedCount
      : 0

  const attentionCount = reviews.filter(
    (r) =>
      r.isAnalysed &&
      (r.isSarcastic || r.evalResult.overall === 'warn' || r.evalResult.overall === 'fail'),
  ).length

  const liveTargetCount =
    settings.mode === 'demo' || settings.liveBatchLimit === 'all'
      ? total
      : Math.min(total, settings.liveBatchLimit)

  const engineLabel =
    settings.mode === 'demo'
      ? 'Deterministic Demo Mode'
      : settings.mode === 'openai'
        ? `OpenAI · ${settings.openaiModel}`
        : `Gemini · ${settings.geminiModel}`

  const batchProgressPct =
    progressTotal > 0 ? Math.round((progressDone / progressTotal) * 100) : 0

  return (
    <section aria-label="KPI and batch analysis controls" className="space-y-4">
      {/* Batch Control Strip */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-[#E8EDE9] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-xl font-semibold tracking-tight text-[#10211C] sm:text-2xl">
              Review Approval Workspace
            </h1>
            <Badge
              variant="outline"
              className="border-[#B7D4CA] bg-white font-mono text-[11px] text-[#11443A]"
            >
              {datasetMeta.name}
            </Badge>
          </div>
          <p className="text-sm text-[#3E524B]">
            {analysedCount === total
              ? `All ${total} reviews clustered and drafted via ${engineLabel}. Every reply stays Pending until human approval.`
              : `${analysedCount} of ${total} reviews analysed. Run Batch Analysis to cluster themes and draft Pending replies.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-white px-3 text-xs font-semibold text-[#10211C] transition-colors hover:bg-[#F8FAF8]"
          >
            <AdjustmentsHorizontalIcon className="size-4 text-[#11382F]" aria-hidden="true" />
            <span>{engineLabel}</span>
            <span className="rounded bg-[#E5EFEA] px-1.5 py-0.5 font-mono text-[10px] text-[#11382F]">
              0.2 temp
            </span>
          </button>

          {isRunning ? (
            <Button
              type="button"
              variant="destructive"
              size="lg"
              onClick={onCancelBatch}
              className="gap-2 font-semibold"
            >
              <StopIcon className="size-4" aria-hidden="true" />
              Cancel ({progressDone}/{progressTotal})
            </Button>
          ) : (
            <Button
              type="button"
              size="lg"
              onClick={onRunBatch}
              className="gap-2 bg-[#11382F] px-4 font-semibold text-[#F4F7F5] hover:bg-[#0D2C25]"
            >
              {settings.mode === 'demo' ? (
                <PlayIcon className="size-4" aria-hidden="true" />
              ) : (
                <SparklesIcon className="size-4" aria-hidden="true" />
              )}
              {analysedCount === total
                ? `Re-run Batch Analysis (${liveTargetCount})`
                : `Run Batch Analysis (${liveTargetCount})`}
            </Button>
          )}
        </div>
      </div>

      {/* Live Batch Progress Bar */}
      {isRunning ? (
        <div
          className="rounded-xl border border-[#B7D4CA] bg-white p-3.5"
          role="status"
          aria-live="polite"
        >
          <div className="mb-2 flex items-center justify-between text-xs font-medium text-[#10211C]">
            <span>
              Analysing batch with {engineLabel}...
            </span>
            <span className="font-mono tabular-nums text-[#11382F]">
              {progressDone} / {progressTotal} ({batchProgressPct}%)
            </span>
          </div>
          <Progress value={batchProgressPct} />
        </div>
      ) : null}

      {/* 4 Live KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Total Reviews */}
        <Card size="sm" className="border border-border ring-0">
          <CardContent className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#4D625A]">
                Total Reviews
              </span>
              <span className="rounded-full bg-[#E8EDE9] px-2 py-0.5 font-mono text-[11px] font-medium text-[#10211C] tabular-nums">
                {analysedCount}/{total} analysed
              </span>
            </div>
            <div className="font-mono text-2xl font-semibold tracking-tight text-[#10211C] tabular-nums">
              {total}
            </div>
            <p className="text-xs text-[#4D625A] tabular-nums">
              <span className="font-semibold text-[#146C43]">{posCount} pos</span>
              {' · '}
              <span className="font-semibold text-[#7A510D]">{mixCount} mix</span>
              {' · '}
              <span className="font-semibold text-[#9B2226]">{negCount} neg</span>
            </p>
          </CardContent>
        </Card>

        {/* Card 2: Top Theme */}
        <Card size="sm" className="border border-border ring-0">
          <CardContent className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#4D625A]">
                Top Theme
              </span>
              {topThemeSummary ? (
                <span className="font-mono text-[11px] font-medium text-[#4D625A] tabular-nums">
                  {topThemeSummary.sharePercent}% share
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              {topThemeMeta ? (
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: topThemeMeta.color }}
                  aria-hidden="true"
                />
              ) : null}
              <span className="truncate font-display text-lg font-semibold text-[#10211C]">
                {topThemeSummary && topThemeSummary.count > 0
                  ? topThemeSummary.theme
                  : 'Pending analysis'}
              </span>
            </div>
            <p className="text-xs text-[#4D625A] tabular-nums">
              {topThemeSummary && topThemeSummary.count > 0
                ? `${topThemeSummary.count} reviews · ${topThemeSummary.avgRating.toFixed(1)}★ avg rating`
                : 'Run batch analysis to cluster'}
            </p>
          </CardContent>
        </Card>

        {/* Card 3: Approval Progress */}
        <Card size="sm" className="border border-border ring-0">
          <CardContent className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#4D625A]">
                Approval Progress
              </span>
              <CheckBadgeIcon className="size-4 text-[#146C43]" aria-hidden="true" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tracking-tight text-[#10211C] tabular-nums">
                {approvedCount}/{total}
              </span>
              <span className="font-mono text-xs font-medium text-[#146C43] tabular-nums">
                ({approvalPercent}%)
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E8EDE9]">
              <div
                className={cn(
                  'h-full rounded-full bg-[#146C43] transition-all duration-300',
                )}
                style={{ width: `${approvalPercent}%` }}
              />
            </div>
            <p className="text-xs text-[#4D625A] tabular-nums">
              {pendingCount} pending · {rejectedCount} rejected
            </p>
          </CardContent>
        </Card>

        {/* Card 4: Avg Rating & HITL Notices */}
        <Card size="sm" className="border border-border ring-0">
          <CardContent className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#4D625A]">
                Rating &amp; Triage Signals
              </span>
              <ExclamationTriangleIcon className="size-4 text-[#B47B1E]" aria-hidden="true" />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-2xl font-semibold tracking-tight text-[#10211C] tabular-nums">
                {avgRating}
              </span>
              <StarIcon className="size-5 text-[#C48A22]" aria-hidden="true" />
              <span className="font-mono text-xs text-[#4D625A] tabular-nums">
                ({avgSentiment >= 0 ? `+${avgSentiment.toFixed(2)}` : avgSentiment.toFixed(2)})
              </span>
            </div>
            <p className="text-xs text-[#4D625A] tabular-nums">
              <span className="font-semibold text-[#7A510D]">{attentionCount}</span> sarcastic or HITL-notice items
            </p>
          </CardContent>
        </Card>
      </div>
    </section>
  )
}
