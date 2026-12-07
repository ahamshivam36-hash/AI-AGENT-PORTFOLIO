---
version: 1
slug: "src-pages-askpage-tsx"
primary_target: "src/pages/AskPage.tsx"
related_targets: ["route:/ask"]
---

# Surface Brief: Ask Workspace (/ask)

- **Scope:** Interactive Q&A route (`/ask`), primary file `src/pages/AskPage.tsx`.
- **Mode:** Operate.
- **Audience & job:** Students asking independent policy questions and evaluators auditing citation passages, top-4 similarity scores, threshold cutoffs, and refusal handling.
- **Primary action:** Submit a standalone question (`Enter` sends, `Shift+Enter` newline), click citation chips to inspect verbatim source passages in a Sheet, and toggle collapsible Retrieval details.
- **World boundary (Operate mode):** Inherits Enamel Academic Wayfinding solely through type (`Archivo` + `JetBrains Mono`), palette (bottle-green verified, brass-ochre refusal, crimson error, cool-sage sidebar), comfortable scan density, and one signature move (calibrated `0.00–1.00` similarity threshold rail with 3-letter call-number provenance codes). Standard web navigation and shadcn/ui controls throughout.

## Direction contract

THESIS: A calm, scan-first campus reference desk where verified answers, honest non-error refusals, and system errors never look ambiguous, keeping retrieval math tucked behind an inspectable disclosure.
OWN-WORLD: Chalk plaster canvas (`#F4F6F4`), cool-sage left document rail (`#E7ECE8`), white response cards with full 1px borders (`#C6D0C9`), deep bottle-green (`#113D2E`) header/actions/verified bands, accessible brass-ochre (`#8A5508` / `#FAF3E6`) refusal header bands, crimson (`#B42318`) error bands, mirrored in nocturnal slate-green dark mode; `Archivo` UI/prose (`62–68ch` measure) and `JetBrains Mono` tabular scores/IDs.
STORY: The user sees each question is independent, picks a document-grounded starter or types a query, reads either a cited answer or a clear verbatim refusal, opens exact source text inside a slide-over Sheet, and expands Retrieval details to verify the cutoff gate.
FIRST VIEWPORT: `100dvh` app shell with slim bottle-green top bar (`Campus FAQ Agent`, Overview link, corpus pill, theme toggle, Clear chat), `280px` left indexed-documents sidebar (mobile Sheet drawer), central thread starting with corpus-derived starter questions, and sticky bottom composer with `Enter`/`Shift+Enter` hint and live character counter.
FORM: Enamel Academic Wayfinding (Operate shell inheriting locked world, ranked 1 of 7), `seed:12e577868b4d0f98`.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
