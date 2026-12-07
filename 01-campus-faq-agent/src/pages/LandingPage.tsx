import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowPathIcon,
  ArrowRightIcon,
  BookOpenIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/outline';
import { AnswerWithCitations } from '@/components/AnswerWithCitations';
import { CitationChips } from '@/components/CitationChips';
import {
  SourcePassageSheet,
  type PassageInspectionTarget,
} from '@/components/SourcePassageSheet';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ApiClientError,
  fetchDocuments,
  fetchLandingExamples,
} from '@/lib/api';
import type {
  DocumentsApiResponse,
  LandingExamplesResponse,
} from '@shared/types';

function formatIngestedDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(parsed);
}

export function LandingPage() {
  const [docsData, setDocsData] = useState<DocumentsApiResponse | null>(null);
  const [examples, setExamples] = useState<LandingExamplesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPassage, setSelectedPassage] =
    useState<PassageInspectionTarget | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadData = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      const [docs, ex] = await Promise.all([
        fetchDocuments(controller.signal),
        fetchLandingExamples(controller.signal),
      ]);
      if (controller.signal.aborted) return;
      setDocsData(docs);
      setExamples(ex);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'ABORTED') {
        return;
      }
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Unable to load indexed corpus details from the server.');
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadData();
    return () => {
      abortRef.current?.abort();
    };
  }, [loadData]);

  const activeThreshold = examples?.threshold ?? docsData?.threshold ?? 0.52;
  const formattedDate = formatIngestedDate(docsData?.ingestedAt);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 bg-enamel text-on-enamel px-4 py-2 text-sm font-bold border border-on-enamel"
      >
        Skip to main content
      </a>

      {/* Corridor Block-Code Spine (full document height on desktop with sticky pinned labels) */}
      <aside
        aria-label="Department corridor index"
        className="bg-spine text-on-enamel-muted border-b-[3px] lg:border-b-0 lg:border-r-[3px] border-brass-rule lg:w-[84px] lg:self-stretch shrink-0"
      >
        <div className="w-full px-4 py-2.5 lg:sticky lg:top-0 lg:h-screen lg:px-1.5 lg:py-7 flex lg:flex-col items-center justify-between">
          <div className="font-mono text-xs font-bold tracking-[0.14em] text-on-enamel lg:[writing-mode:vertical-rl] lg:rotate-180">
            KAVERI CSE · BLOCK A
          </div>

          <div className="hidden lg:flex flex-col items-center gap-5 font-mono text-xs tracking-wider text-on-enamel-muted text-center">
            <span>01 RETRIEVE</span>
            <span>02 GATE {activeThreshold.toFixed(2)}</span>
            <span>03 CITE</span>
          </div>

          <div className="font-mono text-xs font-semibold text-brass-on-enamel tabular-nums">
            T=0.0
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <div className="mx-auto w-full max-w-[1160px] px-4 sm:px-8 lg:px-10 py-6 sm:py-8 space-y-12 flex-1">
          {/* Vitreous Bottle-Green Enamel Hero Plaque */}
          <section
            aria-label="Campus FAQ Agent overview"
            className="enamel-plaque bg-enamel text-on-enamel border border-spine p-6 sm:p-8 lg:px-10 lg:py-8"
          >
            <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/20 pb-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldCheckIcon
                  className="h-5 w-5 text-brass-on-enamel shrink-0"
                  aria-hidden="true"
                />
                <span className="text-sm sm:text-base font-bold tracking-[0.06em] uppercase text-on-enamel truncate">
                  Campus FAQ Agent
                </span>
              </div>

              <nav
                aria-label="Primary navigation"
                className="flex flex-wrap items-center gap-3 sm:gap-5"
              >
                <a
                  href="#how-it-works"
                  className="hidden sm:inline-block text-xs font-semibold text-on-enamel-muted hover:text-on-enamel underline-offset-4 hover:underline"
                >
                  How it works
                </a>
                <a
                  href="#documents"
                  className="hidden sm:inline-block text-xs font-semibold text-on-enamel-muted hover:text-on-enamel underline-offset-4 hover:underline"
                >
                  Indexed documents
                  {docsData?.indexed ? ` (${docsData.documents.length})` : ''}
                </a>
                <ThemeToggle onEnamel />
                <Button asChild variant="chalk" size="default">
                  <Link to="/ask">
                    <span>Ask a question</span>
                    <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              </nav>
            </header>

            <div className="pt-7 sm:pt-9 space-y-6">
              <h1 className="text-[clamp(2rem,4.5vw,3.4rem)] font-extrabold leading-[1.04] tracking-[-0.025em] text-on-enamel max-w-[19ch] [text-wrap:balance]">
                Department rules, cited word for word.
              </h1>

              <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 border-t border-white/20 pt-5">
                <p className="text-base sm:text-[17px] leading-relaxed text-on-enamel-muted max-w-[62ch]">
                  A zero-temperature help desk for admissions, INR fees, exams,
                  attendance, timetables, library borrowing, and hostel rules.
                  Every question stands alone—answered only from indexed
                  department passages, or refused with an honest &ldquo;I
                  don&apos;t know.&rdquo;
                </p>

                <div className="shrink-0 self-start md:self-end border border-brass-badge bg-black/20 px-3 py-1.5 font-mono text-xs font-semibold text-brass-on-enamel">
                  STUDENT PROJECT · FICTIONAL CORPUS
                </div>
              </div>
            </div>
          </section>

          <main id="main-content" className="space-y-14">
            {/* Side-by-Side Real Example */}
            <section aria-labelledby="examples-heading" className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                <h2
                  id="examples-heading"
                  className="text-xl sm:text-2xl font-bold tracking-tight text-ink [text-wrap:balance]"
                >
                  Real grounding and refusal side by side
                </h2>
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  Sample outputs · Threshold {activeThreshold.toFixed(2)} · Top-4 · Temp{'\u00A0'}0.0
                </span>
              </div>

              {loading ? (
                <div
                  className="grid grid-cols-1 lg:grid-cols-2 gap-6"
                  aria-label="Loading examples"
                >
                  <div className="h-64 border border-stone bg-rail/60 animate-pulse" />
                  <div className="h-64 border border-stone bg-rail/60 animate-pulse" />
                </div>
              ) : error ? (
                <div
                  role="alert"
                  className="border border-error-border bg-error-bg p-5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3">
                    <ExclamationTriangleIcon
                      className="h-5 w-5 text-error-ink shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-sm font-bold text-error-ink">
                        Could not reach the backend API
                      </p>
                      <p className="mt-1 text-sm text-error-ink/90 break-words">
                        {error}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="error"
                    onClick={() => void loadData()}
                  >
                    <ArrowPathIcon className="h-4 w-4" aria-hidden="true" />
                    <span>Retry</span>
                  </Button>
                </div>
              ) : !examples?.indexed ? (
                <div className="border border-stone-strong bg-rail p-5 text-sm text-ink space-y-2">
                  <p className="font-bold">
                    No document vector index found on the server yet.
                  </p>
                  <p className="text-ink-muted">
                    Run{' '}
                    <code className="font-mono font-semibold text-ink">
                      npm run ingest
                    </code>{' '}
                    to embed the files in{' '}
                    <code className="font-mono text-ink">/documents</code> and generate
                    live retrieval examples.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Cited Answer Notice Plate */}
                  {examples.answered ? (
                    <article className="border border-stone bg-surface flex flex-col justify-between min-w-0">
                      <div>
                        <div className="bg-enamel text-on-enamel px-4 sm:px-5 py-3 flex items-center justify-between gap-2 font-mono text-xs font-bold tracking-wide">
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <ShieldCheckIcon
                              className="h-4 w-4 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="truncate">SAMPLE · CITED</span>
                          </span>
                          <span className="tabular-nums whitespace-nowrap shrink-0">
                            SCORE {examples.answered.topScore.toFixed(2)}
                          </span>
                        </div>

                        <div className="p-5 sm:p-6 space-y-4">
                          <h3 className="text-lg sm:text-xl font-bold leading-snug text-ink break-words">
                            {examples.answered.question}
                          </h3>
                          <AnswerWithCitations
                            answer={examples.answered.answer}
                            sources={examples.answered.sources}
                            onSelectSource={setSelectedPassage}
                          />
                          <CitationChips
                            sources={examples.answered.sources}
                            onSelectSource={setSelectedPassage}
                          />
                        </div>
                      </div>

                      <div className="px-5 sm:px-6 pb-5 pt-3 border-t border-stone flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                        <span>Sample answer · Click chip for passage</span>
                        <Link
                          to={`/ask?q=${encodeURIComponent(examples.answered.question)}`}
                          className="font-semibold text-verified underline hover:opacity-80 shrink-0"
                        >
                          Try in workspace
                        </Link>
                      </div>
                    </article>
                  ) : null}

                  {/* Honest Refusal Notice Plate */}
                  {examples.refused ? (
                    <article className="border border-refusal-border bg-surface flex flex-col justify-between min-w-0">
                      <div>
                        <div className="bg-refusal-band text-white px-4 sm:px-5 py-3 flex items-center justify-between gap-2 font-mono text-xs font-bold tracking-wide">
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <InformationCircleIcon
                              className="h-4 w-4 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="truncate">SAMPLE · NOT COVERED</span>
                          </span>
                          <span className="tabular-nums whitespace-nowrap shrink-0">
                            SCORE {examples.refused.topScore.toFixed(2)}
                          </span>
                        </div>

                        <div className="p-5 sm:p-6 space-y-4">
                          <h3 className="text-lg sm:text-xl font-bold leading-snug text-ink break-words">
                            {examples.refused.question}
                          </h3>

                          <div className="border border-refusal-border bg-refusal-bg px-4 py-3.5 text-[15px] font-bold leading-relaxed text-refusal-ink">
                            &ldquo;{examples.refused.answer}&rdquo;
                          </div>

                          <p className="text-sm leading-relaxed text-ink-muted max-w-[62ch]">
                            The highest cosine similarity (
                            <span className="font-mono font-semibold text-ink tabular-nums">
                              {examples.refused.topScore.toFixed(2)}
                            </span>
                            ) stayed below the{' '}
                            <span className="font-mono font-semibold text-ink tabular-nums">
                              {examples.refused.threshold.toFixed(2)}
                            </span>{' '}
                            cutoff, so the system refused immediately without
                            invoking the language model.
                          </p>
                        </div>
                      </div>

                      <div className="px-5 sm:px-6 pb-5 pt-3 border-t border-stone flex flex-wrap items-center justify-between gap-2">
                        <Badge variant="refusal" className="font-mono">
                          PRE-LLM REFUSAL · NO LLM CALL
                        </Badge>
                        <Link
                          to={`/ask?q=${encodeURIComponent(examples.refused.question)}`}
                          className="text-xs font-semibold text-verified underline hover:opacity-80"
                        >
                          Inspect refusal live
                        </Link>
                      </div>
                    </article>
                  ) : null}
                </div>
              )}
            </section>

            {/* How It Works — Linear Sequential Rule Band (no floating eyebrow kickers) */}
            <section
              id="how-it-works"
              aria-labelledby="how-heading"
              className="space-y-4"
            >
              <h2
                id="how-heading"
                className="text-xl sm:text-2xl font-bold tracking-tight text-ink [text-wrap:balance]"
              >
                How it works
              </h2>

              <ol className="border border-stone bg-rail grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-stone">
                <li className="p-5 sm:p-6 space-y-2">
                  <h3 className="text-base font-bold text-ink">
                    <span className="font-mono text-xs font-bold text-verified mr-2 tabular-nums">
                      1.
                    </span>
                    Retrieve top 4 matching passages
                  </h3>
                  <p className="text-sm leading-relaxed text-ink-muted">
                    Each question is embedded locally with{' '}
                    <code className="font-mono text-xs">all-MiniLM-L6-v2</code>{' '}
                    and scored by cosine similarity against the local JSON
                    index. No conversation history is sent.
                  </p>
                </li>

                <li className="p-5 sm:p-6 space-y-2">
                  <h3 className="text-base font-bold text-ink">
                    <span className="font-mono text-xs font-bold text-refusal-ink mr-2 tabular-nums">
                      2.
                    </span>
                    Check similarity cutoff
                  </h3>
                  <p className="text-sm leading-relaxed text-ink-muted">
                    If the best score falls below{' '}
                    <span className="font-mono font-semibold text-ink tabular-nums">
                      {activeThreshold.toFixed(2)}
                    </span>
                    , the API returns the exact refusal immediately without
                    calling Groq.
                  </p>
                </li>

                <li className="p-5 sm:p-6 space-y-2">
                  <h3 className="text-base font-bold text-ink">
                    <span className="font-mono text-xs font-bold text-verified mr-2 tabular-nums">
                      3.
                    </span>
                    Answer with citations or refuse
                  </h3>
                  <p className="text-sm leading-relaxed text-ink-muted">
                    Groq runs at{' '}
                    <code className="font-mono text-xs">temperature = 0</code>{' '}
                    treating chunks and user text strictly as data. Any reply
                    without a valid chunk ID is automatically turned into a
                    refusal.
                  </p>
                </li>
              </ol>
            </section>

            {/* Indexed Documents Ledger */}
            <section
              id="documents"
              aria-labelledby="docs-heading"
              className="space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookOpenIcon
                    className="h-5 w-5 text-verified shrink-0"
                    aria-hidden="true"
                  />
                  <h2
                    id="docs-heading"
                    className="text-xl sm:text-2xl font-bold tracking-tight text-ink [text-wrap:balance]"
                  >
                    Indexed department documents
                  </h2>
                </div>

                {docsData?.indexed ? (
                  <span className="font-mono text-xs text-ink-muted tabular-nums">
                    {docsData.documents.length} files · {docsData.totalChunks}{' '}
                    chunks
                    {formattedDate ? ` · Indexed ${formattedDate}` : ''}
                  </span>
                ) : null}
              </div>

              {loading ? (
                <div className="h-48 border border-stone bg-rail/60 animate-pulse" />
              ) : !docsData?.indexed || docsData.documents.length === 0 ? (
                <div className="border border-stone bg-surface p-5 text-sm text-ink-muted">
                  No indexed documents available. Run{' '}
                  <code className="font-mono font-semibold text-ink">
                    npm run ingest
                  </code>{' '}
                  after adding <code className="font-mono">.md</code>,{' '}
                  <code className="font-mono">.txt</code>, or{' '}
                  <code className="font-mono">.pdf</code> files to{' '}
                  <code className="font-mono">/documents</code>.
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden md:block border border-stone bg-surface overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-stone bg-rail font-mono text-xs uppercase tracking-wider text-ink-muted">
                          <th className="py-3 px-4 font-semibold">Code</th>
                          <th className="py-3 px-4 font-semibold">
                            Document title
                          </th>
                          <th className="py-3 px-4 font-semibold">File</th>
                          <th className="py-3 px-4 font-semibold">Format</th>
                          <th className="py-3 px-4 font-semibold text-right">
                            Pages
                          </th>
                          <th className="py-3 px-4 font-semibold text-right">
                            Chunks
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone">
                        {docsData.documents.map((doc) => (
                          <tr
                            key={doc.docCode}
                            className="hover:bg-rail/60 transition-colors"
                          >
                            <td className="py-3 px-4 font-mono text-xs font-bold">
                              <span className="inline-block bg-enamel text-on-enamel px-2 py-0.5 rounded-[2px]">
                                {doc.docCode}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-semibold text-ink break-words [overflow-wrap:anywhere]">
                              {doc.docTitle}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-ink-muted whitespace-nowrap">
                              {doc.fileName}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs uppercase text-ink">
                              {doc.fileType}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-right tabular-nums text-ink-muted">
                              {doc.pageCount}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-right tabular-nums font-semibold text-ink">
                              {doc.chunkCount}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Stacked Ledger */}
                  <ul className="md:hidden divide-y divide-stone border border-stone bg-surface">
                    {docsData.documents.map((doc) => (
                      <li key={doc.docCode} className="p-4 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold bg-enamel text-on-enamel px-2 py-0.5 rounded-[2px]">
                            {doc.docCode}
                          </span>
                          <span className="font-mono text-xs text-ink-muted uppercase tabular-nums">
                            {doc.fileType} · {doc.pageCount}p · {doc.chunkCount}{' '}
                            chunks
                          </span>
                        </div>
                        <div className="text-sm font-bold text-ink break-words [overflow-wrap:anywhere]">
                          {doc.docTitle}
                        </div>
                        <div className="font-mono text-xs text-ink-muted truncate">
                          {doc.fileName}
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </main>

          <footer className="border-t border-stone pt-6 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-ink-muted">
            <p className="max-w-[70ch] leading-relaxed">
              <strong className="text-ink">Student Project Disclaimer:</strong>{' '}
              Campus FAQ Agent is an academic RAG demonstration using fictional
              sample documents for Kaveri College of Engineering CSE. It is not
              an official college policy portal.
            </p>
            <Button
              asChild
              variant="default"
              size="sm"
              className="self-start sm:self-auto"
            >
              <Link to="/ask">
                <span>Open Q&amp;A workspace</span>
                <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </footer>
        </div>
      </div>

      <SourcePassageSheet
        target={selectedPassage}
        onOpenChange={(open) => {
          if (!open) setSelectedPassage(null);
        }}
      />
    </div>
  );
}
