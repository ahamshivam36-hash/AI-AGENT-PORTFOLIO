import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { FICTIONAL_SAMPLE_BRIEF } from "../shared/sampleBrief.js";
import { researchRequestSchema } from "../shared/schemas.js";
import type { SseEvent } from "../shared/types.js";
import { BudgetExceededError, type BudgetState } from "./clients/groq.js";
import { loadConfig, type RunBudgetConfig } from "./config.js";
import { runResearchPipeline } from "./pipeline/orchestrator.js";
import { createLiveProviders } from "./pipeline/providers.js";
import { RateLimitError } from "./utils/backoff.js";

const STREAM_RATE_WINDOW_MS = 10 * 60 * 1000;
const STREAM_RATE_MAX = 20;

export function createApp(customConfig?: RunBudgetConfig) {
  const config = customConfig ?? loadConfig();
  const app = express();
  const ipTimestamps = new Map<string, number[]>();

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    next();
  });

  app.use(express.json({ limit: "16kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      model: config.groqModel,
      temperature: config.temperature,
      configured: {
        groq: Boolean(config.groqApiKey),
        tavily: Boolean(config.tavilyApiKey),
      },
      limits: {
        maxSearches: config.maxSearches,
        maxGapRounds: config.maxGapRounds,
        maxPages: config.maxPages,
        maxCharsPerPage: config.maxCharsPerPage,
        maxTokens: config.maxTokens,
        timeoutMs: config.timeoutMs,
      },
    });
  });

  app.get("/api/sample-brief", (_req, res) => {
    res.json(FICTIONAL_SAMPLE_BRIEF);
  });

  app.post("/api/research/stream", async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    if (ipTimestamps.size > 500) {
      for (const [ipKey, stamps] of ipTimestamps) {
        const activeStamps = stamps.filter((t) => now - t < STREAM_RATE_WINDOW_MS);
        if (activeStamps.length === 0) ipTimestamps.delete(ipKey);
        else ipTimestamps.set(ipKey, activeStamps);
      }
    }
    const recent = (ipTimestamps.get(clientIp) ?? []).filter((t) => now - t < STREAM_RATE_WINDOW_MS);
    if (recent.length >= STREAM_RATE_MAX) {
      res.setHeader("Retry-After", "60");
      res.status(429).json({
        error: "Too many research runs started from this address. Wait one minute before retrying.",
      });
      return;
    }
    recent.push(now);
    ipTimestamps.set(clientIp, recent);

    const parsed = researchRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? "Invalid research input.",
      });
      return;
    }

    if (!config.groqApiKey || !config.tavilyApiKey) {
      res.status(503).json({
        error:
          "Server API keys are not configured. Copy .env.example to .env and set GROQ_API_KEY and TAVILY_API_KEY on the server.",
      });
      return;
    }

    req.setTimeout(0);
    res.setTimeout(0);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
    res.write(": connected\n\n");

    const controller = new AbortController();
    let closed = false;

    const sendEvent = (event: SseEvent) => {
      if (closed || res.writableEnded) return;
      res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    };

    res.on("close", () => {
      if (!res.writableEnded) {
        closed = true;
        controller.abort();
      }
    });

    const budget: BudgetState = {
      tokensUsed: 0,
      queriesExecuted: 0,
      pagesRead: 0,
      blockedUrlsCount: 0,
      tavilyCreditsEstimated: 0,
    };

    const providers = createLiveProviders(config, budget, (info) => {
      sendEvent({
        type: "rate_limited",
        provider: info.provider,
        retryInMs: info.retryInMs,
        attempt: info.attempt,
        ...(info.reason ? { reason: info.reason } : {}),
      });
    });

    try {
      await runResearchPipeline(parsed.data, {
        config,
        search: providers.search,
        llm: providers.llm,
        budget,
        signal: controller.signal,
        onEvent: sendEvent,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        sendEvent({
          type: "error",
          code: "CANCELLED",
          message: "Research run was cancelled before any verified claims completed.",
        });
      } else if (error instanceof RateLimitError) {
        sendEvent({
          type: "error",
          code: "RATE_LIMITED",
          provider: error.provider,
          retryAfterSeconds: error.retryAfterMs ? Math.ceil(error.retryAfterMs / 1000) : 30,
          message: `${error.provider === "groq" ? "Groq" : "Tavily"} rate limit reached. Wait briefly and retry.`,
        });
      } else if (error instanceof BudgetExceededError) {
        sendEvent({
          type: "error",
          code: "PIPELINE_ERROR",
          message: error.message,
        });
      } else {
        const message =
          error instanceof Error ? error.message : "An unexpected error interrupted the research pipeline.";
        sendEvent({
          type: "error",
          code: "PIPELINE_ERROR",
          message,
        });
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Serve compiled Vite bundle in single-server production mode
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const distDir = path.resolve(currentDir, "../../dist");
  const indexHtml = path.join(distDir, "index.html");
  if (fs.existsSync(indexHtml)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(indexHtml);
    });
  }

  return app;
}

const isEntryPoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntryPoint) {
  const config = loadConfig();
  const app = createApp(config);
  const server = app.listen(config.port, () => {
    console.log(
      `Research Brief Agent API listening on http://127.0.0.1:${config.port} (model=${config.groqModel}, temp=${config.temperature})`
    );
  });
  server.requestTimeout = Math.max(360_000, config.timeoutMs + 60_000);
}
