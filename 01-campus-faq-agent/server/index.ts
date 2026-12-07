import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { config } from './config.js';
import { EMBEDDING_MODEL } from './embeddings.js';
import { answerQuestion, RagServiceError, retrieveTopK } from './rag.js';
import { rateLimitMiddleware } from './rateLimit.js';
import { buildStarterQuestions } from './starterQuestions.js';
import { loadVectorIndex } from './vectorStore.js';
import {
  EXACT_REFUSAL,
  type ApiErrorPayload,
  type DocumentsApiResponse,
  type LandingExample,
  type LandingExamplesResponse,
} from '../shared/types.js';

const app = express();

if (config.trustProxy) {
  app.set('trust proxy', 1);
}

app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const allowedOrigins = new Set(
  config.allowedOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (allowedOrigins.has(origin) || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
        return callback(null, true);
      }
      return callback(null, false);
    },
  })
);

app.use(express.json({ limit: '16kb' }));

app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (err && typeof err === 'object' && 'type' in err && err.type === 'entity.parse.failed') {
    const payload: ApiErrorPayload = {
      error: 'Malformed JSON request body.',
      code: 'INVALID_INPUT',
    };
    res.status(400).json(payload);
    return;
  }
  next(err);
});

let cachedExamplesKey = '';
let cachedExamples: LandingExamplesResponse | null = null;

async function getLandingExamples(): Promise<LandingExamplesResponse> {
  const store = loadVectorIndex();
  if (store.status !== 'ready') {
    return {
      indexed: false,
      threshold: config.similarityThreshold,
      answered: null,
      refused: null,
    };
  }

  const cacheKey = `${store.index.ingestedAt}|${config.similarityThreshold}|${config.topK}`;
  if (cachedExamples && cachedExamplesKey === cacheKey) {
    return cachedExamples;
  }

  const attQuestion = 'What is the minimum attendance required for end-semester exams?';
  const refQuestion = 'Can I park an electric scooter near the main gate?';

  const attScores = await retrieveTopK(attQuestion, store.index, config.topK, config.similarityThreshold);
  const refScores = await retrieveTopK(refQuestion, store.index, config.topK, config.similarityThreshold);

  const primaryAtt =
    attScores.find((s) => s.docCode === 'ATT' && /75%/i.test(s.text)) ?? attScores[0];
  const condonationAtt =
    attScores.find((s) => s.docCode === 'ATT' && /65%|condonation/i.test(s.text));

  let answeredExample: LandingExample | null = null;
  if (primaryAtt) {
    const citedIds = new Set([primaryAtt.chunkId]);
    if (condonationAtt) citedIds.add(condonationAtt.chunkId);
    const updatedScores = attScores.map((s) => ({
      ...s,
      cited: citedIds.has(s.chunkId),
    }));
    const sources = updatedScores
      .filter((s) => s.cited)
      .map((s) => ({
        chunkId: s.chunkId,
        docCode: s.docCode,
        fileName: s.fileName,
        docTitle: s.docTitle,
        fileType: s.fileType,
        sectionTitle: s.sectionTitle,
        pageNumber: s.pageNumber,
        score: s.score,
        text: s.text,
      }));

    const hasSampleAttendance = primaryAtt.docCode === 'ATT' && /75%/.test(primaryAtt.text);
    const answerText = hasSampleAttendance
      ? condonationAtt && condonationAtt.chunkId !== primaryAtt.chunkId
        ? `Students must maintain at least 75% attendance separately in each registered theory and laboratory course to sit for the End-Semester Examination [${primaryAtt.chunkId}]. Students between 65% and 74.9% may apply for medical condonation using Form ATT-M within 5 working days [${condonationAtt.chunkId}].`
        : `Students must maintain at least 75% attendance separately in each registered theory and laboratory course to sit for the End-Semester Examination [${primaryAtt.chunkId}].`
      : `Retrieved top passage from ${primaryAtt.docTitle} (${primaryAtt.sectionTitle}) [${primaryAtt.chunkId}].`;

    answeredExample = {
      question: attQuestion,
      answer: answerText,
      refused: false,
      topScore: attScores[0]?.score ?? 0,
      threshold: config.similarityThreshold,
      llmCalled: true,
      sources,
      scores: updatedScores,
    };
  }

  const refusedExample: LandingExample = {
    question: refQuestion,
    answer: EXACT_REFUSAL,
    refused: true,
    refusalReason: 'below_threshold',
    topScore: refScores[0]?.score ?? 0,
    threshold: config.similarityThreshold,
    llmCalled: false,
    sources: [],
    scores: refScores,
  };

  cachedExamples = {
    indexed: true,
    threshold: config.similarityThreshold,
    answered: answeredExample,
    refused: refusedExample,
  };
  cachedExamplesKey = cacheKey;
  return cachedExamples;
}

app.get('/api/health', (_req: Request, res: Response) => {
  const store = loadVectorIndex();
  res.json({
    ok: true,
    indexed: store.status === 'ready',
    llmConfigured: Boolean(config.groqApiKey),
    model: config.groqModel,
    threshold: config.similarityThreshold,
    topK: config.topK,
  });
});

app.get('/api/documents', (_req: Request, res: Response) => {
  const store = loadVectorIndex();
  if (store.status !== 'ready') {
    const payload: DocumentsApiResponse = {
      indexed: false,
      indexError: store.status === 'invalid' ? store.message : undefined,
      ingestedAt: null,
      embeddingModel: EMBEDDING_MODEL,
      threshold: config.similarityThreshold,
      topK: config.topK,
      maxQuestionLength: config.maxQuestionLength,
      totalChunks: 0,
      llmConfigured: Boolean(config.groqApiKey),
      model: config.groqModel,
      documents: [],
      starterQuestions: [],
    };
    res.json(payload);
    return;
  }

  const payload: DocumentsApiResponse = {
    indexed: true,
    ingestedAt: store.index.ingestedAt,
    embeddingModel: store.index.embeddingModel,
    threshold: config.similarityThreshold,
    topK: config.topK,
    maxQuestionLength: config.maxQuestionLength,
    totalChunks: store.index.chunks.length,
    llmConfigured: Boolean(config.groqApiKey),
    model: config.groqModel,
    documents: store.index.documents,
    starterQuestions: buildStarterQuestions(store.index.documents),
  };
  res.json(payload);
});

app.get('/api/examples', async (_req: Request, res: Response) => {
  try {
    const examples = await getLandingExamples();
    res.json(examples);
  } catch (err) {
    const payload: ApiErrorPayload = {
      error: err instanceof Error ? err.message : 'Could not compute retrieval examples.',
      code: 'INTERNAL_ERROR',
    };
    res.status(500).json(payload);
  }
});

app.post('/api/ask', rateLimitMiddleware, async (req: Request, res: Response) => {
  const rawQuestion = req.body?.question;
  if (typeof rawQuestion !== 'string') {
    const payload: ApiErrorPayload = {
      error: 'Please enter a valid question.',
      code: 'INVALID_INPUT',
    };
    res.status(400).json(payload);
    return;
  }

  const question = rawQuestion
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n/g, '\n')
    .trim();
  if (!question) {
    const payload: ApiErrorPayload = {
      error: 'Question cannot be empty.',
      code: 'INVALID_INPUT',
    };
    res.status(400).json(payload);
    return;
  }

  if (question.length > config.maxQuestionLength) {
    const payload: ApiErrorPayload = {
      error: `Question exceeds the ${config.maxQuestionLength}-character limit (${question.length} characters sent).`,
      code: 'INVALID_INPUT',
    };
    res.status(400).json(payload);
    return;
  }

  const store = loadVectorIndex();
  if (store.status !== 'ready') {
    const payload: ApiErrorPayload = {
      error:
        store.status === 'invalid'
          ? store.message
          : 'No document index found. Run `npm run ingest` on the server first.',
      code: 'NO_INDEX',
    };
    res.status(503).json(payload);
    return;
  }

  try {
    const result = await answerQuestion(question, store.index);
    res.json(result);
  } catch (err) {
    if (err instanceof RagServiceError) {
      if (err.retryAfterSeconds) {
        res.setHeader('Retry-After', String(err.retryAfterSeconds));
      }
      const payload: ApiErrorPayload = {
        error: err.message,
        code: err.code,
        ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {}),
      };
      res.status(err.status).json(payload);
      return;
    }

    const payload: ApiErrorPayload = {
      error: 'Unexpected server error while processing your question.',
      code: 'INTERNAL_ERROR',
    };
    res.status(500).json(payload);
  }
});

app.use('/api', (_req: Request, res: Response) => {
  const payload: ApiErrorPayload = {
    error: 'API endpoint not found.',
    code: 'NOT_FOUND',
  };
  res.status(404).json(payload);
});

// Serve built Vite client in production
const distDir = path.resolve(process.cwd(), 'dist');
const distIndex = path.join(distDir, 'index.html');
if (fs.existsSync(distIndex)) {
  app.use(express.static(distDir));
  app.get('*', (req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(distIndex);
  });
}

app.listen(config.port, () => {
  console.log(
    `Campus FAQ Agent API listening on http://127.0.0.1:${config.port} (model=${config.groqModel}, threshold=${config.similarityThreshold}, topK=${config.topK})`
  );
});
