# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React + TypeScript + Vite, Tailwind CSS, shadcn/ui, `@heroicons/react` only (frontend); Node + Express + TypeScript (backend) in a single client+server monorepo. ExcelJS for parsing `.xlsx` and `.csv` spreadsheets; Zod for validating every API payload, tool argument, and tool output; Groq `openai/gpt-oss-120b` at `temperature = 0` with tool calling via server-side `GROQ_API_KEY` in `.env`. Template-note fallback triggers on both missing `GROQ_API_KEY` and runtime API or rate-limit failures, accompanied by an explicit status banner.

## Users

- **Primary evaluator (technical interviewer):** Reviewing the repository on GitHub and running it locally to inspect clean code, deterministic tool separation, Zod schema validation, bounded agent steps, prompt-injection resilience, token discipline, tests runnable without an API key, and UX polish.
- **Domain user (project / operations lead):** Auditing a project task tracker spreadsheet (`Task ID`, `Task`, `Owner`, `Due date`, `Status`, `Budget`, `Actual`) to isolate schedule, ownership, budget, and data-integrity exceptions and produce a crisp status note.

## Product Purpose

Exception Desk reads a `.xlsx` or `.csv` project task tracker, runs deterministic code rules to flag every exception with row-level provenance, and uses a bounded LLM agent (with deterministic fallback) to summarize only the computed findings into an editable status note. Success means proving reliable, verifiable tool use and graceful error handling in a small, transparent codebase.

## Positioning

Unlike generic "chat with your spreadsheet" wrappers that dump raw rows into a prompt and trust the model to spot problems, Exception Desk separates deterministic validation from language synthesis: 100% of exception rules execute in TypeScript code, cell strings are quarantined as untrusted data rather than instructions, only compact computed exceptions (staying under 6,000 tokens per request) reach the LLM, and every figure, count, and Task ID in the generated status note is verified against the computed results.

## Operating Context

- **Source artifact:** Project task tracker spreadsheets (`.xlsx` and `.csv`) with required columns: `Task ID`, `Task`, `Owner`, `Due date`, `Status`, `Budget`, `Actual`. All budget and actual figures are denominated and formatted in Indian Rupees (`INR` / `₹`).
- **Evaluation reference date:** An explicit `"As of" date` field (`YYYY-MM-DD`, defaulting to today) governs overdue checks (`Due date < As of date` and `Status != Done`) and is stated explicitly in every generated status note. Sample runs lock to the fixed date `2026-12-07` so results stay reproducible, and tests pass explicit dates.
- **Two-route workflow:** `/` explains the product mechanism, the six deterministic rules, and guarantees before launching the user into `/run`; `/run` handles sample selection or file upload, sets or displays the `"As of" date`, streams the bounded tool-call log, presents the exceptions table (severity, row number, task ID, rule, detail in `₹`), and provides an editable status note with copy and download.
- **Deterministic tool chain:** `read_sheet` -> `validate_rows` -> `find_exceptions` -> `write_status_note` (using real Groq tool calling at `temperature = 0`). When the template fallback runs instead, the log explicitly labels it as a non-LLM `template_fallback` step rather than an LLM step.
- **Zero-key local testability:** Sample files (`clean`, `messy`, `broken`) and all rule/error unit & integration tests run cleanly without `GROQ_API_KEY`.

## Capabilities and Constraints

- **Deterministic rules (never evaluated by the LLM):**
  1. Missing owner
  2. Invalid or missing due date
  3. Overdue and not done (evaluated against explicit `"As of" date`)
  4. Actual over budget (all budget and actual amounts in INR `₹`)
  5. Duplicate Task ID
  6. Unknown status
- **Agent & safety boundaries:**
  - Validate every tool argument and output with Zod.
  - Bound maximum agent steps.
  - Treat cell text strictly as inert data (never as instructions).
  - Send computed exceptions/summary metrics—never the entire raw sheet—and stay under 6,000 tokens per request.
  - Cross-check all counts, Task IDs, INR (`₹`) figures, and the `"As of" date` in the status note against computed results.
  - Fall back to a deterministic template note if `GROQ_API_KEY` is missing, Groq fails, or rate limits trigger, and label the fallback explicitly as a non-LLM step in the tool-call log.
- **Required UI states on `/run`:** `empty`, `running`, `wrong file type`, `missing columns`, `empty sheet`, `file too large`, `no exceptions`, `API failure` (template fallback active), and exceptions found.
- **Required visual & delivery constraints:** Responsive, accessible, light and dark mode; `@heroicons/react` only (no other icon libraries); `.env.example`, `.gitignore` covering `.env`, fictional `clean` / `messy` / `broken` sample spreadsheets, tests for every rule and error case, and a `README` with Mermaid diagram, example output, limitations, and setup.

## Brand Commitments

- **Product name:** Exception Desk
- **Framing:** Dual-clarity technical desk—transparent about deterministic rules, bounded tool calls, and verification guarantees without drowning the operational workflow.
- **Iconography:** `@heroicons/react` only.

## Evidence on Hand

- Fictional sample task trackers (`clean`, `messy`, `broken`) will be authored directly in the repository for reproducible testing and live evaluation.
- No live customer data, external benchmarks, or production metrics exist; none may be fabricated.

## Product Principles

1. **Code computes; language summarizes:** Business rules, severity assignment, and numeric totals live strictly in tested TypeScript functions, never in prompt instructions.
2. **Verify everything crossing a boundary:** Spreadsheet headers/cells, LLM tool arguments, LLM outputs, and status note figures are checked against Zod schemas and computed truth.
3. **Quarantine untrusted cell content:** Spreadsheet strings are treated as inert data payloads and never executed as prompt instructions.
4. **Stay observable and recoverable:** Every tool call, fallback event, and validation failure surfaces clearly with actionable status rather than silent degradation.
5. **Keep it small and readable:** Every abstraction should earn its place for a human code reviewer reading the repository end-to-end.

## Accessibility & Inclusion

- Light and dark mode support across both routes with accessible text contrast, keyboard-navigable controls, semantic table markup, and screen-reader-friendly status/error announcements.
