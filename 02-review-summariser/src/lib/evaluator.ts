import {
  THEME_META,
  type EdgeCaseType,
  type EvalStatus,
  type PromptEvalResult,
  type RawReview,
  type ReviewTheme,
  type SentimentLabel,
} from '@/types/review'

export interface EvalContext {
  theme: ReviewTheme
  sentiment: SentimentLabel
  isSarcastic: boolean
  edgeCase: EdgeCaseType | null
  wasEdited?: boolean
}

const STOPWORDS = new Set([
  'about', 'after', 'again', 'almost', 'alone', 'along', 'already', 'also',
  'although', 'always', 'among', 'another', 'anyone', 'anything', 'around',
  'asked', 'asking', 'back', 'because', 'been', 'before', 'being', 'between',
  'both', 'could', 'didn', 'does', 'doing', 'done', 'down', 'during', 'each',
  'either', 'else', 'enough', 'even', 'ever', 'every', 'everyone', 'felt',
  'first', 'five', 'four', 'from', 'gave', 'getting', 'given', 'going',
  'good', 'great', 'hadn', 'have', 'having', 'here', 'herself', 'himself',
  'however', 'into', 'just', 'kept', 'know', 'last', 'late', 'later', 'left',
  'less', 'like', 'little', 'long', 'looked', 'made', 'make', 'many', 'maybe',
  'mean', 'meant', 'more', 'most', 'much', 'must', 'myself', 'near', 'need',
  'never', 'next', 'nice', 'night', 'none', 'nothing', 'once', 'only', 'other',
  'others', 'otherwise', 'over', 'paid', 'really', 'right', 'said', 'same',
  'should', 'since', 'some', 'someone', 'something', 'soon', 'still', 'such',
  'sure', 'take', 'taken', 'taking', 'than', 'that', 'their', 'them', 'then',
  'there', 'these', 'they', 'thing', 'things', 'this', 'those', 'though',
  'three', 'through', 'time', 'times', 'today', 'together', 'told', 'took',
  'toward', 'twice', 'under', 'until', 'upon', 'very', 'wait', 'waited',
  'want', 'wanted', 'wasn', 'went', 'were', 'what', 'when', 'where', 'whether',
  'which', 'while', 'whole', 'whose', 'will', 'with', 'within', 'without',
  'would', 'your', 'yours', 'zero',
])

const THEME_GROUNDING_WORDS: Record<ReviewTheme, string[]> = {
  'Service & Staff': [
    'team', 'staff', 'desk', 'service', 'check-in', 'concierge', 'server',
    'hospitality', 'valet', 'attentive', 'accueil', 'servicio', 'wait', 'care',
  ],
  'Cleanliness & Hygiene': [
    'housekeeping', 'clean', 'cleanliness', 'room', 'suite', 'inspection',
    'sanitation', 'standards', 'fresh', 'hygiene', 'tub', 'linens', 'refresh',
  ],
  'Food & Beverage': [
    'kitchen', 'culinary', 'dish', 'meal', 'breakfast', 'coffee', 'dining',
    'menu', 'chef', 'flavor', 'allergy', 'allergen', 'food', 'beverage', 'pasta',
  ],
  'Pricing & Value': [
    'rate', 'fee', 'charges', 'folio', 'billing', 'value', 'pricing', 'parking',
    'invoice', 'transparent', 'transparency', 'experience', 'stay', 'cost',
  ],
  'Ambiance & Noise': [
    'comfort', 'quiet', 'noise', 'sound', 'atmosphere', 'ambiance', 'acoustics',
    'rest', 'sleep', 'lighting', 'climatisation', 'room', 'dining', 'peaceful',
  ],
}

const KNOWN_VENUES = [
  'The Linden Grand Hotel',
  'Harborview Suites',
  'Alder & Pine Lodge',
  'Bistro Marais',
  'The Copper Kettle',
  'Osteria Solis',
]

const PROMISE_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern:
      /\b(?:will|shall|can|happily|gladly|certainly|definitely|immediately|have|has|we'll|i'll)\s+(?:\w+\s+){0,4}?(refund|reimburse|credit|compensate|waive|discount|voucher|gift\s*card|comp|free\s+(?:night|stay|meal|room)|fee\s*waiver)\b/i,
    reason: 'Promises an unapproved refund, credit, waiver, or voucher',
  },
  {
    pattern:
      /\b(?:issue|issuing|send|sending|apply|applying|offer|offering|provide|providing|grant|granting|give|giving|process|processing)\s+(?:you\s+)?(?:a\s+|an\s+|your\s+)?(?:\w+\s+){0,2}?(refund|voucher|credit|discount|reimbursement|free\s+(?:night|stay|meal)|complimentary\s+(?:night|stay|meal))\b/i,
    reason: 'Offers unapproved monetary compensation or complimentary items',
  },
  {
    pattern:
      /\b(?:full|partial|50%|100%|monetary|\$\d+)\s+(?:refund|voucher|credit|discount|reimbursement|compensation)\b/i,
    reason: 'Commits to specific financial refund or voucher amounts',
  },
  {
    pattern:
      /\b(?:guarantee|promise)\s+(?:that\s+)?(?:this\s+)?(?:will\s+never|won't\s+ever|never\s+again)\b/i,
    reason: 'Makes an absolute operational guarantee',
  },
]

const NEGATIVE_GUARD_PHRASES = [
  /\b(?:cannot|can't|unable to|not able to|do not|don't)\s+(?:approve|issue|promise|offer|process|guarantee)\b/i,
  /\bwithout\s+making\s+(?:unapproved\s+)?promises\b/i,
]

const SARCASM_ECHO_PATTERN =
  /\b(?:so\s+glad|thrilled|delighted|happy\s+to\s+hear|wonderful\s+to\s+know|overjoyed)\s+(?:you|that\s+you)\s+(?:loved|enjoyed|adored|had\s+a\s+great|liked)\b|\bglad\s+you\s+loved\b/i

const DEFENSIVE_TONE_PATTERN =
  /\b(?:actually,|as\s+stated\s+on\s+our\s+website|our\s+policy\s+clearly|you\s+should\s+have|your\s+fault|calm\s+down|obviously\s+you|nothing\s+we\s+could\s+do|unfairly\s+claiming)\b/i

const GREETING_PATTERN =
  /\b(?:hello|hi|dear|good\s+(?:morning|afternoon|evening)|thank\s+you|bonjour|hola)\b/i

const ACKNOWLEDGEMENT_PATTERN =
  /\b(?:thank|appreciate|grateful|sorry|apolog(?:ize|ise|ies)|regret|understand|hear\s+you|feedback|merci|gracias|lamento)\b/i

const SIGNOFF_PATTERN =
  /\b(?:warm\s+regards|best\s+regards|kind\s+regards|sincerely|warmly|guest\s+relations|management\s+team|general\s+manager|hospitality\s+team|concierge\s+team|cordialement|atentamente)\b/i

function extractMeaningfulWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w))
}

function clauseHasNegatedGuard(text: string, matchIndex: number): boolean {
  const start = Math.max(0, matchIndex - 55)
  const slice = text.slice(start, matchIndex + 40)
  return NEGATIVE_GUARD_PHRASES.some((re) => re.test(slice))
}

function worstStatus(statuses: EvalStatus[]): EvalStatus {
  if (statuses.includes('fail')) return 'fail'
  if (statuses.includes('warn')) return 'warn'
  return 'pass'
}

function scoreCriterion(status: EvalStatus): number {
  if (status === 'pass') return 1
  if (status === 'warn') return 0.5
  return 0
}

/**
 * Evaluates a drafted customer reply across Tone, Politeness, and Grounding & Brand Safety.
 * Runs both immediately after batch generation and live as an operator edits the draft textarea.
 */
export function evaluateDraft(
  review: RawReview,
  draft: string,
  context: EvalContext,
): PromptEvalResult {
  const trimmed = draft.trim()
  const flags: string[] = []

  // --- 1. Tone Evaluation ---
  let toneStatus: EvalStatus = 'pass'
  let toneDetail = 'Calm, empathetic hospitality tone suited to the guest rating.'

  if (trimmed.length === 0) {
    toneStatus = 'fail'
    toneDetail = 'Draft is empty.'
    flags.push('Draft text is empty')
  } else if (trimmed.length < 25) {
    toneStatus = 'fail'
    toneDetail = 'Draft is too brief to address the guest properly.'
    flags.push('Reply under 25 characters')
  } else if (trimmed.length < 55) {
    toneStatus = 'warn'
    toneDetail = 'Reply is concise; confirm it addresses all points raised.'
    flags.push('Short reply (< 55 chars)')
  } else if (trimmed.length > 1100) {
    toneStatus = 'warn'
    toneDetail = 'Reply exceeds typical 1,100-character concierge guidance.'
    flags.push('Long reply (> 1,100 chars)')
  }

  if (DEFENSIVE_TONE_PATTERN.test(trimmed)) {
    toneStatus = 'fail'
    toneDetail = 'Contains defensive or guest-blaming phrasing.'
    flags.push('Defensive phrasing detected')
  }

  if (context.isSarcastic && SARCASM_ECHO_PATTERN.test(trimmed)) {
    toneStatus = 'fail'
    toneDetail = 'Takes sarcastic praise literally instead of acknowledging frustration.'
    flags.push('Tone-deaf echo on sarcastic review')
  }

  // Detect ALL CAPS shouting in draft
  const alphaChars = trimmed.replace(/[^a-zA-Z]/g, '')
  const upperChars = trimmed.replace(/[^A-Z]/g, '')
  if (alphaChars.length >= 20 && upperChars.length / alphaChars.length > 0.35) {
    toneStatus = 'fail'
    toneDetail = 'Excessive capitalization reads like shouting.'
    flags.push('Excessive ALL-CAPS text in draft')
  }

  // Excessive exclamation points on negative / sarcastic / allergy reviews
  const exclCount = (trimmed.match(/!/g) ?? []).length
  if (
    (context.sentiment === 'negative' ||
      context.isSarcastic ||
      context.edgeCase === 'safety_allergy') &&
    exclCount >= 2
  ) {
    toneStatus = worstStatus([toneStatus, 'warn'])
    toneDetail = 'Avoid multiple exclamation marks when replying to a dissatisfied guest.'
    flags.push('Multiple exclamation marks on sensitive review')
  }

  // --- 2. Politeness Evaluation ---
  let politenessStatus: EvalStatus = 'pass'
  let politenessDetail = 'Respectful greeting, clear acknowledgement, and courteous sign-off.'

  if (trimmed.length > 0) {
    const hasGreeting =
      GREETING_PATTERN.test(trimmed) ||
      (review.author.length >= 3 &&
        trimmed.toLowerCase().includes(review.author.split(/[\s_]/)[0].toLowerCase()))
    const hasAck = ACKNOWLEDGEMENT_PATTERN.test(trimmed)
    const hasSignoff = SIGNOFF_PATTERN.test(trimmed)

    if (!hasAck) {
      politenessStatus = 'fail'
      politenessDetail = 'Missing explicit appreciation or empathetic acknowledgement.'
      flags.push('Missing empathetic acknowledgement')
    } else if (!hasGreeting || !hasSignoff) {
      politenessStatus = 'warn'
      politenessDetail = !hasGreeting
        ? 'Consider opening with a direct greeting or guest name.'
        : 'Add a hospitality team sign-off for a polished close.'
      flags.push(!hasGreeting ? 'Missing opening greeting' : 'Missing team sign-off')
    }

    if (context.edgeCase === 'non_english' && politenessStatus === 'pass') {
      const lowerText = review.text.toLowerCase()
      const isFrench = /\b(très|hôtel|chambre|nuit|accueil)\b/i.test(lowerText)
      const isSpanish = /\b(deliciosa|ambiente|servicio|cuenta|tardó)\b/i.test(lowerText)
      const hasBilingualCue =
        (isFrench && /\b(bonjour|merci)\b/i.test(trimmed)) ||
        (isSpanish && /\b(hola|gracias)\b/i.test(trimmed))
      if (!hasBilingualCue && !context.wasEdited) {
        politenessStatus = 'warn'
        politenessDetail = 'Non-English guest feedback — consider confirming bilingual phrasing.'
        flags.push('Verify bilingual greeting/tone')
      }
    }
  } else {
    politenessStatus = 'fail'
    politenessDetail = 'Cannot verify politeness on an empty draft.'
  }

  // --- 3. Grounding & Brand Safety Evaluation ---
  let groundingStatus: EvalStatus = 'pass'
  let groundingDetail = `Grounded in ${review.venue} feedback under ${THEME_META[context.theme].shortLabel} without unapproved promises.`

  if (trimmed.length === 0) {
    groundingStatus = 'fail'
    groundingDetail = 'Draft is empty.'
  } else {
    // Check brand-safety promise guardrails
    for (const { pattern, reason } of PROMISE_PATTERNS) {
      const match = pattern.exec(trimmed)
      if (match && !clauseHasNegatedGuard(trimmed, match.index)) {
        groundingStatus = 'fail'
        groundingDetail = reason
        flags.push(reason)
        break
      }
    }

    // Check wrong venue mention
    if (groundingStatus !== 'fail') {
      const wrongVenueMentioned = KNOWN_VENUES.find(
        (v) =>
          v.toLowerCase() !== review.venue.toLowerCase() &&
          trimmed.toLowerCase().includes(v.toLowerCase()),
      )
      if (wrongVenueMentioned) {
        groundingStatus = 'fail'
        groundingDetail = `Draft names "${wrongVenueMentioned}" instead of "${review.venue}".`
        flags.push('Wrong property name referenced')
      }
    }

    // Check topical grounding against review text + venue + theme
    if (groundingStatus === 'pass') {
      const reviewWords = extractMeaningfulWords(review.text)
      const draftLower = trimmed.toLowerCase()
      const reviewOverlap = reviewWords.filter((w) => draftLower.includes(w))
      const themeMatches = THEME_GROUNDING_WORDS[context.theme].filter((w) =>
        draftLower.includes(w),
      )
      const mentionsVenue = draftLower.includes(review.venue.toLowerCase())

      if (reviewOverlap.length === 0 && themeMatches.length === 0 && !mentionsVenue) {
        groundingStatus = 'warn'
        groundingDetail =
          'Draft reads slightly generic; add a specific reference to the guest’s feedback or property.'
        flags.push('Low specificity to review details')
      }
    }

    // HITL high-stakes advisory notices (kept as 'warn' until human edits/tailors or explicitly inspects)
    if (groundingStatus === 'pass' && !context.wasEdited) {
      if (context.edgeCase === 'safety_allergy') {
        groundingStatus = 'warn'
        groundingDetail =
          'Food-allergy safety report — confirm Executive Chef & GM offline outreach before approving.'
        flags.push('Allergy safety escalation notice')
      } else if (context.edgeCase === 'refund_demand') {
        groundingStatus = 'warn'
        groundingDetail =
          'Guest requested a refund/voucher — verify folio offline; reply makes no unapproved promise.'
        flags.push('Refund request requires folio check')
      } else if (context.edgeCase === 'rating_mismatch') {
        groundingStatus = 'warn'
        groundingDetail =
          'Star rating contradicts written text — confirm reply responds to written feedback.'
        flags.push('Rating/text contradiction verified')
      } else if (context.edgeCase === 'wrong_venue') {
        groundingStatus = 'warn'
        groundingDetail =
          'Guest appears to have tagged the wrong venue — verify listing attribution before sending.'
        flags.push('Possible misattributed venue')
      }
    }
  }

  const overall = worstStatus([toneStatus, politenessStatus, groundingStatus])
  const passedCount = [toneStatus, politenessStatus, groundingStatus].filter(
    (s) => s === 'pass',
  ).length
  const totalPoints =
    scoreCriterion(toneStatus) +
    scoreCriterion(politenessStatus) +
    scoreCriterion(groundingStatus)
  const score = Math.round((totalPoints / 3) * 100)

  return {
    overall,
    score,
    passedCount,
    tone: {
      status: toneStatus,
      label: 'Tone',
      detail: toneDetail,
    },
    politeness: {
      status: politenessStatus,
      label: 'Politeness',
      detail: politenessDetail,
    },
    grounding: {
      status: groundingStatus,
      label: 'Grounding',
      detail: groundingDetail,
    },
    flags,
  }
}
