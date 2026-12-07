# Research Brief Agent

**Research Brief Agent** is a zero-temperature, web-grounded market research assistant built to prove source discipline and automated fact-checking. Enter a market topic, region, and time period; the backend researches the live web and outputs a structured one-page A4 market brief where **every numeric figure links to a clickable Exhibit (`Exhibit A`, `Exhibit B`, ...)** backed by a code-verified verbatim quote.

---

## Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, shadcn/ui primitives (Radix Dialog & Tabs), `@heroicons/react` exclusively (`lucide-react` removed)
- **Typography:** Self-hosted `Source Sans 3` (UI, headings, prose) and `JetBrains Mono` (Exhibit codes, numeric indices, URLs, provenance)
- **Backend:** Node.js, Express 5, TypeScript, Zod, Server-Sent Events (SSE)
- **LLM:** Groq API — `openai/gpt-oss-120b` at `temperature = 0` with strict `json_schema` structured outputs
- **Web Search & Extraction:** Tavily API free tier (`/search` and `/extract`)
- **Tests & Evaluation:** Vitest unit suite (`tests/`) + 10-topic evaluation harness (`eval/`)

---

## Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure server-side environment variables:**
   Copy `.env.example` to `.env` and add your keys (keys stay strictly server-side — never prefix with `VITE_`):
   ```bash
   cp .env.example .env
   ```
   Required variables in `.env`:
   - `GROQ_API_KEY` — Groq API key
   - `TAVILY_API_KEY` — Tavily API key

3. **Run in development (client + Express API):**
   ```bash
   npm run dev
   ```
   - Frontend: `http://127.0.0.1:5173` (proxies `/api/*` to Express)
   - Backend API: `http://127.0.0.1:3001`

4. **Build and run in production (single server):**
   ```bash
   npm run build
   npm start
   ```

---

## Architecture & Nine-Step Pipeline

```mermaid
flowchart TD
    U["User scope: topic, region, period"] --> S1["1. Plan: 3-5 search queries"]
    S1 --> S2["2. Search: deduplicate & prefer official/gov/filing/research"]
    S2 --> S3["3. Read: SSRF check -> Tavily /extract -> chunk & retrieve passages"]
    S3 --> S4{"4. Gap check: key facts missing? (max 2 extra rounds)"}
    S4 -- "Yes & within budget" --> S2
    S4 -- "No / cap reached" --> S5["5. Extract: structured claims + verbatim quotes"]
    S5 --> S6["6. Verify in code: injection guard + quote substring + number/unit/currency"]
    S6 --> S7["7. Check meaning: 2nd zero-temp LLM pass (unit, year, geography)"]
    S7 --> S7B{"At least 2 verified claims?"}
    S7B -- "No" --> INS["Return Insufficient Evidence (no fabricated filler)"]
    S7B -- "Yes" --> S8["8. Write: compose 1-page A4 brief using only verified IDs"]
    S8 --> S9["9. Final scan: strip any number lacking a valid citation"]
    S9 --> OUT["Stream brief_ready over SSE -> Brief / Evidence / Rejected tabs"]
```

### API Parameter Verification

- **Groq (`openai/gpt-oss-120b`):** Configured with `temperature: 0` (converted internally by Groq to `1e-8`) and strict `response_format: { type: "json_schema", strict: true }` (`additionalProperties: false`, every property in `required`). Groq's built-in `browser_search` is never passed alongside structured outputs because the two are incompatible on GPT-OSS models.
- **Tavily Free Tier (Researcher Plan):** 1,000 credits/month at 100 RPM. `/search` uses `search_depth: "basic"` (1 credit/query) and `/extract` batches public URLs up to 20 per request using `extract_depth: "basic"` (1 credit per 5 successful URL extractions; failed extractions cost 0 credits).

---

## Security & Operational Guardrails

- **Per-run hard limits (configurable in `.env`):**
  - `8` search queries max (`3–5` initial + max `2` gap-check rounds of `<= 2` queries)
  - `10` extracted pages max (`40,000` characters max per page)
  - `60,000` total LLM tokens max per run
  - `360,000 ms` (`360s`) hard timeout per run
- **SSRF protection (`server/security/ssrf.ts`):** Blocks non-HTTP(S) schemes, embedded credentials, `localhost`, `.local`, `.internal`, `.home.arpa`, single-label hosts, shorthand/hex/octal IPv4 forms, loopback/private/CGNAT/link-local metadata IPs (IPv4 & IPv6, including `::ffff:` mapped addresses), and DNS resolutions pointing to private IPs.
- **Untrusted web isolation (`server/security/untrusted.ts`):** Strips control characters, escapes boundary tags, wraps passages in `<untrusted_source_text>` data tags, and filters prompt-injection phrases (`injection_filter`).
- **Rate limits & backoff (`server/utils/backoff.ts`):** Handles HTTP `429` and transient `502`/`503`/`504` responses with jittered exponential backoff (`1.5s -> 3s -> 6s`, max 3 retries) honoring `Retry-After` headers and emitting live SSE `rate_limited` countdown updates.
- **Browser persistence:** Recent non-sample briefs persist locally in `localStorage` (capped at 15 entries; no server database or authentication).

---

## Testing & Evaluation

### Unit & Verifier Tests (`npm test`)

Runs 20 Vitest tests across `tests/verifier.test.ts`, `tests/ssrf.test.ts`, and `tests/pipeline.test.ts` using saved page fixtures (zero external API spend):

- Planted wrong decimals (`18.5%` vs `18.4%`), magnitude swaps (`€410K`/`€410B` vs `€410 million`), currency swaps (`$410M` vs `€410 million`), unit swaps (`2.6 MWh` vs `2.6 GWh`), partial-number traps (`41` inside `410`), paraphrased quotes, and prompt injections.
- Step 9 `scanAndStripUncitedNumbers` stripping standalone and piggybacked uncited numbers while preserving adjacent valid percentages.
- SSRF blocking across IPv4/IPv6/shorthand/DNS-rebinding vectors.
- End-to-end 9-step pipeline (`complete`, `insufficient_evidence`, and cancellation `partial` states).

### 10-Topic Evaluation (`npm run eval`)

`npm run eval` evaluates **10 topics** — 7 standard market topics, 2 obscure topics, and 1 false premise — against saved synthetic fixture pages by default (`--live` runs the same 10 topics against live Groq + Tavily APIs when keys are configured in `.env`).

**Measured offline synthetic-fixture results (`eval/last-report.json`, 2026-12-07):**

> Note: Offline metrics reflect repeatable saved synthetic-fixture runs (`example.invalid` pages) so CI does not spend Tavily credits; run `npm run eval -- --live` to measure live web search performance.

| Topic | Category | Status | Verified | Rejected | Stripped | Quote % | Cite % | Time (ms) | Result |
|---|---|---|---:|---:|---:|---:|---:|---:|---|
| Global grid-scale battery storage | standard | `complete` | 4 | 1 | 0 | 100% | 100% | 7 | PASS |
| European Union heat pump market | standard | `complete` | 2 | 1 | 0 | 100% | 100% | 2 | PASS |
| United States utility-scale solar capacity | standard | `complete` | 3 | 0 | 0 | 100% | 100% | 1 | PASS |
| Global semiconductor foundry revenue | standard | `complete` | 3 | 1 | 0 | 100% | 100% | 1 | PASS |
| India UPI digital payments volume | standard | `complete` | 2 | 0 | 0 | 100% | 100% | 1 | PASS |
| European offshore wind installations | standard | `complete` | 3 | 0 | 0 | 100% | 100% | 2 | PASS |
| Global EV public charging infrastructure | standard | `complete` | 3 | 1 | 1 | 100% | 100% | 1 | PASS |
| Antarctic krill chitin biopolymers market | obscure | `insufficient_evidence` | 0 | 1 | 0 | 100% | 100% | 1 | PASS |
| Faroe Islands tidal kite microgrid revenue | obscure | `insufficient_evidence` | 0 | 0 | 0 | 100% | 100% | 1 | PASS |
| Global commercial fusion-powered passenger airline market | false-premise | `insufficient_evidence` | 0 | 1 | 0 | 100% | 100% | 1 | PASS |

**Totals:** `10/10 passed` · `Verified: 20` · `Rejected: 6` · `Uncited stripped: 1` · `Quote match rate: 100%` · `Citation coverage: 100%` · `Total run time: 18 ms` (offline fixtures).

---

## Honest Limitations

- **Zero estimation or derived calculations:** Unreported totals, ratios, or projections are omitted rather than estimated.
- **Public web only:** Paywalled PDFs, login-protected market databases, and dynamically blocked sites cannot be read by Tavily `/extract`.
- **Budget & timeout bounds:** Hard caps (`8` searches, `10` pages, `60,000` tokens, `360s`) prioritize free-tier safety over exhaustive deep-dive coverage.
- **Upstream accuracy:** `temperature = 0` (`1e-8` on Groq) eliminates model sampling drift, not factual mistakes in the original publisher's article.
- **Fictional landing demo:** The sample excerpt (*North Sea Grid-Scale Sand Batteries*) uses explicitly labelled fictional data and `.invalid` URLs solely to demonstrate citation inspection.

---

## Tracked Project Files

If pushing this project to Git, `.gitignore` ignores `.env` and runtime artifacts (`.impeccable/questions/`, `.impeccable/mocks/`, `.impeccable/review/`, `.impeccable/build/`, `.impeccable/reference/`, `.impeccable/config.local.json`) while keeping `PRODUCT.md`, `DESIGN.md`, `.impeccable/config.json`, `.impeccable/surfaces/`, and `.impeccable/design.json` tracked.
