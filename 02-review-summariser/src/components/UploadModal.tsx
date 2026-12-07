import { useRef, useState, type DragEvent } from 'react'
import {
  ArrowPathIcon,
  ArrowUpTrayIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  downloadTextFile,
  getSampleCSV,
  getSampleJSON,
  parseUploadedFile,
  type ParsedUploadResult,
} from '@/lib/fileIO'
import { cn } from '@/lib/utils'
import type { RawReview } from '@/types/review'

interface UploadModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onImport: (reviews: RawReview[], fileName: string, mode: 'replace' | 'append') => void
  onRestoreDefault: () => void
  currentDatasetName: string
}

export function UploadModal({
  open,
  onOpenChange,
  onImport,
  onRestoreDefault,
  currentDatasetName,
}: UploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [dragging, setDragging] = useState(false)
  const [fileName, setFileName] = useState<string>('')
  const [parsed, setParsed] = useState<ParsedUploadResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  function handleFile(file: File) {
    setError(null)
    setParsed(null)
    setFileName(file.name)

    const reader = new FileReader()
    reader.onload = () => {
      try {
        const text = typeof reader.result === 'string' ? reader.result : ''
        const result = parseUploadedFile(file.name, text)
        setParsed(result)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to parse uploaded file.')
      }
    }
    reader.onerror = () => {
      setError('Could not read the selected file.')
    }
    reader.readAsText(file)
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) handleFile(file)
  }

  function commitImport(mode: 'replace' | 'append') {
    if (!parsed) return
    onImport(parsed.reviews, fileName || 'uploaded-reviews', mode)
    setParsed(null)
    setFileName('')
    setError(null)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-display text-lg font-semibold text-[#10211C]">
            Upload Review Batch (CSV or JSON)
          </DialogTitle>
          <DialogDescription>
            Test your own hotel or restaurant reviews. Accepts CSV headers like{' '}
            <code className="rounded bg-[#E8EDE9] px-1 py-0.5 font-mono text-[11px]">
              text / review, rating, author, venue, source, date
            </code>{' '}
            or a JSON array.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Drag and Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={cn(
              'flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-7 text-center transition-colors',
              dragging
                ? 'border-[#11382F] bg-[#E5EFEA]'
                : 'border-[#C5D2CA] bg-[#F8FAF8] hover:border-[#8BA396]',
            )}
          >
            <div className="flex size-10 items-center justify-center rounded-full bg-[#E5EFEA] text-[#11382F]">
              <ArrowUpTrayIcon className="size-5" aria-hidden="true" />
            </div>
            <p className="mt-2.5 text-sm font-semibold text-[#10211C]">
              Drop a .csv or .json review batch here
            </p>
            <p className="mt-1 text-xs text-[#4D625A]">
              Only a review text column is mandatory; missing ratings default to 3★.
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                className="bg-white"
              >
                Choose File
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  downloadTextFile('sample-reviews.csv', getSampleCSV(), 'text/csv;charset=utf-8')
                }
              >
                <DocumentTextIcon className="size-3.5" aria-hidden="true" />
                Sample CSV
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  downloadTextFile(
                    'sample-reviews.json',
                    getSampleJSON(),
                    'application/json;charset=utf-8',
                  )
                }
              >
                <DocumentTextIcon className="size-3.5" aria-hidden="true" />
                Sample JSON
              </Button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.json,text/csv,application/json"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) handleFile(f)
                e.target.value = ''
              }}
            />
          </div>

          {error ? (
            <div
              className="flex items-start gap-2 rounded-lg border border-[#F1C1C4] bg-[#FCEBEC] p-3 text-xs text-[#9B2226]"
              role="alert"
            >
              <ExclamationTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          {parsed ? (
            <div className="space-y-3 rounded-xl border border-border bg-white p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge className="bg-[#11382F] text-[#F4F7F5] tabular-nums">
                    {parsed.reviews.length} valid {parsed.reviews.length === 1 ? 'review' : 'reviews'}
                  </Badge>
                  <span className="font-mono text-xs text-[#4D625A]">{fileName}</span>
                </div>
              </div>

              {parsed.warnings.length > 0 ? (
                <ul className="space-y-1 rounded-md border border-[#EED49B] bg-[#FDF4DF] px-3 py-2 text-xs text-[#7A510D]">
                  {parsed.warnings.map((w) => (
                    <li key={w}>• {w}</li>
                  ))}
                </ul>
              ) : null}

              <div className="max-h-44 overflow-auto rounded-lg border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[#E8EDE9] text-[#10211C]">
                    <tr>
                      <th className="px-2.5 py-1.5 font-semibold">ID</th>
                      <th className="px-2.5 py-1.5 font-semibold">Venue</th>
                      <th className="px-2.5 py-1.5 font-semibold">★</th>
                      <th className="px-2.5 py-1.5 font-semibold">Excerpt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {parsed.reviews.slice(0, 5).map((r) => (
                      <tr key={r.id} className="bg-white">
                        <td className="px-2.5 py-1.5 font-mono text-[11px] text-[#4D625A]">
                          {r.id}
                        </td>
                        <td className="px-2.5 py-1.5 font-medium text-[#10211C]">
                          {r.venue}
                        </td>
                        <td className="px-2.5 py-1.5 font-mono tabular-nums">{r.rating}</td>
                        <td className="max-w-xs truncate px-2.5 py-1.5 text-[#3E524B]">
                          {r.text}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => commitImport('append')}
                >
                  Append to Current Dataset
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => commitImport('replace')}
                >
                  Replace Dataset ({parsed.reviews.length})
                </Button>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-[#F4F6F4] px-3 py-2 text-xs text-[#3E524B]">
            <span>
              Active dataset: <strong className="text-[#10211C]">{currentDatasetName}</strong>
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 bg-white text-xs"
              onClick={() => {
                onRestoreDefault()
                setParsed(null)
                setError(null)
                onOpenChange(false)
              }}
            >
              <ArrowPathIcon className="size-3.5" aria-hidden="true" />
              Restore Default 100 Reviews
            </Button>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
