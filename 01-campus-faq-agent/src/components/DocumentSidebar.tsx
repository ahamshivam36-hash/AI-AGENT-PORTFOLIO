import { useState } from 'react';
import {
  BookOpenIcon,
  DocumentTextIcon,
  MagnifyingGlassIcon,
} from '@heroicons/react/24/outline';
import type { DocumentsApiResponse, StarterQuestion } from '@shared/types';

interface DocumentSidebarProps {
  docsData: DocumentsApiResponse | null;
  loading: boolean;
  hideHeader?: boolean;
  onSelectStarter?: (question: string) => void;
}

export function DocumentSidebar({
  docsData,
  loading,
  hideHeader = false,
  onSelectStarter,
}: DocumentSidebarProps) {
  const [filterText, setFilterText] = useState('');

  const starterByCode = new Map<string, StarterQuestion>();
  if (docsData) {
    for (const s of docsData.starterQuestions) {
      if (s.kind === 'answerable' && !starterByCode.has(s.docCode)) {
        starterByCode.set(s.docCode, s);
      }
    }
  }

  const normalizedFilter = filterText.trim().toLowerCase();
  const visibleDocuments =
    docsData?.documents.filter((doc) => {
      if (!normalizedFilter) return true;
      return (
        doc.docTitle.toLowerCase().includes(normalizedFilter) ||
        doc.fileName.toLowerCase().includes(normalizedFilter) ||
        doc.docCode.toLowerCase().includes(normalizedFilter)
      );
    }) ?? [];

  const showFilter = (docsData?.documents.length ?? 0) > 8;

  return (
    <div className="flex h-full flex-col bg-rail text-ink">
      {!hideHeader || showFilter ? (
        <div className="border-b border-stone px-4 py-3.5 space-y-2.5">
          {!hideHeader ? (
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink">
                <BookOpenIcon className="h-4 w-4 text-verified shrink-0" aria-hidden="true" />
                <span>Indexed documents</span>
              </div>
              <p className="mt-1 text-xs text-ink-muted leading-snug">
                Fictional Kaveri College CSE corpus. Answers only cite passages inside these files.
              </p>
            </div>
          ) : null}

          {showFilter ? (
            <div className="relative">
              <MagnifyingGlassIcon
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filter documents..."
                aria-label="Filter indexed documents"
                className="w-full rounded-[3px] border border-stone-strong bg-surface pl-8 pr-3 py-1.5 text-base sm:text-xs text-ink placeholder:text-ink-muted"
              />
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {loading ? (
          <div className="space-y-2" aria-label="Loading documents">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-16 border border-stone bg-surface/60 animate-pulse"
              />
            ))}
          </div>
        ) : !docsData?.indexed || docsData.documents.length === 0 ? (
          <div className="border border-stone-strong bg-surface p-3 text-xs text-ink-muted">
            No indexed documents found. Run{' '}
            <code className="font-mono font-semibold text-ink">npm run ingest</code>{' '}
            in the project root.
          </div>
        ) : visibleDocuments.length === 0 ? (
          <div className="border border-stone bg-surface p-3 text-xs text-ink-muted">
            No documents match &ldquo;{filterText.trim()}&rdquo;.
          </div>
        ) : (
          visibleDocuments.map((doc) => {
            const linkedStarter = starterByCode.get(doc.docCode);
            return (
              <div
                key={doc.docCode}
                className="border border-stone bg-surface p-3 space-y-1.5"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <span className="font-mono text-xs font-bold bg-enamel text-on-enamel px-1.5 py-0.5 rounded-[2px] shrink-0">
                    {doc.docCode}
                  </span>
                  <span className="text-xs font-bold text-ink leading-snug break-words [overflow-wrap:anywhere]">
                    {doc.docTitle}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 font-mono text-xs text-ink-muted tabular-nums">
                  <span className="inline-flex items-center gap-1 min-w-0">
                    <DocumentTextIcon
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">{doc.fileName}</span>
                  </span>
                  <span className="shrink-0">{doc.chunkCount} ch</span>
                </div>

                {linkedStarter && onSelectStarter ? (
                  <button
                    type="button"
                    onClick={() => onSelectStarter(linkedStarter.question)}
                    className="inline-flex items-center min-h-[34px] py-1 text-left text-xs font-semibold text-verified underline hover:opacity-80"
                  >
                    Insert sample question
                  </button>
                ) : null}
              </div>
            );
          })
        )}
      </div>

      {docsData?.indexed ? (
        <div className="border-t border-stone px-4 py-3 text-xs font-mono text-ink-muted space-y-1 tabular-nums">
          <div className="flex justify-between gap-2">
            <span>Temperature</span>
            <span className="font-semibold text-ink">0.0</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Top-K / Cutoff</span>
            <span className="font-semibold text-ink">
              {docsData.topK} / {docsData.threshold.toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Total chunks</span>
            <span className="font-semibold text-ink">{docsData.totalChunks}</span>
          </div>
          <div className="pt-1 border-t border-stone/70 text-xs leading-snug break-words">
            Model: {docsData.model}
          </div>
        </div>
      ) : null}
    </div>
  );
}
