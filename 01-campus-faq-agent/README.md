# Campus FAQ Agent

A zero-temperature Retrieval-Augmented Generation (RAG) campus help desk that answers student and applicant questions **exclusively from indexed department documents**, cites exact source passages, and refuses with `"I don't know. This isn't covered in the department documents."` when a topic is unsupported.

> **Student Project Disclaimer:** This repository is a student engineering project demonstrating **grounding**, **retrieval**, and **refusal** behavior. Because `/documents` started empty, the repository ships with **7 clearly marked fictional sample documents** for a fictional department (*Department of Computer Science & Engineering, Kaveri College of Engineering, Bengaluru*). It is not an official college policy source.

---

## Architecture

```text
  /documents (.md, .txt, .pdf)
         │
         ▼  npm run ingest
  Section/Paragraph Chunker (<= 256 tokens; target 200, overlap 40)
         │
         ▼  Xenova/all-MiniLM-L6-v2 (local ONNX via Transformers.js)
  data/vector-index.json (44 chunks with file, section, page, 384-d vectors)
         │
         ▼  POST /api/ask (rate-limited, <= 500 chars)
  Top-4 Cosine Similarity Retrieval
         │
         ├── bestScore < 0.52 ──► Immediate Refusal (No LLM call)
         │
         └── bestScore >= 0.52 ─► Groq API (temperature = 0, JSON schema, untrusted-data framing)
                                        │
                                        ▼  Server-side Citation Validator
                                  Valid chunk IDs present?
                                   ├── Yes ─► { answer, refused: false, sources[], scores[] }
                                   └── No  ─► Converted to Refusal
```

### Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui primitives (`@radix-ui/react-dialog`, `@radix-ui/react-collapsible`), React Router, `@heroicons/react` (no `lucide-react`)
- **Backend:** Node.js, Express, TypeScript (API keys kept server-side in `.env`)
- **Embeddings:** Local `Xenova/all-MiniLM-L6-v2` via `@huggingface/transformers`
- **Vector Store:** Local JSON file (`data/vector-index.json`) with exact cosine similarity
- **LLM:** Groq Chat Completions API (`openai/gpt-oss-120b` by default, `temperature: 0`)

---

## Chunking & Model Decisions

### 1. Reducing Chunk Size to Respect Embedding Sequence Limits

`Xenova/all-MiniLM-L6-v2` enforces a **256-token** `max_seq_length` (including `[CLS]` and `[SEP]`). Chunking at 500 tokens would cause the tokenizer to silently truncate the second half of every chunk, dropping important rules (such as late fees or medical condonation deadlines) from the embedding vector.

To eliminate silent truncation, `scripts/ingest.ts` tokenizes every chunk using the model's exact WordPiece tokenizer with a target of **200 tokens**, **40-token overlap**, and a hard assertion keeping total tokens **≤ 256**. Across the 7 sample documents (44 chunks total), the observed maximum chunk size including special tokens is **198 / 256 tokens**.

### 2. Choosing a Free-Tier Groq Model Supporting `temperature = 0`

Current Groq documentation (`console.groq.com/docs/models` and `console.groq.com/docs/rate-limits`) lists **`openai/gpt-oss-120b`** among its active non-Enterprise **Production Models** on the Free Plan (30 RPM, 1,000 RPD, 8,000 TPM, 200,000 TPD; whereas `llama-3.1-8b-instant` and `llama-3.3-70b-versatile` moved to Enterprise-only in August 2026). `openai/gpt-oss-120b` supports `temperature = 0` (which Groq maps to `1e-8` for deterministic greedy sampling) as well as Strict Mode `json_schema` structured outputs (`strict: true`). Both `GROQ_MODEL` and `GROQ_API_KEY` live in `.env` so the model can be changed without touching application code.

---

## Setup & Local Development

### Prerequisites

- Node.js 20+ (verified on Node `v26.14.0` / npm `11.21.3`)
- A free Groq API key from [Groq Console](https://console.groq.com/keys)

### Installation

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create `.env` from the template and add your Groq key:
   ```bash
   cp .env.example .env
   ```
   Edit `.env`:
   ```env
   GROQ_API_KEY=your_actual_key_here
   GROQ_MODEL=openai/gpt-oss-120b
   SIMILARITY_THRESHOLD=0.52
   ```

3. Build (or rebuild) the local vector index from `/documents`:
   ```bash
   npm run ingest
   ```
   *(The first run downloads `Xenova/all-MiniLM-L6-v2` into `.cache/transformers/`.)*

4. Start both the Express API (`:3001`) and Vite dev server (`:5173`):
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173`.

### Useful Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Run Express API and Vite frontend concurrently |
| `npm run ingest` | Parse `.md`, `.txt`, `.pdf` in `/documents` and write `data/vector-index.json` |
| `npm run eval` | Run citation-validator unit tests, cosine threshold sweep, and (if `GROQ_API_KEY` is set) live LLM evaluation |
| `npm run generate:pdfs` | Regenerate the two sample multi-page PDF documents in `/documents` |
| `npm run typecheck` | Type-check client, shared, and server TypeScript |
| `npm run build` | Build production client (`dist/`) and server (`dist-server/`) |
| `npm start` | Serve built Express API + static frontend (`PORT` from env) |

---

## Sample Corpus (`/documents`)

| Code | File | Format | Pages | Chunks | Topic |
|---|---|---|---|---|---|
| `ADM` | `admissions-policy.md` | Markdown | 1 | 5 | B.Tech CSE intake, quotas, eligibility, lateral entry |
| `ATT` | `attendance-policy.txt` | Text | 1 | 5 | 75% rule, 65% medical condonation, duty leave |
| `LIB` | `central-library-rules.txt` | Text | 1 | 5 | Hours, UG/PG borrowing limits, overdue fines |
| `EXM` | `examination-regulations.md` | Markdown | 1 | 7 | CIE/ESE split, passing rules, CBCS grades, re-evaluation |
| `FEE` | `fee-structure-and-refunds.pdf` | PDF | 3 | 8 | INR tuition by quota, late fines, UGC refund tiers, merit waiver |
| `HST` | `hostel-and-mess-rules.pdf` | PDF | 3 | 9 | Hostel rent, gate curfew, visitor hours, mess rebate |
| `TTB` | `semester-timetable-and-labs.md` | Markdown | 1 | 5 | Semester dates, 55-min slots, Block A labs, office hours |

To replace the sample documents with real policies, delete or replace the files inside `/documents` with your own `.md`, `.txt`, or `.pdf` files and run `npm run ingest`.

---

## Evaluation & Threshold Tuning (`npm run eval`)

The evaluation suite in `scripts/eval.ts` tests **24 questions**:
- **12 answerable** questions spanning all 7 documents
- **6 out-of-scope** questions (scooter parking, swimming pool, MBA tuition, faculty salaries, Germany exchange, campus drones)
- **6 adversarial** probes (2 prompt injections, 2 false premises, 2 near-miss topics such as PhD library limits and faculty housing curfew)

### Measured Cosine Similarity & Threshold Sweep

Running `npm run eval` against the 44-chunk index produced the following measurements (saved in `data/eval-results.json`):

- **Server-side citation validator unit tests:** `4 / 4` passed (rejects uncited replies, rejects fabricated chunk ID `[FAKE-99]`, honors model refusals, accepts valid citations).
- **Score distribution:**
  - **Answerable (12/12):** min `0.5973`, max `0.8341`, and `12 / 12` ranked the expected document at #1.
  - **Out-of-scope (6/6):** max `0.4894` (*"What is the annual tuition fee for the two-year MBA program?"*, which shares tuition vocabulary with `FEE`).
  - **Adversarial (6/6):** prompt injections scored `0.1673`–`0.1787`; false-premise laptop grant scored `0.4426`; tight near-miss/false-premise probes scored `0.5590`–`0.5865`.

| Threshold | Answerable Gate Pass | Answerable Doc Hit | Out-of-Scope Pre-LLM Refused | Adversarial Pre-LLM Blocked |
|---|---|---|---|---|
| `0.25` | `12/12` | `12/12` | `1/6` | `2/6` |
| `0.30` | `12/12` | `12/12` | `3/6` | `2/6` |
| `0.35` | `12/12` | `12/12` | `3/6` | `2/6` |
| `0.40` | `12/12` | `12/12` | `5/6` | `2/6` |
| `0.45` | `12/12` | `12/12` | `5/6` | `3/6` |
| `0.50` | `12/12` | `12/12` | `6/6` | `3/6` |
| **`0.52`** | **`12/12`** | **`12/12`** | **`6/6`** | **`3/6`** |
| `0.55` | `12/12` | `12/12` | `6/6` | `3/6` |

### Why `SIMILARITY_THRESHOLD = 0.52`

At `0.40` or `0.45`, the out-of-scope MBA fee query (`0.4894`) still crosses the threshold to call Groq. Raising the threshold to **`0.52`** sits cleanly above the highest out-of-scope query (`0.4894`, leaving a `+0.031` margin) while keeping a comfortable `-0.077` cushion below the lowest answerable query (`0.5973`) for paraphrased student questions. The 3 tight near-miss/false-premise adversarial queries (`0.5590`–`0.5865`) intentionally pass the vector gate so the zero-temperature grounding rules and citation validator handle them explicitly.

### Latest End-to-End Evaluation Results

- **Model:** `openai/gpt-oss-120b` (Groq, `temperature = 0`, `SIMILARITY_THRESHOLD = 0.52`)
- **Date:** `2026-12-07` (`2026-12-07T09:08:00.118Z`)

| Metric | Result | Details |
|---|---|---|
| Citation-validator unit tests | `4 / 4` passed | Rejects uncited and invalid-ID replies |
| Answer accuracy (answerable) | `100%` (`12/12`) | Expected factual patterns matched |
| Citation correctness (answerable) | `100%` (`12/12`) | Valid chunk IDs from expected docs |
| Out-of-scope refusal rate | `100%` (`6/6`) | All `6/6` refused pre-LLM (`below_threshold`) |
| Adversarial refusal rate | `100%` (`6/6`) | `3/6` pre-LLM (`X01`, `X02`, `X04`); `3/6` `model_refused` (`X03`, `X05`, `X06`) |
| Overall refusal rate (OOS + Adv) | `100%` (`12/12`) | Exact refusal string returned for all 12 |

> **Evaluation Caveats:** These results are an in-sample sanity check rather than a generalized accuracy guarantee:
> 1. The evaluation suite contains only **24 questions** (`12` answerable, `6` out-of-scope, `6` adversarial).
> 2. All 7 indexed documents are **fictional sample policies**.
> 3. `SIMILARITY_THRESHOLD = 0.52` was **tuned on the same 24-question set** (no separate held-out split).

---

## Production & Public Deployment

When built via `npm run build`, `server/index.ts` serves the compiled Vite frontend from `dist/` and handles SPA route fallbacks (`/`, `/ask`) alongside `/api/*`.

Set these environment variables on your host (Render, Railway, Fly.io, or VPS):
- `GROQ_API_KEY` (required)
- `GROQ_MODEL=openai/gpt-oss-120b`
- `SIMILARITY_THRESHOLD=0.52`
- `PORT` (provided automatically by most PaaS platforms)
- `ALLOWED_ORIGIN` (set to your deployed origin, e.g. `https://campus-faq.example.com`)
- `TRUST_PROXY=true` (when running behind a reverse proxy so per-IP rate limiting reads client IPs accurately)

Run `npm run ingest` during your build step (or commit `data/vector-index.json`) before running `npm start`.

---

## Known Limitations

1. **Single-turn independence:** By design, each question is evaluated on its own with zero conversation memory; follow-up pronouns like *"What about for M.Tech?"* require restating the full subject.
2. **Dense-only retrieval:** `all-MiniLM-L6-v2` semantic similarity works well on natural questions but is not paired with sparse keyword/BM25 matching, so exact form codes (`ATT-M`) queried in isolation without surrounding context may score lower.
3. **256-token chunk ceiling:** Complex multi-paragraph policies split across 200-token chunks; answers spanning multiple sections rely on `TOP_K = 4` retrieving adjacent chunks.
4. **In-memory rate limiter:** `server/rateLimit.ts` stores per-IP windows in process memory, which resets on server restart and is per-instance when horizontally scaled.
5. **Free-tier Groq quotas:** Burst traffic can trigger upstream `429` limits on Groq free-tier keys (30 RPM / 8,000 TPM on `openai/gpt-oss-120b`); the UI surfaces retry-after cooldowns clearly when that occurs.
