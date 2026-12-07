import { z } from "zod";
import { isValidCalendarDate } from "./format.js";

export const REQUIRED_COLUMNS = [
  "Task ID",
  "Task",
  "Owner",
  "Due date",
  "Status",
  "Budget",
  "Actual",
] as const;

export const ALLOWED_STATUSES = [
  "Todo",
  "In Progress",
  "Blocked",
  "Done",
] as const;

export const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_ROWS = 2000;
export const MAX_PROMPT_TOKENS = 6000;
export const MAX_AGENT_STEPS = 6;
export const SAMPLE_FIXED_AS_OF_DATE = "2026-12-07";
export const GROQ_MODEL = "openai/gpt-oss-120b";

export const AsOfDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "As-of date must use YYYY-MM-DD format")
  .refine(isValidCalendarDate, "As-of date must be a valid calendar date");

export const RuleIdSchema = z.enum([
  "missing_owner",
  "invalid_or_missing_date",
  "overdue_not_done",
  "actual_over_budget",
  "duplicate_id",
  "unknown_status",
]);

export type RuleId = z.infer<typeof RuleIdSchema>;

export const SeveritySchema = z.enum(["high", "medium"]);
export type Severity = z.infer<typeof SeveritySchema>;

export interface RuleDefinition {
  id: RuleId;
  code: string;
  label: string;
  defaultSeverity: Severity;
  condition: string;
  exampleTrigger: string;
}

export const RULE_DEFINITIONS: readonly RuleDefinition[] = [
  {
    id: "missing_owner",
    code: "R1",
    label: "Missing owner",
    defaultSeverity: "medium",
    condition: "Owner cell is blank or whitespace after trimming.",
    exampleTrigger: 'Owner: "" on TASK-102',
  },
  {
    id: "invalid_or_missing_date",
    code: "R2",
    label: "Invalid or missing date",
    defaultSeverity: "high",
    condition:
      "Due date is empty, unparseable, or not a real calendar date (YYYY-MM-DD / Excel serial).",
    exampleTrigger: 'Due date: "2026-02-30" or blank',
  },
  {
    id: "overdue_not_done",
    code: "R3",
    label: "Overdue and not done",
    defaultSeverity: "high",
    condition:
      'Due date is strictly before the "As of" date while Status is not Done.',
    exampleTrigger: "Due 2026-11-28, Status: In Progress (As of 2026-12-07)",
  },
  {
    id: "actual_over_budget",
    code: "R4",
    label: "Actual over budget",
    defaultSeverity: "high",
    condition: "Actual INR spend exceeds allocated Budget INR.",
    exampleTrigger: "Actual ₹1,45,000 > Budget ₹1,10,000",
  },
  {
    id: "duplicate_id",
    code: "R5",
    label: "Duplicate ID",
    defaultSeverity: "high",
    condition:
      "Task ID appears more than once (case-insensitive trimmed match).",
    exampleTrigger: "TASK-105 appears on rows 6 and 11",
  },
  {
    id: "unknown_status",
    code: "R6",
    label: "Unknown status",
    defaultSeverity: "medium",
    condition:
      "Status is blank or outside Todo, In Progress, Blocked, or Done.",
    exampleTrigger: 'Status: "Pending Review"',
  },
] as const;

export const SampleIdSchema = z.enum(["clean", "messy", "broken"]);
export type SampleId = z.infer<typeof SampleIdSchema>;

export interface SampleDatasetInfo {
  id: SampleId;
  label: string;
  filename: string;
  format: "xlsx" | "csv";
  asOfDate: string;
  description: string;
  expectedOutcome: string;
}

export const SAMPLE_DATASETS: readonly SampleDatasetInfo[] = [
  {
    id: "clean",
    label: "Clean",
    filename: "clean-tracker.xlsx",
    format: "xlsx",
    asOfDate: SAMPLE_FIXED_AS_OF_DATE,
    description: "8 tasks with valid owners, dates, INR budgets, and statuses.",
    expectedOutcome: "0 exceptions",
  },
  {
    id: "messy",
    label: "Messy",
    filename: "messy-tracker.xlsx",
    format: "xlsx",
    asOfDate: SAMPLE_FIXED_AS_OF_DATE,
    description:
      "12 tasks triggering all 6 rules plus an inert prompt-injection cell.",
    expectedOutcome: "Flags all 6 rules",
  },
  {
    id: "broken",
    label: "Broken",
    filename: "broken-tracker.csv",
    format: "csv",
    asOfDate: SAMPLE_FIXED_AS_OF_DATE,
    description: "CSV missing required Due date and Budget columns.",
    expectedOutcome: "Missing columns error",
  },
] as const;

export const NormalizedRowSchema = z.object({
  rowNumber: z.number().int().min(2),
  taskId: z.string(),
  task: z.string(),
  owner: z.string(),
  dueDate: z.string().nullable(),
  dueDateRaw: z.string(),
  status: z.string(),
  normalizedStatus: z.enum(ALLOWED_STATUSES).nullable(),
  budgetInr: z.number().nullable(),
  budgetRaw: z.string(),
  actualInr: z.number().nullable(),
  actualRaw: z.string(),
});
export type NormalizedRow = z.infer<typeof NormalizedRowSchema>;

export const ExceptionItemSchema = z.object({
  id: z.string(),
  ruleId: RuleIdSchema,
  ruleLabel: z.string(),
  severity: SeveritySchema,
  rowNumber: z.number().int().min(2),
  taskId: z.string(),
  task: z.string(),
  field: z.string(),
  detail: z.string(),
  budgetInr: z.number().optional(),
  actualInr: z.number().optional(),
  overrunInr: z.number().optional(),
});
export type ExceptionItem = z.infer<typeof ExceptionItemSchema>;

export const SheetSummarySchema = z.object({
  filename: z.string(),
  fileFormat: z.enum(["xlsx", "csv"]),
  byteSize: z.number().int().nonnegative(),
  sheetName: z.string(),
  headers: z.array(z.string()),
  totalRows: z.number().int().nonnegative(),
  validRows: z.number().int().nonnegative(),
  exceptionCount: z.number().int().nonnegative(),
  highCount: z.number().int().nonnegative(),
  mediumCount: z.number().int().nonnegative(),
  totalBudgetInr: z.number(),
  totalActualInr: z.number(),
  asOfDate: AsOfDateSchema,
});
export type SheetSummary = z.infer<typeof SheetSummarySchema>;

/* ---------- Tool argument & output Zod schemas ---------- */

export const ReadSheetArgsSchema = z
  .object({
    include_header_preview: z.boolean().optional(),
  })
  .strict();

export const ReadSheetOutputSchema = z.object({
  ok: z.boolean(),
  filename: z.string(),
  fileFormat: z.enum(["xlsx", "csv"]),
  byteSize: z.number().int().nonnegative(),
  sheetName: z.string(),
  headers: z.array(z.string()),
  rowCount: z.number().int().nonnegative(),
  errorCode: z
    .enum(["EMPTY_SHEET", "WRONG_FILE_TYPE", "FILE_TOO_LARGE", "PARSE_ERROR"])
    .optional(),
  errorMessage: z.string().optional(),
});

export const ValidateRowsArgsSchema = z
  .object({
    strict_headers: z.boolean().default(true),
  })
  .strict();

export const ValidateRowsOutputSchema = z.object({
  ok: z.boolean(),
  requiredColumns: z.array(z.string()),
  missingColumns: z.array(z.string()),
  detectedHeaders: z.array(z.string()),
  totalRows: z.number().int().nonnegative(),
  validRows: z.number().int().nonnegative(),
  invalidDateCells: z.number().int().nonnegative(),
  invalidAmountCells: z.number().int().nonnegative(),
  errorCode: z.enum(["MISSING_COLUMNS", "EMPTY_SHEET"]).optional(),
  errorMessage: z.string().optional(),
});

export const FindExceptionsArgsSchema = z
  .object({
    as_of_date: AsOfDateSchema,
  })
  .strict();

export const CountsByRuleSchema = z.object({
  missing_owner: z.number().int().nonnegative(),
  invalid_or_missing_date: z.number().int().nonnegative(),
  overdue_not_done: z.number().int().nonnegative(),
  actual_over_budget: z.number().int().nonnegative(),
  duplicate_id: z.number().int().nonnegative(),
  unknown_status: z.number().int().nonnegative(),
});

export const FindExceptionsOutputSchema = z.object({
  asOfDate: AsOfDateSchema,
  totalRows: z.number().int().nonnegative(),
  validRows: z.number().int().nonnegative(),
  exceptionCount: z.number().int().nonnegative(),
  highCount: z.number().int().nonnegative(),
  mediumCount: z.number().int().nonnegative(),
  totalBudgetInr: z.number(),
  totalActualInr: z.number(),
  truncatedForPrompt: z.boolean(),
  exceptions: z.array(ExceptionItemSchema),
  countsByRule: CountsByRuleSchema,
});

export const WriteStatusNoteArgsSchema = z
  .object({
    as_of_date: AsOfDateSchema,
    status_note_markdown: z.string().min(15).max(4500),
    cited_task_ids: z.array(z.string()).default([]),
    reported_exception_count: z.number().int().nonnegative(),
    reported_high_count: z.number().int().nonnegative(),
    reported_medium_count: z.number().int().nonnegative(),
  })
  .strict();

export const WriteStatusNoteOutputSchema = z.object({
  accepted: z.boolean(),
  verified: z.boolean(),
  verificationErrors: z.array(z.string()),
  finalNote: z.string(),
  noteSource: z.enum(["llm", "template_fallback"]),
});

/* ---------- Execution log & API responses ---------- */

export const ToolNameSchema = z.enum([
  "read_sheet",
  "validate_rows",
  "find_exceptions",
  "write_status_note",
  "template_fallback",
]);
export type ToolName = z.infer<typeof ToolNameSchema>;

export const LogActorSchema = z.enum([
  "llm_tool_call",
  "deterministic_code",
  "template_fallback",
]);
export type LogActor = z.infer<typeof LogActorSchema>;

export const ToolLogEntrySchema = z.object({
  step: z.number().int().positive(),
  toolName: ToolNameSchema,
  actor: LogActorSchema,
  isLlmStep: z.boolean(),
  status: z.enum(["running", "ok", "failed", "fallback"]),
  durationMs: z.number().int().nonnegative(),
  argsValid: z.boolean(),
  outputValid: z.boolean(),
  summary: z.string(),
  args: z.unknown().optional(),
  output: z.unknown().optional(),
  promptTokensEstimate: z.number().int().nonnegative().optional(),
});
export type ToolLogEntry = z.infer<typeof ToolLogEntrySchema>;

export const AuditErrorCodeSchema = z.enum([
  "WRONG_FILE_TYPE",
  "FILE_TOO_LARGE",
  "MISSING_COLUMNS",
  "EMPTY_SHEET",
  "PARSE_ERROR",
  "INVALID_REQUEST",
]);
export type AuditErrorCode = z.infer<typeof AuditErrorCodeSchema>;

export const AuditSuccessResponseSchema = z.object({
  ok: z.literal(true),
  runId: z.string(),
  summary: SheetSummarySchema,
  exceptions: z.array(ExceptionItemSchema),
  countsByRule: CountsByRuleSchema,
  statusNote: z.string(),
  noteSource: z.enum(["llm", "template_fallback"]),
  fallbackReason: z.string().optional(),
  verification: z.object({
    verified: z.boolean(),
    warnings: z.array(z.string()),
  }),
  tokenUsage: z.object({
    estimatedPromptTokens: z.number().int().nonnegative(),
    actualPromptTokens: z.number().int().nonnegative().nullable(),
    actualCompletionTokens: z.number().int().nonnegative().nullable(),
    maxBudgetTokens: z.number().int().positive(),
    sentExceptionsCount: z.number().int().nonnegative(),
    omittedValidRowsCount: z.number().int().nonnegative(),
  }),
  toolLog: z.array(ToolLogEntrySchema),
});
export type AuditSuccessResponse = z.infer<typeof AuditSuccessResponseSchema>;

export const AuditErrorResponseSchema = z.object({
  ok: z.literal(false),
  errorCode: AuditErrorCodeSchema,
  message: z.string(),
  details: z
    .object({
      missingColumns: z.array(z.string()).optional(),
      detectedHeaders: z.array(z.string()).optional(),
      maxBytes: z.number().optional(),
      actualBytes: z.number().optional(),
      acceptedTypes: z.array(z.string()).optional(),
    })
    .optional(),
  toolLog: z.array(ToolLogEntrySchema),
});
export type AuditErrorResponse = z.infer<typeof AuditErrorResponseSchema>;

export const AuditResponseSchema = z.discriminatedUnion("ok", [
  AuditSuccessResponseSchema,
  AuditErrorResponseSchema,
]);
export type AuditResponse = z.infer<typeof AuditResponseSchema>;

export const HealthResponseSchema = z.object({
  ok: z.literal(true),
  groqConfigured: z.boolean(),
  model: z.string(),
  maxFileBytes: z.number().int().positive(),
  maxPromptTokens: z.number().int().positive(),
  sampleFixedAsOfDate: AsOfDateSchema,
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const StreamEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("step_started"),
    step: z.number().int().positive(),
    toolName: ToolNameSchema,
    actor: LogActorSchema,
    isLlmStep: z.boolean(),
    label: z.string(),
  }),
  z.object({
    type: z.literal("step_completed"),
    entry: ToolLogEntrySchema,
  }),
  z.object({
    type: z.literal("result"),
    payload: AuditResponseSchema,
  }),
]);
export type StreamEvent = z.infer<typeof StreamEventSchema>;
