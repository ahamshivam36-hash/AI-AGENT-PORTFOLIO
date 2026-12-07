import type { AnalysedReview, DatasetMeta, LLMSettings } from '@/types/review'

const REVIEWS_KEY = 'review-summariser:reviews:v1'
const META_KEY = 'review-summariser:meta:v1'
const SETTINGS_KEY = 'review-summariser:settings:v1'
const SESSION_KEYS_KEY = 'review-summariser:session-keys:v1'
const LOCAL_KEYS_KEY = 'review-summariser:local-keys:v1'

export const DEFAULT_LLM_SETTINGS: LLMSettings = {
  mode: 'demo',
  openaiKey: '',
  openaiModel: 'gpt-4o-mini',
  geminiKey: '',
  geminiModel: 'gemini-2.0-flash',
  temperature: 0.2,
  rememberKeysLocally: false,
  liveBatchLimit: 25,
}

export function loadStoredReviews(): AnalysedReview[] | null {
  try {
    const raw = localStorage.getItem(REVIEWS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed) || parsed.length === 0) return null
    return parsed as AnalysedReview[]
  } catch {
    return null
  }
}

export function saveStoredReviews(reviews: AnalysedReview[]): void {
  try {
    localStorage.setItem(REVIEWS_KEY, JSON.stringify(reviews))
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadDatasetMeta(): DatasetMeta | null {
  try {
    const raw = localStorage.getItem(META_KEY)
    if (!raw) return null
    return JSON.parse(raw) as DatasetMeta
  } catch {
    return null
  }
}

export function saveDatasetMeta(meta: DatasetMeta): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta))
  } catch {
    // Ignore storage errors gracefully
  }
}

export function loadLLMSettings(): LLMSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    const base: LLMSettings = raw
      ? { ...DEFAULT_LLM_SETTINGS, ...(JSON.parse(raw) as Partial<LLMSettings>) }
      : { ...DEFAULT_LLM_SETTINGS }

    // Always force temperature 0.2 per specification
    base.temperature = 0.2

    const sessionKeysRaw = sessionStorage.getItem(SESSION_KEYS_KEY)
    const localKeysRaw = base.rememberKeysLocally
      ? localStorage.getItem(LOCAL_KEYS_KEY)
      : null
    const keySource = sessionKeysRaw ?? localKeysRaw
    if (keySource) {
      const parsedKeys = JSON.parse(keySource) as { openaiKey?: string; geminiKey?: string }
      base.openaiKey = parsedKeys.openaiKey ?? ''
      base.geminiKey = parsedKeys.geminiKey ?? ''
    }

    return base
  } catch {
    return { ...DEFAULT_LLM_SETTINGS }
  }
}

export function saveLLMSettings(settings: LLMSettings): void {
  try {
    const prefsOnly = {
      mode: settings.mode,
      openaiModel: settings.openaiModel,
      geminiModel: settings.geminiModel,
      temperature: 0.2,
      rememberKeysLocally: settings.rememberKeysLocally,
      liveBatchLimit: settings.liveBatchLimit,
    }
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(prefsOnly))

    const keysPayload = JSON.stringify({
      openaiKey: settings.openaiKey,
      geminiKey: settings.geminiKey,
    })
    sessionStorage.setItem(SESSION_KEYS_KEY, keysPayload)

    if (settings.rememberKeysLocally) {
      localStorage.setItem(LOCAL_KEYS_KEY, keysPayload)
    } else {
      localStorage.removeItem(LOCAL_KEYS_KEY)
    }
  } catch {
    // Ignore storage errors gracefully
  }
}

export function clearWorkspaceStorage(): void {
  try {
    localStorage.removeItem(REVIEWS_KEY)
    localStorage.removeItem(META_KEY)
  } catch {
    // Ignore
  }
}
