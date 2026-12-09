# Atmospheric Spatial Foundation

Single source of truth for the visual identity of every skill and tool in `ai-custom` that produces visual outputs.

## Structure

```text
foundation/
├── tokens.css                  # Color, glass, lighting, elevation, typography, spacing, motion, viz tokens
├── foundation.css              # Base styles, material planes, typography roles, UI & diagram primitives
├── showcase.html               # Interactive reference showcase (Nocturne, Daylight, Pure Structure)
├── README.md                   # Integration, medium adaptation, and extension guide
└── examples/
    ├── editorial-brief.html    # Read mode: long-form architecture / explanation brief
    ├── verification-summary.html # Operate mode: standalone offline verification report
    └── system-diagram.svg      # Portable vector SVG architecture diagram
```

## How Skills Inherit the Foundation

### 1. Direct HTML / Web Skills

Link `tokens.css` and `foundation.css` first, then layer skill-specific layout CSS on top without re-declaring base neutrals, contrast ratios, or motion curves:

```html
<link rel="stylesheet" href="../foundation/tokens.css" />
<link rel="stylesheet" href="../foundation/foundation.css" />
```

Set `<html data-theme="dark">` (Nocturne, default) or `<html data-theme="light">` (Daylight Atelier). Add `data-effects="off"` to verify Pure Structure clarity without blur, lighting, or animation.

### 2. `visual-companion` Skill

`visual-companion` ships bridged theme files under `.agents/skills/visual-companion/assets/ui/themes/`:

- `foundation.css` (`data-ui-theme="foundation"` — Daylight Atelier)
- `foundation-dark.css` (`data-ui-theme="foundation-dark"` — Nocturne)

Link both in `templates/page.html` or any Freestyle/Presentation page and let `matchMedia("(prefers-color-scheme: dark)")` switch between them. Run `scripts/inline-ui.ts` when producing a standalone HTML file.

### 3. Standalone Offline HTML Tools

For self-contained reports or ZIP bundles (such as `verification-report`):

- Inline the needed custom properties from `foundation/tokens.css`.
- Rely on the built-in system fallback stack (`Iowan Old Style` / `Georgia`, `-apple-system`, `ui-monospace`) so offline environments render with the exact same rhythm and contrast.
- Prefer solid elevated surfaces (`--color-surface-elevated`) and hairline borders (`--border-default`) over heavy `backdrop-filter` blur where print or static snapshots matter.

### 4. SVG Diagrams & Data Visualizations

Use the `--viz-1` through `--viz-6` categorical tokens, `--viz-node-bg`, `--viz-node-stroke`, `--viz-edge`, and a consistent `1.5px–1.75px` stroke weight. See [examples/system-diagram.svg](examples/system-diagram.svg) for a portable standalone SVG that embeds the exact foundation palette.

## Medium Adaptation Rules

Do not force web-only effects into media that do not support them:

| Medium | Keep | Adapt / Omit |
| --- | --- | --- |
| Interactive Web | Full tokens, Liquid Glass chrome, directional aura, spatial motion | Keep body text on opaque `base` / `elevated` planes |
| Offline HTML / Print | Palette, contrast (`≥ 5.4:1`), editorial typography, spacing scale | Replace glass blur with solid surfaces + borders; omit entrance motion |
| Standalone SVG | Neutral canvas/node tones, `--viz-*` hues, clean 1.5px strokes | Inline hex values from `tokens.css` when CSS vars are unavailable |
| Markdown / Terminal | Editorial hierarchy, progressive disclosure, tabular alignment | Never simulate glass, shadows, or decorative chrome in plain text |

## Extending Without Fragmenting Identity

1. **Keep content & layout skill-owned.** The foundation governs *material, color, type, elevation, motion, and diagram grammar*—never a fixed card grid or page template.
2. **Add tokens only when reused across 2+ skills.** One-off domain styles belong in the skill's own stylesheet using existing semantic tokens (`--color-accent`, `--space-*`, `--radius-*`, `--ease-*`).
3. **Never add unverified ink colors.** Any new text/surface pairing must meet WCAG AA (`≥ 4.5:1` body, `≥ 3:1` large text) in both Nocturne and Daylight themes.
4. **Preserve the Pure Structure invariant.** Before shipping any new visual primitive, toggle `data-effects="off"` and confirm hierarchy, affordances, and readability still hold.
