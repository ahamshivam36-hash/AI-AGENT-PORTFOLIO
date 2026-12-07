export const EXACT_REFUSAL =
  "I don't know. This isn't covered in the department documents.";

export type DocumentFileType = 'md' | 'txt' | 'pdf';

export type RefusalReason =
  | 'below_threshold'
  | 'model_refused'
  | 'no_valid_citations'
  | 'invalid_citation_id';

export interface ChunkRecord {
  id: string;
  docCode: string;
  fileName: string;
  docTitle: string;
  fileType: DocumentFileType;
  sectionTitle: string;
  pageNumber: number;
  tokenCount: number;
  text: string;
  embedding: number[];
}

export interface DocumentSummary {
  docCode: string;
  fileName: string;
  docTitle: string;
  fileType: DocumentFileType;
  pageCount: number;
  chunkCount: number;
  totalTokens: number;
  ingestedAt: string;
}

export interface VectorIndex {
  version: number;
  embeddingModel: string;
  maxSeqLength: number;
  chunkTargetTokens: number;
  chunkOverlapTokens: number;
  ingestedAt: string;
  documents: DocumentSummary[];
  chunks: ChunkRecord[];
}

export interface SourceCitation {
  chunkId: string;
  docCode: string;
  fileName: string;
  docTitle: string;
  fileType: DocumentFileType;
  sectionTitle: string;
  pageNumber: number;
  score: number;
  text: string;
}

export interface ScoreEntry {
  chunkId: string;
  docCode: string;
  fileName: string;
  docTitle: string;
  fileType: DocumentFileType;
  sectionTitle: string;
  pageNumber: number;
  score: number;
  aboveThreshold: boolean;
  cited: boolean;
  text: string;
}

export interface AskResponse {
  answer: string;
  refused: boolean;
  refusalReason?: RefusalReason;
  threshold: number;
  llmCalled: boolean;
  model?: string;
  sources: SourceCitation[];
  scores: ScoreEntry[];
}

export interface StarterQuestion {
  id: string;
  docCode: string;
  label: string;
  question: string;
  kind: 'answerable' | 'out_of_scope';
}

export interface DocumentsApiResponse {
  indexed: boolean;
  indexError?: string;
  ingestedAt: string | null;
  embeddingModel: string;
  threshold: number;
  topK: number;
  maxQuestionLength: number;
  totalChunks: number;
  llmConfigured: boolean;
  model: string;
  documents: DocumentSummary[];
  starterQuestions: StarterQuestion[];
}

export interface LandingExample {
  question: string;
  answer: string;
  refused: boolean;
  refusalReason?: RefusalReason;
  topScore: number;
  threshold: number;
  llmCalled: boolean;
  sources: SourceCitation[];
  scores: ScoreEntry[];
}

export interface LandingExamplesResponse {
  indexed: boolean;
  threshold: number;
  answered: LandingExample | null;
  refused: LandingExample | null;
}

export interface ApiErrorPayload {
  error: string;
  code:
    | 'NO_INDEX'
    | 'LLM_NOT_CONFIGURED'
    | 'INVALID_INPUT'
    | 'RATE_LIMITED'
    | 'UPSTREAM_RATE_LIMITED'
    | 'LLM_ERROR'
    | 'NOT_FOUND'
    | 'INTERNAL_ERROR';
  retryAfterSeconds?: number;
}
