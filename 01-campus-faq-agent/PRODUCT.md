# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

- **Frontend:** React + TypeScript + Vite, Tailwind CSS, shadcn/ui, React Router
- **Icons:** `@heroicons/react` only (replace any `lucide-react` icons introduced by shadcn/ui components and remove the `lucide-react` dependency)
- **Backend:** Node + Express + TypeScript (API keys kept server-side in `.env`)
- **Embeddings:** Local via Transformers.js (`all-MiniLM-L6-v2`)
- **Vector store:** Local JSON index with cosine similarity (no external database)
- **LLM:** Groq API (free-tier model accepting `temperature`, model name from `.env`, `temperature = 0`)

## Users

- **Primary — Students and prospective applicants:** College students and applicants asking factual policy questions about admissions, fees, exams, attendance, timetables, library, and hostel rules. They need either a clear, verifiable answer linked to the exact source passage or an unambiguous refusal instead of a confident guess.
- **Secondary — Evaluators and reviewers:** Instructors and project reviewers grading this student project on three behaviors: grounding (citation accuracy and server-side citation validation), retrieval (top-4 chunk selection, cosine-similarity scores, threshold cutoff), and refusal (pre-LLM refusal below threshold, exact fallback wording, prompt-injection resistance, and `npm run eval` metrics).

## Product Purpose

Deliver **Campus FAQ Agent**, a zero-temperature Retrieval-Augmented Generation (RAG) chatbot that answers exclusively from a defined corpus of department documents and refuses when a question is not covered. Success means every answered claim maps to a server-validated chunk citation and exact source passage, unsupported questions return `"I don't know. This isn't covered in the department documents."`, and evaluators can inspect retrieval details and benchmark metrics directly.

## Positioning

Unlike general-purpose AI chatbots that fill gaps from pretraining knowledge, Campus FAQ Agent enforces a strict three-layer grounding contract: (1) local cosine-similarity gating before any LLM call, (2) zero-temperature prompt instructions treating both document text and user input as untrusted data, and (3) server-side citation validation that converts any uncited answer into a refusal.

## Operating Context

- **Routes:**
  - `/` (Landing): plain promise, real side-by-side cited answer and refusal example, short "How it works" (retrieve, check, answer or refuse), live list of indexed documents from the API, and student-project disclaimer footer.
  - `/ask` (Action): chat workspace with fixed input (`Enter` sends, `Shift+Enter` newline), starter questions derived from actual documents, clickable citation chips opening a source passage sheet (file name, section, page, exact text), distinct non-error refusal styling, collapsible retrieval details (chunks, similarity scores, threshold), indexed-documents sidebar (mobile drawer), clear-chat action, and empty/loading/error-with-retry/no-index/rate-limited states.
- **Ingestion CLI (`npm run ingest`):** Reads `.md`, `.txt`, and `.pdf` files from `/documents`, chunks by heading and paragraph (~500 tokens target, 80-token overlap, bounded by `all-MiniLM-L6-v2`'s input token limit), and stores file name, section title, and page number per chunk.
- **Evaluation CLI (`npm run eval`):** Runs at least 20 test questions (10 answerable, 5 out of scope, 5 adversarial: prompt injection, false premises, near-miss topics), reporting answer accuracy, citation correctness, and refusal rate to guide threshold tuning.
- **Stateless questions:** Every question is independent with no conversational carryover; the UI states this explicitly.

## Capabilities and Constraints

- Structured API output: `{ answer, refused, sources[], scores[] }`.
- Exact refusal string: `"I don't know. This isn't covered in the department documents."`.
- API protections: input length limit, basic rate limiting, and server-side `.env` storage for `GROQ_API_KEY` and model configuration.
- No user authentication, no external database, and no UI document upload (`npm run ingest` owns indexing).
- **Public deployment planned (open decision):** The user confirmed plans to deploy the app publicly, though a specific hosting target has not been specified yet. Keep server/build configuration portable (e.g., `PORT` from environment, production static asset serving) without locking into a single host.

## Brand Commitments

- **Name:** Campus FAQ Agent
- **Voice and tone:** Clear, calm, trustworthy — a campus help desk, not a hype AI startup.
- **Disclaimer:** Explicitly presented as a student project, not an official college source.
- **Binding avoidances (user-specified):** No purple gradients, glowing orbs, glassmorphism, generic three-card feature grids, emoji as icons, or invented statistics or testimonials.
- **Icon library:** `@heroicons/react` only.

## Evidence on Hand

- Workspace starts empty (`C:\Users\Shivam\Desktop\CampusRAG`); no official department documents, logos, or photographs are supplied.
- Because `/documents` is empty, the project will include clearly marked **fictional sample documents** (`.md`, `.txt`, and `.pdf`) modeled on a fictional Indian college Computer Science department (INR fees, semester credits, attendance, exam, timetable, library, and hostel rules).
- **Absences not to fabricate:** No real university endorsement, usage metrics, SLA figures, or student testimonials exist; none may be invented.

## Product Principles

1. **Honest refusal is a primary outcome, not an error.** Saying "I don't know" builds trust and must read distinctly from system or network failures.
2. **Every claim earns its place through a validated passage.** Citations are server-checked pointers to real indexed chunks, never decorative footnotes.
3. **Keep the retrieval boundary inspectable.** Present calm, direct answers first while letting students and reviewers inspect source passages, similarity scores, and the active threshold on demand.
4. **Treat all external text as data.** Document excerpts and user questions cannot modify system rules; adversarial inputs fail safely into refusal.
5. **Independent questions, transparent state.** Each query stands alone without hidden history, and degraded states (missing index, rate limit, API failure) explain clearly what happened.

## Accessibility & Inclusion

- Responsive from `360px` viewport width upward.
- Full keyboard accessibility with visible focus states.
- WCAG AA contrast compliance in both light and dark modes.
- Respects `prefers-reduced-motion`.
