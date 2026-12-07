import { useEffect, useState } from 'react'
import {
  CheckCircleIcon,
  CpuChipIcon,
  ExclamationCircleIcon,
  EyeIcon,
  EyeSlashIcon,
  SparklesIcon,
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { testLLMConnection } from '@/lib/analyser'
import { cn } from '@/lib/utils'
import type { EngineMode, LLMSettings } from '@/types/review'

interface SettingsModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  settings: LLMSettings
  onSave: (next: LLMSettings) => void
}

const OPENAI_MODEL_LABELS: Record<string, string> = {
  'gpt-4o-mini': 'gpt-4o-mini (Fast & cost-effective)',
  'gpt-4.1-mini': 'gpt-4.1-mini (Higher reasoning)',
  'gpt-4o': 'gpt-4o (Flagship)',
}

const GEMINI_MODEL_LABELS: Record<string, string> = {
  'gemini-2.0-flash': 'gemini-2.0-flash (Fast structured JSON)',
  'gemini-2.5-flash': 'gemini-2.5-flash (Latest Flash)',
}

const BATCH_LIMIT_LABELS: Record<string, string> = {
  '10': '10 reviews per run',
  '25': '25 reviews per run',
  all: 'All reviews in dataset',
}

export function SettingsModal({
  open,
  onOpenChange,
  settings,
  onSave,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<LLMSettings>(settings)
  const [showKey, setShowKey] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testFeedback, setTestFeedback] = useState<{
    ok: boolean
    message: string
  } | null>(null)

  useEffect(() => {
    if (open) {
      setDraft(settings)
      setTestFeedback(null)
    }
  }, [open, settings])

  const activeKey =
    draft.mode === 'openai' ? draft.openaiKey : draft.geminiKey

  async function handleTestConnection() {
    setTesting(true)
    setTestFeedback(null)
    const result = await testLLMConnection(draft)
    setTestFeedback(result)
    setTesting(false)
  }

  function handleSave() {
    onSave({ ...draft, temperature: 0.2 })
    onOpenChange(false)
  }

  const modeCards: Array<{
    mode: EngineMode
    title: string
    subtitle: string
    icon: typeof CpuChipIcon
  }> = [
    {
      mode: 'demo',
      title: 'Deterministic Demo',
      subtitle: 'Instant offline triage, 0 setup',
      icon: CpuChipIcon,
    },
    {
      mode: 'openai',
      title: 'Live OpenAI',
      subtitle: 'Strict JSON Schema',
      icon: SparklesIcon,
    },
    {
      mode: 'gemini',
      title: 'Live Gemini',
      subtitle: 'Structured JSON output',
      icon: SparklesIcon,
    },
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-lg font-semibold text-[#10211C]">
            Classification &amp; Reply Engine Settings
          </DialogTitle>
          <DialogDescription>
            Choose between zero-setup Deterministic Demo Mode or Live LLM Mode with an optional OpenAI or Google Gemini API key.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-1">
          {/* Mode selector */}
          <div className="space-y-2">
            <Label className="text-xs font-semibold tracking-wide text-[#3E524B] uppercase">
              Active Engine
            </Label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {modeCards.map((item) => {
                const Icon = item.icon
                const selected = draft.mode === item.mode
                return (
                  <button
                    key={item.mode}
                    type="button"
                    onClick={() => {
                      setDraft((prev) => ({ ...prev, mode: item.mode }))
                      setTestFeedback(null)
                    }}
                    className={cn(
                      'flex flex-col items-start rounded-lg border p-3 text-left transition-colors',
                      selected
                        ? 'border-[#11382F] bg-[#E5EFEA] text-[#10211C]'
                        : 'border-border bg-white text-[#3E524B] hover:bg-[#F8FAF8]',
                    )}
                  >
                    <Icon
                      className={cn(
                        'size-4',
                        selected ? 'text-[#11382F]' : 'text-[#546860]',
                      )}
                      aria-hidden="true"
                    />
                    <span className="mt-1.5 text-sm font-semibold text-[#10211C]">
                      {item.title}
                    </span>
                    <span className="mt-0.5 text-xs text-[#4D625A]">
                      {item.subtitle}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Model Parameters Badges */}
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-[#F4F6F4] px-3 py-2 text-xs text-[#3E524B]">
            <Badge
              variant="outline"
              className="border-[#B7D4CA] bg-[#E6F1ED] font-mono text-[11px] text-[#11443A]"
            >
              temperature: 0.2
            </Badge>
            <Badge
              variant="outline"
              className="border-border bg-white font-mono text-[11px] text-[#3E524B]"
            >
              Structured JSON Schema
            </Badge>
            <span className="text-[11px] text-[#4D625A]">
              All generated replies always initialize as Pending.
            </span>
          </div>

          {draft.mode !== 'demo' ? (
            <div className="space-y-4 rounded-lg border border-border bg-[#FAFBFA] p-3.5">
              {/* API Key input */}
              <div className="space-y-1.5">
                <Label htmlFor="llm-api-key" className="text-sm font-medium text-[#10211C]">
                  {draft.mode === 'openai' ? 'OpenAI API Key' : 'Google Gemini API Key'}
                </Label>
                <div className="relative flex items-center">
                  <Input
                    id="llm-api-key"
                    type={showKey ? 'text' : 'password'}
                    value={activeKey}
                    onChange={(e) => {
                      const value = e.target.value
                      setDraft((prev) =>
                        prev.mode === 'openai'
                          ? { ...prev, openaiKey: value }
                          : { ...prev, geminiKey: value },
                      )
                    }}
                    placeholder={
                      draft.mode === 'openai' ? 'sk-...' : 'AIza...'
                    }
                    className="bg-white pr-10 font-mono text-xs"
                    autoComplete="off"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    aria-label={showKey ? 'Hide API key' : 'Reveal API key'}
                    className="absolute right-2 rounded p-1 text-[#4D625A] hover:bg-[#E8EDE9] hover:text-[#10211C]"
                  >
                    {showKey ? (
                      <EyeSlashIcon className="size-4" aria-hidden="true" />
                    ) : (
                      <EyeIcon className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <p className="text-xs text-[#4D625A]">
                  Sent directly from your browser to {draft.mode === 'openai' ? 'api.openai.com' : 'generativelanguage.googleapis.com'}. Stored in session memory by default.
                </p>
              </div>

              {/* Model + Batch Limit */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-[#3E524B]">Model</Label>
                  {draft.mode === 'openai' ? (
                    <Select
                      items={OPENAI_MODEL_LABELS}
                      value={draft.openaiModel}
                      onValueChange={(val) => {
                        if (val) setDraft((prev) => ({ ...prev, openaiModel: val }))
                      }}
                    >
                      <SelectTrigger className="w-full bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(OPENAI_MODEL_LABELS).map(([id, label]) => (
                          <SelectItem key={id} value={id}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Select
                      items={GEMINI_MODEL_LABELS}
                      value={draft.geminiModel}
                      onValueChange={(val) => {
                        if (val) setDraft((prev) => ({ ...prev, geminiModel: val }))
                      }}
                    >
                      <SelectTrigger className="w-full bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(GEMINI_MODEL_LABELS).map(([id, label]) => (
                          <SelectItem key={id} value={id}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-[#3E524B]">
                    Live Batch Limit
                  </Label>
                  <Select
                    items={BATCH_LIMIT_LABELS}
                    value={String(draft.liveBatchLimit)}
                    onValueChange={(val) => {
                      if (!val) return
                      const parsed = val === 'all' ? 'all' : Number(val)
                      setDraft((prev) => ({ ...prev, liveBatchLimit: parsed }))
                    }}
                  >
                    <SelectTrigger className="w-full bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(BATCH_LIMIT_LABELS).map(([id, label]) => (
                        <SelectItem key={id} value={id}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Session vs local persistence */}
              <div className="flex items-center justify-between gap-3 rounded-md border border-border/80 bg-white px-3 py-2">
                <div className="space-y-0.5">
                  <Label htmlFor="remember-keys" className="text-xs font-medium text-[#10211C]">
                    Remember key across browser restarts
                  </Label>
                  <p className="text-[11px] text-[#4D625A]">
                    Off uses sessionStorage only (cleared when tab closes).
                  </p>
                </div>
                <Switch
                  id="remember-keys"
                  checked={draft.rememberKeysLocally}
                  onCheckedChange={(checked) =>
                    setDraft((prev) => ({ ...prev, rememberKeysLocally: checked }))
                  }
                />
              </div>

              {/* Test connection */}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleTestConnection}
                  disabled={testing || activeKey.trim().length === 0}
                  className="bg-white"
                >
                  {testing ? 'Testing connection...' : 'Test Connection'}
                </Button>
                {activeKey.trim().length === 0 ? (
                  <span className="text-xs text-[#4D625A]">
                    Enter an API key to test live requests.
                  </span>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-[#B7DFC8] bg-[#E6F4EC] p-3 text-xs leading-relaxed text-[#146C43]">
              <strong>Deterministic Demo Mode</strong> classifies all 100 reviews locally in milliseconds using weighted hospitality lexicons, sarcasm detection, edge-case rules, and brand-safe response templates—zero API key required.
            </div>
          )}

          {testFeedback ? (
            <div
              className={cn(
                'flex items-start gap-2 rounded-lg border p-3 text-xs',
                testFeedback.ok
                  ? 'border-[#B7DFC8] bg-[#E6F4EC] text-[#146C43]'
                  : 'border-[#F1C1C4] bg-[#FCEBEC] text-[#9B2226]',
              )}
              role="status"
            >
              {testFeedback.ok ? (
                <CheckCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              ) : (
                <ExclamationCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              )}
              <span>{testFeedback.message}</span>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="button" onClick={handleSave}>
            Save Settings
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
