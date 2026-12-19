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

<!-- impeccable:design-map -->
Name: Atmospheric Spatial Foundation
Colors: primary: primary #6eb2ff; neutral: canvas-dark #090b10; accent: highlight #e5aa5e; neutral: canvas-light #f4f6f9
Fonts: Source Serif 4 (display, h1); Schibsted Grotesk (h2, body); JetBrains Mono (mono)
Spacing: space-1 0.25rem, space-2 0.5rem, space-3 0.75rem, space-4 1rem, space-5 1.5rem, space-6 2rem, space-7 3rem, space-8 4.5rem, space-9 6.5rem
Radius: xs 6px, sm 10px, md 14px, lg 20px, xl 28px, pill 999px
North Star: "Atmospheric Spatial Studio"
Rules:
- The Contrast Floor Rule. On each theme's canvas, target `≥ 5.4:1` for muted ink and `≥ 17:1` for primary ink. Check actual text/background pairings against WCAG AA and control boundaries against `≥ 3:1`.
- The Editorial Rhythm Rule. Headings always receive more vertical space above them than below them, visually binding each title to the passage it introduces.
- The Pure Structure Rule. `[data-effects="off"]` removes blur, ambient lighting, and motion without losing hierarchy. Reduced motion removes motion without changing materials; reduced transparency makes glass opaque without disabling motion.
Elevation:
- Elevation 1: --shadow-1
- Elevation 2: --shadow-2
- Elevation 3: --shadow-3
- Glass Shadow: --shadow-glass
Don't:
- Don't apply Liquid Glass blur to dense body reading columns or nested cards.
- Don't use gradient text, kickers/eyebrows above headings, one-sided accent bars on rounded boxes, or emoji standing in for SVG icons.
- Don't force web-only glass or motion into standalone SVG, print, or plain-text/Markdown outputs.
- Don't re-declare base neutrals, easing curves, or font stacks independently inside individual skills.
Do:
- Do import `foundation/tokens.css` (or the bridged `visual-companion` `foundation` / `foundation-dark` themes) before adding skill-specific layout rules.
- Do pair every status color with explicit text labels and verify `≥ 4.5:1` contrast in both Nocturne and Daylight themes.
- Do theme browser surfaces (`::selection`, `:focus-visible`, custom scrollbars, `tabular-nums`).
- Do use stable names for toggle buttons, expose state with `aria-pressed`, and announce meaningful inline updates politely.
- Do label illustrative metrics as examples rather than measured coverage.
- Do test web surfaces with Pure Structure and reduced motion separately.
Map: foundation/tokens.css
Map: foundation/foundation.css
Map: foundation/showcase.html
Map: foundation/README.md
Full: .impeccable/design-full.md (read a section when you need its detail)
