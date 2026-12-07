import fs from "node:fs";
import path from "node:path";
import cors from "cors";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import multer from "multer";
import { z } from "zod";
import { todayISODate } from "../shared/format.js";
import {
  AsOfDateSchema,
  AuditErrorResponseSchema,
  HealthResponseSchema,
  MAX_FILE_BYTES,
  SAMPLE_DATASETS,
  SAMPLE_FIXED_AS_OF_DATE,
  SampleIdSchema,
  type AuditResponse,
  type StreamEvent,
} from "../shared/schema.js";
import {
  runExceptionDeskAgent,
  type ChatCompletionRunner,
} from "./agent.js";
import { getServerConfig } from "./config.js";
import { loadSampleBuffer } from "./samples.js";

export interface AppOptions {
  runner?: ChatCompletionRunner;
  groqApiKeyOverride?: string;
}

const JsonAuditBodySchema = z.object({
  sampleId: SampleIdSchema,
  asOfDate: AsOfDateSchema.optional(),
  simulateApiFailure: z.boolean().optional(),
});

function parseBooleanFlag(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    return value === "true" || value === "1" || value === "on";
  }
  return false;
}

export function createApp(options: AppOptions = {}): express.Express {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "256kb" }));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_BYTES },
  });

  const handleMultipartIfPresent = (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    if (req.is("multipart/form-data")) {
      upload.single("file")(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
          const errorPayload = AuditErrorResponseSchema.parse({
            ok: false,
            errorCode: "FILE_TOO_LARGE",
            message: `Uploaded file exceeds the ${(MAX_FILE_BYTES / (1024 * 1024)).toFixed(0)} MB limit.`,
            details: {
              maxBytes: MAX_FILE_BYTES,
            },
            toolLog: [],
          });
          res.status(413).json(errorPayload);
          return;
        }
        if (err) {
          const errorPayload = AuditErrorResponseSchema.parse({
            ok: false,
            errorCode: "PARSE_ERROR",
            message:
              err instanceof Error ? err.message : "Failed to receive uploaded file.",
            toolLog: [],
          });
          res.status(400).json(errorPayload);
          return;
        }
        next();
      });
      return;
    }
    next();
  };

  async function resolveAuditInputs(req: Request): Promise<
    | {
        ok: true;
        buffer: Buffer;
        filename: string;
        asOfDate: string;
        simulateApiFailure: boolean;
      }
    | { ok: false; statusCode: number; payload: AuditResponse }
  > {
    if (req.file) {
      const rawAsOf =
        typeof req.body?.asOfDate === "string" && req.body.asOfDate.trim().length > 0
          ? req.body.asOfDate.trim()
          : todayISODate();
      const parsedDate = AsOfDateSchema.safeParse(rawAsOf);
      if (!parsedDate.success) {
        return {
          ok: false,
          statusCode: 400,
          payload: AuditErrorResponseSchema.parse({
            ok: false,
            errorCode: "INVALID_REQUEST",
            message: parsedDate.error.issues[0]?.message ?? "Invalid asOfDate.",
            toolLog: [],
          }),
        };
      }
      return {
        ok: true,
        buffer: req.file.buffer,
        filename: req.file.originalname || "uploaded.xlsx",
        asOfDate: parsedDate.data,
        simulateApiFailure: parseBooleanFlag(req.body?.simulateApiFailure),
      };
    }

    const bodyCheck = JsonAuditBodySchema.safeParse(req.body);
    if (!bodyCheck.success) {
      return {
        ok: false,
        statusCode: 400,
        payload: AuditErrorResponseSchema.parse({
          ok: false,
          errorCode: "INVALID_REQUEST",
          message:
            "Provide either a spreadsheet file upload or a valid sampleId (clean, messy, broken).",
          toolLog: [],
        }),
      };
    }

    const { info, buffer } = await loadSampleBuffer(bodyCheck.data.sampleId);
    return {
      ok: true,
      buffer,
      filename: info.filename,
      asOfDate: bodyCheck.data.asOfDate ?? info.asOfDate,
      simulateApiFailure: Boolean(bodyCheck.data.simulateApiFailure),
    };
  }

  app.get("/api/health", (_req, res) => {
    const config = getServerConfig(options.groqApiKeyOverride);
    const body = HealthResponseSchema.parse({
      ok: true,
      groqConfigured: config.groqConfigured || Boolean(options.runner),
      model: config.model,
      maxFileBytes: config.maxFileBytes,
      maxPromptTokens: config.maxPromptTokens,
      sampleFixedAsOfDate: SAMPLE_FIXED_AS_OF_DATE,
    });
    res.json(body);
  });

  app.get("/api/samples", (_req, res) => {
    res.json({
      samples: SAMPLE_DATASETS,
      sampleFixedAsOfDate: SAMPLE_FIXED_AS_OF_DATE,
    });
  });

  app.get("/api/samples/:id/download", async (req, res) => {
    const parsedId = SampleIdSchema.safeParse(req.params.id);
    if (!parsedId.success) {
      res.status(404).json({ error: "Sample not found." });
      return;
    }
    const { info, buffer } = await loadSampleBuffer(parsedId.data);
    res.setHeader(
      "Content-Type",
      info.format === "xlsx"
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : "text/csv; charset=utf-8"
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${info.filename}"`
    );
    res.send(buffer);
  });

  app.post("/api/audit", handleMultipartIfPresent, async (req, res) => {
    const resolved = await resolveAuditInputs(req);
    if (!resolved.ok) {
      res.status(resolved.statusCode).json(resolved.payload);
      return;
    }

    const config = getServerConfig(options.groqApiKeyOverride);
    const result = await runExceptionDeskAgent({
      buffer: resolved.buffer,
      filename: resolved.filename,
      asOfDate: resolved.asOfDate,
      groqApiKey: config.groqApiKey,
      simulateApiFailure: resolved.simulateApiFailure,
      runner: options.runner,
    });

    if (!result.ok) {
      const status = result.errorCode === "FILE_TOO_LARGE" ? 413 : 400;
      res.status(status).json(result);
      return;
    }
    res.json(result);
  });

  app.post("/api/audit/stream", handleMultipartIfPresent, async (req, res) => {
    const resolved = await resolveAuditInputs(req);
    if (!resolved.ok) {
      res.status(resolved.statusCode).json(resolved.payload);
      return;
    }

    res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("X-Accel-Buffering", "no");

    const writeEvent = (event: StreamEvent) => {
      if (!res.writableEnded) {
        res.write(`${JSON.stringify(event)}\n`);
      }
    };

    const config = getServerConfig(options.groqApiKeyOverride);
    await runExceptionDeskAgent({
      buffer: resolved.buffer,
      filename: resolved.filename,
      asOfDate: resolved.asOfDate,
      groqApiKey: config.groqApiKey,
      simulateApiFailure: resolved.simulateApiFailure,
      runner: options.runner,
      onEvent: writeEvent,
    });

    if (!res.writableEnded) {
      res.end();
    }
  });

  const clientDistDir = path.resolve(process.cwd(), "dist", "client");
  if (
    process.env.NODE_ENV === "production" ||
    process.argv.includes("--production")
  ) {
    if (fs.existsSync(clientDistDir)) {
      app.use(express.static(clientDistDir));
      app.use((req, res, next) => {
        if (req.method !== "GET" || req.path.startsWith("/api")) {
          next();
          return;
        }
        res.sendFile(path.join(clientDistDir, "index.html"));
      });
    }
  }

  return app;
}
