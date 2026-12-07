import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownTrayIcon,
  ArrowLeftIcon,
  ArrowUpTrayIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Cog6ToothIcon,
  FunnelIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import { CheckCircleIcon, ExclamationTriangleIcon } from '@heroicons/react/20/solid'
import { Link } from 'react-router-dom'
import { BrandMark } from '@/components/BrandMark'
import { KpiHeader } from '@/components/KpiHeader'
import { ReviewApprovalCard } from '@/components/ReviewApprovalCard'
import { SettingsModal } from '@/components/SettingsModal'
import { ThemeSummaryTabs } from '@/components/ThemeSummaryTabs'
import { UploadModal } from '@/components/UploadModal'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { DEFAULT_REVIEWS } from '@/data/reviews'
import {
  analyseBatchDeterministic,
  analyseBatchLive,
  analyseReviewDeterministic,
  computeThemeSummaries,
  createPendingRawRecords,
  regenerateDeterministicDraft,
  regenerateLiveDraft,
} from '@/lib/analyser'
import { evaluateDraft } from '@/lib/evaluator'
import {
  downloadTextFile,
  exportApprovedToCSV,
  exportApprovedToJSON,
} from '@/lib/fileIO'
import {
  loadDatasetMeta,
  loadLLMSettings,
  loadStoredReviews,
  saveDatasetMeta,
  saveLLMSettings,
  saveStoredReviews,
} from '@/lib/storage'
import { cn } from '@/lib/utils'
import {
  THEMES,
  type AnalysedReview,
  type ApprovalStatus,
  type DatasetMeta,
  type EvalFilter,
  type FilterState,
  type LLMSettings,
  type RawReview,
  type ReviewTheme,
  type SentimentFilter,
  type SortOrder,
} from '@/types/review'

const DEFAULT_FILTERS: FilterState = {
  search: '',
  theme: 'all',
  sentiment: 'all',
  status: 'all',
  evalStatus: 'all',
  sort: 'priority',
}

const THEME_SELECT_LABELS: Record<string, string> = {
  all: 'All Themes',
  'Service & Staff': 'Service & Staff',
  'Cleanliness & Hygiene': 'Cleanliness & Hygiene',
  'Food & Beverage': 'Food & Beverage',
  'Pricing & Value': 'Pricing & Value',
  'Ambiance & Noise': 'Ambiance & Noise',
}

const SENTIMENT_SELECT_LABELS: Record<SentimentFilter, string> = {
  all: 'All Sentiments',
  positive: 'Positive',
  mixed: 'Mixed',
  negative: 'Negative',
  sarcastic: 'Sarcastic Only',
  edge_case: 'Edge Cases Only',
}

const STATUS_SELECT_LABELS: Record<'all' | ApprovalStatus, string> = {
  all: 'All Statuses',
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
}

const EVAL_SELECT_LABELS: Record<EvalFilter, string> = {
  all: 'All Eval Checks',
  pass: 'Passed (3/3)',
  warn: 'Review Notice',
  fail: 'Flagged',
}

const SORT_SELECT_LABELS: Record<SortOrder, string> = {
  priority: 'Priority (Pending + Low ★)',
  newest: 'Newest First',
  lowest_rating: 'Lowest Rating First',
  highest_rating: 'Highest Rating First',
  eval_notices: 'Eval Notices First',
  id_asc: 'Review ID (A–Z)',
}

const PAGE_SIZE_LABELS: Record<string, string> = {
  '10': '10 / page',
  '20': '20 / page',
  '50': '50 / page',
  all: 'Show all',
}

interface BannerMessage {
  kind: 'info' | 'success' | 'error'
  text: string
  showSwitchDemo?: boolean
}

function getInitialReviews(): AnalysedReview[] {
  const stored = loadStoredReviews()
  if (stored && stored.length > 0) return stored
  return analyseBatchDeterministic(DEFAULT_REVIEWS)
}

function getInitialMeta(initialReviews: AnalysedReview[]): DatasetMeta {
  const stored = loadDatasetMeta()
  if (stored) {
    return { ...stored, totalCount: initialReviews.length }
  }
  return {
    name: 'Meridian Hospitality Collection (100)',
    sourceType: 'default',
    lastAnalysedAt: new Date().toISOString(),
    lastEngine: 'demo',
    totalCount: initialReviews.length,
  }
}

export function WorkspacePage() {
  const [reviews, setReviews] = useState<AnalysedReview[]>(() => getInitialReviews())
  const [datasetMeta, setDatasetMeta] = useState<DatasetMeta>(() =>
    getInitialMeta(reviews),
  )
  const [settings, setSettings] = useState<LLMSettings>(() => loadLLMSettings())
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState<number | 'all'>(20)

  const [settingsOpen, setSettingsOpen] = useState(false)
  const [uploadOpen, setUploadOpen] = useState(false)

  const [isRunningBatch, setIsRunningBatch] = useState(false)
  const [progressDone, setProgressDone] = useState(0)
  const [progressTotal, setProgressTotal] = useState(0)
  const [regeneratingIds, setRegeneratingIds] = useState<Set<string>>(new Set())
  const [banner, setBanner] = useState<BannerMessage | null>(null)

  const batchAbortRef = useRef<AbortController | null>(null)

  // Persist workspace state locally
  useEffect(() => {
    saveStoredReviews(reviews)
  }, [reviews])

  useEffect(() => {
    saveDatasetMeta({ ...datasetMeta, totalCount: reviews.length })
  }, [datasetMeta, reviews.length])

  const summaries = useMemo(() => computeThemeSummaries(reviews), [reviews])
  const approvedCount = useMemo(
    () => reviews.filter((r) => r.approvalStatus === 'approved').length,
    [reviews],
  )

  // Filter + Sort
  const filteredReviews = useMemo(() => {
    const query = filters.search.trim().toLowerCase()

    const list = reviews.filter((r) => {
      if (filters.theme !== 'all' && r.theme !== filters.theme) return false
      if (filters.status !== 'all' && r.approvalStatus !== filters.status) return false
      if (filters.evalStatus !== 'all' && r.evalResult.overall !== filters.evalStatus) {
        return false
      }

      if (filters.sentiment === 'positive' && r.sentiment !== 'positive') return false
      if (filters.sentiment === 'mixed' && r.sentiment !== 'mixed') return false
      if (filters.sentiment === 'negative' && r.sentiment !== 'negative') return false
      if (filters.sentiment === 'sarcastic' && !r.isSarcastic) return false
      if (filters.sentiment === 'edge_case' && r.edgeCase === null) return false

      if (query) {
        const hay = `${r.id} ${r.author} ${r.venue} ${r.source} ${r.theme} ${r.text}`.toLowerCase()
        if (!hay.includes(query)) return false
      }

      return true
    })

    const statusRank: Record<ApprovalStatus, number> = {
      pending: 0,
      rejected: 1,
      approved: 2,
    }
    const evalRank = { fail: 0, warn: 1, pass: 2 }

    return [...list].sort((a, b) => {
      switch (filters.sort) {
        case 'priority': {
          const sDiff = statusRank[a.approvalStatus] - statusRank[b.approvalStatus]
          if (sDiff !== 0) return sDiff
          const eDiff = evalRank[a.evalResult.overall] - evalRank[b.evalResult.overall]
          if (eDiff !== 0) return eDiff
          if (a.rating !== b.rating) return a.rating - b.rating
          return b.date.localeCompare(a.date)
        }
        case 'newest':
          return b.date.localeCompare(a.date) || a.id.localeCompare(b.id)
        case 'lowest_rating':
          return a.rating - b.rating || a.sentimentScore - b.sentimentScore
        case 'highest_rating':
          return b.rating - a.rating || b.sentimentScore - a.sentimentScore
        case 'eval_notices': {
          const eDiff = evalRank[a.evalResult.overall] - evalRank[b.evalResult.overall]
          if (eDiff !== 0) return eDiff
          return Number(b.isSarcastic) - Number(a.isSarcastic)
        }
        case 'id_asc':
        default:
          return a.id.localeCompare(b.id)
      }
    })
  }, [reviews, filters])

  const totalPages =
    pageSize === 'all'
      ? 1
      : Math.max(1, Math.ceil(filteredReviews.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paginatedReviews = useMemo(() => {
    if (pageSize === 'all') return filteredReviews
    const start = (safePage - 1) * pageSize
    return filteredReviews.slice(start, start + pageSize)
  }, [filteredReviews, pageSize, safePage])

  const hasActiveFilters =
    filters.search !== '' ||
    filters.theme !== 'all' ||
    filters.sentiment !== 'all' ||
    filters.status !== 'all' ||
    filters.evalStatus !== 'all'

  function updateFilters(patch: Partial<FilterState>) {
    setFilters((prev) => ({ ...prev, ...patch }))
    setPage(1)
  }

  function handleClearFilters() {
    setFilters((prev) => ({
      ...DEFAULT_FILTERS,
      sort: prev.sort,
    }))
    setPage(1)
  }

  function handleSaveSettings(next: LLMSettings) {
    setSettings(next)
    saveLLMSettings(next)
    setBanner({
      kind: 'info',
      text:
        next.mode === 'demo'
          ? 'Switched to Deterministic Demo Mode (instant local classification).'
          : `Configured Live LLM Mode (${
              next.mode === 'openai' ? next.openaiModel : next.geminiModel
            }, temperature 0.2).`,
    })
  }

  async function handleRunBatch() {
    if (isRunningBatch) return

    if (settings.mode !== 'demo') {
      const key =
        settings.mode === 'openai'
          ? settings.openaiKey.trim()
          : settings.geminiKey.trim()
      if (!key) {
        setBanner({
          kind: 'error',
          text: `Enter your ${
            settings.mode === 'openai' ? 'OpenAI' : 'Gemini'
          } API key in Settings before running Live LLM analysis.`,
          showSwitchDemo: true,
        })
        setSettingsOpen(true)
        return
      }
    }

    const controller = new AbortController()
    batchAbortRef.current = controller

    const rawList: RawReview[] = reviews.map((r) => ({
      id: r.id,
      author: r.author,
      venue: r.venue,
      venueType: r.venueType,
      rating: r.rating,
      date: r.date,
      source: r.source,
      text: r.text,
    }))

    setIsRunningBatch(true)
    setBanner(null)

    try {
      if (settings.mode === 'demo') {
        setProgressDone(0)
        setProgressTotal(rawList.length)
        const results: AnalysedReview[] = []
        const chunkSize = 15

        for (let i = 0; i < rawList.length; i += chunkSize) {
          if (controller.signal.aborted) {
            throw new DOMException('Aborted', 'AbortError')
          }
          const chunk = rawList.slice(i, i + chunkSize)
          for (const raw of chunk) {
            results.push(analyseReviewDeterministic(raw, 0))
          }
          setProgressDone(results.length)
          await new Promise((resolve) => setTimeout(resolve, 45))
        }

        setReviews(results)
        setDatasetMeta((prev) => ({
          ...prev,
          lastAnalysedAt: new Date().toISOString(),
          lastEngine: 'demo',
          totalCount: results.length,
        }))
        setBanner({
          kind: 'success',
          text: `Batch analysis complete — ${results.length} reviews clustered into 5 themes. All drafted replies reset to Pending approval.`,
        })
      } else {
        const limit =
          settings.liveBatchLimit === 'all'
            ? rawList.length
            : Math.min(rawList.length, settings.liveBatchLimit)

        // Prioritize unanalysed items first, then oldest/lowest rated
        const prioritized = [...reviews]
          .sort((a, b) => Number(a.isAnalysed) - Number(b.isAnalysed) || a.rating - b.rating)
          .slice(0, limit)
          .map((r) => ({
            id: r.id,
            author: r.author,
            venue: r.venue,
            venueType: r.venueType,
            rating: r.rating,
            date: r.date,
            source: r.source,
            text: r.text,
          }))

        setProgressDone(0)
        setProgressTotal(prioritized.length)

        const liveResults = await analyseBatchLive(
          prioritized,
          settings,
          (done, total) => {
            setProgressDone(done)
            setProgressTotal(total)
          },
          controller.signal,
        )

        const byId = new Map(liveResults.map((item) => [item.id, item]))
        setReviews((prev) => prev.map((existing) => byId.get(existing.id) ?? existing))
        setDatasetMeta((prev) => ({
          ...prev,
          lastAnalysedAt: new Date().toISOString(),
          lastEngine: settings.mode,
        }))
        setBanner({
          kind: 'success',
          text: `Live LLM batch complete — ${liveResults.length} of ${rawList.length} reviews analysed via ${
            settings.mode === 'openai' ? settings.openaiModel : settings.geminiModel
          } (all initialized as Pending).`,
        })
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setBanner({
          kind: 'info',
          text: 'Batch analysis was cancelled.',
        })
      } else {
        setBanner({
          kind: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'Batch analysis failed. Check your network or API key.',
          showSwitchDemo: settings.mode !== 'demo',
        })
      }
    } finally {
      setIsRunningBatch(false)
      batchAbortRef.current = null
    }
  }

  function handleCancelBatch() {
    batchAbortRef.current?.abort()
  }

  function handleImport(
    uploaded: RawReview[],
    fileName: string,
    mode: 'replace' | 'append',
  ) {
    const existingIds = new Set(reviews.map((r) => r.id))
    const normalizedUploads: RawReview[] =
      mode === 'append'
        ? uploaded.map((item, idx) => {
            if (!existingIds.has(item.id)) {
              existingIds.add(item.id)
              return item
            }
            const nextId = `${item.id}-A${idx + 1}`
            existingIds.add(nextId)
            return { ...item, id: nextId }
          })
        : uploaded

    const processed =
      settings.mode === 'demo'
        ? analyseBatchDeterministic(normalizedUploads)
        : createPendingRawRecords(normalizedUploads)

    setReviews((prev) =>
      mode === 'append' ? [...processed, ...prev] : processed,
    )
    setDatasetMeta({
      name:
        mode === 'append'
          ? `${datasetMeta.name} + ${fileName}`
          : `${fileName} (${normalizedUploads.length})`,
      sourceType: 'uploaded',
      uploadedAt: new Date().toISOString(),
      lastAnalysedAt:
        settings.mode === 'demo' ? new Date().toISOString() : undefined,
      lastEngine: settings.mode === 'demo' ? 'demo' : undefined,
      totalCount:
        mode === 'append'
          ? reviews.length + normalizedUploads.length
          : normalizedUploads.length,
    })
    setPage(1)

    setBanner({
      kind: 'success',
      text:
        settings.mode === 'demo'
          ? `Imported ${normalizedUploads.length} reviews from ${fileName} and classified them via Demo Mode (all Pending approval).`
          : `Imported ${normalizedUploads.length} reviews from ${fileName}. Click "Run Batch Analysis" to send them to ${
              settings.mode === 'openai' ? 'OpenAI' : 'Gemini'
            }.`,
    })
  }

  function handleRestoreDefault() {
    const fresh = analyseBatchDeterministic(DEFAULT_REVIEWS)
    setReviews(fresh)
    setDatasetMeta({
      name: 'Meridian Hospitality Collection (100)',
      sourceType: 'default',
      lastAnalysedAt: new Date().toISOString(),
      lastEngine: 'demo',
      totalCount: fresh.length,
    })
    setFilters(DEFAULT_FILTERS)
    setPage(1)
    setBanner({
      kind: 'info',
      text: 'Restored the default 100-review Meridian Hospitality dataset (all Pending).',
    })
  }

  function handleDraftChange(id: string, nextText: string) {
    setReviews((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        const modified = nextText.trim() !== item.aiDraftReply.trim()
        const evalResult = evaluateDraft(item, nextText, {
          theme: item.theme,
          sentiment: item.sentiment,
          isSarcastic: item.isSarcastic,
          edgeCase: item.edgeCase,
          wasEdited: modified,
        })
        return {
          ...item,
          draftReply: nextText,
          evalResult,
        }
      }),
    )
  }

  function handleResetToAiDraft(id: string) {
    setReviews((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        const evalResult = evaluateDraft(item, item.aiDraftReply, {
          theme: item.theme,
          sentiment: item.sentiment,
          isSarcastic: item.isSarcastic,
          edgeCase: item.edgeCase,
          wasEdited: false,
        })
        return {
          ...item,
          draftReply: item.aiDraftReply,
          evalResult,
        }
      }),
    )
  }

  function handleApprove(id: string) {
    setReviews((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        const modified =
          item.isAnalysed &&
          item.draftReply.trim() !== item.aiDraftReply.trim()
        return {
          ...item,
          approvalStatus: 'approved',
          wasEdited: item.wasEdited || modified,
          rejectionNote: undefined,
          reviewedAt: new Date().toISOString(),
        }
      }),
    )
  }

  function handleEditAndApprove(id: string) {
    setReviews((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        return {
          ...item,
          approvalStatus: 'approved',
          wasEdited: true,
          rejectionNote: undefined,
          reviewedAt: new Date().toISOString(),
        }
      }),
    )
  }

  function handleReject(id: string, note: string) {
    setReviews((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        return {
          ...item,
          approvalStatus: 'rejected',
          rejectionNote: note || undefined,
          reviewedAt: new Date().toISOString(),
        }
      }),
    )
  }

  function handleReopenPending(id: string) {
    setReviews((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        return {
          ...item,
          approvalStatus: 'pending',
          reviewedAt: undefined,
        }
      }),
    )
  }

  async function handleRegenerate(id: string) {
    const target = reviews.find((r) => r.id === id)
    if (!target) return

    if (settings.mode === 'demo') {
      const updated = regenerateDeterministicDraft(target)
      setReviews((prev) => prev.map((r) => (r.id === id ? updated : r)))
      return
    }

    setRegeneratingIds((prev) => new Set(prev).add(id))
    try {
      const updated = await regenerateLiveDraft(target, settings)
      setReviews((prev) => prev.map((r) => (r.id === id ? updated : r)))
    } catch (err) {
      setBanner({
        kind: 'error',
        text:
          err instanceof Error
            ? `Regenerate failed for ${id}: ${err.message}`
            : `Regenerate failed for ${id}.`,
        showSwitchDemo: true,
      })
    } finally {
      setRegeneratingIds((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    }
  }

  function handleExport(format: 'csv' | 'json') {
    if (approvedCount === 0) {
      setBanner({
        kind: 'info',
        text: 'No approved replies ready for export yet. Approve at least one draft in the queue below.',
      })
      return
    }
    const stamp = new Date().toISOString().slice(0, 10)
    if (format === 'csv') {
      const csv = exportApprovedToCSV(reviews)
      downloadTextFile(
        `approved-review-replies-${stamp}.csv`,
        csv,
        'text/csv;charset=utf-8',
      )
      setBanner({
        kind: 'success',
        text: `Exported ${approvedCount} approved ${
          approvedCount === 1 ? 'reply' : 'replies'
        } to CSV.`,
      })
    } else {
      const json = exportApprovedToJSON(reviews)
      downloadTextFile(
        `approved-review-replies-${stamp}.json`,
        json,
        'application/json;charset=utf-8',
      )
      setBanner({
        kind: 'success',
        text: `Exported ${approvedCount} approved ${
          approvedCount === 1 ? 'reply' : 'replies'
        } to JSON.`,
      })
    }
  }

  const engineChipText =
    settings.mode === 'demo'
      ? 'Demo Mode'
      : settings.mode === 'openai'
        ? `OpenAI · ${settings.openaiModel}`
        : `Gemini · ${settings.geminiModel}`

  const startItem =
    filteredReviews.length === 0
      ? 0
      : pageSize === 'all'
        ? 1
        : (safePage - 1) * pageSize + 1
  const endItem =
    pageSize === 'all'
      ? filteredReviews.length
      : Math.min(filteredReviews.length, safePage * pageSize)

  return (
    <div className="min-h-screen bg-[#F4F6F4] text-[#10211C]">
      {/* Sticky Deep Spruce Shell Bar */}
      <header className="sticky top-0 z-30 border-b border-[#0D2C25] bg-[#11382F] text-[#F4F7F5]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <BrandMark tone="light" to="/" />
            <Link
              to="/"
              className="hidden items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#CBE0D6] transition-colors hover:bg-[#194A3E] hover:text-white md:inline-flex"
            >
              <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
              Overview
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#2D6255] bg-[#0D2C25] px-2.5 text-xs font-medium text-[#E5EFEA] transition-colors hover:bg-[#164439]"
            >
              <span
                className={cn(
                  'size-2 rounded-full',
                  settings.mode === 'demo' ? 'bg-[#D19B38]' : 'bg-[#4ADE80]',
                )}
                aria-hidden="true"
              />
              <span>{engineChipText}</span>
            </button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setUploadOpen(true)}
              className="h-8 gap-1.5 border-[#2D6255] bg-[#164439] text-xs font-medium text-[#F4F7F5] hover:bg-[#1D5547] hover:text-white"
            >
              <ArrowUpTrayIcon className="size-3.5" aria-hidden="true" />
              Upload CSV/JSON
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 gap-1.5 bg-[#D19B38] text-xs font-semibold text-[#10211C] hover:bg-[#E2AE4B]"
                  />
                }
              >
                <ArrowDownTrayIcon className="size-3.5" aria-hidden="true" />
                Export Approved ({approvedCount})
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onClick={() => handleExport('csv')}>
                  Export Approved as CSV ({approvedCount})
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleExport('json')}>
                  Export Approved as JSON ({approvedCount})
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              aria-label="Open engine settings"
              onClick={() => setSettingsOpen(true)}
              className="border-[#2D6255] bg-[#0D2C25] text-[#F4F7F5] hover:bg-[#164439] hover:text-white"
            >
              <Cog6ToothIcon className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Status Banner */}
        {banner ? (
          <div
            role="status"
            aria-live="polite"
            className={cn(
              'flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm',
              banner.kind === 'success' &&
                'border-[#B7DFC8] bg-[#E6F4EC] text-[#146C43]',
              banner.kind === 'error' &&
                'border-[#F1C1C4] bg-[#FCEBEC] text-[#9B2226]',
              banner.kind === 'info' &&
                'border-[#B7D4CA] bg-white text-[#10211C]',
            )}
          >
            <div className="flex items-center gap-2.5">
              {banner.kind === 'error' ? (
                <ExclamationTriangleIcon className="size-5 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircleIcon
                  className={cn(
                    'size-5 shrink-0',
                    banner.kind === 'success' ? 'text-[#146C43]' : 'text-[#11382F]',
                  )}
                  aria-hidden="true"
                />
              )}
              <span className="font-medium">{banner.text}</span>
            </div>

            <div className="flex items-center gap-2">
              {banner.showSwitchDemo ? (
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  className="bg-white text-[#10211C]"
                  onClick={() => {
                    const next = { ...settings, mode: 'demo' as const }
                    setSettings(next)
                    saveLLMSettings(next)
                    setBanner({
                      kind: 'info',
                      text: 'Switched back to Deterministic Demo Mode.',
                    })
                  }}
                >
                  Switch to Demo Mode
                </Button>
              ) : null}
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setBanner(null)}
                className="rounded p-1 opacity-70 hover:bg-black/5 hover:opacity-100"
              >
                <XMarkIcon className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        {/* KPI & Batch Control Header */}
        <KpiHeader
          reviews={reviews}
          summaries={summaries}
          datasetMeta={datasetMeta}
          settings={settings}
          isRunning={isRunningBatch}
          progressDone={progressDone}
          progressTotal={progressTotal}
          onRunBatch={handleRunBatch}
          onCancelBatch={handleCancelBatch}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        {/* Interactive Theme Summary Tabs */}
        <ThemeSummaryTabs
          reviews={reviews}
          summaries={summaries}
          activeTheme={filters.theme}
          onSelectTheme={(theme) => updateFilters({ theme })}
          onFilterBySentiment={(sentiment) => updateFilters({ sentiment })}
        />

        {/* Filter & Queue Toolbar */}
        <section aria-label="Approval queue filters and cards" className="space-y-4">
          <div className="rounded-xl border border-border bg-white p-3.5">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FunnelIcon className="size-4 text-[#11382F]" aria-hidden="true" />
                  <h2 className="font-display text-base font-semibold text-[#10211C]">
                    Human-in-the-Loop Approval Queue
                  </h2>
                  <span className="rounded-full bg-[#E8EDE9] px-2 py-0.5 font-mono text-xs font-medium text-[#10211C] tabular-nums">
                    {filteredReviews.length} of {reviews.length}
                  </span>
                </div>

                {hasActiveFilters ? (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={handleClearFilters}
                    className="text-xs font-semibold text-[#11382F]"
                  >
                    <XMarkIcon className="size-3.5" aria-hidden="true" />
                    Clear filters
                  </Button>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">
                {/* Search */}
                <div className="relative lg:col-span-2">
                  <MagnifyingGlassIcon
                    className="pointer-events-none absolute top-2 left-2.5 size-4 text-[#546860]"
                    aria-hidden="true"
                  />
                  <Input
                    value={filters.search}
                    onChange={(e) => updateFilters({ search: e.target.value })}
                    placeholder="Search ID, venue, guest, or review..."
                    aria-label="Search reviews"
                    className="h-8 bg-[#FAFBF9] pl-8 text-xs"
                  />
                </div>

                {/* Theme Filter (two-way synced with Tabs) */}
                <Select
                  items={THEME_SELECT_LABELS}
                  value={filters.theme}
                  onValueChange={(val) => {
                    if (val) updateFilters({ theme: val as 'all' | ReviewTheme })
                  }}
                >
                  <SelectTrigger className="w-full bg-[#FAFBF9] text-xs" aria-label="Filter by theme">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Themes</SelectItem>
                    {THEMES.map((theme) => (
                      <SelectItem key={theme} value={theme}>
                        {theme}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Sentiment Filter */}
                <Select
                  items={SENTIMENT_SELECT_LABELS}
                  value={filters.sentiment}
                  onValueChange={(val) => {
                    if (val) updateFilters({ sentiment: val as SentimentFilter })
                  }}
                >
                  <SelectTrigger className="w-full bg-[#FAFBF9] text-xs" aria-label="Filter by sentiment">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(SENTIMENT_SELECT_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Approval Status Filter */}
                <Select
                  items={STATUS_SELECT_LABELS}
                  value={filters.status}
                  onValueChange={(val) => {
                    if (val) {
                      updateFilters({ status: val as 'all' | ApprovalStatus })
                    }
                  }}
                >
                  <SelectTrigger className="w-full bg-[#FAFBF9] text-xs" aria-label="Filter by approval status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(STATUS_SELECT_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Sort Order */}
                <Select
                  items={SORT_SELECT_LABELS}
                  value={filters.sort}
                  onValueChange={(val) => {
                    if (val) updateFilters({ sort: val as SortOrder })
                  }}
                >
                  <SelectTrigger className="w-full bg-[#FAFBF9] text-xs" aria-label="Sort reviews">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(SORT_SELECT_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Secondary Eval + Page Size strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-[#4D625A]">Prompt Eval:</span>
                  {(['all', 'pass', 'warn', 'fail'] as const).map((ev) => (
                    <button
                      key={ev}
                      type="button"
                      onClick={() => updateFilters({ evalStatus: ev })}
                      className={cn(
                        'rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                        filters.evalStatus === ev
                          ? 'border-[#11382F] bg-[#11382F] text-white'
                          : 'border-border bg-[#FAFBF9] text-[#3E524B] hover:bg-[#E8EDE9]',
                      )}
                    >
                      {EVAL_SELECT_LABELS[ev]}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[#4D625A]">Display:</span>
                  <Select
                    items={PAGE_SIZE_LABELS}
                    value={String(pageSize)}
                    onValueChange={(val) => {
                      if (!val) return
                      setPageSize(val === 'all' ? 'all' : Number(val))
                      setPage(1)
                    }}
                  >
                    <SelectTrigger size="sm" className="bg-[#FAFBF9] text-xs" aria-label="Reviews per page">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(PAGE_SIZE_LABELS).map(([k, label]) => (
                        <SelectItem key={k} value={k}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </div>

          {/* Review Cards List */}
          {paginatedReviews.length === 0 ? (
            <div className="rounded-xl border border-border bg-white px-6 py-12 text-center">
              <p className="font-display text-base font-semibold text-[#10211C]">
                No reviews match the active filters
              </p>
              <p className="mt-1 text-sm text-[#4D625A]">
                Adjust your search term, theme tab, sentiment filter, or approval status to inspect more feedback.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleClearFilters}
                className="mt-4"
              >
                Clear All Filters
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {paginatedReviews.map((review) => (
                <ReviewApprovalCard
                  key={review.id}
                  review={review}
                  isRegenerating={regeneratingIds.has(review.id)}
                  onDraftChange={handleDraftChange}
                  onResetToAiDraft={handleResetToAiDraft}
                  onApprove={handleApprove}
                  onEditAndApprove={handleEditAndApprove}
                  onReject={handleReject}
                  onReopenPending={handleReopenPending}
                  onRegenerate={handleRegenerate}
                />
              ))}
            </div>
          )}

          {/* Pagination Footer */}
          {filteredReviews.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-white px-4 py-3 text-xs text-[#3E524B]">
              <span className="font-mono tabular-nums">
                Showing {startItem}–{endItem} of {filteredReviews.length} matching reviews
              </span>

              {pageSize !== 'all' && totalPages > 1 ? (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={safePage <= 1}
                    onClick={() => {
                      setPage((p) => Math.max(1, p - 1))
                      window.scrollTo({ top: 0, behavior: 'smooth' })
                    }}
                  >
                    <ChevronLeftIcon className="size-3.5" aria-hidden="true" />
                    Previous
                  </Button>
                  <span className="px-2 font-mono font-semibold text-[#10211C] tabular-nums">
                    Page {safePage} / {totalPages}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={safePage >= totalPages}
                    onClick={() => {
                      setPage((p) => Math.min(totalPages, p + 1))
                      window.scrollTo({ top: 0, behavior: 'smooth' })
                    }}
                  >
                    Next
                    <ChevronRightIcon className="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      </main>

      {/* Modals */}
      <SettingsModal
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        settings={settings}
        onSave={handleSaveSettings}
      />

      <UploadModal
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        onImport={handleImport}
        onRestoreDefault={handleRestoreDefault}
        currentDatasetName={datasetMeta.name}
      />
    </div>
  )
}
