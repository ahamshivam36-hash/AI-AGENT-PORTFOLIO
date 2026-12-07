---
name: Research Brief Agent
description: Zero-temperature web-grounded market research workspace where every figure opens its code-verified verbatim quote on a printable one-page A4 sheet.
colors:
  canvas-light: "#f6f7f9"
  surface-light: "#ffffff"
  surface-subtle-light: "#eef0f4"
  border-light: "#d5dae2"
  border-control-light: "#7e8899"
  border-strong-light: "#111827"
  ink-light: "#111827"
  ink-muted-light: "#4b5563"
  cobalt-pencil-light: "#1642b8"
  cobalt-pencil-hover-light: "#113494"
  cobalt-tint-light: "#ebf1fc"
  conflict-amber-light: "#9a5200"
  conflict-tint-light: "#fef5e7"
  conflict-border-light: "#e2b878"
  rejected-carmine-light: "#b4232c"
  rejected-tint-light: "#fdf0f1"
  rejected-border-light: "#e7b3b7"
  canvas-dark: "#0d1016"
  surface-dark: "#141821"
  surface-subtle-dark: "#1b212d"
  border-dark: "#2b3344"
  border-control-dark: "#636f87"
  border-strong-dark: "#dce2ec"
  ink-dark: "#eef1f6"
  ink-muted-dark: "#9ca6b8"
  cobalt-pencil-dark: "#6b96ff"
  cobalt-btn-dark: "#2454d3"
  cobalt-btn-hover-dark: "#1d44b0"
  cobalt-tint-dark: "#172546"
  conflict-amber-dark: "#f0a84b"
  conflict-tint-dark: "#2a1f10"
  conflict-border-dark: "#694b21"
  rejected-carmine-dark: "#f27b83"
  rejected-tint-dark: "#2b1518"
  rejected-border-dark: "#6d2c33"
  accent-ink: "#ffffff"
typography:
  display:
    fontFamily: "Source Sans 3 Variable, Source Sans 3, system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Source Sans 3 Variable, Source Sans 3, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Source Sans 3 Variable, Source Sans 3, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Source Sans 3 Variable, Source Sans 3, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "0em"
  label:
    fontFamily: "JetBrains Mono Variable, JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0em"
rounded:
  sm: "4px"
  md: "6px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.cobalt-pencil-light}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "40px"
  button-secondary:
    backgroundColor: "{colors.surface-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "40px"
  input-field:
    backgroundColor: "{colors.surface-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
    height: "40px"
  exhibit-chip:
    backgroundColor: "{colors.cobalt-tint-light}"
    textColor: "{colors.cobalt-pencil-light}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "2px 6px"
  status-badge-verified:
    backgroundColor: "{colors.cobalt-tint-light}"
    textColor: "{colors.cobalt-pencil-light}"
    rounded: "{rounded.sm}"
    padding: "2px 8px"
  quote-block:
    backgroundColor: "{colors.surface-subtle-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.md}"
    padding: "16px"
---

# Design System: Research Brief Agent

## Overview

**Creative North Star: "The Authenticated Research Sheet"**

Research Brief Agent is designed around a calm, monochrome research-document workspace inspired by neutral editorial canvases, paired strictly with two focused analytical conventions: Fact-Checker's Blue-Pencil verification marks on numeric claims and lettered Exhibit numbering (`Exhibit A`, `Exhibit B`, `Exhibit C`) linking every published number to its verbatim source quote.

The visual system rejects ornamental SaaS clichés — purple gradients, glowing orbs, frosted glassmorphism, paper grain textures, decorative rubber stamps, and generic feature-card grids. Hierarchy is achieved through crisp 1px hairline rules, clear spacing ratios, tabular numeracy, and high-contrast ink over flat surfaces across both light and dark themes, folding cleanly into a single printed A4 page.

**Key Characteristics:**
- Neutral monochrome canvas supporting both daylight study and dark-room reading at WCAG AA contrast
- One shared typographic family (`Source Sans 3`) with `JetBrains Mono` reserved strictly for exhibit IDs, indices, URLs, and provenance strings
- Blue-Pencil verification underlines and strikethroughs reserved exclusively for verified, conflicting, and rejected figures — always paired with explicit text and `@heroicons/react` icons
- Zero drop shadows or nested rounded cards; single 1px hairline separation throughout

## Colors

The palette anchors neutral reading grounds so verification ink marks immediately draw analytical attention without visual fatigue.

### Primary
- **Cobalt Checking Ink** (`#1642b8` light · `#6b96ff` dark text/marks · `#2454d3` dark solid buttons): Primary actions, active tabs, solid underlines beneath verified figures, quote highlights, and active Exhibit chips.

### Secondary
- **Conflict Ochre Amber** (`#9a5200` light · `#f0a84b` dark): Reserved strictly for dashed underlines and side-by-side comparison rows when two verified sources disagree.
- **Rejected Carmine Pencil** (`#b4232c` light · `#f27b83` dark): Reserved strictly for strikethroughs on failed draft figures, rejected-claim reason copy, and destructive cancel/clear actions.

### Neutral
- **Canvas Ground** (`#f6f7f9` light · `#0d1016` dark): Outer page background behind elevated document sheets.
- **Document Sheet Surface** (`#ffffff` light · `#141821` dark): Primary reading paper, A4 brief canvas, form containers, and inspector drawers.
- **Subtle Toolbar & Quote Field** (`#eef0f4` light · `#1b212d` dark): Sample disclaimers, table headers, and verbatim quote callouts.
- **Hairline Rule & Interactive Control Border** (`#d5dae2` / `#7e8899` light · `#2b3344` / `#636f87` dark): Structural section dividers (`--border`) and WCAG 2.1 `>= 3:1` accessible input/button edges (`--border-control`).
- **Primary & Muted Ink** (`#111827` / `#4b5563` light · `#eef1f6` / `#9ca6b8` dark): Body copy, headings, labels, and metadata.

### Named Rules
**The Blue-Pencil Restraint Rule.** Verification inks (Cobalt underline, Amber dashed underline, Carmine strikethrough) appear solely on claim verification states, citations, and primary action buttons — never as decorative page ornaments.

**The Never-Color-Alone Rule.** Every verified, conflicting, rejected, partial, or rate-limited state pairs color with explicit label copy and a distinct `@heroicons/react` icon.

## Typography

**Display & Body Font:** Source Sans 3 Variable (`Source Sans 3`, system sans fallback)
**Label/Mono Font:** JetBrains Mono Variable (`JetBrains Mono`, system monospace fallback)

**Character:** A single humanist-workhorse sans carries every heading, interface label, table cell, and A4 brief paragraph, keeping reading columns calm while monospace stamps (`Exhibit A`, URLs, numeric metrics) stand cleanly apart.

### Hierarchy
- **Display** (600 weight, `3rem` desktop / `1.875rem` mobile, `1.08` line-height, `-0.025em` tracking): Landing page promise (`h1`).
- **Headline** (600 weight, `1.875rem`, `1.2` line-height, `-0.02em` tracking): A4 Brief title and major landing section headings (`h2`).
- **Title** (600 weight, `1.125rem`, `1.35` line-height, `-0.015em` tracking): Brief section headings (`h3`) and slide-over Sheet headers.
- **Body** (400 weight, `0.9375rem`–`1rem`, `1.55` line-height): Brief prose, quotes, and descriptions capped at `60–75ch` where prose runs continuously, with `text-wrap: pretty`.
- **Label / Exhibit ID** (600 weight, `0.75rem`, `1.25` line-height): `JetBrains Mono Variable` strictly for `Exhibit A` chips, pipeline counters, URLs, and provenance lines.

### Named Rules
**The Tabular Numeracy Rule.** Every numeric claim, counter, duration, and table cell uses `font-variant-numeric: tabular-nums` so competing figures align cleanly in comparison strips and tables.

## Layout

Content lives inside a centered `1120px` max-width container (`16px` mobile / `24px` tablet+ horizontal padding). On `/`, the interactive fictional sample excerpt renders directly inside the first viewport (`1440x900`) split into an editorial excerpt column (`1.2fr`) and docked Exhibit Inspector (`1fr`), collapsing cleanly into a slide-over Sheet below `1024px`.

On `/research`, the printable brief occupies a centered `210mm` A4 column (`.a4-sheet`) that adapts down to `360px` without horizontal overflow. Under `@media print` (`A4 portrait`, `11mm 12mm` margins), all `.no-print` chrome hides and *Trends* + *Risks* flow into two print columns at `9.2pt` body scale so typical briefs land cleanly on one single A4 page.

## Elevation & Depth

Surfaces are flat by default with zero drop shadows and zero blurred overlays. Depth and visual separation come strictly from tonal ground contrast (`--canvas` vs `--surface` vs `--surface-subtle`) and crisp `1px` solid hairline borders (`--border`).

### Named Rules
**The Single-Border Rule.** Never stack drop shadows onto `1px` bordered containers, and never place rounded bordered cards inside other rounded bordered cards — divide sub-regions with interior horizontal or vertical hairline rules (`divide-y` / `divide-x`).

## Shapes

Corners stay crisp and restrained: `4px` (`--rounded-sm`) for inline `[Exhibit A]` citation chips and status badges; `6px` (`--rounded-md`) for sheets, buttons, inputs, and quote blocks. Circular pills are reserved strictly for live active status dots (`8px` diameter) and standard inline bullet markers.

## Components

### Buttons
- **Shape:** Subtle rounded rectangle (`6px` radius).
- **Primary:** Solid Cobalt (`#1642b8` light / `#2454d3` dark) with crisp white text (`#ffffff`), `40px` height (`8px 16px` padding).
- **Secondary & Ghost:** `1px` accessible control border (`#7e8899` light · `#636f87` dark) on `--surface` (`#ffffff` light · `#141821` dark) shifting to `--surface-subtle` on hover; `:focus-visible` shows a `2px` cobalt outline offset `2px`.

### Exhibit Citation Chips
- **Style:** Inline monospace button (`4px` radius, `2px 6px` padding, `11px` semi-bold), soft cobalt tint (`#ebf1fc` light / `#172546` dark) for verified exhibits or soft amber tint for conflicting exhibits.
- **State:** Active/selected chip flips to solid cobalt fill with white text (`aria-pressed="true"`).

### Inputs / Fields
- **Style:** `1px` accessible control border (`--border-control`), `6px` radius, `40px` height (`8px 12px` padding), `16px` text on mobile stepping to `14px` on `sm+` to prevent iOS Safari focus zoom.
- **Focus & Error:** Cobalt `2px` focus ring and `--accent` text caret; inline validation error text paired via `aria-describedby`.

### Navigation & Tabs
- **Header:** `56px` quiet top bar with `1px` bottom hairline, skip-to-content link, `@heroicons/react` document mark, anchor/workspace links, `Recent (N)` trigger, and light/dark toggle.
- **Workspace Tabs:** Underline tabs (`2px` bottom cobalt indicator on active tab) across *Brief*, *Evidence table*, and *Rejected claims*.

### Verbatim Quote Block & Slide-Over Sheet
- **Quote Container:** Subtle tinted field (`#eef0f4` light / `#1b212d` dark) enclosed in a full `1px` hairline border (never a one-sided left stripe), highlighting the matched numeric figure with `<mark>` cobalt tint and `2px` bottom cobalt rule.
- **Side Sheet:** Full-height right drawer (`max-w-lg`) with `Previous` / `Next` exhibit steppers, 3-line verification checklist, and safe external source link.

## Do's and Don'ts

### Do:
- **Do** mark every verification status with both an explicit text label and a `@heroicons/react` icon alongside color.
- **Do** keep `Source Sans 3 Variable` across all prose/UI and restrict `JetBrains Mono Variable` to Exhibit codes, step numbers, URLs, and numeric provenance.
- **Do** keep every figure inside A4 briefs paired with an interactive `[Exhibit X]` citation button.

### Don't:
- **Don't** add paper textures, rubber stamps, diagonal watermarks, eyebrows/kickers above headings, or one-sided colored border bars (`border-l-4`) on rounded boxes.
- **Don't** install or reference `lucide-react` or substitute Unicode glyphs/emoji for icons.
- **Don't** render untrusted web text with `dangerouslySetInnerHTML` or open `.invalid` sample URLs as live external links.
