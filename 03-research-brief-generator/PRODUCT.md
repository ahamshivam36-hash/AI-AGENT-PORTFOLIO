# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

- **Frontend:** React + TypeScript + Vite, Tailwind CSS, shadcn/ui, React Router
- **Icons:** `@heroicons/react` only (replace and remove `lucide-react`)
- **Backend:** Node + Express + TypeScript (local/single-server deployment; API keys only in server-side `.env`)
- **LLM:** Groq API, `openai/gpt-oss-120b`, `temperature = 0` (converted internally to `1e-8` by Groq; supports strict `json_schema` structured outputs)
- **Web search and extraction:** Tavily API free tier (Researcher plan: `/search` and `/extract`)
- **Client persistence:** Browser `localStorage` for recent briefs (no authentication, no server-side database)

## Users

- **Primary users:** University students and early-career analysts researching a market topic who need a concise, one-page brief where every numeric figure links to a verifiable source they can open and check.
- **Secondary reviewers:** Professors, graders, and hiring/technical reviewers evaluating a student project built to demonstrate source discipline, deterministic verification, and honest handling of rejected claims and thin evidence.

## Product Purpose

Research Brief Agent turns a user-entered market topic (with region and time period) into a structured, one-page A4 market brief grounded in live web sources, where every numeric figure carries a clickable citation backed by a verified verbatim quote. It exists to demonstrate rigorous fact-checking and zero-fabrication research workflows. Success means zero uncited figures appear in the finished brief, every cited quote exists verbatim inside its fetched source page, conflicting data is shown side by side, thin evidence or false premises are surfaced plainly rather than padded, and every citation opens its proof immediately.

## Positioning

Unlike general conversational AI tools that blend parametric memory, unstated calculations, and loose source links, Research Brief Agent enforces a zero-temperature, nine-step verification pipeline: code checks that every extracted quote exists in the fetched page text and contains its numeric figure; a second LLM pass checks semantic entailment (including unit, year, and geography); and a final scanner removes any figure lacking a valid citation. It never estimates or calculates derived figures, surfaces rejected claims openly alongside the brief, and stops short of filling a page when evidence is thin.

## Operating Context

- **Hosting and persistence:** Local/single-server Node + Express deployment serving the web app and API; no accounts or database. Recent generated briefs persist in browser `localStorage` on the user's device.
- **Core workflow:** Enter topic, region, and time period -> watch live SSE pipeline progress (queries, sources read, claims kept or rejected) -> read the one-page A4 brief with clickable citation markers -> inspect supporting quote, publisher, access date, and source URL in a side Sheet -> inspect full Evidence table and Rejected claims tabs -> cancel, retry, copy, or print / save as A4 PDF.
- **Evaluation workflow:** `npm run eval` evaluates 10 topics (including 2 obscure topics and 1 false premise), reporting citation coverage, quote match rate, rejected claims, and run time. Runs against saved fixture pages by default so it is repeatable without spending search credits, with an explicit `--live` flag for real Groq + Tavily runs. Verifier unit tests also run on saved pages containing planted wrong figures.

## Capabilities and Constraints

- **Nine-step agent pipeline:**
  1. Plan: turn the topic into 3–5 search queries.
  2. Search: collect results, deduplicate, prefer official, government, company filing, and established research sources.
  3. Read: fetch/extract page text, chunk it, and retrieve the most relevant passages.
  4. Gap check: if key facts are missing, search again (maximum 2 extra rounds).
  5. Extract: build an evidence table (`claim`, `value`, `unit`, `period`, `geography`, exact supporting quote, `url`, `title`, `publisher`, `dateAccessed`).
  6. Verify in code: confirm each quote exists in the fetched page text and each figure appears inside its quote; drop failures.
  7. Check meaning: second LLM pass confirms the quote supports the claim, including unit, year, and geography.
  8. Write: compose the brief using only verified evidence IDs.
  9. Final check: scan the brief and remove any number without a valid citation.
- **Strict factual rules:** Never estimate or calculate a figure. Show both values when sources disagree. State explicitly when evidence is too thin instead of filling the page.
- **One-page A4 brief format:** Title, scope and date; summary; market size and growth; key players; trends; risks; gaps and conflicting data; numbered sources.
- **Routes:** Landing (`/`) and Research action workspace (`/research`).
- **Required `/research` states:** empty, running, partial, insufficient evidence, error, rate limited.
- **Safety and operational limits:** Treat fetched web content as untrusted data and ignore instructions inside it. Enforce hard limits on searches, pages, tokens, and time. Handle rate limits (HTTP `429`) with backoff. Block requests to local or private network addresses (SSRF protection). Keep API keys strictly in server-side `.env` (`.gitignore` covers `.env`; `.env.example` documents required variables).
- **External API constraints (confirmed against current docs):**
  - Groq `openai/gpt-oss-120b` converts `temperature: 0` internally to `1e-8`, supports strict `json_schema` structured outputs (`additionalProperties: false`, every property listed in `required`), supports `reasoning_effort` (`low`/`medium`/`high`) and `reasoning_format` (`parsed`/`raw`/`hidden`), and cannot combine structured outputs with built-in `browser_search`.
  - Tavily free tier (Researcher plan) provides 1,000 credits/month at 100 RPM; `/extract` accepts up to 20 URLs per batch (`basic` = 1 credit per 5 successful extractions; failed extractions cost 0 credits).
- **Deliverables:** Working app, `.env.example`, `.gitignore` covering `.env`, `README.md` (setup, architecture, eval results, limitations), and post-build `/impeccable audit`, `harden`, and `polish` passes.
- **Confirmed decisions:**
  - Fictional sample topic on `/` (and optional preview button on `/research`): *North Sea Grid-Scale Sand Batteries (2024–2026)* with fictional publishers and `.invalid` URLs.
  - Per-run hard limits (free tier): max 8 searches (3–5 initial + max 2 gap-check rounds of ≤2 queries, `search_depth: "basic"`), max 10 extracted URLs (`extract_depth: "basic"`), max 40,000 chars/page, max 60,000 total LLM tokens, 360s hard timeout, shared TPM throttling + exponential backoff honoring `Retry-After`.
  - Approved visual-role commitments: Neutral Research Document Canvas base; Blue-Pencil verification marks only on verified/conflicting/rejected claims (always paired with text or icon, never color alone); Exhibit-style source numbering (`Exhibit A, B, C`); one consistent type system and color palette; no paper textures, stamps, or decorative clutter.

## Brand Commitments

- **Product name:** Research Brief Agent
- **Voice and tone:** Precise, editorial, evidence-first; candid about limitations, rejected claims, and thin evidence.
- **Binding avoidances:** No purple gradients, glowing orbs, glassmorphism, generic feature grids, emoji as icons, or invented statistics or testimonials.
- **Sample data rule:** Any demonstration excerpt on Landing (`/`) must use fictional data and be clearly labelled as fictional.
- **Existing identity assets:** None yet (no existing logo, wordmark, or external brand book).

## Evidence on Hand

- No real user testimonials, customer logos, press mentions, or production benchmarks exist; future work must not fabricate any.
- Landing (`/`) carries a clearly labelled sample excerpt built strictly from fictional data so visitors see how citations work without mistaking demonstration numbers for real statistics.
- Verification proof comes solely from repeatable saved-page fixture evaluations (`npm run eval`, plus unit tests with planted wrong figures) and optional `--live` runs; `README.md` must report only actual measured outputs.

## Product Principles

1. **No citation, no figure:** Every numeric figure shown in a brief traces to an exact quote verified in code and checked for semantic match on unit, period, and geography.
2. **Expose the filter, not just the output:** Live search steps, the full evidence table, and rejected claims are visible proof of rigor rather than hidden logs.
3. **Honest gaps over filled pages:** Conflicting sources appear side by side; thin evidence or false premises are stated plainly with zero estimation or interpolation.
4. **Untrusted web by default:** Web content is handled purely as data, defended against prompt injection, bounded by strict resource budgets, and protected against SSRF to private/local addresses.
5. **Fast verification, clean one-page print:** Readers inspect source proof inline without losing their place, and export or print the finished brief cleanly as a single A4 page.

## Accessibility & Inclusion

- WCAG AA color contrast in both light and dark modes.
- Responsive layout starting from `360px` viewport width.
- Full keyboard accessibility across inputs, tabs, clickable citation markers, and the citation side Sheet.
- Respect `prefers-reduced-motion` across all transitions and loading indicators.
- Use `@heroicons/react` icons exclusively with proper accessibility semantics (never emoji as icons).
