---
name: playwright-stage
description: Zero-dependency Playwright staging library for smooth Bezier cursor motion, click ripples, incremental typing, box/spotlight focus highlights, semantic badges, captions, keystroke HUD, smooth scrolling, and MP4 export. Use when recording QA verification or demo videos in Playwright or integrating visual staging into browser workflows.
---

# Playwright Stage

Standalone TypeScript/Bun module providing human-readable browser video staging with zero runtime dependencies. Compatible with both `playwright` and `playwright-core` via structural interfaces (`StagePage`, `StageLocator`, `StageContext`).

## Quick Start

```ts
import { attachStage, exportMp4 } from "playwright-stage"

const stage = await attachStage(page, {
  startX: 640,
  startY: 360,
  durationMs: 420,
  typingDelayMs: 50,
  maxTypingDurationMs: 2000,
})

await stage.caption("Enter equipment details", { tag: "STEP 1/3" })
await stage.hover(page.locator("#nav-item"))
await stage.click(page.locator("#create-btn"))
await stage.fill(page.locator("#name-input"), "PUMP-42")
await stage.press("Enter")
await stage.scrollTo(page.locator("#audit-table"))
await stage.highlight(page.locator("#toast"), {
  mode: "spotlight",
  label: "Record created",
  color: "#22c55e",
  padding: 8,
  badge: { text: "Saved", tone: "success" },
})
await stage.clearHighlight()
await stage.caption(null)
```

### `attachStage(page, options?)`

- **Zero ordering constraints:** Registers `addInitScript` on `page.context()` so overlays persist across every navigation, and evaluates overlay installation on the current document inside a safe `try/catch`. Call `attachStage` either before or after `page.goto(...)`.
- Duplicate-safe: skips injection when `#pw-stage-cursor` already exists on `document.body`, and waits for `DOMContentLoaded` if `document.readyState === "loading"`.

### `Stage` Methods

| Method | Behavior |
| :--- | :--- |
| `click(locator)` | Wait visible -> scroll into view -> smooth Bezier move (18–45 steps, alternating arcs) -> `down` / `up` with click ripple. |
| `dblclick(locator)` | Wait visible -> scroll into view -> smooth Bezier move -> `mouse.dblclick` at target center. |
| `hover(locator)` | Wait visible -> scroll into view -> smooth Bezier move -> short settle pause. |
| `fill(locator, value)` | Click target -> `fill("")` to clear prior text -> `pressSequentially` with per-char delay capped by `maxTypingDurationMs` (floor 5ms). |
| `press(key, options?)` | Flash keycap HUD (`⌘`, `Ctrl`, `Enter`, `Esc`, etc.) -> `keyboard.press(key)` -> hold (`holdMs`, default `650`) -> fade out. |
| `scrollTo(locator, options?)` | Wait visible -> compute vertical offset -> smooth cubic ease-in-out scroll (`durationMs`, default `700`). |
| `caption(text, options?)` | Show top floating subtitle bar (`text` + optional `tag` chip like `"STEP 1/3"`, `"NEW"`, `"TIP"`), or pass `null` to hide. |
| `highlight(locator, options?)` | Wait visible -> scroll into view -> show padded focus frame (`mode: "box" \| "spotlight"`, `label`, `color`, `padding`, `badge: { text, tone }`) with non-overlapping edge-clamped pills. |
| `clearHighlight()` | Fade the highlight frame, label, and badge back to `opacity: 0` and wait for fade-out. |

Badge `tone` accepts `"info"` (default), `"success"`, `"warning"`, or `"error"`. Missing or zero-size bounding boxes throw `"Target element has no visible bounding box"`.

### `exportMp4(inputWebm, outputMp4, options?)`

Converts a Playwright `.webm` recording into an H.264 MP4 (`libx264`, `yuv420p`, `+faststart`) using host `ffmpeg`. Optional settings:

- `trimStartSec`: trim leading blank/startup seconds (`-ss <sec>`).
- `cropHeight`: crop from top (`-vf crop=iw:<height>:0:0`), useful to remove macOS headless Chrome's bottom padding bar.

Throws a clear error when `ffmpeg` is missing (`ENOENT`), options are invalid, or `ffmpeg` exits non-zero.

## Two-Pass Recording Rule

1. **Discovery pass (no recording):** Run normal Playwright actions directly without calling `attachStage` so discovery stays fast and DOM-clean.
2. **Evidence / video pass:** Attach `playwright-stage` only when recording video (`recordVideo` / `--capture video`), and skip staging on credential/login steps.

## `box` vs `spotlight` Guidance

- **`box` (default):** Glowing rounded border around the target without dimming the rest of the screen. Use for multi-step walkthroughs where surrounding context matters.
- **`spotlight`:** Rounded cutout with a `0 0 0 9999px rgba(2, 6, 23, 0.66)` dark backdrop. Use sparingly to draw attention to a critical outcome (confirmation toast, newly created row, error banner).
- **Axe-core contrast rule:** Never run `axe-core` color-contrast audits while `spotlight` is active—its dark backdrop overlays surrounding page text and triggers false-positive contrast failures. Run accessibility audits under `box` mode or after `clearHighlight()`.

## ARIA & Accessibility Isolation Contract

Every injected DOM node (`#pw-stage-style`, `#pw-stage-highlight`, `#pw-stage-highlight-label`, `#pw-stage-badge`, `#pw-stage-caption`, `#pw-stage-keys`, `#pw-stage-cursor`, and transient `.pw-stage-ripple` elements) carries:

- `aria-hidden="true"`
- `role="presentation"`
- `pointer-events: none`

This keeps ARIA snapshots clean, prevents click/focus interception, and avoids false-positive axe violations during `box` mode, captions, keystroke HUD, and pointer actions.

## Consumer Binding

Bind from sibling skills or projects via local package indirection (e.g. `"playwright-stage": "file:../../playwright-stage"` or the global skills directory path `~/.agents/skills/playwright-stage`) so promoting or sharing across machines via `ai-custom` requires zero consumer code edits.
