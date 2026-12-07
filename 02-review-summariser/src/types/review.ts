export const THEMES = [
  'Service & Staff',
  'Cleanliness & Hygiene',
  'Food & Beverage',
  'Pricing & Value',
  'Ambiance & Noise',
] as const

export type ReviewTheme = (typeof THEMES)[number]

export type SentimentLabel = 'positive' | 'negative' | 'mixed'

export type ApprovalStatus = 'pending' | 'approved' | 'rejected'

export type EngineMode = 'demo' | 'openai' | 'gemini'

export type EvalStatus = 'pass' | 'warn' | 'fail'

export type EdgeCaseType =
  | 'ultra_short'
  | 'rating_mismatch'
  | 'all_caps'
  | 'non_english'
  | 'emoji_heavy'
  | 'safety_allergy'
  | 'refund_demand'
  | 'wrong_venue'
  | 'multi_theme'

export interface ThemeMeta {
  shortLabel: string
  color: string
  bgTint: string
  borderTint: string
  textColor: string
  description: string
}

export const THEME_META: Record<ReviewTheme, ThemeMeta> = {
  'Service & Staff': {
    shortLabel: 'Service',
    color: '#145245',
    bgTint: '#E6F1ED',
    borderTint: '#B7D4CA',
    textColor: '#11443A',
    description:
      'Front desk check-in, concierge support, table pacing, valet responsiveness, and billing communication.',
  },
  'Cleanliness & Hygiene': {
    shortLabel: 'Cleanliness',
    color: '#255B7A',
    bgTint: '#E8F1F7',
    borderTint: '#B9D1E0',
    textColor: '#1D4A64',
    description:
      'Housekeeping thoroughness, linens, bathroom sanitation, kitchen hygiene, and odor control.',
  },
  'Food & Beverage': {
    shortLabel: 'Food & Drink',
    color: '#6E324B',
    bgTint: '#F4EAEF',
    borderTint: '#DEC0CC',
    textColor: '#5B283D',
    description:
      'Dish execution, temperature, breakfast spread, allergen safety, bar craft, and pastry freshness.',
  },
  'Pricing & Value': {
    shortLabel: 'Pricing',
    color: '#855A10',
    bgTint: '#FBF3E2',
    borderTint: '#E8D09E',
    textColor: '#6D480B',
    description:
      'Room rate fairness, resort and parking fees, portion-to-price ratio, deposit holds, and invoice clarity.',
  },
  'Ambiance & Noise': {
    shortLabel: 'Ambiance',
    color: '#485E2B',
    bgTint: '#EDF2E7',
    borderTint: '#C8D6B5',
    textColor: '#3B4D22',
    description:
      'Soundproofing, HVAC acoustics, lighting, seating comfort, lobby atmosphere, and event noise bleed.',
  },
}

export const EDGE_CASE_LABELS: Record<EdgeCaseType, string> = {
  ultra_short: 'Ultra-short',
  rating_mismatch: 'Rating mismatch',
  all_caps: 'All-caps',
  non_english: 'Non-English',
  emoji_heavy: 'Emoji-heavy',
  safety_allergy: 'Allergy safety',
  refund_demand: 'Refund request',
  wrong_venue: 'Wrong venue',
  multi_theme: 'Multi-theme',
}

export type VenueType = 'hotel' | 'restaurant'

export interface RawReview {
  id: string
  author: string
  venue: string
  venueType: VenueType
  rating: number
  date: string
  source: string
  text: string
}

export interface EvalCriterion {
  status: EvalStatus
  label: string
  detail: string
}

export interface PromptEvalResult {
  overall: EvalStatus
  score: number
  passedCount: number
  tone: EvalCriterion
  politeness: EvalCriterion
  grounding: EvalCriterion
  flags: string[]
}

export interface AnalysedReview extends RawReview {
  isAnalysed: boolean
  theme: ReviewTheme
  secondaryTheme?: ReviewTheme
  themeConfidence: number
  sentiment: SentimentLabel
  sentimentScore: number
  isSarcastic: boolean
  edgeCase: EdgeCaseType | null
  matchedSignals: string[]
  aiDraftReply: string
  draftReply: string
  draftVariant: number
  wasEdited: boolean
  approvalStatus: ApprovalStatus
  rejectionNote?: string
  reviewedAt?: string
  engineUsed: EngineMode
  evalResult: PromptEvalResult
}

export interface ThemeSummary {
  theme: ReviewTheme
  count: number
  sharePercent: number
  avgRating: number
  avgSentimentScore: number
  positiveCount: number
  mixedCount: number
  negativeCount: number
  sarcasticCount: number
  edgeCaseCount: number
  pendingCount: number
  approvedCount: number
  rejectedCount: number
  topPraiseSignals: string[]
  topIssueSignals: string[]
  executiveSummary: string
}

export interface LLMSettings {
  mode: EngineMode
  openaiKey: string
  openaiModel: string
  geminiKey: string
  geminiModel: string
  temperature: number
  rememberKeysLocally: boolean
  liveBatchLimit: number | 'all'
}

export type SentimentFilter =
  | 'all'
  | 'positive'
  | 'mixed'
  | 'negative'
  | 'sarcastic'
  | 'edge_case'

export type EvalFilter = 'all' | 'pass' | 'warn' | 'fail'

export type SortOrder =
  | 'priority'
  | 'newest'
  | 'lowest_rating'
  | 'highest_rating'
  | 'eval_notices'
  | 'id_asc'

export interface FilterState {
  search: string
  theme: 'all' | ReviewTheme
  sentiment: SentimentFilter
  status: 'all' | ApprovalStatus
  evalStatus: EvalFilter
  sort: SortOrder
}

export interface DatasetMeta {
  name: string
  sourceType: 'default' | 'uploaded'
  uploadedAt?: string
  lastAnalysedAt?: string
  lastEngine?: EngineMode
  totalCount: number
}
