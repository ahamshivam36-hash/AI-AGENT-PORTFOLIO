import { DocumentTextIcon } from '@heroicons/react/24/outline';
import type { SourceCitation } from '@shared/types';
import type { PassageInspectionTarget } from '@/components/SourcePassageSheet';

interface CitationChipsProps {
  sources: SourceCitation[];
  onSelectSource: (target: PassageInspectionTarget) => void;
}

export function CitationChips({ sources, onSelectSource }: CitationChipsProps) {
  if (sources.length === 0) return null;

  return (
    <div
      className="flex flex-wrap gap-2 pt-3 border-t border-stone"
      aria-label="Source citations"
    >
      {sources.map((source) => (
        <button
          key={source.chunkId}
          type="button"
          onClick={() =>
            onSelectSource({
              ...source,
              cited: true,
            })
          }
          className="inline-flex items-center gap-1.5 rounded-[2px] border border-verified-border bg-verified-bg px-2.5 py-2 text-xs font-semibold text-verified hover:opacity-85 transition-opacity min-h-[38px] text-left max-w-full"
        >
          <DocumentTextIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="font-mono shrink-0 whitespace-nowrap">
            [{source.chunkId}]
          </span>
          <span className="min-w-0 truncate max-w-[180px] sm:max-w-[260px]">
            {source.sectionTitle}
          </span>
          <span className="font-mono opacity-80 shrink-0 whitespace-nowrap">
            p.{source.pageNumber}
          </span>
        </button>
      ))}
    </div>
  );
}
