---
name: Exception Desk
description: Restrained architectural ledger design system for deterministic spreadsheet auditing and bounded LLM verification.
colors:
  cypress-pine: "#145345"
  cypress-pine-deep: "#0e3f34"
  cypress-tint: "#e8f1ee"
  cypress-tint-ink: "#104539"
  mineral-alabaster: "#f6f7f4"
  paper-surface: "#ffffff"
  stone-subtle: "#ecefe9"
  ledger-ink: "#131816"
  slate-secondary: "#414b46"
  slate-muted: "#58645e"
  hairline-border: "#d5dcd7"
  strong-border: "#b4bfb8"
  crimson-high-bg: "#fef2f2"
  crimson-high-border: "#f3c1c5"
  crimson-high-ink: "#991b1b"
  amber-med-bg: "#fffbeb"
  amber-med-border: "#f6d57a"
  amber-med-ink: "#92400e"
  emerald-ok-bg: "#f0fdf4"
  emerald-ok-border: "#b6ebc8"
  emerald-ok-ink: "#166534"
  indigo-llm-bg: "#eef2ff"
  indigo-llm-border: "#c7d2fe"
  indigo-llm-ink: "#3730a3"
  charcoal-canvas: "#0f1316"
  graphite-surface: "#161c20"
  sage-pine-dark: "#3ca388"
typography:
  display:
    fontFamily: "Public Sans, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "2.6rem"
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Public Sans, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Public Sans, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Public Sans, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0em"
  label:
    fontFamily: "Public Sans, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "0em"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "0em"
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.cypress-pine}"
    textColor: "{colors.paper-surface}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.cypress-pine-deep}"
    textColor: "{colors.paper-surface}"
  button-outline:
    backgroundColor: "{colors.paper-surface}"
    textColor: "{colors.ledger-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "40px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.slate-secondary}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
    height: "40px"
  card-panel:
    backgroundColor: "{colors.paper-surface}"
    textColor: "{colors.ledger-ink}"
    rounded: "{rounded.lg}"
    padding: "20px"
  input-field:
    backgroundColor: "{colors.paper-surface}"
    textColor: "{colors.ledger-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
    height: "40px"
  badge-high:
    backgroundColor: "{colors.crimson-high-bg}"
    textColor: "{colors.crimson-high-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  badge-medium:
    backgroundColor: "{colors.amber-med-bg}"
    textColor: "{colors.amber-med-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  badge-ok:
    backgroundColor: "{colors.emerald-ok-bg}"
    textColor: "{colors.emerald-ok-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
---

# Design System: Exception Desk

## Overview

**Creative North Star: "The Architectural Audit Ledger"**

Exception Desk uses a restrained, tonal-paper aesthetic engineered for technical code reviewers and operational leads auditing financial and schedule spreadsheets. Every surface favors clear hairline structure, explicit verification badges, and generous breathing room over marketing gloss, drop shadows, or synthetic gradients.

Both light mode (mineral alabaster and crisp white paper) and dark mode (charcoal slate and elevated graphite) maintain strict contrast parity, letting Cypress Pine direct attention strictly toward primary actions while semantic crimson, amber, indigo, and emerald remain reserved for rule severity, tool actors, and validation outcomes.

**Key Characteristics:**
- Flat tonal layering delineated by hairline borders (`1px`) with zero ambient drop shadows.
- Self-hosted `Public Sans` paired with `JetBrains Mono` strictly for IDs, row numbers, INR currency totals, and tool telemetry.
- Honest status semantics distinguishing `LLM Tool Call`, `Deterministic Code`, and `Template Fallback · Non-LLM` steps.

## Colors

A disciplined mineral palette where neutrals do the structural work and saturated hues appear only on primary triggers and verification state markers.

### Primary
- **Cypress Pine** (`#145345` light / `#3ca388` dark): Used exclusively for primary call-to-action buttons, brand mark backdrop, active text carets, and keyboard focus outlines.
- **Cypress Pine Deep** (`#0e3f34`): Hover fill state for primary buttons in light mode.
- **Cypress Tint** (`#e8f1ee` with `#104539` ink): Active navigation tab fill, text selection tint, and active sample selection backdrop.

### Secondary
- **High Severity Crimson** (`#fef2f2` surface, `#f3c1c5` border, `#991b1b` ink): Marks high-severity rule triggers (`R2`–`R5`), error banners, and failed tool steps.
- **Medium Severity Amber** (`#fffbeb` surface, `#f6d57a` border, `#92400e` ink): Marks medium-severity flags (`R1`, `R6`), API failure banners, and non-LLM template fallback notices.
- **Verified Emerald** (`#f0fdf4` surface, `#b6ebc8` border, `#166534` ink): Marks clean runs, schema verification passes (`Zod OK`), and verified note figures.
- **LLM Actor Indigo** (`#eef2ff` surface, `#c7d2fe` border, `#3730a3` ink): Identifies genuine Groq `openai/gpt-oss-120b` tool-call steps inside the live log.

### Neutral
- **Mineral Alabaster / Charcoal Canvas** (`#f6f7f4` light / `#0f1316` dark): Primary viewport background canvas.
- **Paper Surface / Graphite Surface** (`#ffffff` light / `#161c20` dark): Elevated panels, cards, inputs, and table bodies.
- **Stone Subtle** (`#ecefe9` light / `#1d252a` dark): Panel headers, table header bands, secondary buttons, and skeleton placeholders.
- **Ledger Ink / Slate Secondary / Slate Muted** (`#131816`, `#414b46`, `#58645e` light; `#ecf1ee`, `#adbbb4`, `#8a9992` dark): Primary headings, body copy, and muted metadata maintaining WCAG AA (`>= 4.5:1`) contrast.

**The Semantic Restraint Rule.** Crimson, amber, emerald, and indigo never appear as decorative flourishes—every tinted badge or banner corresponds directly to a deterministic severity, actor classification, or validation outcome.

**The Tinted Secondary Ink Rule.** Secondary labels and metadata sit on neutral slate-tinted grays (`#414b46` / `#58645e`) derived from the pine-mineral canvas rather than pure neutral grays.

## Typography

**Display Font:** `Public Sans` (fallback `-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif`)
**Body Font:** `Public Sans`
**Label/Mono Font:** `JetBrains Mono` (fallback `ui-monospace, SFMono-Regular, Menlo, monospace`)

**Character:** A crisp civic-engineering grotesque carrying all interface copy and headings cleanly at tight weights, paired with tabular `JetBrains Mono` strictly where column alignment, IDs, or machine telemetry demand fixed character widths.

### Hierarchy
- **Display** (`700`, `2.6rem` max, `1.12` line-height, `-0.025em` tracking): Overview hero thesis statement only.
- **Headline** (`700`, `1.5rem`, `1.25` line-height, `-0.02em` tracking): Page section headings and workbench header.
- **Title** (`700`, `1.125rem`, `1.35` line-height, `-0.01em` tracking): Panel and alert headers.
- **Body** (`400`, `0.875rem–1rem`, `1.6` line-height): Prose descriptions capped around `60ch–70ch`.
- **Label** (`600`, `0.75rem`, `1.35` line-height): Table headers, input labels, buttons, and status pills.

**The Earned Monospace Rule.** Monospace sets `Task ID` tokens, spreadsheet row indices (`#6`), INR (`₹`) amounts, ISO dates (`YYYY-MM-DD`), tool identifiers, and Markdown note previews—never generic body paragraphs or decorative eyebrows.

## Layout

Content sits inside a centered `max-w-7xl` container (`1280px`) with `16px` mobile (`24px` tablet, `32px` desktop) horizontal gutters. The `/` overview pairs a `6/6` asymmetric first-viewport Boundary Ledger split with full-width rule specification tables and a `7/5` pipeline/guardrail split below. The `/run` workbench anchors controls in one top band above a `7/5` dual-pane grid (computed evidence on the left, live tool-call rail and editable note on the right). Below `640px`, dense data tables transition to vertical stacked item cards so no detail columns require horizontal scrolling.

## Elevation & Depth

Surfaces are completely flat at rest—zero ambient drop shadows or elevated glow halos. Depth and separation rely exclusively on three stepped tonal layers (`canvas -> paper -> subtle`) bounded by `1px` hairline borders (`#d5dcd7` light / `#283339` dark).

**The Single Elevation Declaration Rule.** Containers declare elevation once with a full `1px` border and tonal background; never combine borders with wide drop shadows or add one-sided (`border-l-4`) accent strips.

## Shapes

Outer structural panels and alert sections use `12px` rounded corners (`rounded-xl`). Interactive controls (`Button`, `Input`, `Textarea`, sample cards, and dropzone) use `8px` corners (`rounded-lg`), step counters use `6px` (`rounded-md`), and status badges, filter pills, and switches use full pill radii (`9999px`).

## Components

### Buttons
- **Shape:** `8px` radius (`rounded-lg`), minimum `40px` height (`44px` icon hit targets).
- **Primary:** Cypress Pine fill (`#145345`), white text (`#ffffff`), `8px 16px` padding, shifting to `#0e3f34` on hover.
- **Hover / Focus:** `150ms` background color transition; `2px` solid Cypress Pine focus outline with `2px` offset.
- **Secondary / Outline / Ghost:** Stone subtle fill (`#ecefe9`), `1px` strong border outline (`#b4bfb8`), or transparent ghost hovering into subtle stone.

### Chips
- **Style:** Full pill radius (`9999px`), `1px` semantic border, tinted background, `2px 10px` padding, `12px` medium text.
- **State:** Severity filter pills invert to solid Cypress Pine fill with white text when active.

### Cards / Containers
- **Corner Style:** `12px` (`rounded-xl`).
- **Background:** Paper surface (`#ffffff` light / `#161c20` dark) with Stone Subtle (`#ecefe9` / `#1d252a`) header bands.
- **Shadow Strategy:** None (flat tonal layering).
- **Border:** Full `1px` hairline border (`#d5dcd7` light / `#283339` dark).
- **Internal Padding:** `16px–24px` (`p-4` to `p-6`), separating grouped sub-sections with horizontal `1px` dividers rather than nested bordered cards.

### Inputs / Fields
- **Style:** `40px` height, `1px` strong border (`#b4bfb8`), `8px` radius, paper surface background, `6px 12px` padding.
- **Focus:** Border shifts to Cypress Pine with `2px` focus-visible ring.
- **Error / Disabled:** `50%` opacity and `not-allowed` cursor when disabled during active streaming runs.

### Navigation
- Sticky `56px` top bar (`1px` bottom border) housing the `32px` Cypress Pine brand mark, `Overview` (`/`) and `Run` (`/run`) route tabs (`aria-current="page"` highlighted in `#e8f1ee` / `#104539`), live Groq/Fallback status badge, and `44px` light/dark theme toggle.

### Live Tool-Call Rail
- Ordered timeline list displaying step index, monospace tool name (`read_sheet`, `validate_rows`, `find_exceptions`, `write_status_note`, or `template_fallback`), explicit actor badge (`LLM Tool Call` vs `Deterministic Code` vs `Template Fallback · Non-LLM`), schema status (`Failed`, `Zod OK`), latency (`ms`), and expandable `<details>` JSON inspection.

## Do's and Don'ts

### Do:
- **Do** keep all semantic alert states (`high`, `medium`, `ok`, `llm`) tied to verified data, validation status, or execution actor identity.
- **Do** pair `JetBrains Mono` with `font-variant-numeric: tabular-nums` on every row number, currency amount, date, and token budget figure.
- **Do** preserve `>= 28px` height (`>= 44px` width on icon/link actions) across mobile and desktop interactive targets.
- **Do** stack multi-column rule and exception data cleanly below `640px` so row details remain readable without horizontal scrolling.

### Don't:
- **Don't** place uppercase tracked kickers or eyebrow labels above headings.
- **Don't** use one-sided vertical accent bars (`border-l-4`) or drop shadows on bordered cards.
- **Don't** nest bordered cards inside other bordered panels or alerts; use `1px` horizontal dividers instead.
- **Don't** mix icon libraries or substitute emoji/Unicode glyphs—use `@heroicons/react` exclusively.
