import crypto from "node:crypto";
import type { RunBudgetConfig } from "../config.js";
import { indexToExhibitCode } from "../../shared/exhibit.js";
import type {
  BriefBullet,
  BriefSections,
  BriefSourceEntry,
  CandidateClaim,
  ExtractedPage,
  PipelineStepId,
  PipelineStepStatus,
  RejectedClaim,
  ResearchBrief,
  ResearchRequestInput,
  SearchSource,
  SourceTier,
  SseEvent,
  TextChunk,
  VerifiedClaim,
} from "../../shared/types.js";
import { BudgetExceededError, type BudgetState } from "../clients/groq.js";
import { wrapUntrustedPassage } from "../security/untrusted.js";
import { estimateGroqRequestTokens } from "../utils/rateLimiter.js";
import { chunkText, retrieveTopChunks, trimAtSentenceBoundary } from "./chunker.js";
import {
  UNTRUSTED_SYSTEM_PREAMBLE,
  extractEvidenceJsonSchema,
  extractEvidenceZodSchema,
  gapCheckJsonSchema,
  gapCheckZodSchema,
  planQueriesJsonSchema,
  planQueriesZodSchema,
  semanticCheckJsonSchema,
  semanticCheckZodSchema,
  writeBriefJsonSchema,
  writeBriefZodSchema,
} from "./prompts.js";
import type { LlmProvider, SearchProvider } from "./providers.js";
import { canonicalizeUrl, classifySourceTier, deduplicateAndRankSources, extractPublisher } from "./ranking.js";
import {
  detectConflictingClaims,
  scanAndStripUncitedNumbers,
  verifyCandidateClaim,
} from "./verifier.js";

export interface PipelineDeps {
  config: RunBudgetConfig;
  search: SearchProvider;
  llm: LlmProvider;
  budget?: BudgetState;
  signal?: AbortSignal;
  onEvent?: (event: SseEvent) => void;
  now?: () => Date;
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

const TIER_RELEVANCE_BONUS: Record<SourceTier, number> = {
  official: 1.2,
  government: 1.2,
  filing: 1.0,
  research: 0.5,
  general: 0,
};

const PLAN_MAX_COMPLETION_TOKENS = 600;
const GAP_MAX_COMPLETION_TOKENS = 650;
const EXTRACT_MAX_COMPLETION_TOKENS = 2_400;
const SEMANTIC_MAX_COMPLETION_TOKENS = 1_400;
const WRITE_BRIEF_MAX_COMPLETION_TOKENS = 1_600;

function selectRelevantPassages(
  pages: ExtractedPage[],
  queryTerms: string,
  maxTotalPassages: number,
  maxPerPage: number
): TextChunk[] {
  const perPageBest: Array<Array<TextChunk & { combinedScore: number }>> = pages.map((page, idx) => {
    const pageChunks = chunkText(page.text, page.url, idx, 800, 160);
    const ranked = retrieveTopChunks(pageChunks, queryTerms, maxPerPage);
    const tierBonus = TIER_RELEVANCE_BONUS[page.tier];
    return ranked.map((chunk) => ({
      ...chunk,
      combinedScore: (chunk.score ?? 0) + tierBonus,
    }));
  });

  const selected: TextChunk[] = [];
  const usedKeys = new Set<string>();

  // Pass 1: top passage per page for broad source diversity
  const firstPerPage = perPageBest
    .map((list) => list[0])
    .filter((c): c is TextChunk & { combinedScore: number } => Boolean(c))
    .sort((a, b) => b.combinedScore - a.combinedScore || a.sourceIndex - b.sourceIndex);

  for (const chunk of firstPerPage) {
    if (selected.length >= maxTotalPassages) break;
    const key = `${chunk.sourceIndex}:${chunk.chunkIndex}`;
    usedKeys.add(key);
    selected.push(chunk);
  }

  // Pass 2: remaining high-relevance passages across all pages
  const remaining = perPageBest
    .flat()
    .filter((c) => !usedKeys.has(`${c.sourceIndex}:${c.chunkIndex}`) && (c.score ?? 0) > 0)
    .sort((a, b) => b.combinedScore - a.combinedScore || a.sourceIndex - b.sourceIndex);

  for (const chunk of remaining) {
    if (selected.length >= maxTotalPassages) break;
    selected.push(chunk);
  }

  return selected;
}

function fitWrappedPassage(
  page: ExtractedPage,
  sourceId: string,
  rawText: string,
  options: {
    scopeDesc: string;
    systemPrompt: string;
    jsonSchema: Record<string, unknown>;
    maxCompletionTokens: number;
    maxRequestTokens: number;
  }
): string {
  let body = rawText;
  for (let attempt = 0; attempt < 5; attempt++) {
    const wrapped = wrapUntrustedPassage(
      {
        sourceId,
        url: page.url,
        title: page.title,
        publisher: page.publisher,
      },
      body
    );
    const est = estimateGroqRequestTokens({
      systemPrompt: options.systemPrompt,
      userPrompt: `${options.scopeDesc}\n\n${wrapped}`,
      jsonSchema: options.jsonSchema,
      maxCompletionTokens: options.maxCompletionTokens,
    });
    if (est.totalReservedTokens <= options.maxRequestTokens || body.length <= 200) {
      return wrapped;
    }
    const nextMaxChars = Math.max(200, Math.floor(body.length * 0.65));
    body = trimAtSentenceBoundary(body, nextMaxChars);
  }
  return wrapUntrustedPassage(
    {
      sourceId,
      url: page.url,
      title: page.title,
      publisher: page.publisher,
    },
    body
  );
}

function packIntoTokenBatches<T>(
  items: T[],
  options: {
    maxItemsPerBatch: number;
    maxRequestTokens: number;
    maxCompletionTokens: number;
    systemPrompt: string;
    jsonSchema: Record<string, unknown>;
    buildUserPrompt: (batch: T[]) => string;
  }
): T[][] {
  const batches: T[][] = [];
  let current: T[] = [];

  for (const item of items) {
    const candidate = [...current, item];
    const est = estimateGroqRequestTokens({
      systemPrompt: options.systemPrompt,
      userPrompt: options.buildUserPrompt(candidate),
      jsonSchema: options.jsonSchema,
      maxCompletionTokens: options.maxCompletionTokens,
    });

    if (
      current.length > 0 &&
      (candidate.length > options.maxItemsPerBatch || est.totalReservedTokens > options.maxRequestTokens)
    ) {
      batches.push(current);
      current = [item];
    } else {
      current = candidate;
    }
  }

  if (current.length > 0) {
    batches.push(current);
  }

  return batches;
}

function createPartialSectionsFromVerified(
  verifiedClaims: VerifiedClaim[],
  rejectedCount: number
): BriefSections {
  const summary: BriefBullet[] = verifiedClaims.slice(0, 4).map((claim, idx) => ({
    id: `partial-sum-${idx + 1}`,
    text: `${claim.claim} [Exhibit ${claim.exhibitCode}]`,
    evidenceIds: [claim.id],
  }));

  const gapsAndConflicts: BriefBullet[] = [
    {
      id: "partial-gap-1",
      text:
        rejectedCount > 0
          ? "Run ended early before full composition; showing verified claims collected prior to stop. Unverified candidates are listed in Rejected claims."
          : "Run ended early before full composition; showing verified claims collected prior to stop.",
      evidenceIds: [],
    },
  ];

  return {
    summary,
    marketSizeAndGrowth: [],
    keyPlayers: [],
    trends: [],
    risks: [],
    gapsAndConflicts,
  };
}

function formatBulletCitations(
  rawText: string,
  validIds: string[],
  verifiedById: Map<string, VerifiedClaim>
): BriefBullet {
  const uniqueIds = Array.from(new Set(validIds.filter((id) => verifiedById.has(id))));
  let text = rawText.trim();

  // Replace inline [EV-1] tags with [Exhibit A] if present
  text = text.replace(/\[(?:EV-\d+|ev-\d+)\]/g, (match) => {
    const id = match.slice(1, -1).toUpperCase();
    const claim = verifiedById.get(id);
    return claim ? `[Exhibit ${claim.exhibitCode}]` : "";
  });

  // Append missing exhibit tags cleanly at the end of the bullet when not already inline
  const missingInline = uniqueIds
    .map((id) => verifiedById.get(id))
    .filter((c): c is VerifiedClaim => Boolean(c))
    .map((c) => `[Exhibit ${c.exhibitCode}]`)
    .filter((tag, idx, arr) => arr.indexOf(tag) === idx && !text.includes(tag));

  if (missingInline.length > 0) {
    text = `${text} ${missingInline.join(" ")}`.trim();
  }

  let conflictPair: BriefBullet["conflictPair"];
  const citedClaims = uniqueIds
    .map((id) => verifiedById.get(id))
    .filter((c): c is VerifiedClaim => Boolean(c));

  for (const claim of citedClaims) {
    if (claim.status === "conflicting" && claim.conflictWithIds.length > 0) {
      const peer = citedClaims.find((other) => claim.conflictWithIds.includes(other.id));
      if (peer) {
        conflictPair = [
          {
            evidenceId: claim.id,
            exhibitCode: claim.exhibitCode,
            value: claim.value,
            unit: claim.unit,
            publisher: claim.publisher,
          },
          {
            evidenceId: peer.id,
            exhibitCode: peer.exhibitCode,
            value: peer.value,
            unit: peer.unit,
            publisher: peer.publisher,
          },
        ];
        break;
      }
    }
  }

  return {
    id: crypto.randomUUID(),
    text,
    evidenceIds: uniqueIds,
    ...(conflictPair ? { conflictPair } : {}),
  };
}

export async function runResearchPipeline(
  input: ResearchRequestInput,
  deps: PipelineDeps
): Promise<ResearchBrief> {
  const startTime = Date.now();
  const nowFn = deps.now ?? (() => new Date());
  const dateAccessed = nowFn().toISOString().slice(0, 10);
  const runId = crypto.randomUUID();
  const emit = deps.onEvent ?? (() => {});

  const budget: BudgetState = deps.budget ?? {
    tokensUsed: 0,
    queriesExecuted: 0,
    pagesRead: 0,
    blockedUrlsCount: 0,
    tavilyCreditsEstimated: 0,
  };

  const controller = new AbortController();
  let timedOut = false;
  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, deps.config.timeoutMs);

  const forwardAbort = () => controller.abort();
  if (deps.signal) {
    if (deps.signal.aborted) controller.abort();
    else deps.signal.addEventListener("abort", forwardAbort, { once: true });
  }

  const emitStep = (stepId: PipelineStepId, status: PipelineStepStatus, detail?: string) => {
    emit({ type: "step", stepId, status, detail });
  };

  const emitBudget = () => {
    emit({
      type: "budget_update",
      metrics: {
        queriesExecuted: budget.queriesExecuted,
        pagesRead: budget.pagesRead,
        blockedUrlsCount: budget.blockedUrlsCount,
        tokensUsed: budget.tokensUsed,
        tavilyCreditsEstimated: budget.tavilyCreditsEstimated,
      },
    });
  };

  const queriesExecutedList: string[] = [];
  const allSources: SearchSource[] = [];
  const extractedPagesByCanonical = new Map<string, ExtractedPage>();
  const rejectedClaims: RejectedClaim[] = [];
  let verifiedClaims: VerifiedClaim[] = [];
  let sourceEntries: BriefSourceEntry[] = [];
  let gapRoundsExecuted = 0;
  let extractedClaimsCount = 0;

  const scopeDesc = [
    `Topic: ${input.topic}`,
    `Region: ${input.region || "Global"}`,
    `Time period: ${input.period || "Latest available (2024–2026)"}`,
  ].join("\n");

  const runSearchAndReadRound = async (queries: string[], round: number) => {
    const roundSources: SearchSource[] = [];
    for (let i = 0; i < queries.length; i++) {
      if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
      if (budget.queriesExecuted >= deps.config.maxSearches) break;
      const q = queries[i].trim();
      if (!q) continue;
      queriesExecutedList.push(q);
      emit({ type: "query", query: q, round, index: i });
      const hits = await deps.search.search(q, controller.signal);
      roundSources.push(...hits);
      emitBudget();
    }

    allSources.push(...roundSources);
    const ranked = deduplicateAndRankSources(allSources, 2);
    const urlsToFetch = ranked
      .filter((s) => !extractedPagesByCanonical.has(s.canonicalUrl))
      .slice(0, Math.max(0, deps.config.maxPages - extractedPagesByCanonical.size));

    if (urlsToFetch.length === 0) return;

    const sourceMetaByUrl = new Map<string, SearchSource>();
    for (const src of urlsToFetch) {
      sourceMetaByUrl.set(src.url, src);
      sourceMetaByUrl.set(src.canonicalUrl, src);
    }

    const extracted = await deps.search.extract(
      urlsToFetch.map((s) => s.url),
      controller.signal
    );

    for (const item of extracted) {
      const canonical = canonicalizeUrl(item.url);
      if (extractedPagesByCanonical.has(canonical)) continue;
      const meta = sourceMetaByUrl.get(item.url) ?? sourceMetaByUrl.get(canonical);
      const tierInfo = classifySourceTier(item.url);
      const page: ExtractedPage = {
        url: item.url,
        canonicalUrl: canonical,
        title: meta?.title ?? item.url,
        publisher: meta?.publisher ?? extractPublisher(item.url),
        tier: meta?.tier ?? tierInfo.tier,
        text: item.text,
        dateAccessed,
      };
      extractedPagesByCanonical.set(canonical, page);
      emit({
        type: "source_read",
        url: page.url,
        title: page.title,
        publisher: page.publisher,
        tier: page.tier,
        chars: page.text.length,
      });
    }
    emitBudget();
  };

  try {
    emit({
      type: "run_started",
      runId,
      input,
      model: deps.config.groqModel,
      temperature: deps.config.temperature,
    });

    // STEP 1: Plan 3-5 search queries
    emitStep(1, "active");
    const plan = await deps.llm.completeJson({
      schemaName: "plan_queries",
      jsonSchema: planQueriesJsonSchema,
      zodSchema: planQueriesZodSchema,
      reasoningEffort: "low",
      maxCompletionTokens: PLAN_MAX_COMPLETION_TOKENS,
      systemPrompt: `${UNTRUSTED_SYSTEM_PREAMBLE}\nTurn the user's market topic into 3 to 5 focused web search queries targeting primary reports, government/official datasets, company filings, and reputable market research.`,
      userPrompt: scopeDesc,
      signal: controller.signal,
    });
    emitStep(1, "completed", `${plan.queries.length} queries planned`);
    emitBudget();

    // STEP 2 & 3: Search, deduplicate, rank, read & chunk pages
    emitStep(2, "active");
    emitStep(3, "active");
    await runSearchAndReadRound(plan.queries.slice(0, deps.config.maxSearches), 0);
    emitStep(2, "completed", `${queriesExecutedList.length} queries searched`);
    emitStep(3, "completed", `${extractedPagesByCanonical.size} pages extracted`);

    const perRequestTokenBudget = Math.min(deps.config.groqMaxRequestTokens ?? 6_000, 5_800);
    const retrievalQuery = `${input.topic} ${input.region} ${input.period} market size growth revenue share capacity`;

    // STEP 4: Gap check (max 2 extra rounds)
    emitStep(4, "active");
    for (let round = 1; round <= deps.config.maxGapRounds; round++) {
      if (
        budget.queriesExecuted >= deps.config.maxSearches ||
        extractedPagesByCanonical.size >= deps.config.maxPages
      ) {
        break;
      }

      const pages = Array.from(extractedPagesByCanonical.values());
      const gapChunks = selectRelevantPassages(pages, retrievalQuery, 6, 1);
      if (gapChunks.length === 0) break;

      const gapSystemPrompt = `${UNTRUSTED_SYSTEM_PREAMBLE}\nAssess whether retrieved passages cover market size/growth, key players, trends, and risks for the scope. If critical facts are missing and worth searching once more, return needsMore=true and up to ${deps.config.maxGapQueriesPerRound} distinct follow-up queries.`;

      const gapWrapped: string[] = [];
      for (const chunk of gapChunks) {
        const page = pages[chunk.sourceIndex];
        const snippet = fitWrappedPassage(
          page,
          `SRC-${chunk.sourceIndex}`,
          trimAtSentenceBoundary(chunk.text, 650),
          {
            scopeDesc,
            systemPrompt: gapSystemPrompt,
            jsonSchema: gapCheckJsonSchema,
            maxCompletionTokens: GAP_MAX_COMPLETION_TOKENS,
            maxRequestTokens: perRequestTokenBudget,
          }
        );
        const candidateText = `${scopeDesc}\n\nRetrieved excerpts:\n${[...gapWrapped, snippet].join("\n\n")}`;
        const est = estimateGroqRequestTokens({
          systemPrompt: gapSystemPrompt,
          userPrompt: candidateText,
          jsonSchema: gapCheckJsonSchema,
          maxCompletionTokens: GAP_MAX_COMPLETION_TOKENS,
        });
        if (gapWrapped.length > 0 && est.totalReservedTokens > perRequestTokenBudget) {
          break;
        }
        gapWrapped.push(snippet);
      }

      const gapResult = await deps.llm.completeJson({
        schemaName: "gap_check",
        jsonSchema: gapCheckJsonSchema,
        zodSchema: gapCheckZodSchema,
        reasoningEffort: "low",
        maxCompletionTokens: GAP_MAX_COMPLETION_TOKENS,
        systemPrompt: gapSystemPrompt,
        userPrompt: `${scopeDesc}\n\nRetrieved excerpts:\n${gapWrapped.join("\n\n")}`,
        signal: controller.signal,
      });

      emit({
        type: "gap_check",
        round,
        needsMore: gapResult.needsMore,
        missingAreas: gapResult.missingAreas,
        followUpQueries: gapResult.followUpQueries,
      });

      if (!gapResult.needsMore || gapResult.followUpQueries.length === 0) {
        break;
      }

      gapRoundsExecuted += 1;
      await runSearchAndReadRound(
        gapResult.followUpQueries.slice(0, deps.config.maxGapQueriesPerRound),
        round
      );
    }
    emitStep(4, "completed", `${gapRoundsExecuted} gap round(s) executed`);

    const pages = Array.from(extractedPagesByCanonical.values());
    const chunks = selectRelevantPassages(pages, retrievalQuery, 12, 2);

    if (pages.length === 0 || chunks.length === 0) {
      emitStep(5, "skipped", "No accessible web pages retrieved");
      emitStep(6, "skipped");
      emitStep(7, "skipped");
      emitStep(8, "skipped");
      emitStep(9, "skipped");

      const insufficientBrief: ResearchBrief = {
        id: runId,
        status: "insufficient_evidence",
        statusReason:
          "No public web pages yielded usable text for this topic within safety and budget limits.",
        title: `${input.topic}${input.period ? ` (${input.period})` : ""}`,
        topic: input.topic,
        region: input.region,
        period: input.period,
        generatedAt: nowFn().toISOString(),
        model: deps.config.groqModel,
        temperature: deps.config.temperature,
        queries: queriesExecutedList,
        sourcesConsulted: allSources.slice(0, 12).map((s) => ({
          url: s.url,
          title: s.title,
          publisher: s.publisher,
          tier: s.tier,
        })),
        sections: {
          summary: [],
          marketSizeAndGrowth: [],
          keyPlayers: [],
          trends: [],
          risks: [],
          gapsAndConflicts: [
            {
              id: "gap-empty",
              text: "No readable public passages were extracted; refusing to fabricate or estimate market figures.",
              evidenceIds: [],
            },
          ],
        },
        verifiedClaims: [],
        rejectedClaims,
        sources: [],
        metrics: {
          queriesExecuted: budget.queriesExecuted,
          gapRoundsExecuted,
          pagesRead: budget.pagesRead,
          blockedUrlsCount: budget.blockedUrlsCount,
          tokensUsed: budget.tokensUsed,
          tavilyCreditsEstimated: budget.tavilyCreditsEstimated,
          durationMs: Date.now() - startTime,
          extractedClaims: 0,
          verifiedClaimsCount: 0,
          rejectedClaimsCount: 0,
          uncitedNumbersStripped: 0,
          citationCoverage: 100,
          quoteMatchRate: 100,
        },
      };
      emit({ type: "brief_ready", brief: insufficientBrief });
      return insufficientBrief;
    }

    // STEP 5: Extract candidate evidence table in small token-bounded batches
    emitStep(5, "active");
    const extractSystemPrompt = `${UNTRUSTED_SYSTEM_PREAMBLE}\nExtract factual market claims (focusing on numeric figures, market size, growth rates, player shares, capacities, dates, and risks). Limit output to at most the top 6 most relevant claims per batch, prioritizing concrete numeric evidence. For each claim provide: claim, exact numeric/string value, unit, period, geography, a concise exact verbatim supporting quote copied character-for-character from a single <untrusted_source_text> block, and the integer sourceIndex matching source_id. If a passage has no verifiable facts for the requested topic, omit it.`;

    const wrappedPassages = chunks.map((chunk) => {
      const page = pages[chunk.sourceIndex];
      return fitWrappedPassage(
        page,
        String(chunk.sourceIndex),
        trimAtSentenceBoundary(chunk.text, 720),
        {
          scopeDesc,
          systemPrompt: extractSystemPrompt,
          jsonSchema: extractEvidenceJsonSchema,
          maxCompletionTokens: EXTRACT_MAX_COMPLETION_TOKENS,
          maxRequestTokens: perRequestTokenBudget,
        }
      );
    });

    const extractBatches = packIntoTokenBatches(wrappedPassages, {
      maxItemsPerBatch: 3,
      maxRequestTokens: perRequestTokenBudget,
      maxCompletionTokens: EXTRACT_MAX_COMPLETION_TOKENS,
      systemPrompt: extractSystemPrompt,
      jsonSchema: extractEvidenceJsonSchema,
      buildUserPrompt: (batch) => `${scopeDesc}\n\nSource passages:\n${batch.join("\n\n")}`,
    });

    const candidates: CandidateClaim[] = [];
    const seenCandidateKeys = new Set<string>();

    for (let batchIdx = 0; batchIdx < extractBatches.length; batchIdx++) {
      if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
      emitStep(
        5,
        "active",
        extractBatches.length > 1 ? `batch ${batchIdx + 1}/${extractBatches.length}` : undefined
      );

      const extracted = await deps.llm.completeJson({
        schemaName: "extract_evidence",
        jsonSchema: extractEvidenceJsonSchema,
        zodSchema: extractEvidenceZodSchema,
        reasoningEffort: "low",
        maxCompletionTokens: EXTRACT_MAX_COMPLETION_TOKENS,
        systemPrompt: extractSystemPrompt,
        userPrompt: `${scopeDesc}\n\nSource passages:\n${extractBatches[batchIdx].join("\n\n")}`,
        signal: controller.signal,
      });

      for (const item of extracted.claims) {
        const page = pages[item.sourceIndex];
        if (!page) continue;
        const cleanedQuote = item.quote.trim();
        const cleanedValue = item.value.trim();
        const dedupeKey = `${page.url}|${cleanedValue}|${cleanedQuote}`;
        if (seenCandidateKeys.has(dedupeKey)) continue;
        seenCandidateKeys.add(dedupeKey);

        candidates.push({
          id: `CAND-${candidates.length + 1}`,
          claim: item.claim.trim(),
          value: cleanedValue,
          unit: item.unit.trim(),
          period: item.period.trim(),
          geography: item.geography.trim(),
          quote: cleanedQuote,
          url: page.url,
          title: page.title,
          publisher: page.publisher,
          dateAccessed: page.dateAccessed,
          tier: page.tier,
        });
      }
      emitBudget();
    }
    extractedClaimsCount = candidates.length;
    emit({ type: "evidence_extracted", count: candidates.length });
    emitStep(5, "completed", `${candidates.length} candidate claims extracted`);
    emitBudget();

    // STEP 6: Deterministic code verification (injection + verbatim quote + figure match)
    emitStep(6, "active");
    const codePassed: Array<{ candidate: CandidateClaim; page: ExtractedPage; matchStart: number; matchEnd: number }> = [];

    for (const candidate of candidates) {
      const page = pages.find((p) => p.url === candidate.url);
      if (!page) continue;
      const check = verifyCandidateClaim(candidate, page.text);
      if (!check.ok) {
        const rejected: RejectedClaim = {
          id: `RJ-${rejectedClaims.length + 1}`,
          claim: candidate.claim,
          value: candidate.value,
          unit: candidate.unit,
          period: candidate.period,
          geography: candidate.geography,
          quote: candidate.quote,
          url: candidate.url,
          title: candidate.title,
          publisher: candidate.publisher,
          dateAccessed: candidate.dateAccessed,
          stage: check.stage,
          reason: check.reason,
        };
        rejectedClaims.push(rejected);
        emit({ type: "claim_rejected", claim: rejected });
      } else {
        codePassed.push({
          candidate,
          page,
          matchStart: check.matchStart,
          matchEnd: check.matchEnd,
        });
      }
    }
    emitStep(6, "completed", `${codePassed.length} passed code check, ${rejectedClaims.length} dropped`);

    // STEP 7: Second LLM semantic entailment check (unit, year, geography)
    emitStep(7, "active");
    const semanticallyApproved: Array<{
      candidate: CandidateClaim;
      matchStart: number;
      matchEnd: number;
      semanticReason: string;
    }> = [];

    if (codePassed.length > 0) {
      const semanticSystemPrompt = `${UNTRUSTED_SYSTEM_PREAMBLE}\nFor every claim, decide whether its verbatim quote strictly supports the claim text, including matching unit, time period/year, and geography. Reject claims where the quote describes a different year, different country/region, different metric unit, or speculative projection not in the quote.`;
      const checkPayload = codePassed.map((item) => ({
        claimId: item.candidate.id,
        claim: item.candidate.claim,
        value: item.candidate.value,
        unit: item.candidate.unit,
        period: item.candidate.period,
        geography: item.candidate.geography,
        quote: item.candidate.quote,
      }));

      const semanticBatches = packIntoTokenBatches(checkPayload, {
        maxItemsPerBatch: 5,
        maxRequestTokens: perRequestTokenBudget,
        maxCompletionTokens: SEMANTIC_MAX_COMPLETION_TOKENS,
        systemPrompt: semanticSystemPrompt,
        jsonSchema: semanticCheckJsonSchema,
        buildUserPrompt: (batch) => `${scopeDesc}\n\nVerify each candidate:\n${JSON.stringify(batch)}`,
      });

      const byClaimId = new Map<
        string,
        {
          claimId: string;
          supported: boolean;
          unitMatch: boolean;
          periodMatch: boolean;
          geographyMatch: boolean;
          reason: string;
        }
      >();

      for (let batchIdx = 0; batchIdx < semanticBatches.length; batchIdx++) {
        if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
        emitStep(
          7,
          "active",
          semanticBatches.length > 1 ? `batch ${batchIdx + 1}/${semanticBatches.length}` : undefined
        );

        const semanticResult = await deps.llm.completeJson({
          schemaName: "semantic_check",
          jsonSchema: semanticCheckJsonSchema,
          zodSchema: semanticCheckZodSchema,
          reasoningEffort: "low",
          maxCompletionTokens: SEMANTIC_MAX_COMPLETION_TOKENS,
          systemPrompt: semanticSystemPrompt,
          userPrompt: `${scopeDesc}\n\nVerify each candidate:\n${JSON.stringify(semanticBatches[batchIdx])}`,
          signal: controller.signal,
        });

        for (const assessment of semanticResult.assessments) {
          byClaimId.set(assessment.claimId, assessment);
        }
        emitBudget();
      }

      for (const item of codePassed) {
        const assessment = byClaimId.get(item.candidate.id);
        const passed =
          Boolean(assessment) &&
          assessment!.supported &&
          assessment!.unitMatch &&
          assessment!.periodMatch &&
          assessment!.geographyMatch;

        if (!passed) {
          const rejected: RejectedClaim = {
            id: `RJ-${rejectedClaims.length + 1}`,
            claim: item.candidate.claim,
            value: item.candidate.value,
            unit: item.candidate.unit,
            period: item.candidate.period,
            geography: item.candidate.geography,
            quote: item.candidate.quote,
            url: item.candidate.url,
            title: item.candidate.title,
            publisher: item.candidate.publisher,
            dateAccessed: item.candidate.dateAccessed,
            stage: "semantic_check",
            reason:
              assessment?.reason ||
              "Failed semantic entailment check on unit, period, or geography.",
          };
          rejectedClaims.push(rejected);
          emit({ type: "claim_rejected", claim: rejected });
        } else {
          semanticallyApproved.push({
            candidate: item.candidate,
            matchStart: item.matchStart,
            matchEnd: item.matchEnd,
            semanticReason: assessment!.reason,
          });
        }
      }
    }

    // Assign stable Exhibit codes (Exhibit A, B, C...) per unique verified URL
    const exhibitByUrl = new Map<string, { exhibitCode: string; sourceNumber: number }>();
    for (const item of semanticallyApproved) {
      if (!exhibitByUrl.has(item.candidate.url)) {
        const idx = exhibitByUrl.size;
        exhibitByUrl.set(item.candidate.url, {
          exhibitCode: indexToExhibitCode(idx),
          sourceNumber: idx + 1,
        });
      }
    }

    const preliminaryVerified: VerifiedClaim[] = semanticallyApproved.map((item, idx) => {
      const exhibitInfo = exhibitByUrl.get(item.candidate.url)!;
      return {
        ...item.candidate,
        id: `EV-${idx + 1}`,
        exhibitCode: exhibitInfo.exhibitCode,
        sourceNumber: exhibitInfo.sourceNumber,
        matchStart: item.matchStart,
        matchEnd: item.matchEnd,
        status: "verified",
        conflictWithIds: [],
        semanticReason: item.semanticReason,
      };
    });

    verifiedClaims = detectConflictingClaims(preliminaryVerified);

    for (const vClaim of verifiedClaims) {
      emit({ type: "claim_verified", claim: vClaim });
    }

    // Build numbered source entries aligned with Exhibit codes
    const sourceEntryMap = new Map<string, BriefSourceEntry>();
    for (const vClaim of verifiedClaims) {
      let entry = sourceEntryMap.get(vClaim.url);
      if (!entry) {
        entry = {
          sourceNumber: vClaim.sourceNumber,
          exhibitCode: vClaim.exhibitCode,
          url: vClaim.url,
          title: vClaim.title,
          publisher: vClaim.publisher,
          tier: vClaim.tier,
          dateAccessed: vClaim.dateAccessed,
          claimIds: [],
        };
        sourceEntryMap.set(vClaim.url, entry);
      }
      entry.claimIds.push(vClaim.id);
    }
    sourceEntries = Array.from(sourceEntryMap.values()).sort(
      (a, b) => a.sourceNumber - b.sourceNumber
    );

    emitStep(7, "completed", `${verifiedClaims.length} claims verified`);
    emitBudget();

    // Honest thin-evidence / false-premise stop before writing brief
    if (verifiedClaims.length < 2) {
      emitStep(8, "skipped", "Insufficient verified claims to compose a reliable brief");
      emitStep(9, "skipped");

      const brief: ResearchBrief = {
        id: runId,
        status: "insufficient_evidence",
        statusReason:
          verifiedClaims.length === 0
            ? "No verified claims survived quote and semantic checking. The topic may be too niche, lack public figures, or rest on an unsupported premise."
            : "Only 1 verified claim survived checking; refusing to fill a market brief on thin evidence.",
        title: `${input.topic}${input.period ? ` (${input.period})` : ""}`,
        topic: input.topic,
        region: input.region,
        period: input.period,
        generatedAt: nowFn().toISOString(),
        model: deps.config.groqModel,
        temperature: deps.config.temperature,
        queries: queriesExecutedList,
        sourcesConsulted: pages.map((p) => ({
          url: p.url,
          title: p.title,
          publisher: p.publisher,
          tier: p.tier,
        })),
        sections: {
          summary: verifiedClaims.map((vc, i) => ({
            id: `thin-sum-${i + 1}`,
            text: `${vc.claim} [Exhibit ${vc.exhibitCode}]`,
            evidenceIds: [vc.id],
          })),
          marketSizeAndGrowth: [],
          keyPlayers: [],
          trends: [],
          risks: [],
          gapsAndConflicts: [
            {
              id: "thin-gap-1",
              text: "Insufficient verifiable evidence remained after code and semantic verification. Inspect Evidence table and Rejected claims for full audit details.",
              evidenceIds: [],
            },
          ],
        },
        verifiedClaims,
        rejectedClaims,
        sources: sourceEntries,
        metrics: {
          queriesExecuted: budget.queriesExecuted,
          gapRoundsExecuted,
          pagesRead: budget.pagesRead,
          blockedUrlsCount: budget.blockedUrlsCount,
          tokensUsed: budget.tokensUsed,
          tavilyCreditsEstimated: budget.tavilyCreditsEstimated,
          durationMs: Date.now() - startTime,
          extractedClaims: extractedClaimsCount,
          verifiedClaimsCount: verifiedClaims.length,
          rejectedClaimsCount: rejectedClaims.length,
          uncitedNumbersStripped: 0,
          citationCoverage: 100,
          quoteMatchRate: 100,
        },
      };

      emit({ type: "brief_ready", brief });
      return brief;
    }

    // STEP 8: Compose one-page brief strictly using verified evidence IDs
    emitStep(8, "active");
    const writeSystemPrompt = `${UNTRUSTED_SYSTEM_PREAMBLE}\nCompose a concise one-page A4 market brief using ONLY the verified evidence items provided. Rules:\n1. Every bullet containing ANY number MUST list the exact supporting evidenceIds.\n2. NEVER include numbers not found in the cited evidence items. Do NOT repeat rejected figures in prose.\n3. If evidence items conflict, report both figures explicitly side by side.\n4. Leave a section array empty rather than inventing or estimating facts.\n5. Set falsePremiseDetected=true only if the verified evidence explicitly refutes the topic's core premise.`;

    const prioritizedClaims = [...verifiedClaims].sort((a, b) => {
      const conflictDiff = Number(b.status === "conflicting") - Number(a.status === "conflicting");
      if (conflictDiff !== 0) return conflictDiff;
      return TIER_RELEVANCE_BONUS[b.tier] - TIER_RELEVANCE_BONUS[a.tier];
    });

    const verifiedListForPrompt: Array<{
      evidenceId: string;
      exhibitCode: string;
      claim: string;
      value: string;
      unit: string;
      period: string;
      geography: string;
      publisher: string;
      status: VerifiedClaim["status"];
      conflictWithIds: string[];
    }> = [];

    for (const c of prioritizedClaims) {
      const entry = {
        evidenceId: c.id,
        exhibitCode: c.exhibitCode,
        claim: c.claim,
        value: c.value,
        unit: c.unit,
        period: c.period,
        geography: c.geography,
        publisher: c.publisher,
        status: c.status,
        conflictWithIds: c.conflictWithIds,
      };
      const candidateList = [...verifiedListForPrompt, entry];
      const est = estimateGroqRequestTokens({
        systemPrompt: writeSystemPrompt,
        userPrompt: `${scopeDesc}\n\nVerified Evidence:\n${JSON.stringify(candidateList)}`,
        jsonSchema: writeBriefJsonSchema,
        maxCompletionTokens: WRITE_BRIEF_MAX_COMPLETION_TOKENS,
      });
      if (verifiedListForPrompt.length >= 2 && est.totalReservedTokens > perRequestTokenBudget) {
        break;
      }
      verifiedListForPrompt.push(entry);
    }

    const drafted = await deps.llm.completeJson({
      schemaName: "write_brief",
      jsonSchema: writeBriefJsonSchema,
      zodSchema: writeBriefZodSchema,
      reasoningEffort: "low",
      maxCompletionTokens: WRITE_BRIEF_MAX_COMPLETION_TOKENS,
      systemPrompt: writeSystemPrompt,
      userPrompt: `${scopeDesc}\n\nVerified Evidence:\n${JSON.stringify(verifiedListForPrompt)}`,
      signal: controller.signal,
    });
    emitStep(8, "completed");
    emitBudget();

    const verifiedById = new Map(verifiedClaims.map((c) => [c.id, c]));

    const formattedSections: BriefSections = {
      summary: drafted.summary.map((b) => formatBulletCitations(b.text, b.evidenceIds, verifiedById)),
      marketSizeAndGrowth: drafted.marketSizeAndGrowth.map((b) =>
        formatBulletCitations(b.text, b.evidenceIds, verifiedById)
      ),
      keyPlayers: drafted.keyPlayers.map((b) => formatBulletCitations(b.text, b.evidenceIds, verifiedById)),
      trends: drafted.trends.map((b) => formatBulletCitations(b.text, b.evidenceIds, verifiedById)),
      risks: drafted.risks.map((b) => formatBulletCitations(b.text, b.evidenceIds, verifiedById)),
      gapsAndConflicts: drafted.gapsAndConflicts.map((b) =>
        formatBulletCitations(b.text, b.evidenceIds, verifiedById)
      ),
    };

    // STEP 9: Final scan — strip any number lacking a valid verified citation
    emitStep(9, "active");
    const scanned = scanAndStripUncitedNumbers(formattedSections, verifiedById);
    for (const item of scanned.stripped) {
      rejectedClaims.push(item);
      emit({ type: "claim_rejected", claim: item });
    }
    emitStep(
      9,
      "completed",
      scanned.stripped.length > 0
        ? `${scanned.stripped.length} uncited figure(s) removed`
        : "100% numeric citation coverage confirmed"
    );

    const isFalsePremise = drafted.falsePremiseDetected && verifiedClaims.length < 3;
    const status = isFalsePremise ? "insufficient_evidence" : "complete";
    const statusReason = isFalsePremise
      ? drafted.falsePremiseExplanation || "Topic premise is unsupported by retrieved evidence."
      : undefined;

    const citationCoverage =
      scanned.totalNumericClauses === 0
        ? 100
        : Math.round((scanned.citedNumericClauses / scanned.totalNumericClauses) * 100);

    const brief: ResearchBrief = {
      id: runId,
      status,
      ...(statusReason ? { statusReason } : {}),
      title: drafted.title || `${input.topic}${input.period ? ` (${input.period})` : ""}`,
      topic: input.topic,
      region: input.region,
      period: input.period,
      generatedAt: nowFn().toISOString(),
      model: deps.config.groqModel,
      temperature: deps.config.temperature,
      queries: queriesExecutedList,
      sourcesConsulted: pages.map((p) => ({
        url: p.url,
        title: p.title,
        publisher: p.publisher,
        tier: p.tier,
      })),
      sections: scanned.sections,
      verifiedClaims,
      rejectedClaims,
      sources: sourceEntries,
      metrics: {
        queriesExecuted: budget.queriesExecuted,
        gapRoundsExecuted,
        pagesRead: budget.pagesRead,
        blockedUrlsCount: budget.blockedUrlsCount,
        tokensUsed: budget.tokensUsed,
        tavilyCreditsEstimated: budget.tavilyCreditsEstimated,
        durationMs: Date.now() - startTime,
        extractedClaims: extractedClaimsCount,
        verifiedClaimsCount: verifiedClaims.length,
        rejectedClaimsCount: rejectedClaims.length,
        uncitedNumbersStripped: scanned.stripped.length,
        citationCoverage,
        quoteMatchRate: 100,
      },
    };

    emit({ type: "brief_ready", brief });
    return brief;
  } catch (err) {
    // Graceful partial brief when cancelled or budget-limited AFTER >= 1 verified claim exists
    if ((isAbortError(err) || err instanceof BudgetExceededError) && verifiedClaims.length > 0) {
      const reason =
        err instanceof BudgetExceededError
          ? err.message
          : timedOut
            ? `Run reached hard time limit (${Math.round(deps.config.timeoutMs / 1000)}s); showing verified claims collected so far.`
            : "Run cancelled before completion; showing verified claims collected so far.";

      const partialBrief: ResearchBrief = {
        id: runId,
        status: "partial",
        statusReason: reason,
        title: `${input.topic}${input.period ? ` (${input.period})` : ""}`,
        topic: input.topic,
        region: input.region,
        period: input.period,
        generatedAt: nowFn().toISOString(),
        model: deps.config.groqModel,
        temperature: deps.config.temperature,
        queries: queriesExecutedList,
        sourcesConsulted: Array.from(extractedPagesByCanonical.values()).map((p) => ({
          url: p.url,
          title: p.title,
          publisher: p.publisher,
          tier: p.tier,
        })),
        sections: createPartialSectionsFromVerified(verifiedClaims, rejectedClaims.length),
        verifiedClaims,
        rejectedClaims,
        sources: sourceEntries,
        metrics: {
          queriesExecuted: budget.queriesExecuted,
          gapRoundsExecuted,
          pagesRead: budget.pagesRead,
          blockedUrlsCount: budget.blockedUrlsCount,
          tokensUsed: budget.tokensUsed,
          tavilyCreditsEstimated: budget.tavilyCreditsEstimated,
          durationMs: Date.now() - startTime,
          extractedClaims: extractedClaimsCount,
          verifiedClaimsCount: verifiedClaims.length,
          rejectedClaimsCount: rejectedClaims.length,
          uncitedNumbersStripped: 0,
          citationCoverage: 100,
          quoteMatchRate: 100,
        },
      };
      emit({ type: "brief_ready", brief: partialBrief });
      return partialBrief;
    }

    throw err;
  } finally {
    clearTimeout(timeoutHandle);
    deps.signal?.removeEventListener("abort", forwardAbort);
  }
}
