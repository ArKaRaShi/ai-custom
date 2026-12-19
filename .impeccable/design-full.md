---
name: Atmospheric Spatial Foundation
description: Default repository-wide visual design system for all skills producing visual outputs in ai-custom.
colors:
  primary: "#6eb2ff"
  primary-hover: "#8cc4ff"
  primary-ink: "#071322"
  highlight: "#e5aa5e"
  canvas-dark: "#090b10"
  surface-inset-dark: "#06080c"
  surface-base-dark: "#10131b"
  surface-elevated-dark: "#161b26"
  ink-primary-dark: "#f2f4f8"
  ink-secondary-dark: "#a8b2c2"
  ink-muted-dark: "#8490a3"
  primary-light: "#1c5be0"
  primary-light-hover: "#1449bd"
  canvas-light: "#f4f6f9"
  surface-inset-light: "#eaedf3"
  surface-base-light: "#ffffff"
  ink-primary-light: "#101521"
  ink-secondary-light: "#434e63"
  ink-muted-light: "#59657b"
  success: "#4fd19b"
  warning: "#ebb052"
  danger: "#f27474"
typography:
  display:
    fontFamily: "\"Source Serif 4\", \"Iowan Old Style\", \"Palatino Linotype\", Georgia, serif"
    fontSize: "clamp(2.625rem, 4.8vw, 4.35rem)"
    fontWeight: 400
    lineHeight: 1.04
    letterSpacing: "-0.028em"
  h1:
    fontFamily: "\"Source Serif 4\", \"Iowan Old Style\", \"Palatino Linotype\", Georgia, serif"
    fontSize: "clamp(1.9rem, 3vw, 2.65rem)"
    fontWeight: 400
    lineHeight: 1.18
    letterSpacing: "-0.018em"
  h2:
    fontFamily: "\"Schibsted Grotesk\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "clamp(1.375rem, 2vw, 1.75rem)"
    fontWeight: 600
    lineHeight: 1.18
    letterSpacing: "-0.018em"
  body:
    fontFamily: "\"Schibsted Grotesk\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "0.96875rem"
    fontWeight: 400
    lineHeight: 1.62
    letterSpacing: "0em"
  mono:
    fontFamily: "\"JetBrains Mono\", ui-monospace, \"SF Mono\", Menlo, monospace"
    fontSize: "0.85em"
    fontWeight: 400
    lineHeight: 1.38
    letterSpacing: "-0.01em"
rounded:
  xs: "6px"
  sm: "10px"
  md: "14px"
  lg: "20px"
  xl: "28px"
  pill: "999px"
spacing:
  space-1: "0.25rem"
  space-2: "0.5rem"
  space-3: "0.75rem"
  space-4: "1rem"
  space-5: "1.5rem"
  space-6: "2rem"
  space-7: "3rem"
  space-8: "4.5rem"
  space-9: "6.5rem"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-ink}"
    rounded: "{rounded.pill}"
    padding: "0 1rem"
    height: "38px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.primary-ink}"
  surface-base:
    backgroundColor: "{colors.surface-base-dark}"
    textColor: "{colors.ink-primary-dark}"
    rounded: "{rounded.lg}"
  surface-elevated:
    backgroundColor: "{colors.surface-elevated-dark}"
    textColor: "{colors.ink-primary-dark}"
    rounded: "{rounded.lg}"
  pill:
    backgroundColor: "{colors.surface-elevated-dark}"
    textColor: "{colors.ink-secondary-dark}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
---

# Design System: Atmospheric Spatial Foundation

## Overview

**Creative North Star: "Atmospheric Spatial Studio"**

A unified visual foundation for every skill and tool in `ai-custom` producing visual outputs—combining translucent Liquid Glass materials, restrained directional lighting, editorial typography, and fluid spatial continuity. The normative CSS tokens live in [foundation/tokens.css](../foundation/tokens.css) and [foundation/foundation.css](../foundation/foundation.css). See the [interactive showcase](../foundation/showcase.html) and the [integration guide](../foundation/README.md).

The system separates visual identity from page composition: skills own their layout and domain structures while inheriting shared neutrals, contrast pairs, surface tiers, motion curves, and diagram styling. Every surface must remain legible and balanced even when blur, lighting, and animation are stripped via `[data-effects="off"]`.

## Colors

Mineral neutrals carry roughly 90% of every surface so content, diagrams, and evidence stay calm. Nocturne (`[data-theme="dark"]`, default) pairs deep obsidian-slate canvas (`#090b10`) with stepped cool-stone planes (`#10131b`, `#161b26`); Daylight Atelier (`[data-theme="light"]`) pairs alabaster-mist canvas (`#f4f6f9`) with crisp white elevated planes (`#ffffff`).

- **Primary Accent:** Glacier blue (`#6eb2ff` dark / `#1c5be0` light) leads primary actions, active diagram paths, and keyboard focus rings.
- **Secondary Highlight:** Warm amber (`#e5aa5e` dark / `#a8620a` light) provides restrained directional warmth and secondary emphasis.
- **Semantics:** Success (`#4fd19b` / `#117a50`), Warning (`#ebb052` / `#9e5c00`), Danger (`#f27474` / `#c02a2a`), and Info (`#6eb2ff` / `#1c5be0`).
- **Data Visualization:** Six perceptually balanced categorical series (`--viz-1` through `--viz-6`) for charts and SVG diagrams.

**The Contrast Floor Rule.** On each theme's canvas, target `≥ 5.4:1` for muted ink and `≥ 17:1` for primary ink. Check actual text/background pairings against WCAG AA and control boundaries against `≥ 3:1`.

## Typography

**Display Font:** Source Serif 4 (fallback: Iowan Old Style, Palatino Linotype, Georgia, serif)
**Body Font:** Schibsted Grotesk (fallback: -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif)
**Label/Mono Font:** JetBrains Mono (fallback: ui-monospace, SF Mono, Menlo, monospace)

**Character:** Editorial optical serif headlines establish quiet authority against a crisp neo-grotesque UI voice; monospace is reserved strictly for tokens, code, and tabular measurements.

### Hierarchy
- **Display** (`400`, `clamp(2.625rem, 4.8vw, 4.35rem)`, `1.04`, `-0.028em`): Opening thesis headings only.
- **Heading 1** (`400`, `clamp(1.9rem, 3vw, 2.65rem)`, `1.18`, `-0.018em`): Major section titles.
- **Heading 2** (`600`, `clamp(1.375rem, 2vw, 1.75rem)`, `1.18`, `-0.018em`): Sub-sections and editorial article headings.
- **Body** (`400`, `0.96875rem`, `1.62`, max `66ch`): Reading columns and descriptions.
- **Mono** (`400`, `0.85em`, `1.38`, `-0.01em`): Token names, code identifiers, and `tabular-nums` figures.

**The Editorial Rhythm Rule.** Headings always receive more vertical space above them than below them, visually binding each title to the passage it introduces.

## Layout

Fluid single-column and asymmetric two-column compositions sit inside `.container` (`min(1160px, calc(100% - 2.5rem))`, tightening to `calc(100% - 1.5rem)` at `640px` and below). Editorial reading columns cap at `66ch` (`--measure-editorial`). Spacing follows a `4px` base scale (`--space-1` `4px` through `--space-9` `104px`). Skills are encouraged to vary density and composition by mode (Read, Operate, Experience) rather than repeating uniform card grids.

## Elevation & Depth

Depth uses a hybrid of tonal surface stepping, directional ambient light on the canvas, selective `backdrop-filter` glass on floating chrome, and soft offset shadows. Body reading columns sit on opaque `base` or `elevated` surfaces; Liquid Glass is reserved for floating docks, lenses, and overlays.

### Shadow Vocabulary
- **Elevation 1** (`--shadow-1`): Subtle resting separation on base surfaces and thumbs.
- **Elevation 2** (`--shadow-2`): Lifted interactive sheets and focused containers.
- **Elevation 3** (`--shadow-3`): High-focus floating dialogs and overlays.
- **Glass Shadow** (`--shadow-glass`): Soft drop shadow combined with a 1px inset top specular highlight.

**The Pure Structure Rule.** `[data-effects="off"]` removes blur, ambient lighting, and motion without losing hierarchy. Reduced motion removes motion without changing materials; reduced transparency makes glass opaque without disabling motion.

## Shapes

Spatial concentricity governs radii: `6px` (`xs`) for color chips, `10px` (`sm`) for compact rows and cells, `14px` (`md`) for recessed wells and disclosures, `20px` (`lg`) for primary surfaces, `28px` (`xl`) for floating docks and stage frames, and `999px` (`pill`) for buttons, status pills, and segmented controls. Iconography uses a consistent `1.6px` rounded stroke SVG grid.

## Components

### Buttons
- **Shape:** Full pill (`999px`), minimum height `38px`, horizontal padding `16px`.
- **Primary:** `--color-accent` fill with `--color-accent-ink` text; retains `--color-accent-ink` on hover even when rendered as `<a class="btn btn-primary">`.
- **Variants:** `btn-glass` (translucent with top specular hairline), `btn-subtle`, `btn-ghost`, and `btn-danger`.
- **States:** Explicit hover, active scale (`0.975`), keyboard `:focus-visible` dual-ring (`--focus-ring`), and disabled (`opacity: 0.44`).
- **Toggles:** Keep the label stable and expose selection with `aria-pressed`; for example, `Pure Structure` remains the label when enabled. Use a polite live region for a meaningful inline result, such as the text that describes the selected diagram node.

### Status Pills
- **Style:** Pill (`999px`), `4px 10px` padding, `white-space: nowrap`, subtle semantic tint fill and border, leading `6px` dot paired with explicit text label.
- **Variants:** `pill-success`, `pill-warning`, `pill-danger`, `pill-info`, and neutral default.

### Spatial Segmented Control
- **Style:** Pill track (`--color-surface-inset`) housing a spring-animated elevated pill thumb (`--ease-spring`, `280ms`) that slides smoothly between sibling options.

### Progressive Disclosure Rows
- **Style:** Native `<details class="disclosure-row">` collapsed to one-line summaries with a rotating `16px` chevron; expands to `.surface-elevated` with a top hairline divider.

### Navigation Dock
- **Style:** Floating `.surface-glass-strong` dock with brand, section links, and theme/structure controls. Keep section navigation available in narrow layouts and ensure sticky controls never cover anchor destinations or keyboard focus.

## Do's and Don'ts

### Do:
- **Do** import `foundation/tokens.css` (or the bridged `visual-companion` `foundation` / `foundation-dark` themes) before adding skill-specific layout rules.
- **Do** pair every status color with explicit text labels and verify `≥ 4.5:1` contrast in both Nocturne and Daylight themes.
- **Do** theme browser surfaces (`::selection`, `:focus-visible`, custom scrollbars, `tabular-nums`).
- **Do** label illustrative metrics as examples rather than measured coverage.
- **Do** test web surfaces with Pure Structure and reduced motion separately.

### Don't:
- **Don't** apply Liquid Glass blur to dense body reading columns or nested cards.
- **Don't** use gradient text, kickers/eyebrows above headings, one-sided accent bars on rounded boxes, or emoji standing in for SVG icons.
- **Don't** force web-only glass or motion into standalone SVG, print, or plain-text/Markdown outputs.
- **Don't** re-declare base neutrals, easing curves, or font stacks independently inside individual skills.
