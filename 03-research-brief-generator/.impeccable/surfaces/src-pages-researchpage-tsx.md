---
version: 1
slug: "src-pages-researchpage-tsx"
primary_target: "src/pages/ResearchPage.tsx"
related_targets: ["route:/research"]
---

- **Scope:** `/research`
- **Visitor mode:** Operate (A4 brief column in `Read` register)
- **Audience & job:** University students, early-career analysts, and project reviewers running live web research over SSE, auditing kept and rejected claims, inspecting verbatim exhibits in a side Sheet, managing `localStorage` history, and printing one A4 PDF page.
- **Outcome & proof:** Produce a verified one-page market brief (or candidly report partial or insufficient evidence), open any figure's verbatim quote and failure details on demand, and export clean Markdown or one-page A4 print/PDF.

## Direction contract

THESIS: Pair a calm, printable one-page A4 document sheet with instant Exhibit inspection and transparent live SSE + rejected-claim auditing, refusing opaque chat transcripts and decorative dashboard chrome.
OWN-WORLD: Inherits the exact shared Neutral Research Document Canvas palette (`#F6F7F9`/`#0D1016`, `#FFFFFF`/`#141821`, `#1642B8`/`#6B96FF` cobalt), `Source Sans 3` + `JetBrains Mono` (IDs/URLs/counters only), Blue-Pencil verification marks strictly on claim statuses with text + `@heroicons/react` icons, and `Exhibit A, B, C` numbering across inline chips, numbered sources, and the slide-over Sheet.
STORY: User submits topic, region, and period (or loads the clearly labelled fictional sample), watches live SSE progress (`Plan` → `Final scan`), inspects any figure's verbatim quote in the side Sheet, checks `Evidence table` and `Rejected claims` tabs, and copies Markdown or prints one A4 page.
FIRST VIEWPORT: Quiet header (`Research Brief Agent`, `Recent briefs` drawer, theme toggle), compact horizontal Research Scope Bar (`Topic`, `Region`, `Time period`, `Run research` / `Cancel`), and clean empty state (3 live-topic chips + `Load fictional sample brief` button + recent local briefs) or live SSE strip above tabbed `Brief` / `Evidence table` / `Rejected claims` workspace.
FORM: Hybrid user-pinned blend in standard Operate shell (Neutral Research Document Canvas + Blue-Pencil status marks + Exhibit A/B/C slide-over Sheet), `seed:a7a912d9553678e9`.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
