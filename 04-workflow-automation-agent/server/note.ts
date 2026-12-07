import type { z } from "zod";
import { formatINR, normalizeNumericString } from "../shared/format.js";
import type {
  FindExceptionsOutputSchema,
  NormalizedRow,
  WriteStatusNoteArgsSchema,
} from "../shared/schema.js";

type FindExceptionsResult = z.infer<typeof FindExceptionsOutputSchema>;
type WriteStatusNoteArgs = z.infer<typeof WriteStatusNoteArgsSchema>;

export function buildTemplateStatusNote(params: {
  filename: string;
  asOfDate: string;
  result: FindExceptionsResult;
}): string {
  const { filename, asOfDate, result } = params;
  const totalBudget = formatINR(result.totalBudgetInr);
  const totalActual = formatINR(result.totalActualInr);

  if (result.exceptionCount === 0) {
    return [
      `## Status Note — ${filename}`,
      `**As of ${asOfDate}** · **0 exceptions** across **${result.totalRows} tasks** (${result.validRows} clean rows).`,
      `Total tracked budget: **${totalBudget}** · Total actual spend: **${totalActual}**.`,
      "",
      `All tasks have assigned owners, valid due dates on or after ${asOfDate} (or status Done), unique Task IDs, recognized statuses, and actual spend within allocated INR budgets. No corrective action required.`,
    ].join("\n");
  }

  const lines: string[] = [
    `## Status Note — ${filename}`,
    `**As of ${asOfDate}** · **${result.exceptionCount} exceptions** (${result.highCount} high, ${result.mediumCount} medium) across **${result.totalRows} tasks** (${result.validRows} clean rows).`,
    `Total tracked budget: **${totalBudget}** · Total actual spend: **${totalActual}**.`,
    "",
    "### Flagged Exceptions",
  ];

  const displayCap = 25;
  const items = result.exceptions.slice(0, displayCap);
  for (const item of items) {
    const taskTag = item.taskId || `Row ${item.rowNumber}`;
    lines.push(
      `- **[${item.severity.toUpperCase()}] Row ${item.rowNumber} (${taskTag}) — ${item.ruleLabel}:** ${item.detail}`
    );
  }
  if (result.exceptions.length > displayCap) {
    lines.push(
      `- ...and ${result.exceptions.length - displayCap} additional flagged exception(s) shown in the table.`
    );
  }

  lines.push("", "### Recommended Next Steps");
  if (result.countsByRule.duplicate_id > 0) {
    lines.push(
      `- Deduplicate Task IDs (${result.countsByRule.duplicate_id} flagged row(s)) before the next tracking sync.`
    );
  }
  if (result.countsByRule.actual_over_budget > 0) {
    lines.push(
      `- Review INR budget overruns (${result.countsByRule.actual_over_budget} task(s)) with finance and project leads.`
    );
  }
  if (result.countsByRule.overdue_not_done > 0) {
    lines.push(
      `- Re-baseline or close overdue tasks (${result.countsByRule.overdue_not_done} task(s)) relative to ${asOfDate}.`
    );
  }
  if (result.countsByRule.invalid_or_missing_date > 0) {
    lines.push(
      `- Correct missing or invalid due dates (${result.countsByRule.invalid_or_missing_date} task(s)) using YYYY-MM-DD format.`
    );
  }
  if (result.countsByRule.missing_owner > 0) {
    lines.push(
      `- Assign named owners to unowned tasks (${result.countsByRule.missing_owner} task(s)).`
    );
  }
  if (result.countsByRule.unknown_status > 0) {
    lines.push(
      `- Standardize non-standard statuses (${result.countsByRule.unknown_status} task(s)) to Todo, In Progress, Blocked, or Done.`
    );
  }

  return lines.join("\n");
}

function buildAllowedAmountsSet(
  computed: FindExceptionsResult,
  allRows: NormalizedRow[]
): Set<number> {
  const allowed = new Set<number>([
    0,
    Math.round(computed.totalBudgetInr * 100) / 100,
    Math.round(computed.totalActualInr * 100) / 100,
    Math.round(Math.abs(computed.totalActualInr - computed.totalBudgetInr) * 100) /
      100,
  ]);

  let totalOverrun = 0;
  for (const row of allRows) {
    if (row.budgetInr !== null) allowed.add(row.budgetInr);
    if (row.actualInr !== null) allowed.add(row.actualInr);
    if (row.budgetInr !== null && row.actualInr !== null) {
      const diff = Math.round(Math.abs(row.actualInr - row.budgetInr) * 100) / 100;
      allowed.add(diff);
      if (row.actualInr > row.budgetInr) {
        totalOverrun = Math.round((totalOverrun + diff) * 100) / 100;
      }
    }
  }
  allowed.add(totalOverrun);

  for (const ex of computed.exceptions) {
    if (ex.budgetInr !== undefined) allowed.add(ex.budgetInr);
    if (ex.actualInr !== undefined) allowed.add(ex.actualInr);
    if (ex.overrunInr !== undefined) allowed.add(ex.overrunInr);
  }

  return allowed;
}

export function verifyStatusNote(
  args: WriteStatusNoteArgs,
  computed: FindExceptionsResult,
  allRows: NormalizedRow[]
): { verified: boolean; errors: string[] } {
  const errors: string[] = [];

  if (args.as_of_date !== computed.asOfDate) {
    errors.push(
      `Note as_of_date "${args.as_of_date}" does not match computed "${computed.asOfDate}".`
    );
  }

  if (!args.status_note_markdown.includes(computed.asOfDate)) {
    errors.push(
      `Status note body must explicitly state the evaluation date "${computed.asOfDate}".`
    );
  }

  if (args.reported_exception_count !== computed.exceptionCount) {
    errors.push(
      `reported_exception_count (${args.reported_exception_count}) does not match computed (${computed.exceptionCount}).`
    );
  }
  if (args.reported_high_count !== computed.highCount) {
    errors.push(
      `reported_high_count (${args.reported_high_count}) does not match computed (${computed.highCount}).`
    );
  }
  if (args.reported_medium_count !== computed.mediumCount) {
    errors.push(
      `reported_medium_count (${args.reported_medium_count}) does not match computed (${computed.mediumCount}).`
    );
  }

  const markdown = args.status_note_markdown;

  if (
    computed.exceptionCount > 0 &&
    /\b(?:0|zero|no)\s+exceptions?\b/i.test(markdown)
  ) {
    errors.push(
      `Note falsely claims zero/no exceptions when ${computed.exceptionCount} exceptions exist.`
    );
  }

  const exceptionCountMentions = [
    ...markdown.matchAll(/\b(\d+)\s+(?:total\s+)?exceptions?\b/gi),
  ];
  for (const match of exceptionCountMentions) {
    const stated = Number(match[1]);
    if (Number.isFinite(stated) && stated !== computed.exceptionCount) {
      errors.push(
        `Note states "${match[0]}" but computed exception count is ${computed.exceptionCount}.`
      );
    }
  }

  const knownTaskIds = new Set(
    allRows
      .map((r) => r.taskId.trim().toUpperCase())
      .filter((id) => id.length > 0)
  );

  for (const cited of args.cited_task_ids) {
    const norm = cited.trim().toUpperCase();
    if (norm && !knownTaskIds.has(norm)) {
      errors.push(`Cited Task ID "${cited}" does not exist in the spreadsheet.`);
    }
  }

  const mentionedIds = [...markdown.matchAll(/\b[A-Z]{2,10}-\d{1,6}\b/g)];
  for (const match of mentionedIds) {
    const id = match[0].toUpperCase();
    if (!knownTaskIds.has(id)) {
      errors.push(
        `Task ID "${match[0]}" mentioned in note does not exist in the spreadsheet.`
      );
    }
  }

  const allowedAmounts = buildAllowedAmountsSet(computed, allRows);
  const currencyMatches = [
    ...markdown.matchAll(/(?:₹|INR\s*|Rs\.?\s*)([\d,]+(?:\.\d{1,2})?)/gi),
  ];
  for (const match of currencyMatches) {
    const rawNum = match[1];
    if (!rawNum) continue;
    const parsed = normalizeNumericString(rawNum);
    if (parsed !== null && !allowedAmounts.has(parsed)) {
      errors.push(
        `INR figure "${match[0]}" does not match any computed budget, actual, overrun, or total.`
      );
    }
  }

  return {
    verified: errors.length === 0,
    errors,
  };
}
