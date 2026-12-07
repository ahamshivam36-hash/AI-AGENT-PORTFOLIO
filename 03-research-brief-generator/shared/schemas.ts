import { z } from "zod";

export const researchRequestSchema = z.object({
  topic: z
    .string()
    .trim()
    .min(3, "Enter a market topic of at least 3 characters.")
    .max(180, "Keep the topic under 180 characters."),
  region: z
    .string()
    .trim()
    .max(80, "Keep the region under 80 characters.")
    .optional()
    .default(""),
  period: z
    .string()
    .trim()
    .max(40, "Keep the time period under 40 characters.")
    .optional()
    .default(""),
});

const sourceTierSchema = z.enum(["official", "government", "filing", "research", "general"]);
const claimStatusSchema = z.enum(["verified", "conflicting"]);
const rejectionStageSchema = z.enum([
  "injection_filter",
  "code_quote_match",
  "code_figure_match",
  "semantic_check",
  "final_scan",
]);

const verifiedClaimSchema = z.object({
  id: z.string(),
  claim: z.string(),
  value: z.string(),
  unit: z.string(),
  period: z.string(),
  geography: z.string(),
  quote: z.string(),
  url: z.string(),
  title: z.string(),
  publisher: z.string(),
  dateAccessed: z.string(),
  tier: sourceTierSchema,
  exhibitCode: z.string(),
  sourceNumber: z.number(),
  matchStart: z.number(),
  matchEnd: z.number(),
  status: claimStatusSchema,
  conflictWithIds: z.array(z.string()),
  semanticReason: z.string(),
});

const rejectedClaimSchema = z.object({
  id: z.string(),
  claim: z.string(),
  value: z.string(),
  unit: z.string(),
  period: z.string(),
  geography: z.string(),
  quote: z.string(),
  url: z.string(),
  title: z.string(),
  publisher: z.string(),
  dateAccessed: z.string(),
  stage: rejectionStageSchema,
  reason: z.string(),
});

const conflictValueSchema = z.object({
  evidenceId: z.string(),
  exhibitCode: z.string(),
  value: z.string(),
  unit: z.string(),
  publisher: z.string(),
});

const briefBulletSchema = z.object({
  id: z.string(),
  text: z.string(),
  evidenceIds: z.array(z.string()),
  conflictPair: z.tuple([conflictValueSchema, conflictValueSchema]).optional(),
});

const briefSourceEntrySchema = z.object({
  sourceNumber: z.number(),
  exhibitCode: z.string(),
  url: z.string(),
  title: z.string(),
  publisher: z.string(),
  tier: sourceTierSchema,
  dateAccessed: z.string(),
  claimIds: z.array(z.string()),
});

export const researchBriefSchema = z.object({
  id: z.string(),
  isSample: z.boolean().optional(),
  sampleNotice: z.string().optional(),
  status: z.enum(["complete", "partial", "insufficient_evidence"]),
  statusReason: z.string().optional(),
  title: z.string(),
  topic: z.string(),
  region: z.string(),
  period: z.string(),
  generatedAt: z.string(),
  model: z.string(),
  temperature: z.number(),
  queries: z.array(z.string()),
  sourcesConsulted: z.array(
    z.object({
      url: z.string(),
      title: z.string(),
      publisher: z.string(),
      tier: sourceTierSchema,
    })
  ),
  sections: z.object({
    summary: z.array(briefBulletSchema),
    marketSizeAndGrowth: z.array(briefBulletSchema),
    keyPlayers: z.array(briefBulletSchema),
    trends: z.array(briefBulletSchema),
    risks: z.array(briefBulletSchema),
    gapsAndConflicts: z.array(briefBulletSchema),
  }),
  verifiedClaims: z.array(verifiedClaimSchema),
  rejectedClaims: z.array(rejectedClaimSchema),
  sources: z.array(briefSourceEntrySchema),
  metrics: z.object({
    queriesExecuted: z.number(),
    gapRoundsExecuted: z.number(),
    pagesRead: z.number(),
    blockedUrlsCount: z.number(),
    tokensUsed: z.number(),
    tavilyCreditsEstimated: z.number(),
    durationMs: z.number(),
    extractedClaims: z.number(),
    verifiedClaimsCount: z.number(),
    rejectedClaimsCount: z.number(),
    uncitedNumbersStripped: z.number(),
    citationCoverage: z.number(),
    quoteMatchRate: z.number(),
  }),
});

export const storedBriefsSchema = z.array(researchBriefSchema);
