import { useMemo, useState } from 'react'
import {
  CheckCircleIcon,
  ExclamationTriangleIcon,
  LockClosedIcon,
} from '@heroicons/react/20/solid'
import { StarIcon as StarSolid } from '@heroicons/react/24/solid'
import { StarIcon as StarOutline } from '@heroicons/react/24/outline'
import { Badge } from '@/components/ui/badge'
import { DEFAULT_REVIEWS, HERO_PREVIEW_IDS } from '@/data/reviews'
import { analyseReviewDeterministic } from '@/lib/analyser'
import { cn } from '@/lib/utils'
import { EDGE_CASE_LABELS, THEME_META } from '@/types/review'

export function HeroPreviewCard() {
  const samples = useMemo(() => {
    return HERO_PREVIEW_IDS.map((id) =>
      DEFAULT_REVIEWS.find((r) => r.id === id),
    )
      .filter((r): r is NonNullable<typeof r> => Boolean(r))
      .map((raw) => analyseReviewDeterministic(raw))
  }, [])

  const [selectedIndex, setSelectedIndex] = useState(0)
  const active = samples[selectedIndex] ?? samples[0]
  if (!active) return null

  const themeMeta = THEME_META[active.theme]

  const sampleLabels = samples.map((s) => {
    if (s.isSarcastic) return `Sarcastic ${s.rating}★`
    if (s.edgeCase === 'refund_demand') return `Refund Demand ${s.rating}★`
    return `Mixed ${s.rating}★`
  })

  return (
    <div className="rounded-xl border border-[#24574B] bg-[#0B2620] p-4 text-[#F4F7F5] shadow-[0_18px_40px_-14px_rgba(4,16,13,0.55)] sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#214E43] pb-3">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-medium text-[#CBE0D6] tabular-nums">
            Live Triage Preview
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#D19B38]/40 bg-[#2C2412] px-2 py-0.5 text-[11px] font-medium text-[#F5D082]">
            <LockClosedIcon className="size-3" aria-hidden="true" />
            Pending HITL
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Sample guest reviews">
          {samples.map((s, idx) => {
            const isSelected = idx === selectedIndex
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedIndex(idx)}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                  isSelected
                    ? 'border-[#D19B38] bg-[#D19B38] text-[#10211C]'
                    : 'border-[#2B6255] bg-[#11382F] text-[#CBE0D6] hover:bg-[#17483D]',
                )}
              >
                {sampleLabels[idx]}
              </button>
            )
          })}
        </div>
      </div>

      {/* Original Customer Review */}
      <div className="mt-4 rounded-lg border border-[#214E43] bg-[#0F3129] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-medium text-[#A8C8BA] tabular-nums">
              {active.id}
            </span>
            <span className="text-xs font-semibold text-[#F4F7F5]">
              {active.venue}
            </span>
            <span className="text-xs text-[#A8C8BA]">· {active.source}</span>
          </div>

          <div className="flex items-center gap-0.5" aria-label={`${active.rating} out of 5 stars`}>
            {[1, 2, 3, 4, 5].map((star) =>
              star <= active.rating ? (
                <StarSolid key={star} className="size-3.5 text-[#E3AA42]" aria-hidden="true" />
              ) : (
                <StarOutline key={star} className="size-3.5 text-[#497569]" aria-hidden="true" />
              ),
            )}
          </div>
        </div>

        <p className="mt-2 text-sm leading-relaxed text-[#E7F0EB]">
          “{active.text}”
        </p>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <Badge
            variant="outline"
            className="border-white/15 bg-white/10 text-[11px] text-[#F4F7F5]"
          >
            <span
              className="size-1.5 rounded-full"
              style={{ backgroundColor: themeMeta.color }}
              aria-hidden="true"
            />
            {active.theme}
          </Badge>
          <Badge
            variant="outline"
            className={cn(
              'text-[11px] tabular-nums',
              active.sentiment === 'negative'
                ? 'border-[#F19498]/40 bg-[#4A171B] text-[#FAD4D6]'
                : 'border-[#EED49B]/40 bg-[#433011] text-[#F7DFAA]',
            )}
          >
            {active.sentiment.charAt(0).toUpperCase() + active.sentiment.slice(1)} (
            {active.sentimentScore > 0 ? `+${active.sentimentScore}` : active.sentimentScore})
          </Badge>
          {active.isSarcastic ? (
            <Badge
              variant="outline"
              className="border-[#9DB5EB]/40 bg-[#1B2B4B] text-[11px] text-[#D7E3FC]"
            >
              Sarcastic detected
            </Badge>
          ) : null}
          {active.edgeCase ? (
            <Badge
              variant="outline"
              className="border-[#EED49B]/40 bg-[#3B2A10] text-[11px] text-[#F7DFAA]"
            >
              {EDGE_CASE_LABELS[active.edgeCase]}
            </Badge>
          ) : null}
        </div>
      </div>

      {/* Drafted Safe Response + Eval Checks */}
      <div className="mt-3 rounded-lg border border-[#D5DED8] bg-[#FFFFFF] p-3.5 text-[#10211C]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#11382F]">
            Drafted Brand-Safe Reply
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {[active.evalResult.tone, active.evalResult.politeness, active.evalResult.grounding].map(
              (criterion) => {
                const isPass = criterion.status === 'pass'
                return (
                  <span
                    key={criterion.label}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium',
                      isPass
                        ? 'border-[#B7DFC8] bg-[#E6F4EC] text-[#146C43]'
                        : 'border-[#EED49B] bg-[#FDF4DF] text-[#7A510D]',
                    )}
                  >
                    {isPass ? (
                      <CheckCircleIcon className="size-3" aria-hidden="true" />
                    ) : (
                      <ExclamationTriangleIcon className="size-3" aria-hidden="true" />
                    )}
                    {criterion.label}
                  </span>
                )
              },
            )}
          </div>
        </div>

        <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-[#2C3F38]">
          {active.draftReply}
        </p>

        {active.evalResult.flags.length > 0 ? (
          <p className="mt-2 rounded-md border border-[#EED49B] bg-[#FDF4DF] px-2.5 py-1.5 text-[11px] font-medium text-[#7A510D]">
            HITL Notice: {active.evalResult.flags[0]}
          </p>
        ) : null}
      </div>
    </div>
  )
}
