import { Link } from "react-router-dom";
import {
  ArrowDownIcon,
  ArrowRightIcon,
  CheckBadgeIcon,
  ExclamationTriangleIcon,
  PlayIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { RULE_DEFINITIONS } from "@shared/schema";

const PIPELINE_STEPS = [
  {
    step: 1,
    name: "read_sheet",
    schema: "ReadSheetArgs -> ReadSheetOutput",
    detail:
      "Validates extension, file size (<= 2 MB), and binary signature before reading worksheet headers and row count via ExcelJS.",
  },
  {
    step: 2,
    name: "validate_rows",
    schema: "ValidateRowsArgs -> ValidateRowsOutput",
    detail:
      "Confirms all 7 required columns exist, rejects empty sheets, normalizes INR (₹) currency strings, and checks real calendar dates.",
  },
  {
    step: 3,
    name: "find_exceptions",
    schema: "FindExceptionsArgs(as_of_date) -> FindExceptionsOutput",
    detail:
      "Executes rules R1–R6 strictly in TypeScript against the selected As-of date and returns only flagged exceptions plus totals.",
  },
  {
    step: 4,
    name: "write_status_note",
    schema: "WriteStatusNoteArgs -> WriteStatusNoteOutput",
    detail:
      "Groq openai/gpt-oss-120b (temp = 0) drafts a concise Markdown note verified against computed counts, Task IDs, date, and INR figures.",
  },
] as const;

const GUARANTEES = [
  {
    title: "Code computes; the model summarizes",
    body: "All six audit rules, overdue date comparisons, and INR totals run in TypeScript functions—never delegated to prompt instructions.",
  },
  {
    title: "Strict Zod boundary validation",
    body: "Every tool argument and return payload is parsed through Zod schemas before advancing the loop.",
  },
  {
    title: "Cell text quarantined as inert data",
    body: "Control characters are stripped, cell strings are length-capped, and exception payloads are wrapped with explicit non-instruction framing.",
  },
  {
    title: "Under 6,000 tokens per request",
    body: "Clean rows stay on the server. Only compact computed exceptions and totals enter the Groq context window.",
  },
  {
    title: "Honest non-LLM template fallback",
    body: "If GROQ_API_KEY is missing, Groq fails, or rate limits hit, a deterministic template writes the status note and the log explicitly labels it non-LLM.",
  },
] as const;

export function OverviewPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      {/* First Viewport: Asymmetric Boundary Ledger */}
      <section className="grid grid-cols-1 gap-8 border-b border-[var(--border-subtle)] pb-12 lg:grid-cols-12 lg:items-start lg:gap-10">
        <div className="lg:col-span-6 space-y-6">
          <h1 className="text-3xl font-bold tracking-[-0.025em] leading-[1.12] text-[var(--text-primary)] sm:text-4xl lg:text-[2.6rem]">
            Code checks every spreadsheet row. The model writes only from verified exceptions.
          </h1>

          <p className="max-w-[60ch] text-base leading-relaxed text-[var(--text-secondary)]">
            Exception Desk audits <span className="font-mono-data text-sm">.xlsx</span> and{" "}
            <span className="font-mono-data text-sm">.csv</span> project task trackers
            (<span className="font-medium text-[var(--text-primary)]">Task ID, Task, Owner, Due date, Status, Budget, Actual</span> in INR ₹).
            Deterministic TypeScript rules flag every discrepancy with row provenance, while a bounded Groq tool-calling loop formats only flagged results into an editable status note.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/run"
              className={cn(buttonVariants({ variant: "primary", size: "lg" }), "no-underline")}
            >
              <PlayIcon className="h-4.5 w-4.5" aria-hidden="true" />
              <span>Try it</span>
            </Link>
            <a
              href="#rules"
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), "no-underline")}
            >
              <ArrowDownIcon className="h-4 w-4" aria-hidden="true" />
              <span>Inspect the 6 rules</span>
            </a>
          </div>
        </div>

        {/* Right: Illustrative Three-Stage Boundary Specimen */}
        <div className="lg:col-span-6">
          <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3">
              <span className="text-sm font-semibold text-[var(--text-primary)]">
                Execution Boundary Specimen
              </span>
              <Badge variant="neutral">Illustrative trace — run live on /run</Badge>
            </div>

            <div className="divide-y divide-[var(--border-subtle)] text-sm">
              <div className="p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">
                    1. Spreadsheet Row Input
                  </span>
                  <span className="font-mono-data text-xs text-[var(--text-muted)]">
                    Row 6 · TASK-205
                  </span>
                </div>
                <p className="font-mono-data text-xs leading-relaxed text-[var(--text-secondary)]">
                  Owner: Rohan Kulkarni · Due: 2026-12-18 · Status: In Progress · Budget: ₹1,20,000 · Actual: ₹1,58,500
                </p>
              </div>

              <div className="p-4 space-y-2 bg-[var(--bg-canvas)]/45">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                    <ExclamationTriangleIcon
                      className="h-4 w-4 text-[var(--sev-high-text)]"
                      aria-hidden="true"
                    />
                    2. Deterministic Rule Output (TypeScript)
                  </span>
                  <Badge variant="high">High · R4</Badge>
                </div>
                <p className="text-[var(--text-secondary)]">
                  Actual <span className="font-mono-data font-medium text-[var(--text-primary)]">₹1,58,500</span>{" "}
                  exceeds Budget <span className="font-mono-data font-medium text-[var(--text-primary)]">₹1,20,000</span>{" "}
                  by <span className="font-mono-data font-semibold text-[var(--sev-high-text)]">₹38,500</span>. Clean rows omitted from prompt.
                </p>
              </div>

              <div className="p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                    <CheckBadgeIcon
                      className="h-4 w-4 text-[var(--accent-primary)]"
                      aria-hidden="true"
                    />
                    3. Verified Agent Status Note
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="llm">LLM Tool Call</Badge>
                    <Badge variant="ok">Verified</Badge>
                  </div>
                </div>
                <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-3 py-2 font-mono-data text-xs leading-relaxed text-[var(--text-primary)]">
                  As of 2026-12-07 · TASK-205 overran ₹1,20,000 budget by ₹38,500. Payload: 418 / 6,000 tokens.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Six Deterministic Rules */}
      <section id="rules" className="scroll-mt-20 border-b border-[var(--border-subtle)] py-12 space-y-5">
        <div className="space-y-2">
          <h2 className="text-2xl font-bold tracking-[-0.02em] text-[var(--text-primary)]">
            Six deterministic rules
          </h2>
          <p className="max-w-[70ch] text-sm leading-relaxed text-[var(--text-secondary)]">
            Every row is evaluated in code against the required columns and your chosen{" "}
            <span className="font-medium text-[var(--text-primary)]">As of date</span>. Clean rows pass silently; failing rows emit row-numbered exceptions.
          </p>
        </div>

        {/* Mobile stacked rule specification (no horizontal scroll needed) */}
        <div className="sm:hidden overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
          {RULE_DEFINITIONS.map((rule) => (
            <div key={rule.id} className="p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono-data text-xs font-semibold text-[var(--accent-tint-text)]">
                    {rule.code}
                  </span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {rule.label}
                  </span>
                </div>
                <Badge variant={rule.defaultSeverity}>
                  {rule.defaultSeverity === "high" ? "High" : "Medium"}
                </Badge>
              </div>
              <p className="text-sm text-[var(--text-secondary)]">
                {rule.condition}
              </p>
              <p className="font-mono-data text-xs text-[var(--text-muted)]">
                {rule.exampleTrigger}
              </p>
            </div>
          ))}
        </div>

        <div className="hidden sm:block overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-16">Code</TableHead>
                <TableHead className="min-w-44">Rule</TableHead>
                <TableHead className="w-28">Severity</TableHead>
                <TableHead className="min-w-64">Deterministic Condition</TableHead>
                <TableHead className="min-w-56">Example Trigger</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {RULE_DEFINITIONS.map((rule) => (
                <TableRow key={rule.id}>
                  <TableCell className="font-mono-data text-xs font-semibold text-[var(--accent-tint-text)]">
                    {rule.code}
                  </TableCell>
                  <TableCell className="font-semibold text-[var(--text-primary)]">
                    {rule.label}
                  </TableCell>
                  <TableCell>
                    <Badge variant={rule.defaultSeverity}>
                      {rule.defaultSeverity === "high" ? "High" : "Medium"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-[var(--text-secondary)]">
                    {rule.condition}
                  </TableCell>
                  <TableCell className="font-mono-data text-xs text-[var(--text-secondary)]">
                    {rule.exampleTrigger}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      {/* Section 3: Four-Tool Pipeline & Engineering Guardrails */}
      <section className="pt-12 space-y-6">
        <div className="space-y-2">
          <h2 className="text-2xl font-bold tracking-[-0.02em] text-[var(--text-primary)]">
            Four-tool agent contract and guardrails
          </h2>
          <p className="max-w-[70ch] text-sm leading-relaxed text-[var(--text-secondary)]">
            Groq <span className="font-mono-data text-xs">openai/gpt-oss-120b</span> runs at{" "}
            <span className="font-mono-data text-xs">temperature = 0</span> inside a capped 6-step loop, with every boundary checked in TypeScript.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Ordered 4-step pipeline list */}
          <div className="lg:col-span-7 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]">
              Ordered Tool Pipeline
            </div>
            <ol className="divide-y divide-[var(--border-subtle)]">
              {PIPELINE_STEPS.map((item) => (
                <li key={item.name} className="flex gap-3.5 p-4">
                  <span className="font-mono-data inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-primary)]">
                    {item.step}
                  </span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-data text-sm font-semibold text-[var(--text-primary)]">
                        {item.name}
                      </span>
                      <span className="font-mono-data text-xs text-[var(--text-muted)]">
                        {item.schema}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                      {item.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* 5 Engineering Guarantees */}
          <div className="lg:col-span-5 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]">
              <ShieldCheckIcon className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>Verification &amp; Safety Guarantees</span>
            </div>
            <ul className="divide-y divide-[var(--border-subtle)]">
              {GUARANTEES.map((g) => (
                <li key={g.title} className="p-4 space-y-1">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {g.title}
                  </p>
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    {g.body}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <p className="text-base font-semibold text-[var(--text-primary)]">
              Ready to inspect Clean, Messy, and Broken sheets live?
            </p>
            <p className="text-sm text-[var(--text-secondary)]">
              Run prebuilt sample trackers with a fixed As-of date or upload your own .xlsx / .csv file.
            </p>
          </div>
          <Link
            to="/run"
            className={cn(buttonVariants({ variant: "primary", size: "lg" }), "shrink-0 no-underline")}
          >
            <span>Open /run workbench</span>
            <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
