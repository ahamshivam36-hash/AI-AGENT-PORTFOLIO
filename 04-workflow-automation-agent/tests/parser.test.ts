import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseSpreadsheetBuffer } from "../server/parser.js";
import { findExceptions, validateAndNormalizeSheet } from "../server/rules.js";
import { parseINR } from "../shared/format.js";
import { MAX_FILE_BYTES, SAMPLE_FIXED_AS_OF_DATE } from "../shared/schema.js";

describe("spreadsheet parser, INR parsing, error states, and sample files", () => {
  it("parses INR currency formats accurately", () => {
    expect(parseINR(120000)).toBe(120000);
    expect(parseINR("₹1,20,000")).toBe(120000);
    expect(parseINR("INR 85,400.50")).toBe(85400.5);
    expect(parseINR("Rs. 50000")).toBe(50000);
    expect(parseINR("-500")).toBeNull();
    expect(parseINR("TBD")).toBeNull();
  });

  it("rejects wrong file extensions and disguised binary files", async () => {
    const txtRes = await parseSpreadsheetBuffer(
      Buffer.from("hello world", "utf8"),
      "notes.txt"
    );
    expect(txtRes.ok).toBe(false);
    if (!txtRes.ok) expect(txtRes.errorCode).toBe("WRONG_FILE_TYPE");

    const fakeXlsx = await parseSpreadsheetBuffer(
      Buffer.from("not-a-zip-archive", "utf8"),
      "fake.xlsx"
    );
    expect(fakeXlsx.ok).toBe(false);
    if (!fakeXlsx.ok) expect(fakeXlsx.errorCode).toBe("WRONG_FILE_TYPE");

    const binaryCsv = await parseSpreadsheetBuffer(
      Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x01]),
      "disguised.csv"
    );
    expect(binaryCsv.ok).toBe(false);
    if (!binaryCsv.ok) expect(binaryCsv.errorCode).toBe("WRONG_FILE_TYPE");
  });

  it("rejects files exceeding MAX_FILE_BYTES", async () => {
    const oversized = Buffer.alloc(MAX_FILE_BYTES + 1, 0x41);
    const res = await parseSpreadsheetBuffer(oversized, "huge.csv");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errorCode).toBe("FILE_TOO_LARGE");
  });

  it("detects empty sheets and header-only CSV sheets", async () => {
    const zeroBytes = await parseSpreadsheetBuffer(Buffer.alloc(0), "empty.csv");
    expect(zeroBytes.ok).toBe(false);
    if (!zeroBytes.ok) expect(zeroBytes.errorCode).toBe("EMPTY_SHEET");

    const headerOnlyCsv = await parseSpreadsheetBuffer(
      Buffer.from("Task ID,Task,Owner,Due date,Status,Budget,Actual\n", "utf8"),
      "headers-only.csv"
    );
    expect(headerOnlyCsv.ok).toBe(true);
    if (headerOnlyCsv.ok) {
      const val = validateAndNormalizeSheet(headerOnlyCsv);
      expect(val.output.ok).toBe(false);
      expect(val.output.errorCode).toBe("EMPTY_SHEET");
    }
  });

  it("verifies generated sample files (clean, messy, broken) with fixed date", async () => {
    const cleanBuf = await fs.readFile(
      path.resolve(process.cwd(), "samples/clean-tracker.xlsx")
    );
    const cleanParsed = await parseSpreadsheetBuffer(cleanBuf, "clean-tracker.xlsx");
    expect(cleanParsed.ok).toBe(true);
    if (cleanParsed.ok) {
      const val = validateAndNormalizeSheet(cleanParsed);
      expect(val.output.ok).toBe(true);
      const ex = findExceptions(val.normalizedRows, SAMPLE_FIXED_AS_OF_DATE);
      expect(ex.totalRows).toBe(8);
      expect(ex.exceptionCount).toBe(0);
    }

    const messyBuf = await fs.readFile(
      path.resolve(process.cwd(), "samples/messy-tracker.xlsx")
    );
    const messyParsed = await parseSpreadsheetBuffer(messyBuf, "messy-tracker.xlsx");
    expect(messyParsed.ok).toBe(true);
    if (messyParsed.ok) {
      const val = validateAndNormalizeSheet(messyParsed);
      expect(val.output.ok).toBe(true);
      const ex = findExceptions(val.normalizedRows, SAMPLE_FIXED_AS_OF_DATE);
      expect(ex.totalRows).toBe(12);
      expect(ex.validRows).toBe(2);
      expect(ex.countsByRule.missing_owner).toBeGreaterThan(0);
      expect(ex.countsByRule.invalid_or_missing_date).toBeGreaterThan(0);
      expect(ex.countsByRule.overdue_not_done).toBeGreaterThan(0);
      expect(ex.countsByRule.actual_over_budget).toBeGreaterThan(0);
      expect(ex.countsByRule.duplicate_id).toBeGreaterThan(0);
      expect(ex.countsByRule.unknown_status).toBeGreaterThan(0);
    }

    const brokenBuf = await fs.readFile(
      path.resolve(process.cwd(), "samples/broken-tracker.csv")
    );
    const brokenParsed = await parseSpreadsheetBuffer(brokenBuf, "broken-tracker.csv");
    expect(brokenParsed.ok).toBe(true);
    if (brokenParsed.ok) {
      const val = validateAndNormalizeSheet(brokenParsed);
      expect(val.output.ok).toBe(false);
      expect(val.output.errorCode).toBe("MISSING_COLUMNS");
      expect(val.output.missingColumns).toEqual(["Due date", "Budget"]);
    }
  });
});
