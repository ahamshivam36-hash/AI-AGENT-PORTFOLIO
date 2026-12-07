import type { AnalysedReview, RawReview, VenueType } from '@/types/review'

export interface ParsedUploadResult {
  reviews: RawReview[]
  warnings: string[]
  skippedRows: number
}

function stripBom(input: string): string {
  return input.charCodeAt(0) === 0xfeff ? input.slice(1) : input
}

/**
 * RFC-4180 compliant CSV parser handling quoted commas, escaped quotes (""),
 * embedded newlines inside quotes, CRLF/LF line endings, and UTF-8 BOM.
 */
export function parseCSVRawRows(content: string): string[][] {
  const text = stripBom(content)
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const next = text[i + 1]

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        field += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\r' && next === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
      i++
    } else if (ch === '\n' || ch === '\r') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  return rows.filter((r) => r.some((cell) => cell.trim().length > 0))
}

type FieldKey = keyof RawReview

const HEADER_ALIASES: Record<string, FieldKey> = {
  id: 'id',
  review_id: 'id',
  reviewid: 'id',
  author: 'author',
  reviewer: 'author',
  name: 'author',
  guest: 'author',
  guest_name: 'author',
  venue: 'venue',
  hotel: 'venue',
  restaurant: 'venue',
  property: 'venue',
  location: 'venue',
  venuetype: 'venueType',
  venue_type: 'venueType',
  type: 'venueType',
  category: 'venueType',
  rating: 'rating',
  stars: 'rating',
  score: 'rating',
  date: 'date',
  created_at: 'date',
  timestamp: 'date',
  review_date: 'date',
  source: 'source',
  channel: 'source',
  platform: 'source',
  text: 'text',
  review: 'text',
  comment: 'text',
  body: 'text',
  feedback: 'text',
  content: 'text',
}

function normalizeHeader(header: string): FieldKey | null {
  const key = header.trim().toLowerCase().replace(/[\s-]+/g, '_')
  return HEADER_ALIASES[key] ?? null
}

function normalizeRating(raw: unknown): { value: number; wasDefaulted: boolean } {
  const num = Number(raw)
  if (!Number.isFinite(num) || raw === '' || raw === null || raw === undefined) {
    return { value: 3, wasDefaulted: true }
  }
  return { value: Math.max(1, Math.min(5, Math.round(num))), wasDefaulted: false }
}

function normalizeVenueType(raw: unknown, venueName: string): VenueType {
  const lower = String(raw ?? '').trim().toLowerCase()
  if (lower.includes('rest') || lower.includes('bistro') || lower.includes('dining') || lower.includes('cafe')) {
    return 'restaurant'
  }
  if (lower.includes('hotel') || lower.includes('lodge') || lower.includes('suite') || lower.includes('resort')) {
    return 'hotel'
  }
  const vLower = venueName.toLowerCase()
  if (/(bistro|kettle|osteria|cafe|kitchen|grill|restaurant|bar|trattoria)/i.test(vLower)) {
    return 'restaurant'
  }
  return 'hotel'
}

function normalizeDate(raw: unknown): string {
  const str = String(raw ?? '').trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10)
  }
  if (str) {
    const parsed = new Date(str)
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10)
    }
  }
  return new Date().toISOString().slice(0, 10)
}

function buildReviewFromRecord(
  record: Record<string, unknown>,
  index: number,
  seenIds: Set<string>,
  warnings: string[],
): RawReview | null {
  const text = String(record.text ?? '').trim()
  if (!text) return null

  const rawId = String(record.id ?? '').trim()
  let id = rawId || `UPL-${String(index + 1).padStart(3, '0')}`
  if (seenIds.has(id)) {
    id = `${id}-${index + 1}`
  }
  seenIds.add(id)

  const venue = String(record.venue ?? '').trim() || 'Uploaded Property'
  const author = String(record.author ?? '').trim() || `Guest ${index + 1}`
  const source = String(record.source ?? '').trim() || 'CSV/JSON Upload'
  const date = normalizeDate(record.date)
  const venueType = normalizeVenueType(record.venueType, venue)
  const { value: rating, wasDefaulted } = normalizeRating(record.rating)

  if (wasDefaulted && warnings.length < 4) {
    warnings.push(`Row ${index + 1} (${id}) had a missing/invalid rating and defaulted to 3★.`)
  }

  return {
    id,
    author,
    venue,
    venueType,
    rating,
    date,
    source,
    text,
  }
}

export function parseCSV(content: string): ParsedUploadResult {
  const rows = parseCSVRawRows(content)
  if (rows.length < 2) {
    throw new Error('CSV must contain a header row and at least one review row.')
  }

  const rawHeaders = rows[0]
  const mappedHeaders = rawHeaders.map(normalizeHeader)
  if (!mappedHeaders.includes('text')) {
    throw new Error(
      'CSV is missing a review text column. Expected a column named "text", "review", "comment", or "feedback".',
    )
  }

  const reviews: RawReview[] = []
  const warnings: string[] = []
  const seenIds = new Set<string>()
  let skippedRows = 0

  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r]
    const record: Record<string, unknown> = {}
    mappedHeaders.forEach((fieldKey, colIndex) => {
      if (fieldKey && cells[colIndex] !== undefined) {
        record[fieldKey] = cells[colIndex]
      }
    })
    const built = buildReviewFromRecord(record, r - 1, seenIds, warnings)
    if (!built) {
      skippedRows++
      continue
    }
    reviews.push(built)
  }

  if (reviews.length === 0) {
    throw new Error('No valid review text rows were found in the uploaded CSV.')
  }

  if (skippedRows > 0) {
    warnings.unshift(`Skipped ${skippedRows} empty ${skippedRows === 1 ? 'row' : 'rows'} with blank review text.`)
  }

  return { reviews, warnings, skippedRows }
}

export function parseJSON(content: string): ParsedUploadResult {
  const clean = stripBom(content).trim()
  if (!clean) {
    throw new Error('Uploaded JSON file is empty.')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(clean)
  } catch {
    throw new Error('Invalid JSON syntax. Verify brackets, commas, and quotation marks.')
  }

  let items: unknown[] | null = null
  if (Array.isArray(parsed)) {
    items = parsed
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>
    if (Array.isArray(obj.reviews)) items = obj.reviews
    else if (Array.isArray(obj.data)) items = obj.data
  }

  if (!items || items.length === 0) {
    throw new Error('JSON must be a non-empty array of reviews or an object with a "reviews" array.')
  }

  const reviews: RawReview[] = []
  const warnings: string[] = []
  const seenIds = new Set<string>()
  let skippedRows = 0

  items.forEach((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== 'object') {
      skippedRows++
      return
    }
    const obj = rawItem as Record<string, unknown>
    const normalized: Record<string, unknown> = {}
    for (const [key, val] of Object.entries(obj)) {
      const mapped = normalizeHeader(key)
      if (mapped) {
        normalized[mapped] = val
      }
    }
    const built = buildReviewFromRecord(normalized, idx, seenIds, warnings)
    if (!built) {
      skippedRows++
      return
    }
    reviews.push(built)
  })

  if (reviews.length === 0) {
    throw new Error('No review objects containing text ("text", "review", "comment") were found.')
  }

  if (skippedRows > 0) {
    warnings.unshift(`Skipped ${skippedRows} invalid or blank JSON ${skippedRows === 1 ? 'entry' : 'entries'}.`)
  }

  return { reviews, warnings, skippedRows }
}

export function parseUploadedFile(filename: string, content: string): ParsedUploadResult {
  const lower = filename.toLowerCase()
  if (lower.endsWith('.json')) {
    return parseJSON(content)
  }
  if (lower.endsWith('.csv')) {
    return parseCSV(content)
  }
  const trimmed = stripBom(content).trim()
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    return parseJSON(content)
  }
  return parseCSV(content)
}

function escapeCSVCell(value: unknown): string {
  let str = String(value ?? '')
  // Prevent CSV formula injection when opened in Excel / Sheets
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function exportApprovedToCSV(reviews: AnalysedReview[]): string {
  const approved = reviews.filter((r) => r.approvalStatus === 'approved')
  const headers = [
    'id',
    'venue',
    'venueType',
    'author',
    'rating',
    'date',
    'source',
    'theme',
    'sentiment',
    'sentimentScore',
    'isSarcastic',
    'edgeCase',
    'evalStatus',
    'evalScore',
    'wasEdited',
    'reviewedAt',
    'originalReview',
    'approvedReply',
  ]

  const lines = [headers.join(',')]
  for (const r of approved) {
    lines.push(
      [
        r.id,
        r.venue,
        r.venueType,
        r.author,
        r.rating,
        r.date,
        r.source,
        r.theme,
        r.sentiment,
        r.sentimentScore,
        r.isSarcastic,
        r.edgeCase ?? '',
        r.evalResult.overall,
        r.evalResult.score,
        r.wasEdited,
        r.reviewedAt ?? '',
        r.text,
        r.draftReply,
      ]
        .map(escapeCSVCell)
        .join(','),
    )
  }

  return lines.join('\r\n')
}

export function exportApprovedToJSON(reviews: AnalysedReview[]): string {
  const approved = reviews
    .filter((r) => r.approvalStatus === 'approved')
    .map((r) => ({
      id: r.id,
      venue: r.venue,
      venueType: r.venueType,
      author: r.author,
      rating: r.rating,
      date: r.date,
      source: r.source,
      theme: r.theme,
      secondaryTheme: r.secondaryTheme ?? null,
      sentiment: r.sentiment,
      sentimentScore: r.sentimentScore,
      isSarcastic: r.isSarcastic,
      edgeCase: r.edgeCase,
      evalResult: {
        overall: r.evalResult.overall,
        score: r.evalResult.score,
        flags: r.evalResult.flags,
      },
      wasEdited: r.wasEdited,
      reviewedAt: r.reviewedAt ?? null,
      originalReview: r.text,
      approvedReply: r.draftReply,
    }))

  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      approvedCount: approved.length,
      items: approved,
    },
    null,
    2,
  )
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 500)
}

export function getSampleCSV(): string {
  return [
    'id,author,venue,venueType,rating,date,source,text',
    'SMP-01,Claire Bennett,The Linden Grand Hotel,hotel,5,2026-12-04,Google,"Warm front desk welcome and spotless suite overlooking the courtyard."',
    'SMP-02,Derek Kowalski,Harborview Suites,hotel,2,2026-12-03,TripAdvisor,"Loved paying $38 a night for the privilege of parking in an uncovered mud lot. Truly boutique value."',
    'SMP-03,Sandra Ellis,Harborview Suites,hotel,2,2026-12-02,Booking.com,"Suite was not ready until 4:45 PM. I expect a full refund for night one plus a $200 voucher."',
    'SMP-04,Mateo Alvarez,Bistro Marais,restaurant,4,2026-12-01,OpenTable,"Duck confit was crisp and flavorful, though the dining room music got loud after 8 PM."',
  ].join('\r\n')
}

export function getSampleJSON(): string {
  return JSON.stringify(
    [
      {
        id: 'SMP-01',
        author: 'Claire Bennett',
        venue: 'The Linden Grand Hotel',
        venueType: 'hotel',
        rating: 5,
        date: '2026-12-04',
        source: 'Google',
        text: 'Warm front desk welcome and spotless suite overlooking the courtyard.',
      },
      {
        id: 'SMP-02',
        author: 'Derek Kowalski',
        venue: 'Harborview Suites',
        venueType: 'hotel',
        rating: 2,
        date: '2026-12-03',
        source: 'TripAdvisor',
        text: 'Loved paying $38 a night for the privilege of parking in an uncovered mud lot. Truly boutique value.',
      },
      {
        id: 'SMP-03',
        author: 'Sandra Ellis',
        venue: 'Harborview Suites',
        venueType: 'hotel',
        rating: 2,
        date: '2026-12-02',
        source: 'Booking.com',
        text: 'Suite was not ready until 4:45 PM. I expect a full refund for night one plus a $200 voucher.',
      },
      {
        id: 'SMP-04',
        author: 'Mateo Alvarez',
        venue: 'Bistro Marais',
        venueType: 'restaurant',
        rating: 4,
        date: '2026-12-01',
        source: 'OpenTable',
        text: 'Duck confit was crisp and flavorful, though the dining room music got loud after 8 PM.',
      },
    ],
    null,
    2,
  )
}
