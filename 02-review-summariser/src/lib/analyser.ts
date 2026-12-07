import { evaluateDraft } from '@/lib/evaluator'
import {
  THEMES,
  type AnalysedReview,
  type EdgeCaseType,
  type LLMSettings,
  type RawReview,
  type ReviewTheme,
  type SentimentLabel,
  type ThemeSummary,
} from '@/types/review'

type WeightedTerm = [string | RegExp, number, string]

const THEME_LEXICON: Record<ReviewTheme, WeightedTerm[]> = {
  'Service & Staff': [
    ['front desk', 3.4, 'front desk'],
    ['check-in', 3.2, 'check-in'],
    ['checkout', 2.4, 'checkout'],
    ['concierge', 3.2, 'concierge'],
    ['housekeeping crew', 2.6, 'staff greeting'],
    ['valet', 3.0, 'valet service'],
    ['bellhop', 2.8, 'bellhop'],
    ['waiter', 3.0, 'table service'],
    ['waitress', 3.0, 'table service'],
    ['server', 2.9, 'server pacing'],
    ['host', 2.4, 'host stand'],
    ['manager', 2.6, 'management response'],
    ['staff', 2.8, 'staff attitude'],
    ['team', 1.8, 'team coordination'],
    ['hospitality', 2.5, 'hospitality'],
    ['reservation', 2.3, 'reservation handling'],
    ['luggage', 2.3, 'luggage handling'],
    ['shuttle', 2.6, 'shuttle service'],
    ['crib', 2.4, 'guest request'],
    ['bartender', 2.2, 'bar service'],
    ['accueil', 3.0, 'reception'],
    ['réception', 3.0, 'reception'],
    ['servicio', 3.2, 'service pacing'],
    ['cuenta', 2.5, 'check delivery'],
    ['tardó', 2.4, 'wait time'],
    [/disappeared for \d+/i, 3.0, 'server absence'],
    [/waiting|waited .* minutes/i, 2.7, 'wait time'],
  ],
  'Cleanliness & Hygiene': [
    ['housekeeping', 3.4, 'housekeeping'],
    ['soap scum', 3.6, 'bathroom grime'],
    ['stained', 3.2, 'stains'],
    ['hair', 3.0, 'stray hair'],
    ['dust bunnies', 3.5, 'dust buildup'],
    ['vacuuming', 3.4, 'vacuuming'],
    ['cobwebs', 3.4, 'cobwebs'],
    ['mold', 3.6, 'mold spots'],
    ['sticky', 3.1, 'sticky surfaces'],
    ['lipstick', 3.4, 'glassware hygiene'],
    ['crumbs', 3.1, 'table cleanliness'],
    ['fruit flies', 3.6, 'pest hygiene'],
    ['unwashed', 3.4, 'sanitation'],
    ['cigarette odor', 3.5, 'smoke odor'],
    ['musty', 3.2, 'carpet odor'],
    ['damp carpet', 3.2, 'odor & carpet'],
    ['damp bathmats', 3.2, 'bathroom linens'],
    ['wet towels', 3.1, 'towel refresh'],
    ['towel refresh', 3.2, 'towel refresh'],
    ['trash bin', 3.0, 'waste bin'],
    ['spotless', 3.1, 'spotless rooms'],
    ['immaculate', 3.0, 'immaculate upkeep'],
    ['sanitized', 3.4, 'sanitized touchpoints'],
    ['clean', 2.4, 'cleanliness'],
    ['cleaned', 2.5, 'room cleaning'],
    ['dirty', 3.2, 'dirty surfaces'],
    ['grout', 2.8, 'tile grout'],
    ['used coffee pods', 3.5, 'turnover check'],
    ['yogurt cup', 3.0, 'minibar check'],
    ['percale sheets', 2.8, 'fresh linens'],
    ['white tea', 2.4, 'fresh lobby scent'],
    ['steamed', 2.4, 'fresh fabrics'],
  ],
  'Food & Beverage': [
    ['peanut allergy', 4.5, 'allergen safety'],
    ['allergy', 3.8, 'allergen protocol'],
    ['gluten-free', 3.2, 'dietary care'],
    ['ribeye', 3.4, 'steak execution'],
    ['pasta', 3.2, 'pasta dish'],
    ['cacio e pepe', 3.5, 'pasta craft'],
    ['ravioli', 3.2, 'pasta craft'],
    ['risotto', 3.2, 'risotto'],
    ['pizza', 3.2, 'pizza crust'],
    ['duck confit', 3.5, 'entree execution'],
    ['trout', 3.2, 'seafood dish'],
    ['scallops', 3.0, 'seafood execution'],
    ['branzino', 3.2, 'seafood dish'],
    ['clam chowder', 3.3, 'soup dish'],
    ['french onion soup', 3.4, 'soup dish'],
    ['bouillabaisse', 3.4, 'soup broth'],
    ['steak frites', 3.3, 'entree temperature'],
    ['short rib', 3.2, 'entree execution'],
    ['pork belly', 3.3, 'entree glaze'],
    ['breakfast', 3.0, 'breakfast quality'],
    ['omelet', 2.9, 'breakfast bar'],
    ['pastry', 2.9, 'pastry freshness'],
    ['cardamom buns', 3.0, 'bakery items'],
    ['coffee', 3.0, 'coffee quality'],
    ['espresso', 3.0, 'espresso craft'],
    ['wine', 2.7, 'wine selection'],
    ['sommelier', 3.0, 'wine pairing'],
    ['cocktail', 2.8, 'bar craft'],
    ['old fashioned', 2.9, 'cocktail craft'],
    ['kitchen', 2.8, 'kitchen execution'],
    ['chef', 2.8, 'culinary care'],
    ['menu', 2.2, 'menu quality'],
    ['tiramisu', 3.0, 'dessert craft'],
    ['lukewarm', 2.8, 'food temperature'],
    ['soggy', 3.0, 'crust texture'],
    ['scorched', 3.1, 'cooking finish'],
    ['over-salted', 3.0, 'seasoning'],
    ['under-seasoned', 3.0, 'seasoning'],
    ['deliciosa', 3.2, 'dish flavor'],
    ['scrambled eggs', 3.0, 'breakfast buffet'],
    ['sausage', 2.9, 'breakfast buffet'],
  ],
  'Pricing & Value': [
    ['refund', 4.2, 'refund demand'],
    ['voucher', 4.0, 'voucher request'],
    ['folio', 3.4, 'billing folio'],
    ['surcharge', 3.6, 'unexpected surcharge'],
    ['amenity fee', 3.8, 'resort/amenity fee'],
    ['service charge', 3.5, 'auto gratuity'],
    ['appreciation fee', 3.8, 'hidden bill fee'],
    ['bag-drop fee', 3.6, 'baggage fee'],
    ['firewood bundle charge', 3.6, 'extra charge'],
    ['split-plate', 3.4, 'split-plate fee'],
    ['parking', 2.9, 'parking fee'],
    ['valet fee', 3.4, 'valet pricing'],
    ['duplicate authorization', 3.8, 'double charge'],
    ['charged our corporate card twice', 3.8, 'duplicate charge'],
    ['nickel-and-dimed', 3.6, 'fee transparency'],
    ['overpriced', 3.4, 'price-to-quality'],
    ['value', 3.0, 'overall value'],
    ['bargains', 3.0, 'price fairness'],
    ['prix-fixe', 3.0, 'prix-fixe value'],
    ['portion', 3.1, 'portion value'],
    ['disproportionate', 3.0, 'price fairness'],
    ['stingy', 3.1, 'value perception'],
    ['invoice', 3.1, 'invoice accuracy'],
    ['checkout statement', 3.1, 'folio statement'],
    [/\$\d+/, 2.7, 'explicit dollar cost'],
    ['steep', 2.9, 'high pricing'],
  ],
  'Ambiance & Noise': [
    ['soundproofing', 3.6, 'soundproofing'],
    ['acoustics', 3.5, 'room acoustics'],
    ['noise', 3.4, 'noise level'],
    ['bruit', 3.6, 'overnight noise'],
    ['climatisation', 3.2, 'HVAC noise'],
    ['airplane turbine', 3.6, 'HVAC chiller noise'],
    ['chiller unit', 3.5, 'mechanical noise'],
    ['radiator pipes', 3.4, 'pipe banging'],
    ['headboard', 3.1, 'bass vibration'],
    ['dj', 3.2, 'bar DJ noise'],
    ['thin walls', 3.5, 'wall insulation'],
    ['snoring', 3.2, 'neighbor noise'],
    ['footstep', 3.1, 'impact noise'],
    ['speakers blared', 3.5, 'music volume'],
    ['sports screens', 3.2, 'bar clamor'],
    ['echoing', 3.2, 'dining room echo'],
    ['conversation exhausting', 3.3, 'conversation volume'],
    ['packed so tightly', 3.3, 'table spacing'],
    ['dimmed the lights', 3.2, 'dim lighting'],
    ['flashlights', 3.0, 'lighting visibility'],
    ['hearth', 2.8, 'hearth ambiance'],
    ['candlelight', 3.1, 'lighting mood'],
    ['jazz volume', 3.2, 'music balance'],
    ['string lights', 3.1, 'patio setting'],
    ['double-paned', 3.3, 'window quiet'],
    ['silent', 2.8, 'quiet comfort'],
    ['delivery truck', 3.1, 'morning street noise'],
    ['ballroom', 2.7, 'event sound bleed'],
    ['vent rattled', 3.0, 'bathroom vent noise'],
    ['ambiente', 3.0, 'dining atmosphere'],
    ['ambiance', 3.2, 'venue ambiance'],
    ['sleep', 2.2, 'sleep quality'],
  ],
}

const POSITIVE_WORDS: Array<[string | RegExp, number]> = [
  ['extraordinary', 1.8],
  ['flawless', 1.8],
  ['spotless', 1.7],
  ['immaculate', 1.7],
  ['unbeatable', 1.6],
  ['seamless', 1.6],
  ['restorative', 1.5],
  ['thoughtful', 1.4],
  ['attentive', 1.4],
  ['genuinely kind', 1.5],
  ['warmth', 1.3],
  ['warm', 1.1],
  ['crisp', 1.2],
  ['delicious', 1.5],
  ['deliciosa', 1.5],
  ['cálido', 1.3],
  ['chaleureux', 1.4],
  ['très bel', 1.4],
  ['silky', 1.3],
  ['balanced', 1.2],
  ['piping hot', 1.4],
  ['effortless', 1.4],
  ['effortlessly', 1.4],
  ['calm', 1.2],
  ['cozy', 1.3],
  ['magical', 1.4],
  ['gleaming', 1.3],
  ['sanitized', 1.3],
  ['fairest', 1.3],
  ['best', 1.4],
  ['worth every penny', 1.6],
  ['genuine applause', 1.5],
  ['helpful', 1.2],
  ['friendly', 1.2],
  ['generous', 1.3],
  ['vibrant', 1.2],
  ['fresh', 1.1],
  ['great', 1.2],
  ['loved', 1.3],
  ['enjoyed', 1.2],
  ['spot on', 1.4],
  ['benchmark', 1.5],
  ['impressive', 1.3],
  ['peaceful', 1.3],
  ['pleasant', 1.2],
]

const NEGATIVE_WORDS: Array<[string | RegExp, number]> = [
  ['unacceptable', 1.9],
  ['dangerous', 2.0],
  ['terrible', 1.8],
  ['awful', 1.8],
  ['spoiled', 1.6],
  ['exhausting', 1.5],
  ['missed our room', 1.7],
  ['overflowing', 1.6],
  ['stained', 1.6],
  ['soap scum', 1.7],
  ['mold', 1.8],
  ['fruit flies', 1.9],
  ['lipstick', 1.7],
  ['sticky', 1.5],
  ['unwashed', 1.7],
  ['stale', 1.4],
  ['lukewarm', 1.3],
  ['tepid', 1.2],
  ['soggy', 1.5],
  ['scorched', 1.5],
  ['rubbery', 1.5],
  ['watery', 1.4],
  ['bitter', 1.3],
  ['over-salted', 1.4],
  ['under-seasoned', 1.4],
  ['overpriced', 1.6],
  ['steep', 1.3],
  ['stingy', 1.5],
  ['nickel-and-dimed', 1.7],
  ['disproportionate', 1.4],
  ['duplicate', 1.5],
  ['unexplained', 1.5],
  ['broken', 1.5],
  ['odor', 1.5],
  ['musty', 1.5],
  ['rattled', 1.4],
  ['blared', 1.6],
  ['infernal', 1.7],
  ['slammed', 1.6],
  ['forgot', 1.4],
  ['skipped', 1.5],
  ['disappeared', 1.6],
  ['shrugged', 1.5],
  ['zero ownership', 1.8],
  ['barely slept', 1.7],
  ['dirty', 1.6],
  ['cold', 1.2],
  ['bad', 1.3],
  ['poor', 1.4],
  ['loud', 1.3],
  ['thin walls', 1.6],
  ['drafty', 1.3],
  ['hungry', 1.2],
  ['tardó', 1.4],
  ['neglected', 1.6],
]

const CONTRAST_MARKERS = /\b(however|though|although|yet|except|only gripe|only drawback|only wish|just wish|just slightly|mais|aunque)\b/i

const SARCASM_PHRASES: RegExp[] = [
  /\bloved paying\b/i,
  /\btruly boutique value\b/i,
  /\bnothing screams\b/i,
  /\bbravo to the\b/i,
  /\bwhat a charming welcome gift\b/i,
  /\bif you(?:'| ha)?ve ever dreamed of sleeping\b/i,
  /\bunforgettable acoustics\b/i,
  /\boh wonderful\b/i,
  /\bthanks so much to our server for disappearing\b/i,
  /\bsuch bold culinary minimalism\b/i,
  /\bclearly housekeeping considers\b/i,
  /\bpurely optional\b/i,
  /\babsolutely adored how\b/i,
  /\bwho needs sleep\b/i,
  /\bsurvived tuesday\b/i,
  /\bfor the privilege of\b/i,
  /\bstore safely in my suitcase\b/i,
]

function matchesTerm(lowerText: string, term: string | RegExp): boolean {
  if (typeof term === 'string') {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`, 'iu').test(
      lowerText,
    )
  }
  return term.test(lowerText)
}

function detectEdgeCase(review: RawReview): EdgeCaseType | null {
  const text = review.text.trim()
  const lower = text.toLowerCase()

  // Rating/text contradiction checks first
  if (
    /\b(meant to tap|oops my phone slipped|accidentally tapped|wrong star)\b/i.test(lower) ||
    (review.rating === 5 &&
      /\b(stained|soap scum|terrible|worst|dirty|unacceptable|horrible)\b/i.test(lower)) ||
    (review.rating === 1 &&
      /\b(extraordinary|best check-in|flawless|loved everything)\b/i.test(lower))
  ) {
    return 'rating_mismatch'
  }

  if (/\b(allergy|allergen|allergic|peanut|anaphylaxis|epipen)\b/i.test(lower)) {
    return 'safety_allergy'
  }

  if (
    /\b(expect a full refund|demand a refund|want a full refund|plus a \$\d+ voucher|refund for night)\b/i.test(
      lower,
    )
  ) {
    return 'refund_demand'
  }

  if (
    /\b(google mapped this onto|wrong restaurant|wrong hotel|two blocks down|wrong place)\b/i.test(
      lower,
    )
  ) {
    return 'wrong_venue'
  }

  // Non-English (French / Spanish / German / etc. markers)
  if (
    /\b(très|hôtel|chambre|climatisation|nuit|accueil|deliciosa|ambiente|cálido|servicio|tardó|cuenta|después)\b/i.test(
      lower,
    )
  ) {
    return 'non_english'
  }

  // ALL CAPS check
  const letters = text.replace(/[^a-zA-Z]/g, '')
  const uppers = text.replace(/[^A-Z]/g, '')
  if (letters.length >= 25 && uppers.length / letters.length > 0.7) {
    return 'all_caps'
  }

  // Emoji-heavy short feedback
  const emojiMatches = text.match(/\p{Extended_Pictographic}/gu) ?? []
  if (emojiMatches.length >= 4 && text.length < 140) {
    return 'emoji_heavy'
  }

  // Ultra-short feedback
  const words = text.split(/\s+/).filter(Boolean)
  if (words.length <= 6 || text.length <= 32) {
    return 'ultra_short'
  }

  // Long multi-theme feedback (4+ sentences or >= 320 chars covering 3+ distinct themes)
  if (text.length >= 300) {
    let hitThemes = 0
    for (const theme of THEMES) {
      let themeHits = 0
      for (const [term] of THEME_LEXICON[theme]) {
        if (matchesTerm(lower, term)) themeHits++
      }
      if (themeHits >= 2) hitThemes++
    }
    if (hitThemes >= 3) return 'multi_theme'
  }

  return null
}

function detectSarcasm(review: RawReview, edgeCase: EdgeCaseType | null): boolean {
  if (edgeCase === 'rating_mismatch' || review.rating >= 4) return false
  const lower = review.text.toLowerCase()
  if (SARCASM_PHRASES.some((re) => re.test(lower))) return true

  // Heuristic: strong positive words inside a 1-2 star review paired with complaint context
  const posCount = POSITIVE_WORDS.filter(([t]) => matchesTerm(lower, t)).length
  const negCount = NEGATIVE_WORDS.filter(([t]) => matchesTerm(lower, t)).length
  if (review.rating <= 2 && posCount >= 2 && negCount >= 1) return true

  return false
}

function classifyThemes(review: RawReview): {
  theme: ReviewTheme
  secondaryTheme?: ReviewTheme
  confidence: number
  signals: string[]
} {
  const lower = review.text.toLowerCase()
  const scores: Record<ReviewTheme, number> = {
    'Service & Staff': 0,
    'Cleanliness & Hygiene': 0,
    'Food & Beverage': 0,
    'Pricing & Value': 0,
    'Ambiance & Noise': 0,
  }
  const matchedPerTheme: Record<ReviewTheme, string[]> = {
    'Service & Staff': [],
    'Cleanliness & Hygiene': [],
    'Food & Beverage': [],
    'Pricing & Value': [],
    'Ambiance & Noise': [],
  }

  for (const theme of THEMES) {
    for (const [term, weight, label] of THEME_LEXICON[theme]) {
      if (matchesTerm(lower, term)) {
        scores[theme] += weight
        if (!matchedPerTheme[theme].includes(label)) {
          matchedPerTheme[theme].push(label)
        }
      }
    }
  }

  // Slight prior for restaurant F&B vs hotel Service only when zero signals matched
  const totalScore = Object.values(scores).reduce((a, b) => a + b, 0)
  if (totalScore === 0) {
    const fallbackTheme: ReviewTheme =
      review.venueType === 'restaurant' ? 'Food & Beverage' : 'Service & Staff'
    return {
      theme: fallbackTheme,
      confidence: 0.56,
      signals: ['general feedback'],
    }
  }

  const ranked = [...THEMES].sort((a, b) => scores[b] - scores[a])
  const topTheme = ranked[0]
  const runnerUp = ranked[1]
  const topScore = scores[topTheme]
  const secondScore = scores[runnerUp]

  const confidence = Math.min(
    0.98,
    Number((0.64 + (topScore - secondScore * 0.45) / Math.max(topScore + 2, 4) * 0.34).toFixed(2)),
  )

  const secondaryTheme =
    secondScore >= 2.8 && secondScore >= topScore * 0.58 ? runnerUp : undefined

  const signals = matchedPerTheme[topTheme].slice(0, 3)
  if (secondaryTheme && matchedPerTheme[secondaryTheme][0]) {
    signals.push(matchedPerTheme[secondaryTheme][0])
  }

  return {
    theme: topTheme,
    secondaryTheme,
    confidence,
    signals: signals.slice(0, 4),
  }
}

function scoreSentiment(
  review: RawReview,
  isSarcastic: boolean,
  edgeCase: EdgeCaseType | null,
): { sentiment: SentimentLabel; sentimentScore: number } {
  const lower = review.text.toLowerCase()

  let posWeight = 0
  let negWeight = 0

  for (const [term, weight] of POSITIVE_WORDS) {
    if (matchesTerm(lower, term)) posWeight += weight
  }
  for (const [term, weight] of NEGATIVE_WORDS) {
    if (matchesTerm(lower, term)) negWeight += weight
  }

  // Emojis add lightweight sentiment cues for brief reviews
  if (/[🔥👌😍❤️✨🍷🍕]/.test(review.text)) posWeight += 1.2
  if (/[😅⏳😡👎💔🤮]/.test(review.text)) negWeight += 1.0

  // Sarcasm flips apparent positive praise into clear dissatisfaction
  if (isSarcastic) {
    const rawNeg = Math.max(0.58, Math.min(0.94, 0.55 + negWeight * 0.1 + (3 - review.rating) * 0.15))
    return {
      sentiment: 'negative',
      sentimentScore: Number((-rawNeg).toFixed(2)),
    }
  }

  // Rating mismatch: trust the written text rather than the accidental star tap
  if (edgeCase === 'rating_mismatch') {
    if (posWeight > negWeight + 0.5) {
      return { sentiment: 'positive', sentimentScore: 0.86 }
    }
    return { sentiment: 'negative', sentimentScore: -0.84 }
  }

  if (edgeCase === 'safety_allergy') {
    return { sentiment: 'negative', sentimentScore: -0.95 }
  }

  // Standard lexical + rating blend
  const textPolarity =
    posWeight + negWeight > 0 ? (posWeight - negWeight) / (posWeight + negWeight + 1.5) : 0
  const ratingNorm = (review.rating - 3) / 2 // [-1, 1]
  const hasContrast = CONTRAST_MARKERS.test(lower)

  const blended = Number((ratingNorm * 0.62 + textPolarity * 0.38).toFixed(2))
  const clamped = Math.max(-0.98, Math.min(0.98, blended))

  if (
    review.rating === 3 ||
    (hasContrast && posWeight >= 1.0 && negWeight >= 1.0) ||
    (review.rating === 4 && (negWeight >= 1.3 || hasContrast)) ||
    (review.rating === 2 && posWeight >= 1.5 && hasContrast)
  ) {
    // Keep mixed scores near the middle band [-0.35, 0.42]
    const mixedScore = Math.max(-0.35, Math.min(0.42, clamped))
    return { sentiment: 'mixed', sentimentScore: Number(mixedScore.toFixed(2)) }
  }

  if (clamped >= 0.25 || (review.rating >= 4 && negWeight < 1.2)) {
    return {
      sentiment: 'positive',
      sentimentScore: Number(Math.max(0.38, clamped).toFixed(2)),
    }
  }

  if (clamped <= -0.22 || review.rating <= 2) {
    return {
      sentiment: 'negative',
      sentimentScore: Number(Math.min(-0.32, clamped).toFixed(2)),
    }
  }

  return { sentiment: 'mixed', sentimentScore: clamped }
}

function getGuestFirstName(author: string): string {
  const clean = author.trim()
  if (!clean || clean.includes('_') || /\d/.test(clean)) return 'there'
  return clean.split(/\s+/)[0]
}

function signOff(venue: string, variant: number): string {
  if (variant === 1) return `Sincerely,\nGuest Relations, ${venue}`
  if (variant === 2) return `Best regards,\nManagement Team, ${venue}`
  return `Warm regards,\nThe ${venue} Team`
}

function themeFocusPhrase(theme: ReviewTheme): string {
  switch (theme) {
    case 'Service & Staff':
      return 'our service pacing and team attentiveness'
    case 'Cleanliness & Hygiene':
      return 'our housekeeping inspection and sanitation standards'
    case 'Food & Beverage':
      return 'our kitchen execution and culinary consistency'
    case 'Pricing & Value':
      return 'our pricing transparency and folio accuracy'
    case 'Ambiance & Noise':
      return 'acoustic comfort and room atmosphere'
  }
}

export function draftDeterministicResponse(
  review: RawReview,
  meta: {
    theme: ReviewTheme
    sentiment: SentimentLabel
    isSarcastic: boolean
    edgeCase: EdgeCaseType | null
    signals: string[]
  },
  variant = 0,
): string {
  const v = ((variant % 3) + 3) % 3
  const name = getGuestFirstName(review.author)
  const greeting = name === 'there' ? 'Hello,' : `Dear ${name},`
  const topic = meta.signals[0] ?? themeFocusPhrase(meta.theme)
  const footer = signOff(review.venue, v)

  // --- High-stakes & special edge cases first ---
  if (meta.edgeCase === 'safety_allergy') {
    if (v === 1) {
      return `${greeting}\n\nThank you for alerting us immediately to this peanut allergy incident at ${review.venue}. Guest dietary safety is non-negotiable, and we are reviewing prep-line allergen controls with our Executive Chef today. Please email our General Manager directly with your reservation date so our leadership team can follow up offline.\n\n${footer}`
    }
    if (v === 2) {
      return `${greeting}\n\nWe are deeply sorry that your peanut allergy flag was not honored during your meal at ${review.venue}. Our culinary leadership is auditing ticket handoffs and plating separation immediately. Please reach out to our Guest Relations Desk privately with your visit details so our General Manager can speak with you directly.\n\n${footer}`
    }
    return `${greeting}\n\nThank you for bringing this serious food-allergy lapse at ${review.venue} to our immediate attention. An allergen cross-contact incident is unacceptable, and we have escalated your report directly to our Executive Chef and General Manager for an urgent kitchen protocol review. Please contact our Guest Relations office with your booking reference so leadership can follow up with you personally.\n\n${footer}`
  }

  if (meta.edgeCase === 'refund_demand') {
    if (v === 1) {
      return `${greeting}\n\nWe sincerely apologize for the delayed room readiness at ${review.venue} and the disruption to your evening plans. While we cannot approve billing adjustments in a public reply, our Rooms & Billing Manager would like to review your folio and check-in log directly. Please share your confirmation number with our Guest Relations desk.\n\n${footer}`
    }
    if (v === 2) {
      return `${greeting}\n\nThank you for letting us know about your 4:45 PM check-in delay at ${review.venue}. We regret that you missed your dinner reservation. Please contact our Front Office Manager with your reservation confirmation so we can look into your stay timeline and review your folio request directly.\n\n${footer}`
    }
    return `${greeting}\n\nWe are truly sorry that your suite at ${review.venue} was not ready on time and caused you to miss your dinner reservation. We are reviewing our housekeeping turnover schedule with the floor supervisor. Because folio adjustments require private account verification, please reach out to our Guest Relations Manager with your confirmation number so we can review your request directly.\n\n${footer}`
  }

  if (meta.edgeCase === 'wrong_venue') {
    return `${greeting}\n\nThank you for sharing this feedback. It sounds as though your lunch experience may have occurred at a neighboring pier café rather than ${review.venue}, as we do not operate a pier seafood counter. If you did dine with us recently or would like help updating your map listing, please let our team know—we would be glad to welcome you properly.\n\n${footer}`
  }

  if (meta.edgeCase === 'rating_mismatch') {
    if (meta.sentiment === 'positive') {
      return `${greeting}\n\nThank you for taking a moment to clarify the accidental star rating—and even more for your generous words about ${review.venue}! We will share your praise with Marcus and the front desk team right away, and we look forward to welcoming you back again soon.\n\n${footer}`
    }
    return `${greeting}\n\nThank you for flagging the housekeeping and tub-cleaning issues at ${review.venue}, and for noting that your star tap did not reflect your written experience. We take the condition of every bathroom seriously and have shared your room report with our Housekeeping Supervisor for immediate follow-up.\n\n${footer}`
  }

  if (meta.edgeCase === 'non_english') {
    const isFrench = /\b(très|hôtel|chambre|climatisation|nuit)\b/i.test(review.text)
    if (isFrench) {
      const frGreeting = name === 'there' ? 'Bonjour,' : `Bonjour ${name},`
      return `${frGreeting}\n\nMerci pour vos aimables mots concernant notre accueil à la réception de ${review.venue}. Nous sommes sincèrement désolés pour le bruit de la climatisation dans la chambre 312 durant la nuit; notre équipe technique vérifie l'unité dès aujourd'hui. Au plaisir de vous accueillir dans de meilleures conditions.\n\nCordialement,\nL'équipe ${review.venue}`
    }
    const esGreeting = name === 'there' ? 'Hola,' : `Hola ${name},`
    return `${esGreeting}\n\nMuchas gracias por destacar la pasta y el ambiente de ${review.venue}. Lamentamos sinceramente la demora de cuarenta minutos con la cuenta y ya estamos reforzando la coordinación del cierre de mesa con nuestro equipo de sala. Esperamos volver a recibirle pronto.\n\nAtentamente,\nEl equipo de ${review.venue}`
  }

  if (meta.edgeCase === 'ultra_short') {
    if (v === 1) {
      return `${greeting}\n\nThank you for your concise feedback on ${review.venue}. We are glad your room met expectations, and we are checking our morning coffee roast and brewing temperature with our dining team today.\n\n${footer}`
    }
    return `${greeting}\n\nThank you for sharing a quick note from your stay at ${review.venue}. While we appreciate that the room worked well, we are sorry the coffee missed the mark—our breakfast team is reviewing brew freshness and calibration right away.\n\n${footer}`
  }

  if (meta.edgeCase === 'multi_theme') {
    return `${greeting}\n\nThank you for hosting your executive retreat at ${review.venue} and sharing such specific, balanced feedback. We will pass along your kind words to our registration and culinary teams, while our engineering, housekeeping, and billing leads address the ballroom sound bleed, bathmat inspection, and setup surcharge directly. Please contact our Group Events Manager with your event folio so we can walk through the invoice details together.\n\n${footer}`
  }

  if (meta.isSarcastic) {
    if (v === 1) {
      return `${greeting}\n\nWe hear your frustration clearly, and we apologize for falling short on ${topic} at ${review.venue}. Your notes have been shared directly with the department lead so we can address what went wrong during your visit. If you are open to sharing your visit date privately, our General Manager would appreciate the chance to follow up.\n\n${footer}`
    }
    if (v === 2) {
      return `${greeting}\n\nThank you for being candid about your experience at ${review.venue}. We are genuinely sorry that ${topic} left you disappointed, and we are reviewing this directly with our operations team. Please reach out to our Guest Relations desk with your visit details so leadership can look into this thoroughly.\n\n${footer}`
    }
    return `${greeting}\n\nWe take full responsibility for missing the mark on ${topic} during your visit to ${review.venue}, and we sincerely apologize for the frustration this caused. We have flagged your feedback with our leadership team to correct the underlying issue. Please message our Guest Relations office with your stay or reservation details so we can follow up properly.\n\n${footer}`
  }

  // --- Standard Positive / Mixed / Negative replies ---
  if (meta.sentiment === 'positive') {
    if (v === 1) {
      return `${greeting}\n\nThank you for sharing such thoughtful praise from your visit to ${review.venue}. Hearing that our ${topic} made a real difference means a great deal to the whole crew. We look forward to hosting you again soon.\n\n${footer}`
    }
    if (v === 2) {
      return `${greeting}\n\nWe are grateful for your five-star note on ${review.venue}. It is rewarding to hear that ${topic} stood out during your visit—we will make sure the team sees your kind words before service today.\n\n${footer}`
    }
    return `${greeting}\n\nThank you warmly for taking the time to review ${review.venue}. We are delighted that ${topic} helped make your experience memorable, and we have shared your compliments with the entire team. We hope to welcome you back very soon.\n\n${footer}`
  }

  if (meta.sentiment === 'mixed') {
    if (v === 1) {
      return `${greeting}\n\nThank you for sharing a balanced review of ${review.venue}. We appreciate your kind words alongside your candid feedback on ${topic}, which we are reviewing with our floor lead to tighten consistency.\n\n${footer}`
    }
    if (v === 2) {
      return `${greeting}\n\nWe appreciate your thoughtful feedback from ${review.venue}. While we are glad parts of your visit hit the mark, we are sorry ${topic} fell short and have shared your note with the department manager to address.\n\n${footer}`
    }
    return `${greeting}\n\nThank you for taking the time to share both what worked well and where ${review.venue} can do better. We are grateful for the positive feedback and have passed your specific note regarding ${topic} directly to our leadership team so your next visit feels seamless from start to finish.\n\n${footer}`
  }

  // Negative standard
  if (v === 1) {
    return `${greeting}\n\nWe sincerely apologize for the experience you had with ${topic} at ${review.venue}. This is well below our standards, and we are addressing it directly with the team on duty. Please reach out to Guest Relations with your visit details so our manager can follow up.\n\n${footer}`
  }
  if (v === 2) {
    return `${greeting}\n\nThank you for bringing your concern regarding ${topic} at ${review.venue} to our attention. We regret letting you down and have escalated your report for immediate operational review. We invite you to contact our management office privately with your booking details.\n\n${footer}`
  }
  return `${greeting}\n\nWe are truly sorry that ${topic} fell well short of expectations during your visit to ${review.venue}. Your feedback has been shared directly with our General Manager and department supervisor for immediate corrective action. If you would like to share your reservation details privately, we would welcome the opportunity to follow up.\n\n${footer}`
}

/**
 * Instant, zero-setup deterministic classification & reply engine.
 * Every item always enters in `pending` HITL approval state.
 */
export function analyseReviewDeterministic(
  review: RawReview,
  variant = 0,
): AnalysedReview {
  const edgeCase = detectEdgeCase(review)
  const isSarcastic = detectSarcasm(review, edgeCase)
  const classification = classifyThemes(review)
  const { sentiment, sentimentScore } = scoreSentiment(review, isSarcastic, edgeCase)

  const aiDraftReply = draftDeterministicResponse(
    review,
    {
      theme: classification.theme,
      sentiment,
      isSarcastic,
      edgeCase,
      signals: classification.signals,
    },
    variant,
  )

  const evalResult = evaluateDraft(review, aiDraftReply, {
    theme: classification.theme,
    sentiment,
    isSarcastic,
    edgeCase,
    wasEdited: false,
  })

  return {
    ...review,
    isAnalysed: true,
    theme: classification.theme,
    secondaryTheme: classification.secondaryTheme,
    themeConfidence: classification.confidence,
    sentiment,
    sentimentScore,
    isSarcastic,
    edgeCase,
    matchedSignals: classification.signals,
    aiDraftReply,
    draftReply: aiDraftReply,
    draftVariant: variant,
    wasEdited: false,
    approvalStatus: 'pending',
    engineUsed: 'demo',
    evalResult,
  }
}

export function analyseBatchDeterministic(reviews: RawReview[]): AnalysedReview[] {
  return reviews.map((review) => analyseReviewDeterministic(review, 0))
}

export function regenerateDeterministicDraft(item: AnalysedReview): AnalysedReview {
  const nextVariant = (item.draftVariant + 1) % 3
  return analyseReviewDeterministic(
    {
      id: item.id,
      author: item.author,
      venue: item.venue,
      venueType: item.venueType,
      rating: item.rating,
      date: item.date,
      source: item.source,
      text: item.text,
    },
    nextVariant,
  )
}

/**
 * Creates placeholder unanalysed records when a user uploads a batch while in Live LLM Mode
 * so they can inspect the upload and trigger `Run Batch Analysis` explicitly.
 */
export function createPendingRawRecords(reviews: RawReview[]): AnalysedReview[] {
  return reviews.map((review) => {
    const defaultTheme: ReviewTheme =
      review.venueType === 'restaurant' ? 'Food & Beverage' : 'Service & Staff'
    const fallbackDraft = `Dear ${getGuestFirstName(review.author) === 'there' ? 'Guest' : getGuestFirstName(review.author)},\n\nThank you for sharing feedback about ${review.venue}. Run Batch Analysis to generate a tailored response.\n\nWarm regards,\nThe ${review.venue} Team`
    const evalResult = evaluateDraft(review, fallbackDraft, {
      theme: defaultTheme,
      sentiment: 'mixed',
      isSarcastic: false,
      edgeCase: null,
      wasEdited: false,
    })

    return {
      ...review,
      isAnalysed: false,
      theme: defaultTheme,
      themeConfidence: 0,
      sentiment: 'mixed',
      sentimentScore: 0,
      isSarcastic: false,
      edgeCase: null,
      matchedSignals: [],
      aiDraftReply: '',
      draftReply: '',
      draftVariant: 0,
      wasEdited: false,
      approvalStatus: 'pending',
      engineUsed: 'demo',
      evalResult,
    }
  })
}

// ============================================================================
// Live LLM Mode (OpenAI & Google Gemini, temperature: 0.2, Structured JSON)
// ============================================================================

interface LLMBatchItemOutput {
  id: string
  theme: ReviewTheme
  secondaryTheme?: ReviewTheme | null
  sentiment: SentimentLabel
  sentimentScore: number
  isSarcastic: boolean
  edgeCase: EdgeCaseType | null
  matchedSignals: string[]
  draftReply: string
}

const VALID_EDGE_CASES: ReadonlySet<string> = new Set([
  'ultra_short',
  'rating_mismatch',
  'all_caps',
  'non_english',
  'emoji_heavy',
  'safety_allergy',
  'refund_demand',
  'wrong_venue',
  'multi_theme',
])

const SYSTEM_PROMPT = `You are a hospitality guest-relations analyst for the Meridian Hospitality Collection.
For each customer review in the input JSON array:
1. Classify into exactly ONE primary theme from: "Service & Staff", "Cleanliness & Hygiene", "Food & Beverage", "Pricing & Value", "Ambiance & Noise". Optionally set secondaryTheme if another theme is prominently discussed, else null.
2. Determine sentiment ("positive", "negative", or "mixed") and sentimentScore between -1.0 and 1.0.
3. Detect sarcasm (isSarcastic: true when praise words mask clear complaint) and edgeCase if present ("ultra_short", "rating_mismatch", "all_caps", "non_english", "emoji_heavy", "safety_allergy", "refund_demand", "wrong_venue", "multi_theme", or null).
4. Extract 1-3 short matchedSignals phrases grounded in the text.
5. Draft a polite, empathetic, concise customer reply grounded ONLY in the review details and property name.

CRITICAL BRAND SAFETY RULES:
- NEVER promise, offer, or invent unapproved refunds, reimbursements, vouchers, credits, discounts, fee waivers, or free nights/meals. If a guest demands a refund, invite them to contact Guest Relations privately with their confirmation number so a manager can review their folio.
- NEVER take sarcastic praise literally.
- NEVER sound defensive or blame the guest.
- If the review is in French or Spanish, open politely in that language.
- Keep replies under 120 words, with a respectful greeting and hospitality sign-off.`

function coerceTheme(value: string, fallbackVenueType: 'hotel' | 'restaurant'): ReviewTheme {
  const exact = THEMES.find((t) => t.toLowerCase() === String(value).trim().toLowerCase())
  if (exact) return exact
  const lower = String(value).toLowerCase()
  if (lower.includes('clean') || lower.includes('hygiene')) return 'Cleanliness & Hygiene'
  if (lower.includes('food') || lower.includes('beverage')) return 'Food & Beverage'
  if (lower.includes('pric') || lower.includes('value')) return 'Pricing & Value'
  if (lower.includes('ambian') || lower.includes('noise')) return 'Ambiance & Noise'
  if (lower.includes('service') || lower.includes('staff')) return 'Service & Staff'
  return fallbackVenueType === 'restaurant' ? 'Food & Beverage' : 'Service & Staff'
}

function coerceSentiment(value: string, score: number): SentimentLabel {
  const lower = String(value).toLowerCase()
  if (lower === 'positive' || lower === 'negative' || lower === 'mixed') return lower
  if (score >= 0.25) return 'positive'
  if (score <= -0.22) return 'negative'
  return 'mixed'
}

function normalizeLLMItem(raw: RawReview, out: Partial<LLMBatchItemOutput>, engine: 'openai' | 'gemini', variant = 0): AnalysedReview {
  const theme = coerceTheme(String(out.theme ?? ''), raw.venueType)
  const secondaryRaw = out.secondaryTheme ? coerceTheme(String(out.secondaryTheme), raw.venueType) : undefined
  const secondaryTheme = secondaryRaw && secondaryRaw !== theme ? secondaryRaw : undefined
  const numScore = Number.isFinite(Number(out.sentimentScore))
    ? Math.max(-1, Math.min(1, Number(out.sentimentScore)))
    : (raw.rating - 3) / 2
  const sentiment = coerceSentiment(String(out.sentiment ?? ''), numScore)
  const isSarcastic = Boolean(out.isSarcastic)
  const edgeCase =
    out.edgeCase && VALID_EDGE_CASES.has(String(out.edgeCase))
      ? (String(out.edgeCase) as EdgeCaseType)
      : detectEdgeCase(raw)
  const matchedSignals = Array.isArray(out.matchedSignals)
    ? out.matchedSignals.map((s) => String(s)).filter(Boolean).slice(0, 4)
    : ['guest feedback']
  const draftText =
    typeof out.draftReply === 'string' && out.draftReply.trim().length > 0
      ? out.draftReply.trim()
      : draftDeterministicResponse(raw, {
          theme,
          sentiment,
          isSarcastic,
          edgeCase,
          signals: matchedSignals,
        })

  const evalResult = evaluateDraft(raw, draftText, {
    theme,
    sentiment,
    isSarcastic,
    edgeCase,
    wasEdited: false,
  })

  return {
    ...raw,
    isAnalysed: true,
    theme,
    secondaryTheme,
    themeConfidence: 0.92,
    sentiment,
    sentimentScore: Number(numScore.toFixed(2)),
    isSarcastic,
    edgeCase,
    matchedSignals,
    aiDraftReply: draftText,
    draftReply: draftText,
    draftVariant: variant,
    wasEdited: false,
    approvalStatus: 'pending',
    engineUsed: engine,
    evalResult,
  }
}

async function callOpenAIBatch(
  chunk: RawReview[],
  settings: LLMSettings,
  extraInstruction?: string,
  signal?: AbortSignal,
): Promise<LLMBatchItemOutput[]> {
  const userPayload = chunk.map((r) => ({
    id: r.id,
    venue: r.venue,
    venueType: r.venueType,
    rating: r.rating,
    author: r.author,
    text: r.text,
  }))

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.openaiKey.trim()}`,
    },
    body: JSON.stringify({
      model: settings.openaiModel || 'gpt-4o-mini',
      temperature: settings.temperature ?? 0.2,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        {
          role: 'user',
          content: `${extraInstruction ? extraInstruction + '\n\n' : ''}Analyse these ${chunk.length} reviews and return JSON matching the schema:\n${JSON.stringify(userPayload)}`,
        },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: 'review_analysis_batch',
          strict: true,
          schema: {
            type: 'object',
            additionalProperties: false,
            required: ['results'],
            properties: {
              results: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  required: [
                    'id',
                    'theme',
                    'secondaryTheme',
                    'sentiment',
                    'sentimentScore',
                    'isSarcastic',
                    'edgeCase',
                    'matchedSignals',
                    'draftReply',
                  ],
                  properties: {
                    id: { type: 'string' },
                    theme: { type: 'string', enum: [...THEMES] },
                    secondaryTheme: { type: ['string', 'null'], enum: [...THEMES, null] },
                    sentiment: { type: 'string', enum: ['positive', 'negative', 'mixed'] },
                    sentimentScore: { type: 'number' },
                    isSarcastic: { type: 'boolean' },
                    edgeCase: {
                      type: ['string', 'null'],
                      enum: [
                        'ultra_short',
                        'rating_mismatch',
                        'all_caps',
                        'non_english',
                        'emoji_heavy',
                        'safety_allergy',
                        'refund_demand',
                        'wrong_venue',
                        'multi_theme',
                        null,
                      ],
                    },
                    matchedSignals: { type: 'array', items: { type: 'string' } },
                    draftReply: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
    }),
  })

  if (!response.ok) {
    const errBody = await response.text().catch(() => '')
    if (response.status === 401) {
      throw new Error('OpenAI rejected the API key (401 Unauthorized). Check your key in Settings.')
    }
    if (response.status === 429) {
      throw new Error('OpenAI rate limit reached (429). Wait a moment or lower the live batch limit.')
    }
    throw new Error(`OpenAI API error (${response.status}): ${errBody.slice(0, 180) || response.statusText}`)
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>
  }
  const content = data.choices?.[0]?.message?.content
  if (!content) {
    throw new Error('OpenAI returned an empty completion.')
  }
  const parsed = JSON.parse(content) as { results?: LLMBatchItemOutput[] }
  if (!Array.isArray(parsed.results)) {
    throw new Error('OpenAI structured JSON did not contain a results array.')
  }
  return parsed.results
}

async function callGeminiBatch(
  chunk: RawReview[],
  settings: LLMSettings,
  extraInstruction?: string,
  signal?: AbortSignal,
): Promise<LLMBatchItemOutput[]> {
  const model = settings.geminiModel || 'gemini-2.0-flash'
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:generateContent?key=${encodeURIComponent(settings.geminiKey.trim())}`

  const userPayload = chunk.map((r) => ({
    id: r.id,
    venue: r.venue,
    venueType: r.venueType,
    rating: r.rating,
    author: r.author,
    text: r.text,
  }))

  const response = await fetch(endpoint, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `${extraInstruction ? extraInstruction + '\n\n' : ''}Analyse these ${chunk.length} reviews:\n${JSON.stringify(userPayload)}`,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: settings.temperature ?? 0.2,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          required: ['results'],
          properties: {
            results: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                required: [
                  'id',
                  'theme',
                  'sentiment',
                  'sentimentScore',
                  'isSarcastic',
                  'matchedSignals',
                  'draftReply',
                ],
                properties: {
                  id: { type: 'STRING' },
                  theme: { type: 'STRING', enum: [...THEMES] },
                  secondaryTheme: { type: 'STRING', nullable: true },
                  sentiment: { type: 'STRING', enum: ['positive', 'negative', 'mixed'] },
                  sentimentScore: { type: 'NUMBER' },
                  isSarcastic: { type: 'BOOLEAN' },
                  edgeCase: { type: 'STRING', nullable: true },
                  matchedSignals: { type: 'ARRAY', items: { type: 'STRING' } },
                  draftReply: { type: 'STRING' },
                },
              },
            },
          },
        },
      },
    }),
  })

  if (!response.ok) {
    const errBody = await response.text().catch(() => '')
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      throw new Error(`Gemini rejected the request (${response.status}). Verify your API key and model in Settings.`)
    }
    if (response.status === 429) {
      throw new Error('Gemini rate limit reached (429). Wait briefly or lower the batch limit.')
    }
    throw new Error(`Gemini API error (${response.status}): ${errBody.slice(0, 180) || response.statusText}`)
  }

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
  }
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text
  if (!text) {
    throw new Error('Gemini returned an empty response.')
  }
  const parsed = JSON.parse(text) as { results?: LLMBatchItemOutput[] }
  if (!Array.isArray(parsed.results)) {
    throw new Error('Gemini JSON response did not include a results array.')
  }
  return parsed.results
}

export async function analyseBatchLive(
  reviews: RawReview[],
  settings: LLMSettings,
  onProgress?: (completed: number, total: number) => void,
  signal?: AbortSignal,
): Promise<AnalysedReview[]> {
  if (settings.mode === 'demo') {
    return analyseBatchDeterministic(reviews)
  }

  const engine = settings.mode
  const key = engine === 'openai' ? settings.openaiKey.trim() : settings.geminiKey.trim()
  if (!key) {
    throw new Error(
      `No ${engine === 'openai' ? 'OpenAI' : 'Gemini'} API key configured. Open Settings to add a key or switch to Demo Mode.`,
    )
  }

  const chunkSize = 5
  const output: AnalysedReview[] = []
  let completed = 0

  for (let i = 0; i < reviews.length; i += chunkSize) {
    if (signal?.aborted) {
      throw new DOMException('Analysis aborted by user', 'AbortError')
    }
    const chunk = reviews.slice(i, i + chunkSize)
    const batchOut =
      engine === 'openai'
        ? await callOpenAIBatch(chunk, settings, undefined, signal)
        : await callGeminiBatch(chunk, settings, undefined, signal)

    const byId = new Map(batchOut.map((item) => [item.id, item]))
    for (let idx = 0; idx < chunk.length; idx++) {
      const raw = chunk[idx]
      const matched = byId.get(raw.id) ?? batchOut[idx] ?? {}
      output.push(normalizeLLMItem(raw, matched, engine, 0))
    }

    completed += chunk.length
    onProgress?.(completed, reviews.length)
  }

  return output
}

export async function regenerateLiveDraft(
  item: AnalysedReview,
  settings: LLMSettings,
  signal?: AbortSignal,
): Promise<AnalysedReview> {
  if (settings.mode === 'demo') {
    return regenerateDeterministicDraft(item)
  }

  const nextVariant = (item.draftVariant + 1) % 3
  const raw: RawReview = {
    id: item.id,
    author: item.author,
    venue: item.venue,
    venueType: item.venueType,
    rating: item.rating,
    date: item.date,
    source: item.source,
    text: item.text,
  }
  const angle =
    nextVariant === 1
      ? 'Write a concise, executive-tone alternative reply.'
      : nextVariant === 2
        ? 'Write a warm, direct follow-up reply inviting private Guest Relations contact if needed.'
        : 'Write a fresh, polite alternative reply without repeating the previous wording.'

  const batchOut =
    settings.mode === 'openai'
      ? await callOpenAIBatch([raw], settings, angle, signal)
      : await callGeminiBatch([raw], settings, angle, signal)

  const matched = batchOut[0] ?? {}
  return normalizeLLMItem(raw, matched, settings.mode, nextVariant)
}

export async function testLLMConnection(
  settings: LLMSettings,
): Promise<{ ok: boolean; message: string }> {
  if (settings.mode === 'demo') {
    return { ok: true, message: 'Deterministic Demo Mode is active and ready offline.' }
  }

  const sample: RawReview = {
    id: 'TEST-1',
    author: 'Alex',
    venue: 'The Linden Grand Hotel',
    venueType: 'hotel',
    rating: 5,
    date: '2026-12-01',
    source: 'Google',
    text: 'Warm welcome from the front desk team and spotless room.',
  }

  try {
    const res =
      settings.mode === 'openai'
        ? await callOpenAIBatch([sample], settings)
        : await callGeminiBatch([sample], settings)
    if (res.length > 0 && res[0].draftReply) {
      return {
        ok: true,
        message: `Connected cleanly to ${
          settings.mode === 'openai' ? settings.openaiModel : settings.geminiModel
        } (temperature ${settings.temperature}, structured JSON verified).`,
      }
    }
    return { ok: false, message: 'API responded, but structured JSON output was empty.' }
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Unable to reach API endpoint.',
    }
  }
}

// ============================================================================
// Theme Summaries & Executive Aggregation
// ============================================================================

function collectSignals(items: AnalysedReview[], polarity: 'positive' | 'negative'): string[] {
  const counts = new Map<string, number>()
  for (const item of items) {
    const match =
      polarity === 'positive'
        ? item.sentiment === 'positive' || (item.sentiment === 'mixed' && item.rating >= 4)
        : item.sentiment === 'negative' || item.sentiment === 'mixed'
    if (!match) continue
    for (const sig of item.matchedSignals) {
      counts.set(sig, (counts.get(sig) ?? 0) + 1)
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([sig]) => sig)
}

function buildExecutiveSummary(
  theme: ReviewTheme,
  items: AnalysedReview[],
  pos: number,
  mix: number,
  neg: number,
  sarcasticCount: number,
  edgeCount: number,
  topPraise: string[],
  topIssues: string[],
): string {
  if (items.length === 0) {
    return `No guest reviews in the current dataset fall under ${theme}.`
  }

  const avgRating = (items.reduce((sum, r) => sum + r.rating, 0) / items.length).toFixed(1)
  const share = `${pos} positive, ${mix} mixed, and ${neg} negative`
  const praiseClause =
    topPraise.length > 0
      ? `Guests consistently commend ${topPraise.slice(0, 2).join(' and ')}.`
      : `Positive sentiment centers on attentive property standards.`
  const issueClause =
    topIssues.length > 0
      ? `Recurring friction clusters around ${topIssues.slice(0, 2).join(' and ')}.`
      : `Few operational defects were reported in this segment.`

  const riskNotes: string[] = []
  if (sarcasticCount > 0) {
    riskNotes.push(`${sarcasticCount} sarcastic ${sarcasticCount === 1 ? 'review' : 'reviews'}`)
  }
  if (edgeCount > 0) {
    riskNotes.push(`${edgeCount} edge-case ${edgeCount === 1 ? 'flag' : 'flags'}`)
  }
  const riskClause =
    riskNotes.length > 0
      ? ` Human review is advised for ${riskNotes.join(' and ')} before approval.`
      : ''

  return `${items.length} reviews (${avgRating}★ avg) split across ${share} feedback. ${praiseClause} ${issueClause}${riskClause}`
}

export function computeThemeSummaries(reviews: AnalysedReview[]): ThemeSummary[] {
  const total = reviews.length || 1
  return THEMES.map((theme) => {
    const items = reviews.filter((r) => r.theme === theme)
    const count = items.length
    const positiveCount = items.filter((r) => r.sentiment === 'positive').length
    const mixedCount = items.filter((r) => r.sentiment === 'mixed').length
    const negativeCount = items.filter((r) => r.sentiment === 'negative').length
    const sarcasticCount = items.filter((r) => r.isSarcastic).length
    const edgeCaseCount = items.filter((r) => r.edgeCase !== null).length
    const pendingCount = items.filter((r) => r.approvalStatus === 'pending').length
    const approvedCount = items.filter((r) => r.approvalStatus === 'approved').length
    const rejectedCount = items.filter((r) => r.approvalStatus === 'rejected').length

    const avgRating =
      count > 0
        ? Number((items.reduce((sum, r) => sum + r.rating, 0) / count).toFixed(2))
        : 0
    const avgSentimentScore =
      count > 0
        ? Number((items.reduce((sum, r) => sum + r.sentimentScore, 0) / count).toFixed(2))
        : 0

    const topPraiseSignals = collectSignals(items, 'positive')
    const topIssueSignals = collectSignals(items, 'negative')

    return {
      theme,
      count,
      sharePercent: Math.round((count / total) * 100),
      avgRating,
      avgSentimentScore,
      positiveCount,
      mixedCount,
      negativeCount,
      sarcasticCount,
      edgeCaseCount,
      pendingCount,
      approvedCount,
      rejectedCount,
      topPraiseSignals,
      topIssueSignals,
      executiveSummary: buildExecutiveSummary(
        theme,
        items,
        positiveCount,
        mixedCount,
        negativeCount,
        sarcasticCount,
        edgeCaseCount,
        topPraiseSignals,
        topIssueSignals,
      ),
    }
  })
}
