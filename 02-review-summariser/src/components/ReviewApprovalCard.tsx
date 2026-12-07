import { useRef, useState } from 'react'
import {
  ArrowPathIcon,
  CheckIcon,
  ClipboardDocumentIcon,
  PencilSquareIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import {
  CheckCircleIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  StarIcon as StarSolid,
  XCircleIcon,
} from '@heroicons/react/20/solid'
import { StarIcon as StarOutline } from '@heroicons/react/24/outline'
import { EvalCheckBadge } from '@/components/EvalCheckBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import {
  EDGE_CASE_LABELS,
  THEME_META,
  type AnalysedReview,
} from '@/types/review'

interface ReviewApprovalCardProps {
  review: AnalysedReview
  isRegenerating: boolean
  onDraftChange: (id: string, nextText: string) => void
  onResetToAiDraft: (id: string) => void
  onApprove: (id: string) => void
  onEditAndApprove: (id: string) => void
  onReject: (id: string, note: string) => void
  onReopenPending: (id: string) => void
  onRegenerate: (id: string) => void
}

function formatShortDate(dateStr: string): string {
  const parsed = new Date(`${dateStr}T12:00:00`)
  if (Number.isNaN(parsed.getTime())) return dateStr
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function ReviewApprovalCard({
  review,
  isRegenerating,
  onDraftChange,
  onResetToAiDraft,
  onApprove,
  onEditAndApprove,
  onReject,
  onReopenPending,
  onRegenerate,
}: ReviewApprovalCardProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const [copied, setCopied] = useState(false)
  const [isEditingHint, setIsEditingHint] = useState(false)
  const [showRejectBox, setShowRejectBox] = useState(false)
  const [rejectReason, setRejectReason] = useState(review.rejectionNote ?? '')

  const themeMeta = THEME_META[review.theme]
  const isModifiedFromAI =
    review.isAnalysed &&
    review.draftReply.trim() !== review.aiDraftReply.trim()
  const isFail = review.evalResult.overall === 'fail'
  const charCount = review.draftReply.length
  const wordCount = review.draftReply.trim()
    ? review.draftReply.trim().split(/\s+/).length
    : 0

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(review.draftReply)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Ignore clipboard failures
    }
  }

  function handleEditAndApproveClick() {
    if (!isModifiedFromAI && !isEditingHint) {
      setIsEditingHint(true)
      const el = textareaRef.current
      if (el) {
        el.focus()
        const len = el.value.length
        el.setSelectionRange(len, len)
      }
      return
    }
    if (isFail) return
    setIsEditingHint(false)
    onEditAndApprove(review.id)
  }

  function handleConfirmReject() {
    onReject(review.id, rejectReason.trim())
    setShowRejectBox(false)
  }

  const statusPill =
    review.approvalStatus === 'approved'
      ? {
          label: 'Approved',
          icon: CheckCircleIcon,
          classes: 'border-[#B7DFC8] bg-[#E6F4EC] text-[#146C43]',
        }
      : review.approvalStatus === 'rejected'
        ? {
            label: 'Rejected',
            icon: XCircleIcon,
            classes: 'border-[#F1C1C4] bg-[#FCEBEC] text-[#9B2226]',
          }
        : {
            label: 'Pending Review',
            icon: ClockIcon,
            classes: 'border-[#EED49B] bg-[#FDF4DF] text-[#7A510D]',
          }

  const StatusIcon = statusPill.icon

  const sentimentPill =
    review.sentiment === 'positive'
      ? 'border-[#B7DFC8] bg-[#E6F4EC] text-[#146C43]'
      : review.sentiment === 'negative'
        ? 'border-[#F1C1C4] bg-[#FCEBEC] text-[#9B2226]'
        : 'border-[#EED49B] bg-[#FDF4DF] text-[#7A510D]'

  return (
    <Card
      className={cn(
        'gap-0 overflow-hidden rounded-xl border border-border bg-white py-0 ring-0 transition-colors',
        review.approvalStatus === 'approved' && 'border-[#B7DFC8]',
        review.approvalStatus === 'rejected' && 'border-[#E7B5B8]',
      )}
    >
      {/* Top Enamel Key-Tag Bar (full-width header strip with theme tint) */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 px-4 py-2.5"
        style={{ backgroundColor: themeMeta.bgTint }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold"
            style={{
              backgroundColor: '#FFFFFF',
              borderColor: themeMeta.borderTint,
              color: themeMeta.textColor,
            }}
          >
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: themeMeta.color }}
              aria-hidden="true"
            />
            {review.theme}
          </span>

          {review.secondaryTheme ? (
            <span className="rounded-full border border-border bg-white/80 px-2 py-0.5 text-[11px] font-medium text-[#3E524B]">
              +{THEME_META[review.secondaryTheme].shortLabel}
            </span>
          ) : null}

          <span className="font-mono text-xs font-medium text-[#3E524B] tabular-nums">
            {review.id}
          </span>
          <span className="text-xs font-semibold text-[#10211C]">
            {review.venue}
          </span>
          <span className="text-xs text-[#4D625A]">
            · {review.source} · {formatShortDate(review.date)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
              statusPill.classes,
            )}
          >
            <StatusIcon className="size-3.5" aria-hidden="true" />
            {statusPill.label}
          </span>
        </div>
      </div>

      {/* Split-View Body */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Original Customer Review */}
        <div className="flex flex-col justify-between gap-4 border-b border-border/80 p-4 sm:p-5 lg:col-span-5 lg:border-r lg:border-b-0">
          <div className="space-y-3">
            {/* Guest + Star Rating */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-[#10211C]">
                  {review.author}
                </p>
                <p className="text-xs capitalize text-[#4D625A]">
                  {review.venueType} guest
                </p>
              </div>

              <div
                className="flex items-center gap-0.5"
                aria-label={`${review.rating} out of 5 stars`}
              >
                {[1, 2, 3, 4, 5].map((star) =>
                  star <= review.rating ? (
                    <StarSolid
                      key={star}
                      className="size-4 text-[#C48A22]"
                      aria-hidden="true"
                    />
                  ) : (
                    <StarOutline
                      key={star}
                      className="size-4 text-[#B9C5BE]"
                      aria-hidden="true"
                    />
                  ),
                )}
              </div>
            </div>

            {/* Sentiment, Sarcasm & Edge-case Badges */}
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant="outline"
                className={cn('text-[11px] font-semibold tabular-nums', sentimentPill)}
              >
                {review.sentiment.charAt(0).toUpperCase() + review.sentiment.slice(1)} (
                {review.sentimentScore > 0
                  ? `+${review.sentimentScore.toFixed(2)}`
                  : review.sentimentScore.toFixed(2)}
                )
              </Badge>

              {review.isSarcastic ? (
                <Badge
                  variant="outline"
                  className="border-[#C4D0EB] bg-[#EBF0FA] text-[11px] font-semibold text-[#36497A]"
                >
                  Sarcastic
                </Badge>
              ) : null}

              {review.edgeCase ? (
                <Badge
                  variant="outline"
                  className="border-[#EED49B] bg-[#FDF4DF] text-[11px] font-semibold text-[#7A510D]"
                >
                  {EDGE_CASE_LABELS[review.edgeCase]}
                </Badge>
              ) : null}
            </div>

            {/* Review Text */}
            <blockquote className="text-[15px] leading-relaxed text-[#10211C]">
              “{review.text}”
            </blockquote>
          </div>

          {/* Signals Footer */}
          {review.matchedSignals.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-3">
              <span className="text-[11px] font-semibold text-[#4D625A]">
                Detected signals:
              </span>
              {review.matchedSignals.map((sig) => (
                <span
                  key={sig}
                  className="rounded-md bg-[#F4F6F4] px-2 py-0.5 text-[11px] text-[#3E524B]"
                >
                  {sig}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        {/* Right: Editable Drafted Reply + Prompt Eval + HITL Actions */}
        <div className="flex flex-col justify-between gap-3.5 bg-[#FAFBF9] p-4 sm:p-5 lg:col-span-7">
          <div className="space-y-3">
            {/* Draft Header + Live Prompt Evaluation Check */}
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-[#10211C]">
                  Drafted Response
                </span>
                <span className="rounded bg-[#E8EDE9] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#3E524B]">
                  {review.engineUsed === 'demo'
                    ? 'Demo'
                    : review.engineUsed === 'openai'
                      ? 'OpenAI'
                      : 'Gemini'}
                </span>
                {review.wasEdited || isModifiedFromAI ? (
                  <span className="rounded bg-[#E5EFEA] px-1.5 py-0.5 text-[10px] font-semibold text-[#11382F]">
                    Edited
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#4D625A] transition-colors hover:bg-[#E8EDE9] hover:text-[#10211C]"
                >
                  {copied ? (
                    <>
                      <CheckIcon className="size-3.5 text-[#146C43]" aria-hidden="true" />
                      <span className="text-[#146C43]">Copied</span>
                    </>
                  ) : (
                    <>
                      <ClipboardDocumentIcon className="size-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              <EvalCheckBadge evalResult={review.evalResult} />
            </div>

            {!review.isAnalysed ? (
              <div className="rounded-lg border border-[#EED49B] bg-[#FDF4DF] px-3 py-2 text-xs text-[#7A510D]">
                Uploaded review awaiting analysis. Click <strong>Run Batch Analysis</strong> above or edit a reply manually below.
              </div>
            ) : null}

            {/* Editable Textarea */}
            <div className="space-y-1.5">
              <Textarea
                ref={textareaRef}
                value={review.draftReply}
                onChange={(e) => onDraftChange(review.id, e.target.value)}
                aria-label={`Drafted customer reply for ${review.id}`}
                rows={5}
                className={cn(
                  'min-h-[126px] resize-y bg-white text-sm leading-relaxed text-[#10211C]',
                  isEditingHint && 'border-[#11382F] ring-2 ring-[#11382F]/20',
                  isFail && 'border-[#9B2226] focus-visible:border-[#9B2226]',
                )}
                placeholder="Draft a polite, grounded response..."
              />

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4D625A]">
                <span className="font-mono tabular-nums">
                  {wordCount} words · {charCount} chars
                </span>
                <div className="flex items-center gap-3">
                  {isEditingHint ? (
                    <span className="font-medium text-[#11382F]">
                      Editing enabled — click “Edit &amp; Approve” when ready
                    </span>
                  ) : null}
                  {isModifiedFromAI ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingHint(false)
                        onResetToAiDraft(review.id)
                      }}
                      className="font-semibold text-[#11382F] underline hover:text-[#0D2C25]"
                    >
                      Reset to AI draft
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Inline Guardrail Alert when Eval is Flagged */}
            {isFail ? (
              <div
                className="flex items-start gap-2 rounded-lg border border-[#F1C1C4] bg-[#FCEBEC] px-3 py-2 text-xs text-[#9B2226]"
                role="alert"
              >
                <ExclamationTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>
                  <strong>Approval paused:</strong> {review.evalResult.flags[0] ?? 'Draft failed brand-safety check'}. Edit the text or regenerate before approving.
                </span>
              </div>
            ) : null}

            {/* Rejection Note Banner */}
            {review.approvalStatus === 'rejected' && review.rejectionNote ? (
              <div className="rounded-lg border border-[#F1C1C4] bg-[#FCEBEC]/60 px-3 py-2 text-xs text-[#9B2226]">
                <strong>Rejection reason:</strong> {review.rejectionNote}
              </div>
            ) : null}

            {/* Inline Reject Reason Drawer */}
            {showRejectBox ? (
              <div className="flex flex-col gap-2 rounded-lg border border-[#F1C1C4] bg-white p-3 sm:flex-row sm:items-center">
                <Input
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Optional note (e.g., escalate to GM offline)..."
                  className="h-8 flex-1 text-xs"
                  aria-label="Rejection note"
                />
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={handleConfirmReject}
                  >
                    Confirm Reject
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowRejectBox(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : null}
          </div>

          {/* HITL Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                disabled={
                  isFail ||
                  (review.approvalStatus === 'approved' && !isModifiedFromAI)
                }
                onClick={() => {
                  setIsEditingHint(false)
                  onApprove(review.id)
                }}
                className={cn(
                  'gap-1.5 font-semibold',
                  review.approvalStatus === 'approved' && !isModifiedFromAI
                    ? 'bg-[#E6F4EC] text-[#146C43] border border-[#B7DFC8]'
                    : 'bg-[#146C43] text-white hover:bg-[#105735]',
                )}
              >
                <CheckIcon className="size-3.5" aria-hidden="true" />
                {review.approvalStatus === 'approved' && !isModifiedFromAI
                  ? 'Approved'
                  : 'Approve'}
              </Button>

              <Button
                type="button"
                size="sm"
                variant={isModifiedFromAI ? 'default' : 'outline'}
                disabled={isModifiedFromAI && isFail}
                onClick={handleEditAndApproveClick}
                className={cn(
                  'gap-1.5 font-semibold',
                  isModifiedFromAI
                    ? 'bg-[#11382F] text-[#F4F7F5] hover:bg-[#0D2C25]'
                    : 'bg-white text-[#10211C]',
                )}
              >
                <PencilSquareIcon className="size-3.5" aria-hidden="true" />
                {isModifiedFromAI || isEditingHint
                  ? 'Save Edit & Approve'
                  : 'Edit & Approve'}
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isRegenerating}
                onClick={() => {
                  setIsEditingHint(false)
                  setShowRejectBox(false)
                  onRegenerate(review.id)
                }}
                className="gap-1.5 bg-white font-medium text-[#10211C]"
              >
                <ArrowPathIcon
                  className={cn('size-3.5', isRegenerating && 'animate-spin')}
                  aria-hidden="true"
                />
                {isRegenerating ? 'Regenerating...' : 'Regenerate'}
              </Button>

              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={() => setShowRejectBox((prev) => !prev)}
                className="gap-1 font-medium"
              >
                <XMarkIcon className="size-3.5" aria-hidden="true" />
                Reject
              </Button>
            </div>

            {review.approvalStatus !== 'pending' ? (
              <div className="flex items-center gap-2 text-[11px] text-[#4D625A]">
                {review.reviewedAt ? (
                  <span className="font-mono tabular-nums">
                    {new Date(review.reviewedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => onReopenPending(review.id)}
                  className="font-semibold text-[#11382F] underline hover:text-[#0D2C25]"
                >
                  Reopen Pending
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </Card>
  )
}
