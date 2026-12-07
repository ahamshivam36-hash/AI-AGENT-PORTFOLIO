export type SourceTier = "official" | "government" | "filing" | "research" | "general";

export type ClaimStatus = "verified" | "conflicting";

export type RejectionStage =
  | "injection_filter"
  | "code_quote_match"
  | "code_figure_match"
  | "semantic_check"
  | "final_scan";

export type BriefStatus = "complete" | "partial" | "insufficient_evidence";

export type PipelineStepId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export type PipelineStepStatus = "pending" | "active" | "completed" | "skipped" | "failed";

export interface PipelineStepDefinition {
  id: PipelineStepId;
  label: string;
  description: string;
}

export const PIPELINE_STEPS: readonly PipelineStepDefinition[] = [
  { id: 1, label: "Plan queries", description: "Turn the topic, region, and period into 3–5 targeted search queries." },
  { id: 2, label: "Search web", description: "Collect results, deduplicate URLs, and prefer official, filing, and research sources." },
  { id: 3, label: "Read & chunk pages", description: "Extract clean page text, enforce SSRF and size limits, and rank relevant passages." },
  { id: 4, label: "Gap check", description: "Run up to 2 extra search rounds if key market evidence is missing." },
  { id: 5, label: "Extract evidence", description: "Build structured claims with exact quotes, units, periods, and geography." },
  { id: 6, label: "Verify in code", description: "Check verbatim quote existence and exact numeric/unit match in fetched text." },
  { id: 7, label: "Check meaning", description: "Second zero-temperature LLM pass confirming unit, year, and geography entailment." },
  { id: 8, label: "Write brief", description: "Compose the one-page A4 brief strictly from verified exhibit IDs." },
  { id: 9, label: "Final citation scan", description: "Scan the draft brief and strip any number lacking a valid verified citation." },
] as const;

export interface ResearchRequestInput {
  topic: string;
  region: string;
  period: string;
}

export interface SearchSource {
  url: string;
  canonicalUrl: string;
  title: string;
  publisher: string;
  snippet: string;
  tier: SourceTier;
  score: number;
  query: string;
}

export interface ExtractedPage {
  url: string;
  canonicalUrl: string;
  title: string;
  publisher: string;
  tier: SourceTier;
  text: string;
  dateAccessed: string;
}

export interface TextChunk {
  sourceUrl: string;
  sourceIndex: number;
  chunkIndex: number;
  text: string;
  startOffset: number;
  endOffset: number;
  score?: number;
}

export interface CandidateClaim {
  id: string;
  claim: string;
  value: string;
  unit: string;
  period: string;
  geography: string;
  quote: string;
  url: string;
  title: string;
  publisher: string;
  dateAccessed: string;
  tier: SourceTier;
}

export interface VerifiedClaim extends CandidateClaim {
  exhibitCode: string;
  sourceNumber: number;
  matchStart: number;
  matchEnd: number;
  status: ClaimStatus;
  conflictWithIds: string[];
  semanticReason: string;
}

export interface RejectedClaim {
  id: string;
  claim: string;
  value: string;
  unit: string;
  period: string;
  geography: string;
  quote: string;
  url: string;
  title: string;
  publisher: string;
  dateAccessed: string;
  stage: RejectionStage;
  reason: string;
}

export interface BriefSourceEntry {
  sourceNumber: number;
  exhibitCode: string;
  url: string;
  title: string;
  publisher: string;
  tier: SourceTier;
  dateAccessed: string;
  claimIds: string[];
}

export interface ConflictValue {
  evidenceId: string;
  exhibitCode: string;
  value: string;
  unit: string;
  publisher: string;
}

export interface BriefBullet {
  id: string;
  text: string;
  evidenceIds: string[];
  conflictPair?: [ConflictValue, ConflictValue];
}

export interface BriefSections {
  summary: BriefBullet[];
  marketSizeAndGrowth: BriefBullet[];
  keyPlayers: BriefBullet[];
  trends: BriefBullet[];
  risks: BriefBullet[];
  gapsAndConflicts: BriefBullet[];
}

export interface RunMetrics {
  queriesExecuted: number;
  gapRoundsExecuted: number;
  pagesRead: number;
  blockedUrlsCount: number;
  tokensUsed: number;
  tavilyCreditsEstimated: number;
  durationMs: number;
  extractedClaims: number;
  verifiedClaimsCount: number;
  rejectedClaimsCount: number;
  uncitedNumbersStripped: number;
  citationCoverage: number;
  quoteMatchRate: number;
}

export interface ResearchBrief {
  id: string;
  isSample?: boolean;
  sampleNotice?: string;
  status: BriefStatus;
  statusReason?: string;
  title: string;
  topic: string;
  region: string;
  period: string;
  generatedAt: string;
  model: string;
  temperature: number;
  queries: string[];
  sourcesConsulted: Array<{
    url: string;
    title: string;
    publisher: string;
    tier: SourceTier;
  }>;
  sections: BriefSections;
  verifiedClaims: VerifiedClaim[];
  rejectedClaims: RejectedClaim[];
  sources: BriefSourceEntry[];
  metrics: RunMetrics;
}

export type SseEvent =
  | { type: "run_started"; runId: string; input: ResearchRequestInput; model: string; temperature: number }
  | { type: "step"; stepId: PipelineStepId; status: PipelineStepStatus; detail?: string }
  | { type: "query"; query: string; round: number; index: number }
  | { type: "source_read"; url: string; title: string; publisher: string; tier: SourceTier; chars: number }
  | { type: "gap_check"; round: number; needsMore: boolean; missingAreas: string[]; followUpQueries: string[] }
  | { type: "evidence_extracted"; count: number }
  | { type: "claim_verified"; claim: VerifiedClaim }
  | { type: "claim_rejected"; claim: RejectedClaim }
  | {
      type: "rate_limited";
      provider: "groq" | "tavily";
      retryInMs: number;
      attempt: number;
      reason?: "throttle" | "rate_limit";
    }
  | { type: "budget_update"; metrics: Partial<RunMetrics> }
  | { type: "brief_ready"; brief: ResearchBrief }
  | {
      type: "error";
      code: "RATE_LIMITED" | "MISSING_KEYS" | "INVALID_INPUT" | "PIPELINE_ERROR" | "CANCELLED";
      message: string;
      provider?: "groq" | "tavily";
      retryAfterSeconds?: number;
    };
