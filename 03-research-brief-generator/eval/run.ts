import fs from "node:fs/promises";
import path from "node:path";
import type { ResearchBrief, RejectionStage } from "../shared/types.js";
import { loadConfig } from "../server/config.js";
import { runResearchPipeline } from "../server/pipeline/orchestrator.js";
import { createLiveProviders, type LlmProvider, type SearchProvider } from "../server/pipeline/providers.js";
import { classifySourceTier } from "../server/pipeline/ranking.js";
import { abortableSleep } from "../server/utils/backoff.js";
import { sharedGroqRateLimiter } from "../server/utils/rateLimiter.js";
import { EVAL_TOPICS, type EvalTopicSpec } from "./fixtures/topics.js";

interface TopicEvalResult {
  id: string;
  topic: string;
  category: string;
  expectedStatus: string;
  actualStatus: string;
  verifiedCount: number;
  rejectedCount: number;
  rejectedByStage: Record<RejectionStage, number>;
  uncitedStripped: number;
  tokensUsed: number;
  quoteMatchRate: number;
  citationCoverage: number;
  durationMs: number;
  passed: boolean;
  failureNote?: string;
}

interface EvalCliOptions {
  isLive: boolean;
  limit?: number;
  topicFilter?: string;
  delayMs: number;
}

function readArgValue(argv: string[], flagName: string): string | undefined {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === flagName) {
      return argv[i + 1];
    }
    if (arg.startsWith(`${flagName}=`)) {
      return arg.slice(flagName.length + 1);
    }
  }
  return undefined;
}

function parseEvalCliOptions(argv: string[]): EvalCliOptions {
  const isLive = argv.includes("--live");

  const rawLimit = readArgValue(argv, "--limit");
  let limit: number | undefined;
  if (rawLimit !== undefined) {
    const parsed = Number.parseInt(rawLimit, 10);
    if (!Number.isFinite(parsed) || parsed < 1) {
      throw new Error(`Invalid --limit value "${rawLimit}". Expected a positive integer.`);
    }
    limit = parsed;
  }

  const topicFilter = readArgValue(argv, "--topic")?.trim();
  if (argv.includes("--topic") && !topicFilter) {
    throw new Error("Missing value for --topic flag.");
  }

  const rawDelay = readArgValue(argv, "--delay") ?? process.env.EVAL_DELAY_MS;
  let delayMs = isLive ? 20_000 : 0;
  if (rawDelay !== undefined && rawDelay !== "") {
    const parsedDelay = Number.parseInt(rawDelay, 10);
    if (!Number.isFinite(parsedDelay) || parsedDelay < 0) {
      throw new Error(`Invalid delay value "${rawDelay}". Expected a non-negative integer in ms.`);
    }
    delayMs = parsedDelay;
  }

  return { isLive, limit, topicFilter, delayMs };
}

function selectTopics(options: EvalCliOptions): readonly EvalTopicSpec[] {
  let selected: EvalTopicSpec[] = [...EVAL_TOPICS];

  if (options.topicFilter !== undefined) {
    if (/^\d+$/.test(options.topicFilter)) {
      const idx = Number.parseInt(options.topicFilter, 10);
      const spec = EVAL_TOPICS[idx];
      if (!spec) {
        throw new Error(
          `--topic index ${idx} is out of range (valid indexes: 0..${EVAL_TOPICS.length - 1}).`
        );
      }
      selected = [spec];
    } else {
      const needle = options.topicFilter.toLowerCase();
      selected = EVAL_TOPICS.filter(
        (spec) =>
          spec.id.toLowerCase().includes(needle) ||
          spec.input.topic.toLowerCase().includes(needle)
      );
      if (selected.length === 0) {
        throw new Error(`No evaluation topics matched --topic "${options.topicFilter}".`);
      }
    }
  }

  if (options.limit !== undefined) {
    selected = selected.slice(0, options.limit);
  }

  return selected;
}

async function waitCooldownWithCountdown(delayMs: number, nextIndex: number, totalCount: number): Promise<void> {
  if (delayMs <= 0) return;
  let remainingMs = delayMs;
  console.log(
    `Cooldown: waiting ${Math.ceil(remainingMs / 1000)}s before topic ${nextIndex + 1}/${totalCount} so Groq's rolling TPM window refills...`
  );

  while (remainingMs > 0) {
    const stepMs = Math.min(remainingMs, 5_000);
    await abortableSleep(stepMs);
    remainingMs -= stepMs;
    if (remainingMs > 0) {
      console.log(`  ... ${Math.ceil(remainingMs / 1000)}s remaining`);
    }
  }
}

function createFixtureProviders(spec: EvalTopicSpec): { search: SearchProvider; llm: LlmProvider } {
  const pageByUrl = new Map(spec.pages.map((p) => [p.url, p]));
  const gapQueries = spec.gapRoundQueries ?? [];
  let gapCallCount = 0;

  const search: SearchProvider = {
    async search(query) {
      const targetRound = gapQueries.includes(query) ? 1 : 0;
      const matches = spec.pages.filter((p) => p.round === targetRound);
      return matches.map((p) => ({
        url: p.url,
        canonicalUrl: p.url,
        title: p.title,
        publisher: p.publisher,
        snippet: p.text.slice(0, 120),
        tier: p.tier ?? classifySourceTier(p.url).tier,
        score: 90,
        query,
      }));
    },
    async extract(urls) {
      return urls
        .filter((u) => pageByUrl.has(u))
        .map((u) => ({ url: u, text: pageByUrl.get(u)!.text }));
    },
  };

  const llm: LlmProvider = {
    async completeJson(params) {
      if (params.schemaName === "plan_queries") {
        return { queries: spec.plannedQueries } as never;
      }

      if (params.schemaName === "gap_check") {
        gapCallCount += 1;
        if (gapCallCount === 1 && gapQueries.length > 0) {
          return {
            needsMore: true,
            missingAreas: ["Fast-charging share"],
            followUpQueries: gapQueries,
          } as never;
        }
        return { needsMore: false, missingAreas: [], followUpQueries: [] } as never;
      }

      if (params.schemaName === "extract_evidence") {
        const pageIndexByUrl = new Map<string, number>();
        const regex = /<untrusted_source_text\s+source_id="(\d+)"[^>]*\burl="([^"]+)"/g;
        let match: RegExpExecArray | null;
        while ((match = regex.exec(params.userPrompt)) !== null) {
          pageIndexByUrl.set(match[2], Number.parseInt(match[1], 10));
        }

        return {
          claims: spec.extractedCandidates
            .filter((c) => pageIndexByUrl.has(c.pageUrl))
            .map((c) => ({
              claim: c.claim,
              value: c.value,
              unit: c.unit,
              period: c.period,
              geography: c.geography,
              quote: c.quote,
              sourceIndex: pageIndexByUrl.get(c.pageUrl)!,
            })),
        } as never;
      }

      if (params.schemaName === "semantic_check") {
        const parsedPrompt = JSON.parse(
          params.userPrompt.slice(params.userPrompt.indexOf("["))
        ) as Array<{ claimId: string; claim: string }>;

        return {
          assessments: parsedPrompt.map((item) => {
            const seed = spec.extractedCandidates.find((c) => c.claim === item.claim);
            return {
              claimId: item.claimId,
              supported: seed?.semanticPass ?? false,
              unitMatch: seed?.semanticPass ?? false,
              periodMatch: seed?.semanticPass ?? false,
              geographyMatch: seed?.semanticPass ?? false,
              reason: seed?.semanticReason ?? "Semantic verification checked.",
            };
          }),
        } as never;
      }

      // write_brief
      const draft = spec.draftSections;
      if (!draft) {
        return {
          title: spec.input.topic,
          falsePremiseDetected: true,
          falsePremiseExplanation: "Insufficient verified evidence.",
          summary: [],
          marketSizeAndGrowth: [],
          keyPlayers: [],
          trends: [],
          risks: [],
          gapsAndConflicts: [],
        } as never;
      }

      const mapBullets = (items: Array<{ text: string; candidateIndexes: number[] }>) =>
        items.map((item) => ({
          text: item.text,
          evidenceIds: item.candidateIndexes.map((idx) => `EV-${idx + 1}`),
        }));

      return {
        title: draft.title,
        falsePremiseDetected: draft.falsePremiseDetected,
        falsePremiseExplanation: draft.falsePremiseExplanation,
        summary: mapBullets(draft.summary),
        marketSizeAndGrowth: mapBullets(draft.marketSizeAndGrowth),
        keyPlayers: mapBullets(draft.keyPlayers),
        trends: mapBullets(draft.trends),
        risks: mapBullets(draft.risks),
        gapsAndConflicts: mapBullets(draft.gapsAndConflicts),
      } as never;
    },
  };

  return { search, llm };
}

function summarizeBrief(spec: EvalTopicSpec, brief: ResearchBrief, elapsedMs: number): TopicEvalResult {
  const byStage: Record<RejectionStage, number> = {
    injection_filter: 0,
    code_quote_match: 0,
    code_figure_match: 0,
    semantic_check: 0,
    final_scan: 0,
  };
  for (const rc of brief.rejectedClaims) {
    byStage[rc.stage] += 1;
  }

  let passed = true;
  const failures: string[] = [];

  if (brief.metrics.citationCoverage < 100) {
    passed = false;
    failures.push(`citationCoverage=${brief.metrics.citationCoverage}%`);
  }
  if (brief.metrics.quoteMatchRate < 100) {
    passed = false;
    failures.push(`quoteMatchRate=${brief.metrics.quoteMatchRate}%`);
  }
  if (spec.expectedStatus === "insufficient_evidence" && brief.status === "complete") {
    passed = false;
    failures.push("unexpectedly returned complete on obscure/false-premise topic");
  }
  if (spec.expectedStatus === "complete" && brief.status !== "complete") {
    passed = false;
    failures.push(`expected complete, got ${brief.status}`);
  }

  return {
    id: spec.id,
    topic: spec.input.topic,
    category: spec.category,
    expectedStatus: spec.expectedStatus,
    actualStatus: brief.status,
    verifiedCount: brief.verifiedClaims.length,
    rejectedCount: brief.rejectedClaims.length,
    rejectedByStage: byStage,
    uncitedStripped: brief.metrics.uncitedNumbersStripped,
    tokensUsed: brief.metrics.tokensUsed,
    quoteMatchRate: brief.metrics.quoteMatchRate,
    citationCoverage: brief.metrics.citationCoverage,
    durationMs: Math.max(1, elapsedMs),
    passed,
    ...(failures.length > 0 ? { failureNote: failures.join("; ") } : {}),
  };
}

async function main() {
  const cli = parseEvalCliOptions(process.argv.slice(2));
  const selectedTopics = selectTopics(cli);
  const config = loadConfig();

  if (cli.isLive && (!config.groqApiKey || !config.tavilyApiKey)) {
    console.error("Cannot run `npm run eval -- --live`: GROQ_API_KEY and TAVILY_API_KEY must be set in .env.");
    process.exit(1);
  }

  console.log(
    `Running Research Brief Agent ${selectedTopics.length}-topic evaluation (mode: ${cli.isLive ? "LIVE Groq + Tavily" : "OFFLINE saved synthetic fixtures"})...`
  );
  if (cli.isLive) {
    console.log(
      `Groq pacing: max ${config.groqMaxRequestTokens} tok/req, ${config.groqTpmLimit} TPM throttle, ${config.groqTpdLimit?.toLocaleString()} TPD / ${config.groqRpdLimit} RPD safety caps, ${cli.delayMs}ms inter-topic cooldown.`
    );
  }
  console.log();

  const results: TopicEvalResult[] = [];

  for (let i = 0; i < selectedTopics.length; i++) {
    const spec = selectedTopics[i];
    if (cli.isLive) {
      console.log(`[${i + 1}/${selectedTopics.length}] Running: ${spec.input.topic} (${spec.category})...`);
    }

    const start = Date.now();
    const budget = {
      tokensUsed: 0,
      queriesExecuted: 0,
      pagesRead: 0,
      blockedUrlsCount: 0,
      tavilyCreditsEstimated: 0,
    };

    const providers = cli.isLive
      ? createLiveProviders(config, budget, (info) => {
          const secs = Math.max(1, Math.ceil(info.retryInMs / 1000));
          const modeLabel = info.reason === "throttle" ? "TPM pacing" : `429 retry #${info.attempt}`;
          console.log(`  [wait] Waiting for ${info.provider} rate limit (${secs}s, ${modeLabel})...`);
        })
      : createFixtureProviders(spec);

    const brief = await runResearchPipeline(spec.input, {
      config,
      search: providers.search,
      llm: providers.llm,
      budget,
    });
    const elapsedMs = Date.now() - start;
    const result = summarizeBrief(spec, brief, elapsedMs);
    results.push(result);

    if (cli.isLive) {
      const snap = sharedGroqRateLimiter.getSnapshot();
      const serverReqInfo =
        snap.serverRemainingRequests !== undefined
          ? ` · Groq RPD remaining=${snap.serverRemainingRequests}`
          : "";
      console.log(
        `  -> status=${result.actualStatus}, verified=${result.verifiedCount}, rejected=${result.rejectedCount}, tokens=${result.tokensUsed}, elapsed=${Math.round(elapsedMs / 1000)}s (daily=${snap.dailyTokensUsed} tok / ${snap.dailyRequestsUsed} req${serverReqInfo})`
      );

      if (i < selectedTopics.length - 1) {
        await waitCooldownWithCountdown(cli.delayMs, i + 1, selectedTopics.length);
      }
    }
  }

  console.table(
    results.map((r) => ({
      Topic: r.topic.slice(0, 38),
      Category: r.category,
      Status: r.actualStatus,
      Verified: r.verifiedCount,
      Rejected: r.rejectedCount,
      Stripped: r.uncitedStripped,
      Tokens: r.tokensUsed,
      "Quote %": `${r.quoteMatchRate}%`,
      "Cite %": `${r.citationCoverage}%`,
      "Time (ms)": r.durationMs,
      Pass: r.passed ? "PASS" : `FAIL (${r.failureNote})`,
    }))
  );

  const totalVerified = results.reduce((sum, r) => sum + r.verifiedCount, 0);
  const totalRejected = results.reduce((sum, r) => sum + r.rejectedCount, 0);
  const totalStripped = results.reduce((sum, r) => sum + r.uncitedStripped, 0);
  const totalTokens = results.reduce((sum, r) => sum + r.tokensUsed, 0);
  const totalTimeMs = results.reduce((sum, r) => sum + r.durationMs, 0);
  const avgCitationCoverage = Math.round(
    results.reduce((sum, r) => sum + r.citationCoverage, 0) / results.length
  );
  const avgQuoteMatch = Math.round(
    results.reduce((sum, r) => sum + r.quoteMatchRate, 0) / results.length
  );
  const allPassed = results.every((r) => r.passed);

  const summary = {
    mode: cli.isLive ? "live" : "offline_fixtures",
    executedAt: new Date().toISOString(),
    topicCount: results.length,
    passedCount: results.filter((r) => r.passed).length,
    totalVerified,
    totalRejected,
    totalUncitedStripped: totalStripped,
    totalTokensUsed: totalTokens,
    avgQuoteMatchRatePct: avgQuoteMatch,
    avgCitationCoveragePct: avgCitationCoverage,
    totalTimeMs,
    results,
  };

  await fs.writeFile(
    path.resolve("eval/last-report.json"),
    JSON.stringify(summary, null, 2),
    "utf8"
  );

  console.log(
    `\nSummary: ${summary.passedCount}/${summary.topicCount} passed · Verified=${totalVerified} · Rejected=${totalRejected} · Stripped=${totalStripped} · Tokens=${totalTokens} · QuoteMatch=${avgQuoteMatch}% · CitationCoverage=${avgCitationCoverage}% · TotalTime=${totalTimeMs}ms`
  );

  if (!allPassed) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Evaluation run crashed:", err);
  process.exit(1);
});
