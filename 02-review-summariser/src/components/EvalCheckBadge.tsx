import { useState } from 'react'
import {
  CheckCircleIcon,
  ChevronDownIcon,
  ExclamationTriangleIcon,
  ShieldExclamationIcon,
} from '@heroicons/react/20/solid'
import { cn } from '@/lib/utils'
import type { EvalStatus, PromptEvalResult } from '@/types/review'

interface EvalCheckBadgeProps {
  evalResult: PromptEvalResult
  defaultExpanded?: boolean
  compact?: boolean
}

function getStatusColors(status: EvalStatus): {
  pill: string
  dot: string
  label: string
} {
  if (status === 'pass') {
    return {
      pill: 'border-[#B7DFC8] bg-[#E6F4EC] text-[#146C43]',
      dot: 'bg-[#146C43]',
      label: 'Pass',
    }
  }
  if (status === 'warn') {
    return {
      pill: 'border-[#EED49B] bg-[#FDF4DF] text-[#7A510D]',
      dot: 'bg-[#B47B1E]',
      label: 'Notice',
    }
  }
  return {
    pill: 'border-[#F1C1C4] bg-[#FCEBEC] text-[#9B2226]',
    dot: 'bg-[#9B2226]',
    label: 'Flagged',
  }
}

export function EvalCheckBadge({
  evalResult,
  defaultExpanded = false,
  compact = false,
}: EvalCheckBadgeProps) {
  const [expanded, setExpanded] = useState(defaultExpanded)

  const overallColors = getStatusColors(evalResult.overall)
  const overallLabel =
    evalResult.overall === 'pass'
      ? `Prompt Eval: ${evalResult.passedCount}/3 Pass`
      : evalResult.overall === 'warn'
        ? `Prompt Eval: Review Notice`
        : `Prompt Eval: Flagged`

  const Icon =
    evalResult.overall === 'pass'
      ? CheckCircleIcon
      : evalResult.overall === 'warn'
        ? ExclamationTriangleIcon
        : ShieldExclamationIcon

  const criteria = [evalResult.tone, evalResult.politeness, evalResult.grounding]

  return (
    <div className="flex flex-col items-end">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
          overallColors.pill,
          compact && 'px-2 py-0.5 text-[11px]',
        )}
      >
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="tabular-nums">{overallLabel}</span>
        <ChevronDownIcon
          className={cn(
            'size-3.5 shrink-0 transition-transform duration-150',
            expanded && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {expanded ? (
        <div
          className="mt-2 w-full rounded-lg border border-border bg-[#F8FAF8] p-3 text-left text-xs"
          role="region"
          aria-label="Prompt evaluation details"
        >
          <div className="mb-2 flex items-center justify-between gap-2 border-b border-border/70 pb-1.5">
            <span className="font-semibold text-[#10211C]">
              Prompt Evaluation Check
            </span>
            <span className="font-mono text-[11px] font-medium text-[#4D625A] tabular-nums">
              Score {evalResult.score}/100
            </span>
          </div>
          <ul className="space-y-1.5">
            {criteria.map((c) => {
              const colors = getStatusColors(c.status)
              return (
                <li key={c.label} className="flex items-start gap-2">
                  <span
                    className={cn(
                      'mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold',
                      colors.pill,
                    )}
                  >
                    <span
                      className={cn('size-1.5 rounded-full', colors.dot)}
                      aria-hidden="true"
                    />
                    {c.label}: {colors.label}
                  </span>
                  <span className="leading-snug text-[#3E524B]">{c.detail}</span>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
