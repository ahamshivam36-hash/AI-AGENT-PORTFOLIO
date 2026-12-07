import fs from 'node:fs/promises';
import path from 'node:path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  CHUNK_OVERLAP_TOKENS,
  CHUNK_TARGET_TOKENS,
  countTokens,
  EMBEDDING_MODEL,
  embedText,
  MAX_CHUNK_CONTENT_TOKENS,
  MODEL_MAX_SEQ_LENGTH,
} from '../server/embeddings.js';
import type {
  ChunkRecord,
  DocumentFileType,
  DocumentSummary,
  VectorIndex,
} from '../shared/types.js';

interface ExtractedSection {
  sectionTitle: string;
  pageNumber: number;
  paragraphs: string[];
}

interface ExtractedDocument {
  fileName: string;
  fileType: DocumentFileType;
  docTitle: string;
  pageCount: number;
  sections: ExtractedSection[];
}

const KNOWN_CODES: Array<[RegExp, string]> = [
  [/admissions?/i, 'ADM'],
  [/fee|refund/i, 'FEE'],
  [/exam|grading/i, 'EXM'],
  [/attendance/i, 'ATT'],
  [/timetable|lab/i, 'TTB'],
  [/library/i, 'LIB'],
  [/hostel|mess/i, 'HST'],
];

const ACRONYMS = new Set(['CSE', 'INR', 'UGC', 'CBCS', 'CIE', 'ESE', 'UG', 'PG', 'IT']);
const SMALL_WORDS = new Set(['and', 'of', 'for', 'the', 'in', 'to', 'on', 'or', 'vs']);

function normalizeDocTitle(raw: string): string {
  const cleaned = raw.trim().replace(/\s+-\s+/g, ' — ');
  if (cleaned !== cleaned.toUpperCase()) {
    return cleaned.replace(/\b(\d{4})-(\d{2,4})\b/g, '$1–$2');
  }

  let wordIdx = 0;
  return cleaned
    .split(/\s+/)
    .map((token) => {
      if (token === '—' || token === '&') return token;
      if (token === 'AND') {
        wordIdx += 1;
        return '&';
      }
      const match = token.match(/^([^A-Za-z0-9]*)([A-Za-z0-9.-]+)([^A-Za-z0-9]*)$/);
      if (!match) return token;
      const [, lead, core, trail] = match;
      const upper = core.toUpperCase();
      const idx = wordIdx++;
      if (ACRONYMS.has(upper)) return `${lead}${upper}${trail}`;
      if (upper === 'B.TECH') return `${lead}B.Tech${trail}`;
      if (upper === 'M.TECH') return `${lead}M.Tech${trail}`;
      const lower = core.toLowerCase();
      if (idx > 0 && SMALL_WORDS.has(lower)) return `${lead}${lower}${trail}`;
      return `${lead}${lower.charAt(0).toUpperCase()}${lower.slice(1)}${trail}`;
    })
    .join(' ')
    .replace(/\b(\d{4})-(\d{2,4})\b/g, '$1–$2');
}

function deriveDocCode(fileName: string, usedCodes: Set<string>): string {
  const stem = path.basename(fileName, path.extname(fileName));
  let base = '';
  for (const [pattern, code] of KNOWN_CODES) {
    if (pattern.test(stem)) {
      base = code;
      break;
    }
  }
  if (!base) {
    const letters = stem.replace(/[^a-zA-Z]/g, '').toUpperCase();
    base = (letters.slice(0, 3) || 'DOC').padEnd(3, 'X');
  }

  let candidate = base;
  let suffix = 2;
  while (usedCodes.has(candidate)) {
    candidate = `${base.slice(0, 2)}${suffix}`;
    suffix += 1;
  }
  usedCodes.add(candidate);
  return candidate;
}

function splitParagraphs(block: string): string[] {
  return block
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((p) => p.length > 0);
}

function parseMarkdown(content: string, fileName: string): ExtractedDocument {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  let docTitle = path.basename(fileName, path.extname(fileName));
  let currentSection = 'Overview';
  let buffer: string[] = [];
  const sections: ExtractedSection[] = [];

  const flush = () => {
    const paras = splitParagraphs(buffer.join('\n'));
    if (paras.length > 0) {
      sections.push({
        sectionTitle: currentSection,
        pageNumber: 1,
        paragraphs: paras,
      });
    }
    buffer = [];
  };

  for (const rawLine of lines) {
    const h1 = rawLine.match(/^#\s+(.+)$/);
    if (h1) {
      flush();
      docTitle = h1[1].trim();
      currentSection = docTitle;
      continue;
    }
    const hSub = rawLine.match(/^#{2,4}\s+(.+)$/);
    if (hSub) {
      flush();
      currentSection = hSub[1].trim();
      continue;
    }
    if (rawLine.trim().startsWith('> **FICTIONAL SAMPLE DOCUMENT**')) {
      continue;
    }
    buffer.push(rawLine);
  }
  flush();

  return {
    fileName,
    fileType: 'md',
    docTitle,
    pageCount: 1,
    sections,
  };
}

function parseTextFile(content: string, fileName: string): ExtractedDocument {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  let docTitle = path.basename(fileName, path.extname(fileName));
  let currentSection = 'General';
  let buffer: string[] = [];
  const sections: ExtractedSection[] = [];
  let titleSet = false;

  const flush = () => {
    const paras = splitParagraphs(buffer.join('\n'));
    if (paras.length > 0) {
      sections.push({
        sectionTitle: currentSection,
        pageNumber: 1,
        paragraphs: paras,
      });
    }
    buffer = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      buffer.push('');
      continue;
    }
    if (trimmed.startsWith('FICTIONAL SAMPLE DOCUMENT')) {
      continue;
    }
    const numberedHeading = trimmed.match(/^(\d+\.\s+[A-Z0-9][A-Z0-9\s,&/()-]+)$/);
    if (numberedHeading) {
      flush();
      currentSection = numberedHeading[1].trim();
      continue;
    }
    if (!titleSet && trimmed === trimmed.toUpperCase() && /[A-Z]{4,}/.test(trimmed) && trimmed.length <= 90) {
      docTitle = normalizeDocTitle(trimmed);
      titleSet = true;
      continue;
    }
    buffer.push(trimmed);
  }
  flush();

  return {
    fileName,
    fileType: 'txt',
    docTitle,
    pageCount: 1,
    sections,
  };
}

async function parsePdfFile(filePath: string, fileName: string): Promise<ExtractedDocument> {
  const rawBuffer = await fs.readFile(filePath);
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(rawBuffer),
    useWorkerFetch: false,
    isEvalSupported: false,
    disableFontFace: true,
    verbosity: 0,
  });

  const pdfDoc = await loadingTask.promise;
  const pageCount = pdfDoc.numPages;
  let docTitle = path.basename(fileName, path.extname(fileName));
  const sections: ExtractedSection[] = [];

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();
    const lines: string[] = [];
    let currentLine = '';
    let lastY: number | null = null;

    for (const item of textContent.items) {
      if (!('str' in item)) continue;
      const y = Array.isArray(item.transform) ? item.transform[5] : 0;
      const text = item.str;
      if (lastY !== null && Math.abs(y - lastY) > 4) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = text;
      } else {
        currentLine = currentLine ? `${currentLine} ${text}` : text;
      }
      lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());

    let currentSection = `Page ${pageNum}`;
    let paragraphLines: string[] = [];

    const flushPageSection = () => {
      const text = paragraphLines.join(' ').replace(/\s+/g, ' ').trim();
      if (text) {
        const existing = sections.find(
          (s) => s.pageNumber === pageNum && s.sectionTitle === currentSection
        );
        if (existing) {
          existing.paragraphs.push(text);
        } else {
          sections.push({
            sectionTitle: currentSection,
            pageNumber: pageNum,
            paragraphs: [text],
          });
        }
      }
      paragraphLines = [];
    };

    for (const line of lines) {
      if (
        line.startsWith('FICTIONAL SAMPLE DOCUMENT') ||
        line.startsWith('Kaveri College of Engineering - Dept. of CSE') ||
        /^Page \d+ of \d+$/i.test(line)
      ) {
        continue;
      }
      if (pageNum === 1 && line.startsWith('KAVERI COLLEGE OF ENGINEERING -')) {
        docTitle = normalizeDocTitle(line.replace('KAVERI COLLEGE OF ENGINEERING - ', '').trim());
        continue;
      }
      if (/^\d+\.\d+\s+/.test(line) || (/^\d+\.\s+/.test(line) && line.length < 85)) {
        flushPageSection();
        currentSection = line;
        continue;
      }
      paragraphLines.push(line);
      if (/[.!?]$/.test(line)) {
        flushPageSection();
      }
    }
    flushPageSection();
  }

  return {
    fileName,
    fileType: 'pdf',
    docTitle,
    pageCount,
    sections,
  };
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z0-9`₹Rs.])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

async function splitOverlongUnit(
  unit: string,
  maxBodyTokens: number
): Promise<string[]> {
  if ((await countTokens(unit)) <= maxBodyTokens) {
    return [unit];
  }
  const sentences = splitSentences(unit);
  if (sentences.length > 1) {
    const out: string[] = [];
    for (const sentence of sentences) {
      if ((await countTokens(sentence)) <= maxBodyTokens) {
        out.push(sentence);
      } else {
        out.push(...(await splitByWords(sentence, maxBodyTokens)));
      }
    }
    return out;
  }
  return splitByWords(unit, maxBodyTokens);
}

async function splitByWords(text: string, maxTokens: number): Promise<string[]> {
  const words = text.split(/\s+/).filter(Boolean);
  const parts: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if ((await countTokens(candidate)) <= maxTokens) {
      current = candidate;
    } else {
      if (current) parts.push(current);
      current = word;
    }
  }
  if (current) parts.push(current);
  return parts;
}

async function buildOverlapTail(
  units: string[],
  overlapTarget: number,
  maxBodyTokens: number
): Promise<string[]> {
  const tail: string[] = [];
  let runningTokens = 0;
  for (let i = units.length - 1; i >= 0; i--) {
    const unit = units[i];
    const nextTokens = await countTokens(unit);
    if (runningTokens + nextTokens > Math.min(overlapTarget, Math.floor(maxBodyTokens * 0.4))) {
      break;
    }
    tail.unshift(unit);
    runningTokens += nextTokens;
  }
  return tail;
}

async function chunkDocument(
  doc: ExtractedDocument,
  docCode: string,
  ingestedAt: string
): Promise<{ summary: DocumentSummary; chunks: ChunkRecord[] }> {
  const chunks: ChunkRecord[] = [];
  let chunkSeq = 1;
  let totalTokens = 0;

  for (const section of doc.sections) {
    const prefix = `${doc.docTitle} — ${section.sectionTitle}\n`;
    const prefixTokens = await countTokens(prefix);
    const maxBodyTokens = Math.max(80, MAX_CHUNK_CONTENT_TOKENS - prefixTokens);
    const targetBodyTokens = Math.min(CHUNK_TARGET_TOKENS - prefixTokens, maxBodyTokens);

    const atomicUnits: string[] = [];
    for (const para of section.paragraphs) {
      const splitUnits = await splitOverlongUnit(para, maxBodyTokens);
      atomicUnits.push(...splitUnits);
    }

    let currentUnits: string[] = [];

    const flushChunk = async () => {
      if (currentUnits.length === 0) return;
      const body = currentUnits.join('\n\n');
      const fullInput = `${prefix}${body}`;
      const tokenCount = await countTokens(fullInput);

      if (tokenCount + 2 > MODEL_MAX_SEQ_LENGTH) {
        throw new Error(
          `Chunk token limit exceeded in ${doc.fileName} (${section.sectionTitle}): ${tokenCount + 2} > ${MODEL_MAX_SEQ_LENGTH}`
        );
      }

      const id = `${docCode}-${String(chunkSeq).padStart(2, '0')}`;
      const embedding = await embedText(fullInput);
      chunks.push({
        id,
        docCode,
        fileName: doc.fileName,
        docTitle: doc.docTitle,
        fileType: doc.fileType,
        sectionTitle: section.sectionTitle,
        pageNumber: section.pageNumber,
        tokenCount: tokenCount + 2,
        text: body,
        embedding,
      });

      chunkSeq += 1;
      totalTokens += tokenCount + 2;
    };

    for (const unit of atomicUnits) {
      const candidateBody = [...currentUnits, unit].join('\n\n');
      const candidateTokens = await countTokens(candidateBody);

      if (currentUnits.length > 0 && (candidateTokens > targetBodyTokens || candidateTokens > maxBodyTokens)) {
        await flushChunk();
        const overlap = await buildOverlapTail(currentUnits, CHUNK_OVERLAP_TOKENS, maxBodyTokens);
        const withOverlap = [...overlap, unit].join('\n\n');
        if ((await countTokens(withOverlap)) <= maxBodyTokens) {
          currentUnits = [...overlap, unit];
        } else {
          currentUnits = [unit];
        }
      } else {
        currentUnits.push(unit);
      }
    }
    await flushChunk();
  }

  return {
    summary: {
      docCode,
      fileName: doc.fileName,
      docTitle: doc.docTitle,
      fileType: doc.fileType,
      pageCount: doc.pageCount,
      chunkCount: chunks.length,
      totalTokens,
      ingestedAt,
    },
    chunks,
  };
}

async function listDocumentFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listDocumentFiles(fullPath)));
    } else if (/\.(md|txt|pdf)$/i.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

async function main(): Promise<void> {
  const docsDir = path.resolve(process.cwd(), 'documents');
  const outPath = path.resolve(process.cwd(), 'data/vector-index.json');

  await fs.mkdir(docsDir, { recursive: true });
  const filePaths = await listDocumentFiles(docsDir);

  if (filePaths.length === 0) {
    console.error(`No .md, .txt, or .pdf files found in ${docsDir}`);
    process.exit(1);
  }

  console.log(`Loading local embedding model ${EMBEDDING_MODEL} (max_seq_length=${MODEL_MAX_SEQ_LENGTH})...`);
  console.log(
    `Chunk sizing: target=${CHUNK_TARGET_TOKENS} tokens, overlap=${CHUNK_OVERLAP_TOKENS} tokens, strict ceiling=${MODEL_MAX_SEQ_LENGTH} tokens (reduced from 500/80 to prevent MiniLM truncation).`
  );

  const ingestedAt = new Date().toISOString();
  const usedCodes = new Set<string>();
  const documents: DocumentSummary[] = [];
  const allChunks: ChunkRecord[] = [];

  for (const filePath of filePaths) {
    const relName = path.relative(docsDir, filePath).replace(/\\/g, '/');
    const ext = path.extname(relName).toLowerCase();
    const docCode = deriveDocCode(relName, usedCodes);

    let extracted: ExtractedDocument;
    if (ext === '.md') {
      const content = await fs.readFile(filePath, 'utf8');
      extracted = parseMarkdown(content, relName);
    } else if (ext === '.txt') {
      const content = await fs.readFile(filePath, 'utf8');
      extracted = parseTextFile(content, relName);
    } else {
      extracted = await parsePdfFile(filePath, relName);
    }

    const { summary, chunks } = await chunkDocument(extracted, docCode, ingestedAt);
    documents.push(summary);
    allChunks.push(...chunks);
  }

  const maxObservedTokens = allChunks.reduce((m, c) => Math.max(m, c.tokenCount), 0);

  const index: VectorIndex = {
    version: 1,
    embeddingModel: EMBEDDING_MODEL,
    maxSeqLength: MODEL_MAX_SEQ_LENGTH,
    chunkTargetTokens: CHUNK_TARGET_TOKENS,
    chunkOverlapTokens: CHUNK_OVERLAP_TOKENS,
    ingestedAt,
    documents,
    chunks: allChunks,
  };

  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(index, null, 2), 'utf8');

  console.log('\nIngested Documents:');
  console.table(
    documents.map((d) => ({
      code: d.docCode,
      file: d.fileName,
      type: d.fileType.toUpperCase(),
      pages: d.pageCount,
      chunks: d.chunkCount,
      tokens: d.totalTokens,
    }))
  );
  console.log(
    `Saved ${allChunks.length} chunks across ${documents.length} documents to ${outPath} (max chunk tokens with special tokens: ${maxObservedTokens}/${MODEL_MAX_SEQ_LENGTH}).`
  );
}

main().catch((err) => {
  console.error('Ingestion failed:', err);
  process.exit(1);
});
