import { useState } from 'react';
import { ChevronDownIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import type { ScoreEntry } from '@shared/types';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import type { PassageInspectionTarget } from '@/components/SourcePassageSheet';

interface RetrievalDetailsProps {
  scores: ScoreEntry[];
  threshold: number;
  llmCalled: boolean;
  onSelectChunk: (target: PassageInspectionTarget) => void;
}

export function RetrievalDetails({
  scores,
  threshold,
  llmCalled,
  onSelectChunk,
}: RetrievalDetailsProps) {
  const [open, setOpen] = useState(false);

  if (scores.length === 0) return null;
  const topScore = scores[0]?.score ?? 0;
  const thresholdPct = Math.min(98, Math.max(2, threshold * 100));

  // Assign vertical lane (0 = top, 1 = bottom) when neighboring markers are close horizontally
  const placedPositions = scores.map((entry) =>
    Math.min(96, Math.max(4, entry.score * 100))
  );
  const lanes: number[] = [];
  for (let i = 0; i < placedPositions.length; i++) {
    let lane = 0;
    for (let j = 0; j < i; j++) {
      if (lanes[j] === lane && Math.abs(placedPositions[i] - placedPositions[j]) < 4.5) {
        lane = lane === 0 ? 1 : 0;
      }
    }
    lanes.push(lane);
  }
  const hasTwoLanes = lanes.some((l) => l === 1);

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="mt-3 border border-stone bg-canvas"
    >
      <CollapsibleTrigger className="flex flex-wrap w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs font-semibold text-ink hover:bg-rail transition-colors min-h-[40px]">
        <span className="inline-flex items-center gap-1.5">
          {open ? (
            <ChevronDownIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronRightIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>Retrieval details</span>
        </span>
        <span className="font-mono text-xs font-medium text-ink-muted tabular-nums">
          Top {topScore.toFixed(2)} · Cutoff {threshold.toFixed(2)} ·{' '}
          {llmCalled ? 'LLM called' : 'LLM skipped'}
        </span>
      </CollapsibleTrigger>

      <CollapsibleContent className="border-t border-stone p-3 space-y-3 bg-surface">
        {/* Calibrated cosine similarity threshold rail */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono text-ink-muted tabular-nums">
            <span>0.00</span>
            <span>Cutoff {threshold.toFixed(2)}</span>
            <span>1.00</span>
          </div>
          <div
            className={`relative border border-stone bg-rail ${hasTwoLanes ? 'h-10' : 'h-7'}`}
            role="img"
            aria-label={`Cosine similarity scale from 0 to 1 with cutoff at ${threshold.toFixed(2)} and top score ${topScore.toFixed(2)}`}
          >
            <div
              className="absolute top-[-3px] bottom-[-3px] w-[2px] bg-cutoff-pin z-10"
              style={{ left: `${thresholdPct}%` }}
            />
            {scores.map((entry, idx) => {
              const leftPct = placedPositions[idx];
              const isAbove = entry.aboveThreshold;
              const topClass = hasTwoLanes
                ? lanes[idx] === 0
                  ? 'top-[28%]'
                  : 'top-[72%]'
                : 'top-1/2';

              return (
                <div
                  key={entry.chunkId}
                  style={{ left: `${leftPct}%` }}
                  title={`${entry.chunkId}: ${entry.score.toFixed(2)}`}
                  className={`absolute ${topClass} -translate-x-1/2 -translate-y-1/2 h-4 w-4 rounded-[2px] flex items-center justify-center text-xs leading-none font-mono font-bold transition-transform duration-200 ease-calibrate ${
                    entry.cited
                      ? 'bg-enamel text-on-enamel border border-enamel z-20'
                      : isAbove
                        ? 'bg-surface text-ink border border-verified-border z-10'
                        : 'bg-canvas text-ink-muted border border-dashed border-stone-strong'
                  }`}
                >
                  {idx + 1}
                </div>
              );
            })}
          </div>
          <div className="text-xs text-ink-muted">
            Solid fill: cited · Outlined: above cutoff · Dashed: below cutoff · Amber line: cutoff
          </div>
        </div>

        {/* Retrieved chunks list */}
        <div className="divide-y divide-stone border border-stone">
          {scores.map((entry, idx) => (
            <div
              key={entry.chunkId}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs bg-surface"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-ink-muted tabular-nums">
                    #{idx + 1}
                  </span>
                  <span className="font-mono font-semibold text-ink">
                    {entry.chunkId}
                  </span>
                  <span className="break-words [overflow-wrap:anywhere] font-medium text-ink">
                    {entry.sectionTitle}
                  </span>
                </div>
                <div className="mt-0.5 font-mono text-xs text-ink-muted truncate">
                  {entry.fileName} · p.{entry.pageNumber}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`font-mono text-xs font-semibold px-2 py-0.5 border rounded-[2px] tabular-nums ${
                    entry.cited
                      ? 'border-verified-border bg-verified-bg text-verified'
                      : entry.aboveThreshold
                        ? 'border-stone bg-rail text-ink'
                        : 'border-refusal-border bg-refusal-bg text-refusal-ink'
                  }`}
                >
                  {entry.score.toFixed(2)}{' '}
                  {entry.cited
                    ? 'Cited'
                    : entry.aboveThreshold
                      ? 'Above'
                      : 'Below'}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectChunk({ ...entry })}
                  className="text-xs font-semibold text-verified underline hover:opacity-80 min-h-[38px] px-2 inline-flex items-center"
                >
                  View
                </button>
              </div>
            </div>
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
