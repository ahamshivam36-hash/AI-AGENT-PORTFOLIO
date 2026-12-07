import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeftIcon,
  ArrowPathIcon,
  Bars3Icon,
  ClockIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  PaperAirplaneIcon,
  ShieldCheckIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import { AnswerWithCitations } from '@/components/AnswerWithCitations';
import { CitationChips } from '@/components/CitationChips';
import { DocumentSidebar } from '@/components/DocumentSidebar';
import { RetrievalDetails } from '@/components/RetrievalDetails';
import {
  SourcePassageSheet,
  type PassageInspectionTarget,
} from '@/components/SourcePassageSheet';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { ApiClientError, askQuestionApi, fetchDocuments } from '@/lib/api';
import type {
  AskResponse,
  DocumentsApiResponse,
  RefusalReason,
} from '@shared/types';

type ThreadEntry =
  | {
      id: string;
      question: string;
      status: 'loading';
    }
  | {
      id: string;
      question: string;
      status: 'result';
      response: AskResponse;
    }
  | {
      id: string;
      question: string;
      status: 'error';
      errorMessage: string;
      errorCode: string;
      retryAfterSeconds?: number;
    };

function describeRefusalReason(
  reason: RefusalReason | undefined,
  topScore: number,
  threshold: number
): string {
  switch (reason) {
    case 'below_threshold':
      return `Best cosine similarity (${topScore.toFixed(2)}) stayed below the ${threshold.toFixed(2)} threshold, so the language model was not called.`;
    case 'no_valid_citations':
      return 'The model did not provide a valid chunk citation, so the server enforced a refusal.';
    case 'invalid_citation_id':
      return 'A generated citation did not match any retrieved chunk, so the server rejected the reply.';
    case 'model_refused':
    default:
      return 'The retrieved passages did not explicitly contain the answer, so the agent refused rather than guessing.';
  }
}

export function AskPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [docsData, setDocsData] = useState<DocumentsApiResponse | null>(null);
  const [docsLoading, setDocsLoading] = useState(true);
  const [docsError, setDocsError] = useState<string | null>(null);

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [selectedPassage, setSelectedPassage] =
    useState<PassageInspectionTarget | null>(null);

  const [input, setInput] = useState(() => searchParams.get('q') ?? '');
  const [entries, setEntries] = useState<ThreadEntry[]>([]);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const submittingRef = useRef(false);
  const askAbortRef = useRef<AbortController | null>(null);
  const docsAbortRef = useRef<AbortController | null>(null);

  const maxLen = docsData?.maxQuestionLength ?? 500;
  const isSubmitting = entries.some((e) => e.status === 'loading');

  const loadDocuments = useCallback(async () => {
    docsAbortRef.current?.abort();
    const controller = new AbortController();
    docsAbortRef.current = controller;

    setDocsLoading(true);
    setDocsError(null);
    try {
      const data = await fetchDocuments(controller.signal);
      if (controller.signal.aborted) return;
      setDocsData(data);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'ABORTED') return;
      setDocsError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load indexed documents from the API.'
      );
    } finally {
      if (!controller.signal.aborted) {
        setDocsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadDocuments();
    return () => {
      docsAbortRef.current?.abort();
      askAbortRef.current?.abort();
    };
  }, [loadDocuments]);

  // Consume initial ?q= parameter cleanly once
  useEffect(() => {
    if (searchParams.has('q')) {
      const next = new URLSearchParams(searchParams);
      next.delete('q');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Countdown timer for 429 rate-limit cooldown
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [input]);

  // Scroll newest response into view cleanly
  useEffect(() => {
    if (entries.length === 0) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    threadEndRef.current?.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [entries]);

  const runQuestion = useCallback(
    async (questionText: string, replaceEntryId?: string) => {
      const trimmed = questionText.trim();
      if (
        !trimmed ||
        trimmed.length > maxLen ||
        submittingRef.current ||
        cooldownSeconds > 0
      ) {
        return;
      }

      submittingRef.current = true;
      askAbortRef.current?.abort();
      const controller = new AbortController();
      askAbortRef.current = controller;

      const targetId =
        replaceEntryId ??
        `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      setEntries((prev) => {
        if (replaceEntryId) {
          return prev.map((entry) =>
            entry.id === replaceEntryId
              ? { id: targetId, question: trimmed, status: 'loading' }
              : entry
          );
        }
        return [...prev, { id: targetId, question: trimmed, status: 'loading' }];
      });

      try {
        const response = await askQuestionApi(trimmed, controller.signal);
        if (controller.signal.aborted) return;
        setEntries((prev) =>
          prev.map((entry) =>
            entry.id === targetId
              ? { id: targetId, question: trimmed, status: 'result', response }
              : entry
          )
        );
      } catch (err) {
        if (err instanceof ApiClientError && err.code === 'ABORTED') {
          return;
        }
        const apiErr =
          err instanceof ApiClientError
            ? err
            : new ApiClientError(
                'Unexpected error reaching the server.',
                0,
                'NETWORK_ERROR'
              );

        if (
          (apiErr.code === 'RATE_LIMITED' ||
            apiErr.code === 'UPSTREAM_RATE_LIMITED') &&
          apiErr.retryAfterSeconds
        ) {
          setCooldownSeconds(apiErr.retryAfterSeconds);
        }

        setEntries((prev) =>
          prev.map((entry) =>
            entry.id === targetId
              ? {
                  id: targetId,
                  question: trimmed,
                  status: 'error',
                  errorMessage: apiErr.message,
                  errorCode: apiErr.code,
                  retryAfterSeconds: apiErr.retryAfterSeconds,
                }
              : entry
          )
        );
      } finally {
        submittingRef.current = false;
      }
    },
    [cooldownSeconds, maxLen]
  );

  const handleSubmit = (event?: React.FormEvent) => {
    if (event) event.preventDefault();
    const trimmed = input.trim();
    if (
      !trimmed ||
      trimmed.length > maxLen ||
      submittingRef.current ||
      cooldownSeconds > 0 ||
      !docsData?.indexed
    ) {
      return;
    }
    setInput('');
    void runQuestion(trimmed);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSubmit();
    }
  };

  const handleClearChat = () => {
    askAbortRef.current?.abort();
    submittingRef.current = false;
    setEntries([]);
    textareaRef.current?.focus();
  };

  const handleStarterClick = (question: string) => {
    if (submittingRef.current || cooldownSeconds > 0 || !docsData?.indexed) return;
    void runQuestion(question);
  };

  const handleInsertFromSidebar = (question: string) => {
    setInput(question);
    setMobileDrawerOpen(false);
    setTimeout(() => textareaRef.current?.focus(), 50);
  };

  const isOverLimit = input.length > maxLen;
  const canSend =
    Boolean(docsData?.indexed) &&
    input.trim().length > 0 &&
    !isOverLimit &&
    !isSubmitting &&
    cooldownSeconds === 0;

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-canvas text-ink">
      <a
        href="#question-input"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 bg-enamel text-on-enamel px-3 py-2 text-xs font-bold border border-on-enamel"
      >
        Skip to question input
      </a>

      {/* Top Workspace Header */}
      <header className="h-14 shrink-0 bg-enamel text-on-enamel border-b border-spine px-3 sm:px-5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <Button
            type="button"
            variant="enamelGhost"
            size="sm"
            onClick={() => setMobileDrawerOpen(true)}
            className="lg:hidden px-2.5 min-h-[38px]"
            aria-label="Open indexed documents drawer"
          >
            <Bars3Icon className="h-4 w-4" aria-hidden="true" />
            <span className="font-mono text-xs">
              Docs{docsData?.indexed ? ` (${docsData.documents.length})` : ''}
            </span>
          </Button>

          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-on-enamel hover:opacity-90 truncate"
          >
            <ArrowLeftIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Campus FAQ Agent</span>
          </Link>

          {docsData?.indexed ? (
            <span className="hidden md:inline-flex items-center rounded-[2px] border border-white/25 bg-white/10 px-2 py-0.5 font-mono text-xs text-on-enamel tabular-nums">
              {docsData.documents.length} docs · Cutoff{' '}
              {docsData.threshold.toFixed(2)}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="enamelGhost"
            size="sm"
            disabled={entries.length === 0}
            onClick={handleClearChat}
            className="min-h-[38px]"
            aria-label="Clear chat thread"
          >
            <TrashIcon className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Clear chat</span>
          </Button>
          <ThemeToggle onEnamel />
        </div>
      </header>

      <div className="flex-1 min-h-0 flex">
        {/* Desktop Indexed Documents Sidebar */}
        <aside
          aria-label="Indexed documents"
          className="hidden lg:block w-[300px] shrink-0 border-r border-stone overflow-hidden"
        >
          <DocumentSidebar
            docsData={docsData}
            loading={docsLoading}
            onSelectStarter={handleInsertFromSidebar}
          />
        </aside>

        {/* Mobile Documents Drawer */}
        <Sheet open={mobileDrawerOpen} onOpenChange={setMobileDrawerOpen}>
          <SheetContent side="left" className="p-0 flex flex-col">
            <SheetHeader>
              <SheetTitle>Department Corpus</SheetTitle>
              <SheetDescription>
                Documents available for retrieval
              </SheetDescription>
            </SheetHeader>
            <div className="flex-1 min-h-0">
              <DocumentSidebar
                docsData={docsData}
                loading={docsLoading}
                hideHeader
                onSelectStarter={handleInsertFromSidebar}
              />
            </div>
          </SheetContent>
        </Sheet>

        {/* Main Chat Column */}
        <main className="flex-1 min-w-0 flex flex-col bg-canvas">
          {/* Independent Question Notice Strip */}
          <div className="shrink-0 border-b border-stone bg-rail px-4 py-2 text-xs text-ink-muted flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <InformationCircleIcon
                className="h-4 w-4 text-verified shrink-0"
                aria-hidden="true"
              />
              <span>
                Each question is answered independently — no conversation
                history is carried forward.
              </span>
            </div>
            <span className="hidden sm:inline font-mono text-xs shrink-0">
              Student project · Fictional corpus
            </span>
          </div>

          {docsError ? (
            <div
              role="alert"
              className="shrink-0 border-b border-error-border bg-error-bg px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-error-ink"
            >
              <span className="break-words">{docsError}</span>
              <Button
                type="button"
                variant="error"
                size="sm"
                onClick={() => void loadDocuments()}
              >
                Retry
              </Button>
            </div>
          ) : null}

          {docsData && docsData.indexed && !docsData.llmConfigured ? (
            <div className="shrink-0 border-b border-stone-strong bg-rail px-4 py-2 text-xs text-ink flex items-center gap-2">
              <InformationCircleIcon
                className="h-4 w-4 text-ink-muted shrink-0"
                aria-hidden="true"
              />
              <span>
                <strong>Service notice:</strong> Live answer generation is
                temporarily offline on this server. Out-of-scope refusals still
                run locally against the document threshold.
              </span>
            </div>
          ) : null}

          {/* Scrollable Thread Area */}
          <div
            className="flex-1 overflow-y-auto px-3 sm:px-6 py-5"
            role="log"
            aria-live="polite"
            aria-busy={isSubmitting}
            aria-relevant="additions"
          >
            <div className="mx-auto max-w-[760px] space-y-5">
              {!docsLoading && docsData && !docsData.indexed ? (
                <div className="border border-stone-strong bg-surface overflow-hidden">
                  <div className="bg-spine text-on-enamel px-5 py-2.5 font-mono text-xs font-bold uppercase">
                    Index not found
                  </div>
                  <div className="p-6 space-y-3">
                    <h1 className="text-xl font-bold text-ink">
                      Local document index not built yet
                    </h1>
                    <p className="text-sm text-ink-muted leading-relaxed">
                      {docsData.indexError ||
                        'No vector index file is available yet. Run the ingestion step to embed the department documents before querying.'}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <code className="border border-stone bg-rail px-3 py-1.5 font-mono text-xs font-semibold text-ink">
                        npm run ingest
                      </code>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void loadDocuments()}
                      >
                        <ArrowPathIcon className="h-4 w-4" aria-hidden="true" />
                        <span>Re-check index</span>
                      </Button>
                    </div>
                  </div>
                </div>
              ) : entries.length === 0 ? (
                <div className="space-y-6 py-2">
                  <div className="space-y-2">
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
                      Ask about department policies
                    </h1>
                    <p className="text-sm sm:text-base text-ink-muted max-w-[64ch] leading-relaxed">
                      Answers cite exact passages from the indexed department
                      documents. Questions outside those documents return an
                      honest refusal.
                    </p>
                  </div>

                  {docsData?.starterQuestions &&
                  docsData.starterQuestions.length > 0 ? (
                    <div className="space-y-2.5">
                      <div className="text-xs font-semibold text-ink-muted">
                        Suggested questions from indexed documents
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {[
                          ...docsData.starterQuestions
                            .filter((s) => s.kind === 'answerable')
                            .slice(0, 5),
                          ...docsData.starterQuestions.filter(
                            (s) => s.kind === 'out_of_scope'
                          ),
                        ].map((starter) => {
                          const isOos = starter.kind === 'out_of_scope';
                          return (
                            <button
                              key={starter.id}
                              type="button"
                              onClick={() => handleStarterClick(starter.question)}
                              disabled={isSubmitting || cooldownSeconds > 0}
                              className={`text-left border p-3.5 transition-colors hover:opacity-90 disabled:opacity-50 space-y-1.5 ${
                                isOos
                                  ? 'border-refusal-border bg-refusal-bg'
                                  : 'border-stone bg-surface hover:bg-rail'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`font-mono text-xs font-bold px-1.5 py-0.5 rounded-[2px] ${
                                    isOos
                                      ? 'bg-refusal-band text-white'
                                      : 'bg-enamel text-on-enamel'
                                  }`}
                                >
                                  {starter.docCode}
                                </span>
                                <span className="text-xs font-semibold text-ink-muted">
                                  {starter.label}
                                </span>
                              </div>
                              <p className="text-sm font-medium text-ink leading-snug [text-wrap:pretty]">
                                {starter.question}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                entries.map((entry) => (
                  <div key={entry.id} className="space-y-3">
                    {/* User Question */}
                    <div className="flex justify-end">
                      <div className="max-w-[90%] sm:max-w-[78%] border border-stone bg-rail px-4 py-3 space-y-1">
                        <div className="font-mono text-xs font-semibold tracking-wide text-ink-muted uppercase">
                          Question (standalone)
                        </div>
                        <p className="text-sm sm:text-[15px] font-medium text-ink whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed">
                          {entry.question}
                        </p>
                      </div>
                    </div>

                    {/* Loading Skeleton */}
                    {entry.status === 'loading' ? (
                      <div
                        className="border border-stone bg-surface overflow-hidden"
                        aria-label="Retrieving answer"
                      >
                        <div className="bg-enamel text-on-enamel px-4 py-2 font-mono text-xs font-semibold">
                          Retrieving top 4 passages and checking threshold…
                        </div>
                        <div className="p-4 sm:p-5 space-y-2.5">
                          <div className="h-4 w-5/6 bg-rail animate-pulse" />
                          <div className="h-4 w-4/6 bg-rail animate-pulse" />
                          <div className="h-4 w-2/3 bg-rail animate-pulse" />
                        </div>
                      </div>
                    ) : null}

                    {/* API Error with Retry */}
                    {entry.status === 'error' ? (
                      <div
                        role="alert"
                        className="border border-error-border bg-surface overflow-hidden"
                      >
                        <div className="bg-error-band text-white px-4 py-2 flex items-center justify-between gap-2 font-mono text-xs font-bold">
                          <span className="inline-flex items-center gap-1.5">
                            <ExclamationTriangleIcon
                              className="h-4 w-4 shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              {entry.errorCode === 'RATE_LIMITED' ||
                              entry.errorCode === 'UPSTREAM_RATE_LIMITED'
                                ? 'RATE LIMITED'
                                : 'REQUEST FAILED'}
                            </span>
                          </span>
                          <span className="text-xs opacity-90">
                            {entry.errorCode}
                          </span>
                        </div>
                        <div className="p-4 sm:p-5 space-y-3 bg-error-bg/60">
                          <p className="text-sm font-medium text-error-ink leading-relaxed break-words">
                            {entry.errorMessage}
                          </p>
                          <Button
                            type="button"
                            variant="error"
                            size="sm"
                            disabled={isSubmitting || cooldownSeconds > 0}
                            onClick={() => void runQuestion(entry.question, entry.id)}
                          >
                            <ArrowPathIcon className="h-4 w-4" aria-hidden="true" />
                            <span>
                              {cooldownSeconds > 0
                                ? `Retry in ${cooldownSeconds}s`
                                : 'Retry question'}
                            </span>
                          </Button>
                        </div>
                      </div>
                    ) : null}

                    {/* Grounded Answer OR Honest Refusal */}
                    {entry.status === 'result' ? (
                      entry.response.refused ? (
                        <article className="border border-refusal-border bg-surface overflow-hidden">
                          <div className="bg-refusal-band text-white px-4 py-2 flex items-center justify-between gap-2 font-mono text-xs font-bold">
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <InformationCircleIcon
                                className="h-4 w-4 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="truncate">NOT COVERED · HONEST REFUSAL</span>
                            </span>
                            <span className="tabular-nums whitespace-nowrap shrink-0">
                              TOP {(entry.response.scores[0]?.score ?? 0).toFixed(2)}
                            </span>
                          </div>

                          <div className="p-4 sm:p-5 space-y-3">
                            <div className="border border-refusal-border bg-refusal-bg px-4 py-3 text-[15px] font-bold text-refusal-ink leading-relaxed">
                              &ldquo;{entry.response.answer}&rdquo;
                            </div>

                            <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
                              {describeRefusalReason(
                                entry.response.refusalReason,
                                entry.response.scores[0]?.score ?? 0,
                                entry.response.threshold
                              )}
                            </p>

                            <div className="flex flex-wrap gap-2">
                              <Badge variant="refusal" className="font-mono">
                                {entry.response.llmCalled
                                  ? 'LLM REFUSAL / GUARDED'
                                  : 'PRE-LLM REFUSAL · NO LLM CALL'}
                              </Badge>
                            </div>

                            <RetrievalDetails
                              scores={entry.response.scores}
                              threshold={entry.response.threshold}
                              llmCalled={entry.response.llmCalled}
                              onSelectChunk={(chunk) => setSelectedPassage(chunk)}
                            />
                          </div>
                        </article>
                      ) : (
                        <article className="border border-stone bg-surface overflow-hidden">
                          <div className="bg-enamel text-on-enamel px-4 py-2 flex items-center justify-between gap-2 font-mono text-xs font-bold">
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <ShieldCheckIcon
                                className="h-4 w-4 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="truncate">VERIFIED ANSWER · CITED</span>
                            </span>
                            <span className="tabular-nums whitespace-nowrap shrink-0">
                              TOP {(entry.response.scores[0]?.score ?? 0).toFixed(2)}
                            </span>
                          </div>

                          <div className="p-4 sm:p-5 space-y-4">
                            <AnswerWithCitations
                              answer={entry.response.answer}
                              sources={entry.response.sources}
                              onSelectSource={setSelectedPassage}
                            />

                            <CitationChips
                              sources={entry.response.sources}
                              onSelectSource={setSelectedPassage}
                            />

                            <RetrievalDetails
                              scores={entry.response.scores}
                              threshold={entry.response.threshold}
                              llmCalled={entry.response.llmCalled}
                              onSelectChunk={(chunk) => setSelectedPassage(chunk)}
                            />
                          </div>
                        </article>
                      )
                    ) : null}
                  </div>
                ))
              )}
              <div ref={threadEndRef} />
            </div>
          </div>

          {/* Sticky Bottom Composer */}
          <div className="shrink-0 border-t border-stone bg-surface px-3 sm:px-6 py-3">
            {cooldownSeconds > 0 ? (
              <div
                role="status"
                className="mx-auto max-w-[760px] mb-2 border border-error-border bg-error-bg px-3 py-1.5 text-xs font-semibold text-error-ink flex items-center gap-2 tabular-nums"
              >
                <ClockIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Rate limit reached. You can send another question in{' '}
                  {cooldownSeconds}s.
                </span>
              </div>
            ) : null}

            <form
              onSubmit={handleSubmit}
              className="mx-auto max-w-[760px] flex items-end gap-2"
            >
              <textarea
                ref={textareaRef}
                id="question-input"
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={!docsData?.indexed || isSubmitting}
                aria-invalid={isOverLimit}
                aria-describedby="composer-hint"
                aria-label="Ask a question about department documents"
                placeholder={
                  docsData?.indexed
                    ? 'Ask about department policies...'
                    : 'Run npm run ingest to enable questions...'
                }
                className={`flex-1 resize-none rounded-[3px] border bg-canvas px-3.5 py-2.5 text-base sm:text-[15px] text-ink placeholder:text-ink-muted min-h-[44px] max-h-[144px] leading-snug disabled:opacity-50 ${
                  isOverLimit ? 'border-error-band' : 'border-stone-strong'
                }`}
              />
              <Button
                type="submit"
                variant="default"
                disabled={!canSend}
                className="min-h-[44px] px-4 shrink-0"
              >
                <span>Send</span>
                <PaperAirplaneIcon className="h-4 w-4" aria-hidden="true" />
              </Button>
            </form>

            <div
              id="composer-hint"
              className="mx-auto max-w-[760px] mt-1.5 flex items-center justify-between gap-2 text-xs font-mono text-ink-muted tabular-nums"
            >
              <span>
                {isOverLimit ? (
                  <span className="font-bold text-error-ink">
                    Exceeds {maxLen}-character limit
                  </span>
                ) : (
                  'Enter sends · Shift+Enter adds a line'
                )}
              </span>
              <span
                className={isOverLimit ? 'font-bold text-error-ink' : ''}
              >
                {input.length} / {maxLen}
              </span>
            </div>
          </div>
        </main>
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
