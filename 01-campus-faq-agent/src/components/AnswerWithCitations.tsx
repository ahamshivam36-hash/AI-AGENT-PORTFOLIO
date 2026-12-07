import type { SourceCitation } from '@shared/types';
import type { PassageInspectionTarget } from '@/components/SourcePassageSheet';

interface AnswerWithCitationsProps {
  answer: string;
  sources: SourceCitation[];
  onSelectSource: (target: PassageInspectionTarget) => void;
}

export function AnswerWithCitations({
  answer,
  sources,
  onSelectSource,
}: AnswerWithCitationsProps) {
  const sourceById = new Map(sources.map((s) => [s.chunkId, s]));
  const parts = answer.split(/(\[\s*[A-Z0-9]{2,12}-\d{1,3}\s*\])/g);

  return (
    <p className="text-[15px] leading-[1.6] text-ink max-w-[66ch] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
      {parts.map((part, index) => {
        const match = part.match(/^\[\s*([A-Z0-9]{2,12}-\d{1,3})\s*\]$/);
        if (!match) {
          return <span key={index}>{part}</span>;
        }
        const chunkId = match[1].trim().toUpperCase();
        const found = sourceById.get(chunkId);
        if (!found) {
          return (
            <span key={index} className="font-mono text-xs font-semibold">
              {part}
            </span>
          );
        }
        return (
          <button
            key={index}
            type="button"
            onClick={() => onSelectSource({ ...found, cited: true })}
            title={`Open source ${chunkId}: ${found.sectionTitle}`}
            className="mx-0.5 inline-flex items-center rounded-[2px] border border-verified-border bg-verified-bg px-1.5 py-0.5 font-mono text-xs font-semibold text-verified hover:opacity-85 align-baseline"
          >
            [{chunkId}]
          </button>
        );
      })}
    </p>
  );
}
