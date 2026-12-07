import { describe, expect, it } from "vitest";
import { findExceptions, normalizeStatus, parseDueDate } from "../server/rules.js";
import type { NormalizedRow } from "../shared/schema.js";

const AS_OF = "2026-12-07";

function makeRow(overrides: Partial<NormalizedRow> = {}): NormalizedRow {
  return {
    rowNumber: 2,
    taskId: "TASK-101",
    task: "Verify payment webhook",
    owner: "Ananya Rao",
    dueDate: "2026-12-20",
    dueDateRaw: "2026-12-20",
    status: "Todo",
    normalizedStatus: "Todo",
    budgetInr: 100000,
    budgetRaw: "100000",
    actualInr: 50000,
    actualRaw: "50000",
    ...overrides,
  };
}

describe("deterministic rule evaluation with explicit asOfDate", () => {
  it("flags R1 missing_owner when owner is blank or whitespace", () => {
    const res = findExceptions([makeRow({ owner: "" })], AS_OF);
    expect(res.exceptionCount).toBe(1);
    expect(res.countsByRule.missing_owner).toBe(1);
    expect(res.exceptions[0]?.ruleId).toBe("missing_owner");
    expect(res.exceptions[0]?.severity).toBe("medium");
  });

  it("flags R2 invalid_or_missing_date for blank and impossible dates like 2026-02-30", () => {
    const { isoDate } = parseDueDate("2026-02-30");
    expect(isoDate).toBeNull();

    const res = findExceptions(
      [
        makeRow({ rowNumber: 2, taskId: "TASK-101", dueDate: null, dueDateRaw: "" }),
        makeRow({
          rowNumber: 3,
          taskId: "TASK-102",
          dueDate: isoDate,
          dueDateRaw: "2026-02-30",
        }),
      ],
      AS_OF
    );
    expect(res.countsByRule.invalid_or_missing_date).toBe(2);
    expect(res.highCount).toBe(2);
  });

  it("evaluates R3 overdue_not_done strictly against passed asOfDate", () => {
    const rows = [
      makeRow({ rowNumber: 2, taskId: "TASK-1", dueDate: "2026-12-06", status: "In Progress", normalizedStatus: "In Progress" }),
      makeRow({ rowNumber: 3, taskId: "TASK-2", dueDate: "2026-12-07", status: "Todo", normalizedStatus: "Todo" }),
      makeRow({ rowNumber: 4, taskId: "TASK-3", dueDate: "2026-11-15", status: "Done", normalizedStatus: "Done" }),
    ];

    const dec07 = findExceptions(rows, "2026-12-07");
    expect(dec07.countsByRule.overdue_not_done).toBe(1);
    expect(dec07.exceptions[0]?.taskId).toBe("TASK-1");
    expect(dec07.exceptions[0]?.detail).toContain("2026-12-07");

    // Same rows evaluated as of 2026-12-01 should show 0 overdue!
    const dec01 = findExceptions(rows, "2026-12-01");
    expect(dec01.countsByRule.overdue_not_done).toBe(0);
    expect(dec01.exceptionCount).toBe(0);
  });

  it("flags R4 actual_over_budget in INR (₹) and ignores exact budget match", () => {
    const res = findExceptions(
      [
        makeRow({ rowNumber: 2, taskId: "TASK-1", budgetInr: 120000, actualInr: 120000 }),
        makeRow({ rowNumber: 3, taskId: "TASK-2", budgetInr: 120000, actualInr: 158500 }),
      ],
      AS_OF
    );
    expect(res.countsByRule.actual_over_budget).toBe(1);
    expect(res.exceptions[0]?.taskId).toBe("TASK-2");
    expect(res.exceptions[0]?.overrunInr).toBe(38500);
    expect(res.exceptions[0]?.detail).toContain("₹1,58,500");
    expect(res.exceptions[0]?.detail).toContain("₹38,500");
  });

  it("flags R5 duplicate_id case-insensitively on all colliding rows", () => {
    const res = findExceptions(
      [
        makeRow({ rowNumber: 2, taskId: "TASK-206" }),
        makeRow({ rowNumber: 5, taskId: " task-206 " }),
      ],
      AS_OF
    );
    expect(res.countsByRule.duplicate_id).toBe(2);
    expect(res.exceptions.map((e) => e.rowNumber)).toEqual([2, 5]);
  });

  it("flags R6 unknown_status while normalizing valid case variants", () => {
    expect(normalizeStatus("in progress")).toBe("In Progress");
    expect(normalizeStatus("DONE")).toBe("Done");
    expect(normalizeStatus("Pending Review")).toBeNull();

    const res = findExceptions(
      [
        makeRow({
          rowNumber: 2,
          taskId: "TASK-1",
          status: "in progress",
          normalizedStatus: normalizeStatus("in progress"),
        }),
        makeRow({
          rowNumber: 3,
          taskId: "TASK-2",
          status: "Pending Review",
          normalizedStatus: normalizeStatus("Pending Review"),
        }),
      ],
      AS_OF
    );
    expect(res.countsByRule.unknown_status).toBe(1);
    expect(res.exceptions[0]?.taskId).toBe("TASK-2");
    expect(res.exceptions[0]?.severity).toBe("medium");
  });
});
