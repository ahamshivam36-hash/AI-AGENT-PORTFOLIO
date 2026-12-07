import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../server/app.js";
import { MAX_FILE_BYTES, SAMPLE_FIXED_AS_OF_DATE } from "../shared/schema.js";

describe("Express API endpoints without GROQ_API_KEY", () => {
  const app = createApp({ groqApiKeyOverride: "" });

  it("serves /api/health and /api/samples", async () => {
    const health = await request(app).get("/api/health").expect(200);
    expect(health.body.ok).toBe(true);
    expect(health.body.groqConfigured).toBe(false);
    expect(health.body.sampleFixedAsOfDate).toBe(SAMPLE_FIXED_AS_OF_DATE);

    const samples = await request(app).get("/api/samples").expect(200);
    expect(samples.body.samples).toHaveLength(3);

    const download = await request(app)
      .get("/api/samples/clean/download")
      .expect(200);
    expect(download.headers["content-disposition"]).toContain("clean-tracker.xlsx");
  });

  it("audits clean and messy samples deterministically via template fallback", async () => {
    const clean = await request(app)
      .post("/api/audit")
      .send({ sampleId: "clean" })
      .expect(200);
    expect(clean.body.ok).toBe(true);
    expect(clean.body.summary.asOfDate).toBe(SAMPLE_FIXED_AS_OF_DATE);
    expect(clean.body.summary.exceptionCount).toBe(0);
    expect(clean.body.noteSource).toBe("template_fallback");

    const messy = await request(app)
      .post("/api/audit")
      .send({ sampleId: "messy" })
      .expect(200);
    expect(messy.body.ok).toBe(true);
    expect(messy.body.summary.exceptionCount).toBeGreaterThanOrEqual(11);
    expect(messy.body.statusNote).toContain("₹");
    expect(messy.body.statusNote).toContain(SAMPLE_FIXED_AS_OF_DATE);
  });

  it("returns 400 structured errors for broken sample, wrong file type, empty sheet, and invalid date", async () => {
    const broken = await request(app)
      .post("/api/audit")
      .send({ sampleId: "broken" })
      .expect(400);
    expect(broken.body.ok).toBe(false);
    expect(broken.body.errorCode).toBe("MISSING_COLUMNS");
    expect(broken.body.details.missingColumns).toEqual(["Due date", "Budget"]);

    const wrongType = await request(app)
      .post("/api/audit")
      .field("asOfDate", "2026-12-07")
      .attach("file", Buffer.from("hello"), "notes.txt")
      .expect(400);
    expect(wrongType.body.errorCode).toBe("WRONG_FILE_TYPE");

    const emptySheet = await request(app)
      .post("/api/audit")
      .field("asOfDate", "2026-12-07")
      .attach("file", Buffer.alloc(0), "empty.csv")
      .expect(400);
    expect(emptySheet.body.errorCode).toBe("EMPTY_SHEET");

    const badDate = await request(app)
      .post("/api/audit")
      .send({ sampleId: "clean", asOfDate: "2026-02-30" })
      .expect(400);
    expect(badDate.body.errorCode).toBe("INVALID_REQUEST");
  });

  it("returns 413 FILE_TOO_LARGE when upload exceeds 2 MB", async () => {
    const huge = Buffer.alloc(MAX_FILE_BYTES + 128, 0x41);
    const res = await request(app)
      .post("/api/audit")
      .attach("file", huge, "too-big.csv")
      .expect(413);
    expect(res.body.ok).toBe(false);
    expect(res.body.errorCode).toBe("FILE_TOO_LARGE");
  });

  it("streams NDJSON events on /api/audit/stream", async () => {
    const res = await request(app)
      .post("/api/audit/stream")
      .send({ sampleId: "messy", simulateApiFailure: true })
      .expect(200);

    const lines = res.text
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => JSON.parse(l) as { type: string; payload?: { ok: boolean } });

    expect(lines.some((e) => e.type === "step_started")).toBe(true);
    expect(lines.some((e) => e.type === "step_completed")).toBe(true);
    const finalEvent = lines.at(-1);
    expect(finalEvent?.type).toBe("result");
    expect(finalEvent?.payload?.ok).toBe(true);
  });
});
