---
name: "Campus FAQ Agent"
description: "Calm, trustworthy Indian institute vitreous-enamel wayfinding system built for strict document-grounded Q&A and honest refusals."
colors:
  enamel-green: "#113D2E"
  enamel-green-dark: "#184233"
  corridor-spine: "#0B2A1F"
  corridor-spine-dark: "#09110E"
  chalk-plaster: "#F4F6F4"
  chalk-plaster-dark: "#0C1310"
  notice-surface: "#FFFFFF"
  notice-surface-dark: "#131E19"
  sage-rail: "#E7ECE8"
  sage-rail-dark: "#101915"
  pine-ink: "#151E19"
  pine-ink-dark: "#E6EDE8"
  pine-ink-muted: "#3D4C43"
  pine-ink-muted-dark: "#A9BDB1"
  on-enamel: "#F4F6F4"
  on-enamel-muted: "#CBE0D4"
  stone-rule: "#C6D0C9"
  stone-rule-dark: "#2A3B32"
  stone-strong: "#62776C"
  stone-strong-dark: "#5F7E6D"
  verified-ink: "#113D2E"
  verified-ink-dark: "#74CDA4"
  verified-tint: "#EDF3EF"
  verified-tint-dark: "#142E23"
  verified-border: "#1B5E47"
  verified-border-dark: "#3B8564"
  refusal-ochre: "#8A5508"
  refusal-ochre-dark: "#7C4C06"
  refusal-wash: "#FBF4E6"
  refusal-wash-dark: "#221A0D"
  refusal-border: "#C99D52"
  refusal-border-dark: "#94651D"
  refusal-ink: "#613B04"
  refusal-ink-dark: "#F2C97D"
  cutoff-pin-dark: "#E5A93B"
  brass-rule: "#A66910"
  brass-on-enamel: "#F4D9A0"
  error-crimson: "#A62018"
  error-crimson-dark: "#8F1D16"
  error-wash: "#FDF2F1"
  error-wash-dark: "#261211"
  error-border: "#DF9B96"
  error-border-dark: "#8F3731"
  error-ink: "#7A1711"
  error-ink-dark: "#F8A59F"
typography:
  display:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2rem, 4.5vw, 3.4rem)"
    fontWeight: 800
    lineHeight: 1.04
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "0em"
  body:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0em"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "0.02em"
rounded:
  sm: "2px"
  default: "3px"
  md: "4px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  section: "48px"
components:
  button-primary:
    backgroundColor: "{colors.enamel-green}"
    textColor: "{colors.on-enamel}"
    rounded: "{rounded.default}"
    padding: "10px 16px"
  button-chalk:
    backgroundColor: "{colors.on-enamel}"
    textColor: "{colors.corridor-spine}"
    rounded: "{rounded.default}"
    padding: "10px 16px"
  citation-chip:
    backgroundColor: "{colors.verified-tint}"
    textColor: "{colors.verified-ink}"
    rounded: "{rounded.sm}"
    padding: "8px 10px"
  card-verified:
    backgroundColor: "{colors.notice-surface}"
    textColor: "{colors.pine-ink}"
    rounded: "{rounded.sm}"
    padding: "20px"
  card-refusal:
    backgroundColor: "{colors.refusal-wash}"
    textColor: "{colors.refusal-ink}"
    rounded: "{rounded.sm}"
    padding: "14px 16px"
  composer-input:
    backgroundColor: "{colors.chalk-plaster}"
    textColor: "{colors.pine-ink}"
    rounded: "{rounded.default}"
    padding: "10px 14px"
---

# Design System: Campus FAQ Agent

## Overview

**Creative North Star: "Enamel Academic Wayfinding"**

Campus FAQ Agent draws its visual language from Indian engineering institute vitreous-enamel block plates, painted corridor noticeboards, and departmental allocation desks. Rather than imitating a consumer AI chat toy, every surface behaves like a calm, authoritative academic reference counter: bottle-green enamel marks official structure and verified citations, warm brass-ochre marks policy boundaries where a question is honestly refused, and crimson is strictly isolated to technical or rate-limit errors.

Both the landing page (`/`) and the question workspace (`/ask`) share one restrained architectural grammar in light and dark modes. Surfaces rely on crisp 1px structural rules, flat chalk-plaster or nocturnal slate-green grounds, tabular numerals for similarity measurements, and self-hosted neo-grotesk type with generous `62–66ch` reading measures.

**Key Characteristics:**
- Double-ruled vitreous bottle-green enamel plaques anchor navigation and verified citations without decorative gradients or floating blurs.
- Strict tri-state semantic clarity separates verified answers (bottle-green), non-error policy refusals (brass-ochre), and technical failures (crimson).
- Calibrated cosine-similarity threshold rails (`0.00–1.00`) paired with 3-letter call-number prefixes (`ADM`, `ATT`, `EXM`, `FEE`, `HST`, `LIB`, `TTB`) link claims straight to verbatim source passages.
- Sharp architectural corners (`2px–4px` max), full 4-sided borders, and zero ambient drop shadows across both light and dark registers.

## Colors

The palette pairs green-tinted neutral grounds with three strictly scoped semantic roles so visitors never confuse an honest "I don't know" refusal with a system crash.

### Primary
- **Enamel Bottle-Green** (`#113D2E` light / `#184233` dark): Owns the `/` hero plaque, `/ask` header bar, primary Submit and Ask actions, 3-letter document call-number tags, and verified-answer notice headers.
- **Corridor Spine** (`#0B2A1F` light / `#09110E` dark): Anchors the full-height vertical block-code spine on `/` and operational setup headers such as missing-index notices.
- **Verified Ink & Tint** (`#113D2E` on `#EDF3EF` light / `#74CDA4` on `#142E23` dark): Styles clickable citation chips and inline `[CODE-NN]` markers.

### Secondary
- **Refusal Brass-Ochre** (`#8A5508` header band, `#613B04` ink on `#FBF4E6` light / `#7C4C06` header band, `#F2C97D` ink on `#221A0D` dark): Dedicated to policy boundaries, out-of-scope demo cards, the `0.52` cutoff pin (`#E5A93B` in dark mode), and `"I don't know."` refusal notices.
- **Brass Divider Accent** (`#A66910` rule, `#F4D9A0` text on dark enamel): Frames the corridor spine seam and student-project provenance badge.

### Neutral
- **Chalk Plaster & Nocturnal Slate** (`#F4F6F4` light / `#0C1310` dark): Primary page canvas.
- **Notice Surface** (`#FFFFFF` light / `#131E19` dark): Crisp elevated reading surface for response cards, tables, and sheets.
- **Cool-Sage Rail** (`#E7ECE8` light / `#101915` dark): Secondary structural surface for the `/ask` document sidebar, independent-query bar, and sequential workflow strip.
- **Pine Ink & Stone Rules** (`#151E19` primary / `#3D4C43` secondary / `#62776C` strong border light; `#E6EDE8` primary / `#A9BDB1` secondary / `#5F7E6D` strong border dark): Green-tinted ink and border ramp maintaining WCAG AA contrast on both body copy (`>= 4.5:1`) and non-text UI boundaries (`>= 3.0:1`).

### Named Rules
**The Exclusive Refusal Ochre Rule.** Brass-ochre headers and warm parchment tints appear exclusively on non-error corpus refusals, out-of-scope sample triggers, and the threshold cutoff pin—never on server offline alerts, missing-index warnings, or rate-limit errors.
**The Error Isolation Rule.** Crimson (`#A62018` / `#8F1D16` header band, `#FDF2F1` / `#261211` surface) appears strictly for network failures, `4xx`/`5xx` server errors, character-limit violations, and `429` rate-limit notices.

## Typography

**Display Font:** `Archivo` (self-hosted via `@fontsource/archivo`, weights `400–800`)
**Body Font:** `Archivo` (with `ui-sans-serif, system-ui, sans-serif` fallback)
**Label/Mono Font:** `JetBrains Mono` (self-hosted via `@fontsource/jetbrains-mono`, weights `400–700`)

**Character:** Crisp, square-shouldered neo-grotesk clarity engineered for tight academic signage headlines paired with highly legible monospace tabular readouts for similarity scores and chunk codes.

### Hierarchy
- **Display** (`800`, `clamp(2rem, 4.5vw, 3.4rem)`, line-height `1.04`, tracking `-0.025em`): Hero promise statement on `/` only, balanced across lines.
- **Headline** (`700`, `1.25rem–1.5rem`, line-height `1.2`, tracking `-0.015em`): Section headers (`h2`) and `/ask` welcome header (`h1`).
- **Title** (`700`, `1rem–1.125rem`, line-height `1.3`): Notice plate questions and sheet titles.
- **Body** (`400–500`, `0.9375rem–1rem`, line-height `1.6`): Policy answers and explanations constrained to a `62–66ch` measure with `[overflow-wrap:anywhere]`; mobile composer uses `16px` (`text-base`) to prevent iOS Safari focus zoom.
- **Label / Mono** (`600–700`, `0.75rem`, line-height `1.35`): Minimum `12px` across all functional UI metadata (`tabular-nums` enabled on every score, count, and page number).

### Named Rules
**The Measured Monospace Rule.** `JetBrains Mono` with `tabular-nums` is restricted strictly to data measurements, cosine similarity scores, chunk IDs (`[ATT-01]`), 3-letter call numbers, file names, and keyboard hints—never used for body prose or decorative slogans.

## Layout

Two distinct spatial models govern the two surfaces while keeping shared components uniform:

- **`/` Landing Layout (Persuade):** A full-height left corridor spine (`84px` wide on `lg+` with sticky pinned inner labels, collapsing to a slim horizontal top bar below `lg`) flanks a centered `1160px` container. Vertical rhythm follows `48px` (`space-y-12` / `space-y-14`) between major sections and `16px` (`space-y-4`) between section headings and their content.
- **`/ask` Workspace Layout (Operate):** A locked `100dvh` application shell pairs a `56px` bottle-green header bar with a persistent `300px` cool-sage left document sidebar on `lg+` (collapsing to a slide-over left `Sheet` drawer on viewports under `1024px`) and a centered `760px` scrollable chat thread above a sticky bottom composer.
- **Responsive Floor:** Both routes adapt cleanly down to `360px` with zero horizontal page scroll; desktop tables convert to stacked ruled cards on `< md`, and non-wrapping score badges keep card headers intact.

## Elevation & Depth

Surfaces are completely flat (`box-shadow: none`) and establish hierarchy exclusively through tonal stepping (`canvas` → `rail` → `surface` → `enamel`) and crisp `1px` borders. The sole inset depth cue is `.enamel-plaque`, which uses a double-hairline inset border (`inset 0 0 0 5px var(--bg-enamel), inset 0 0 0 6px rgba(244, 246, 244, 0.22)`) to recall recessed vitreous steel plates.

### Named Rules
**The Flat-By-Default Rule.** Never introduce soft drop shadows, glowing halos, hard neobrutalist block shadows, or frosted-glass blur layers; separation comes from surface contrast and `1px` rules.

## Shapes

Corners stay sharp and architectural across the entire system: `2px` (`sm`) on badges, citation chips, and similarity markers; `3px` (`default`) on buttons, textareas, and search inputs; `0px` on full-bleed ruled notice cards, tables, and drawers. Cards and notice frames always carry full four-sided `1px` borders with solid top header bands (`2px–3px` solid enamel, brass-ochre, or crimson) rather than decorative side stripes.

## Components

Every interactive component enforces visible `2px` offset `:focus-visible` outlines (automatically switching to chalk-white inside `.bg-enamel` and `.bg-spine` regions) and respects `prefers-reduced-motion`.

### Buttons
- **Shape:** `3px` architectural radius, `min-height: 40px` (`44px` on mobile primary Send and CTA controls).
- **Primary (`default`):** Enamel bottle-green fill (`#113D2E` / `#184233`) with chalk text and `10px 16px` padding; darkens slightly on hover and disables cleanly at `50%` opacity during in-flight requests.
- **Hero CTA (`chalk`):** Chalk-white surface (`#F4F6F4`) with deep spine ink (`#0B2A1F`) exclusively over dark bottle-green enamel plaques.
- **Secondary / Ghost:** `1px` `stone-strong` outline on light surfaces (`hover:bg-rail`), or translucent white hairline (`border-white/25`) inside dark headers.

### Chips
- **Style:** `2px` square-cornered inline buttons (`min-height: 38px`) with `1px` `verified-border`, `verified-tint` fill, leading `@heroicons/react` `DocumentTextIcon`, non-wrapping monospace `[CODE-NN]` ID, truncated section title, and non-wrapping `p.N` label.
- **Behavior:** Clicking any inline `[CODE-NN]` token or footer chip opens the right-hand `SourcePassageSheet` displaying full metadata, verbatim chunk text, and a copy button.

### Cards / Containers
- **Noticeboard Plates (Verified / Refusal / Error):** Full-width `1px` bordered container (`0px` outer radius) topped by a full-bleed colored header strip (`bg-enamel`, `bg-refusal-band`, or `bg-error-band`) carrying status icon, uppercase mono state label, and right-aligned tabular similarity score.
- **Bottom Alignment:** Twin comparison plates anchor their footer strip cleanly along a `1px` `stone-rule` divider.

### Inputs / Fields
- **Style:** Auto-growing `<textarea>` (`1px` `stone-strong` border, `3px` radius, `chalk-plaster` fill, `16px` font size on mobile to avoid iOS zoom), switching to `error-band` stroke when input exceeds the `500`-character limit.
- **Keyboard & IME:** `Enter` submits when not composing via IME (`!isComposing && keyCode !== 229`), `Shift+Enter` inserts a newline, and `aria-describedby` announces limit overflow.

### Navigation
- **Header & Spine:** `/` anchors navigation (`How it works`, `Indexed documents`, theme toggle, `Ask a question`) inside the top row of the enamel hero plaque; `/ask` uses a fixed `56px` enamel bar with `Docs (N)` mobile drawer trigger, `<- Campus FAQ Agent` return link, corpus status pill, `Clear chat` (aborting active requests), and theme toggle.

### Calibrated Similarity Rail
- **Signature Inspection Widget (`RetrievalDetails`):** Collapsible disclosure (`@radix-ui/react-collapsible`) containing a calibrated `0.00–1.00` horizontal track with a `2px` vertical `cutoff-pin` line and numbered `1–4` chunk markers. Markers automatically stagger across two vertical lanes when cosine scores fall within `4.5%` of each other so labels never collide, paired with a compact 4-chunk inspection table.

## Do's and Don'ts

### Do:
- **Do** keep all functional metadata, scores, and sidebar labels at `12px` (`0.75rem`) or larger with `tabular-nums`.
- **Do** mark sample figures directly alongside their values (`SAMPLE · CITED`) so readers distinguish fictional demonstration outputs from official university policies.
- **Do** use `@heroicons/react` exclusively across every icon slot, with consistent `16px–20px` sizing.
- **Do** test every focusable control inside both `.bg-enamel` and `.bg-surface` in both light and dark themes.

### Don't:
- **Don't** place floating eyebrow kickers directly above `h1`–`h3` headings; fold numbers or status directly into headings or top plate bands.
- **Don't** style honest corpus refusals and technical/rate-limit/missing-index errors with the same color role.
- **Don't** introduce purple gradients, glassmorphism, glowing orbs, emoji icons, hard offset `4px 4px 0` shadows, or generic three-card SaaS feature rows.
- **Don't** use one-sided `border-left` accent stripes on cards or callouts; keep borders four-sided or top-band structured.
