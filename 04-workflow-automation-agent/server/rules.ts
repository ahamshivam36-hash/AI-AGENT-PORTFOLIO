import {
  formatINR,
  isValidCalendarDate,
  parseINR,
  sanitizeCellText,
} from "../shared/format.js";
import {
  ALLOWED_STATUSES,
  AsOfDateSchema,
  FindExceptionsOutputSchema,
  REQUIRED_COLUMNS,
  type ExceptionItem,
  type NormalizedRow,
} from "../shared/schema.js";
import type { ParsedSheetSuccess, RawSpreadsheetRow } from "./parser.js";

const STATUS_LOOKUP = new Map<string, (typeof ALLOWED_STATUSES)[number]>(
  ALLOWED_STATUSES.map((status) => [status.toLowerCase(), status])
);

export function normalizeStatus(
  raw: string
): (typeof ALLOWED_STATUSES)[number] | null {
  const cleaned = sanitizeCellText(raw, 40).toLowerCase();
  if (!cleaned) return null;
  return STATUS_LOOKUP.get(cleaned) ?? null;
}

export function parseDueDate(rawVal: unknown): {
  isoDate: string | null;
  rawText: string;
} {
  if (rawVal === null || rawVal === undefined) {
    return { isoDate: null, rawText: "" };
  }
  if (rawVal instanceof Date) {
    if (Number.isNaN(rawVal.getTime())) {
      return { isoDate: null, rawText: "Invalid Date" };
    }
    const yyyy = rawVal.getUTCFullYear();
    const mm = String(rawVal.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(rawVal.getUTCDate()).padStart(2, "0");
    const iso = `${yyyy}-${mm}-${dd}`;
    return isValidCalendarDate(iso)
      ? { isoDate: iso, rawText: iso }
      : { isoDate: null, rawText: iso };
  }
  if (typeof rawVal === "number") {
    if (Number.isFinite(rawVal) && rawVal > 20000 && rawVal < 80000) {
      const utcMs = Math.round((rawVal - 25569) * 86400 * 1000);
      const dt = new Date(utcMs);
      const yyyy = dt.getUTCFullYear();
      const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
      const dd = String(dt.getUTCDate()).padStart(2, "0");
      const iso = `${yyyy}-${mm}-${dd}`;
      if (isValidCalendarDate(iso)) {
        return { isoDate: iso, rawText: iso };
      }
    }
    return { isoDate: null, rawText: String(rawVal) };
  }

  const rawText = sanitizeCellText(rawVal, 40);
  if (!rawText) {
    return { isoDate: null, rawText: "" };
  }
  const normalized = rawText.replace(/\//g, "-");
  if (isValidCalendarDate(normalized)) {
    return { isoDate: normalized, rawText };
  }
  return { isoDate: null, rawText };
}

function buildHeaderLookup(headers: string[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const h of headers) {
    const key = h.trim().toLowerCase();
    if (!map.has(key)) {
      map.set(key, h);
    }
  }
  return map;
}

function getCellByRequiredColumn(
  row: RawSpreadsheetRow,
  headerLookup: Map<string, string>,
  requiredColumn: string
): unknown {
  const actualHeader = headerLookup.get(requiredColumn.toLowerCase());
  if (!actualHeader) return "";
  return row.cellsByHeader[actualHeader] ?? "";
}

export interface ValidationOutcome {
  output: {
    ok: boolean;
    requiredColumns: string[];
    missingColumns: string[];
    detectedHeaders: string[];
    totalRows: number;
    validRows: number;
    invalidDateCells: number;
    invalidAmountCells: number;
    errorCode?: "MISSING_COLUMNS" | "EMPTY_SHEET";
    errorMessage?: string;
  };
  normalizedRows: NormalizedRow[];
}

export function validateAndNormalizeSheet(
  parsed: ParsedSheetSuccess
): ValidationOutcome {
  const headerLookup = buildHeaderLookup(parsed.headers);
  const missingColumns = REQUIRED_COLUMNS.filter(
    (col) => !headerLookup.has(col.toLowerCase())
  );

  if (missingColumns.length > 0) {
    return {
      output: {
        ok: false,
        requiredColumns: [...REQUIRED_COLUMNS],
        missingColumns: [...missingColumns],
        detectedHeaders: parsed.headers,
        totalRows: parsed.rawRows.length,
        validRows: 0,
        invalidDateCells: 0,
        invalidAmountCells: 0,
        errorCode: "MISSING_COLUMNS",
        errorMessage: `Missing required columns: ${missingColumns.join(", ")}`,
      },
      normalizedRows: [],
    };
  }

  if (parsed.rawRows.length === 0) {
    return {
      output: {
        ok: false,
        requiredColumns: [...REQUIRED_COLUMNS],
        missingColumns: [],
        detectedHeaders: parsed.headers,
        totalRows: 0,
        validRows: 0,
        invalidDateCells: 0,
        invalidAmountCells: 0,
        errorCode: "EMPTY_SHEET",
        errorMessage: "Spreadsheet contains headers but zero task rows.",
      },
      normalizedRows: [],
    };
  }

  let invalidDateCells = 0;
  let invalidAmountCells = 0;

  const normalizedRows: NormalizedRow[] = parsed.rawRows.map((raw) => {
    const taskId = sanitizeCellText(
      getCellByRequiredColumn(raw, headerLookup, "Task ID"),
      40
    );
    const task = sanitizeCellText(
      getCellByRequiredColumn(raw, headerLookup, "Task"),
      140
    );
    const owner = sanitizeCellText(
      getCellByRequiredColumn(raw, headerLookup, "Owner"),
      80
    );

    const rawDue = getCellByRequiredColumn(raw, headerLookup, "Due date");
    const { isoDate, rawText: dueDateRaw } = parseDueDate(rawDue);
    if (isoDate === null) {
      invalidDateCells += 1;
    }

    const status = sanitizeCellText(
      getCellByRequiredColumn(raw, headerLookup, "Status"),
      40
    );
    const normalizedStatus = normalizeStatus(status);

    const rawBudget = getCellByRequiredColumn(raw, headerLookup, "Budget");
    const budgetInr = parseINR(rawBudget);
    const budgetRaw = sanitizeCellText(rawBudget, 40);

    const rawActual = getCellByRequiredColumn(raw, headerLookup, "Actual");
    const actualInr = parseINR(rawActual);
    const actualRaw = sanitizeCellText(rawActual, 40);

    if (budgetInr === null || actualInr === null) {
      invalidAmountCells += 1;
    }

    return {
      rowNumber: raw.rowNumber,
      taskId,
      task,
      owner,
      dueDate: isoDate,
      dueDateRaw,
      status,
      normalizedStatus,
      budgetInr,
      budgetRaw,
      actualInr,
      actualRaw,
    };
  });

  return {
    output: {
      ok: true,
      requiredColumns: [...REQUIRED_COLUMNS],
      missingColumns: [],
      detectedHeaders: parsed.headers,
      totalRows: normalizedRows.length,
      validRows: normalizedRows.length,
      invalidDateCells,
      invalidAmountCells,
    },
    normalizedRows,
  };
}

export function findExceptions(rows: NormalizedRow[], asOfDate: string) {
  const validAsOf = AsOfDateSchema.parse(asOfDate);

  const idOccurrences = new Map<string, number[]>();
  for (const row of rows) {
    const normalizedId = row.taskId.trim().toUpperCase();
    if (!normalizedId) continue;
    const list = idOccurrences.get(normalizedId);
    if (list) {
      list.push(row.rowNumber);
    } else {
      idOccurrences.set(normalizedId, [row.rowNumber]);
    }
  }

  const exceptions: ExceptionItem[] = [];
  const countsByRule = {
    missing_owner: 0,
    invalid_or_missing_date: 0,
    overdue_not_done: 0,
    actual_over_budget: 0,
    duplicate_id: 0,
    unknown_status: 0,
  };

  let cleanRowCount = 0;
  let totalBudgetInr = 0;
  let totalActualInr = 0;

  for (const row of rows) {
    if (row.budgetInr !== null) {
      totalBudgetInr = Math.round((totalBudgetInr + row.budgetInr) * 100) / 100;
    }
    if (row.actualInr !== null) {
      totalActualInr = Math.round((totalActualInr + row.actualInr) * 100) / 100;
    }

    const rowExceptionsStart = exceptions.length;
    const displayId = row.taskId || `Row ${row.rowNumber}`;

    if (row.owner.trim() === "") {
      countsByRule.missing_owner += 1;
      exceptions.push({
        id: `r${row.rowNumber}-missing_owner`,
        ruleId: "missing_owner",
        ruleLabel: "Missing owner",
        severity: "medium",
        rowNumber: row.rowNumber,
        taskId: row.taskId,
        task: row.task,
        field: "Owner",
        detail: `Owner is missing for ${displayId}.`,
      });
    }

    if (row.dueDate === null) {
      countsByRule.invalid_or_missing_date += 1;
      exceptions.push({
        id: `r${row.rowNumber}-invalid_or_missing_date`,
        ruleId: "invalid_or_missing_date",
        ruleLabel: "Invalid or missing date",
        severity: "high",
        rowNumber: row.rowNumber,
        taskId: row.taskId,
        task: row.task,
        field: "Due date",
        detail: row.dueDateRaw
          ? `Due date "${row.dueDateRaw}" is not a valid YYYY-MM-DD calendar date.`
          : "Due date is missing.",
      });
    } else if (row.dueDate < validAsOf && row.normalizedStatus !== "Done") {
      countsByRule.overdue_not_done += 1;
      exceptions.push({
        id: `r${row.rowNumber}-overdue_not_done`,
        ruleId: "overdue_not_done",
        ruleLabel: "Overdue and not done",
        severity: "high",
        rowNumber: row.rowNumber,
        taskId: row.taskId,
        task: row.task,
        field: "Due date",
        detail: `Due ${row.dueDate} is overdue as of ${validAsOf} (Status: ${row.status || "blank"}).`,
      });
    }

    if (
      row.budgetInr !== null &&
      row.actualInr !== null &&
      row.actualInr > row.budgetInr
    ) {
      const overrunInr =
        Math.round((row.actualInr - row.budgetInr) * 100) / 100;
      countsByRule.actual_over_budget += 1;
      exceptions.push({
        id: `r${row.rowNumber}-actual_over_budget`,
        ruleId: "actual_over_budget",
        ruleLabel: "Actual over budget",
        severity: "high",
        rowNumber: row.rowNumber,
        taskId: row.taskId,
        task: row.task,
        field: "Actual",
        detail: `Actual ${formatINR(row.actualInr)} exceeds Budget ${formatINR(row.budgetInr)} by ${formatINR(overrunInr)}.`,
        budgetInr: row.budgetInr,
        actualInr: row.actualInr,
        overrunInr,
      });
    }

    const normId = row.taskId.trim().toUpperCase();
    const matchingRows = normId ? idOccurrences.get(normId) : undefined;
    if (matchingRows && matchingRows.length > 1) {
      countsByRule.duplicate_id += 1;
      exceptions.push({
        id: `r${row.rowNumber}-duplicate_id`,
        ruleId: "duplicate_id",
        ruleLabel: "Duplicate ID",
        severity: "high",
        rowNumber: row.rowNumber,
        taskId: row.taskId,
        task: row.task,
        field: "Task ID",
        detail: `Duplicate Task ID "${row.taskId}" appears on rows ${matchingRows.join(", ")}.`,
      });
    }

    if (row.normalizedStatus === null) {
      countsByRule.unknown_status += 1;
      exceptions.push({
        id: `r${row.rowNumber}-unknown_status`,
        ruleId: "unknown_status",
        ruleLabel: "Unknown status",
        severity: "medium",
        rowNumber: row.rowNumber,
        taskId: row.taskId,
        task: row.task,
        field: "Status",
        detail: row.status
          ? `Status "${row.status}" is not allowed (expected Todo, In Progress, Blocked, or Done).`
          : "Status is missing (expected Todo, In Progress, Blocked, or Done).",
      });
    }

    if (exceptions.length === rowExceptionsStart) {
      cleanRowCount += 1;
    }
  }

  let highCount = 0;
  let mediumCount = 0;
  for (const ex of exceptions) {
    if (ex.severity === "high") highCount += 1;
    else mediumCount += 1;
  }

  return FindExceptionsOutputSchema.parse({
    asOfDate: validAsOf,
    totalRows: rows.length,
    validRows: cleanRowCount,
    exceptionCount: exceptions.length,
    highCount,
    mediumCount,
    totalBudgetInr,
    totalActualInr,
    truncatedForPrompt: false,
    exceptions,
    countsByRule,
  });
}
