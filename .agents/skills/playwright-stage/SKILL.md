---
name: playwright-stage
description: Zero-dependency Playwright staging library with an Apple Liquid Glass 1+1 Dynamic Island HUD, smooth Bezier cursor motion, camera zoom, grab-and-drop trails, incremental typing, box/spotlight focus highlights, live network/JS-error telemetry, and MP4 export. Use when recording QA verification or demo videos in Playwright or integrating visual staging into browser workflows.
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
  theme: "auto", // "auto" | "glass-light" | "glass-dark"
  urlBar: true,
  networkHud: true,
  errorHud: true,
})

await stage.caption("Adjust pump threshold", { tag: "1 / 3", progress: 33 })
await stage.zoomTo(page.locator("#threshold-input"), { scale: 1.7 })
await stage.fill(page.locator("#threshold-input"), "4.8")
await stage.resetZoom()
await stage.click(page.locator("#save-btn"))
await stage.drag(page.locator("#card-queued"), page.locator("#lane-active"))
await stage.highlight(page.locator("#toast"), {
  mode: "spotlight",
  label: "Record created",
  color: "#22c55e",
  badge: { text: "Saved", tone: "success" },
})
await stage.clearHighlight()
const chapters = stage.chapters(0.4)
```

### `attachStage(page, options?)`

- **Zero ordering constraints:** Registers `addInitScript` on `page.context()` so overlays persist across every navigation, and evaluates overlay installation on the current document inside a safe `try/catch`. Call `attachStage` either before or after `page.goto(...)`.
- **1+1 Liquid Glass Dynamic Island (`#pw-stage-island` + `#pw-stage-cursor-pill`):** Concentrates viewer attention into one frosted top-center capsule (step counter, title, integrated 2px progress hairline, contextual route/zoom chip, and expandable alert tray) plus one cursor-attached micro-pill so corners stay clean.
- **Adaptive Glass Theme (`theme: "auto"` default):** `"glass-light"` (translucent frosted white with specular bevel and dark ink), `"glass-dark"` (obsidian frosted glass), or `"auto"` (detects page background luminance).
- **Fullscreen Top Layer Support:** Automatically reparents `#pw-stage-root` into `document.fullscreenElement` on `fullscreenchange` (and back to `document.documentElement` on exit) so Dynamic Island captions, cursor, ripples, and highlights remain visible inside element fullscreen views.
- **Show-Only-On-Change Route & Reload HUD (`urlBar: true` default):** Flashes `window.location.pathname` (never `location.search` or `location.hash`) for `1.4s` on navigation, `pushState`/`replaceState`/`popstate`, and `reload` before collapsing cleanly. Pass `{ urlBar: false }` to suppress route flashes.
- **Live Network & Silent JS Error HUD (`networkHud: true`, `errorHud: true` default):**
  - Listens to `fetch`/`xhr` requests (pathname only; never bodies/headers/query strings). In-flight and `2xx` responses pulse calmly in the cursor micro-pill; `>= 400`, `requestfailed`, and `pageerror` hide the cursor pill, flash a crimson halo, and expand the top Dynamic Island ruby tray with zero duplicate clutter.

### `Stage` Methods

| Method | Behavior |
| :--- | :--- |
| `click(locator)` | Wait visible -> scroll into view -> smooth Bezier move (18–45 steps, alternating arcs) -> tactile cursor press with soft halo ripple. |
| `dblclick(locator)` | Wait visible -> scroll into view -> smooth Bezier move -> `mouse.dblclick` at target center. |
| `hover(locator)` | Wait visible -> scroll into view -> smooth Bezier move -> short settle pause. |
| `fill(locator, value)` | Click target -> `fill("")` to clear prior text -> `pressSequentially` with per-char delay capped by `maxTypingDurationMs` (floor 5ms). |
| `press(key, options?)` | Flash keycaps inside the cursor-attached glass pill -> `keyboard.press(key)` -> hold (`holdMs`, default `650`) -> fade out. |
| `scrollTo(locator, options?)` | Wait visible -> compute vertical offset -> smooth cubic ease-in-out scroll (`durationMs`, default `700`). |
| `zoomTo(locator, options?)` | Smoothly zoom `document.body` (`scale` `1.1–3.0`, default `1.7`; `durationMs`, default `600`) centered on target while HUD stays `1×` sharp and displays the zoom chip. |
| `resetZoom(options?)` | Smoothly return `document.body` zoom to `1×` and hide the zoom chip (`durationMs`, default `560`). |
| `drag(source, target, options?)` | Move smoothly to `source` -> hold mouse down -> glide along Bezier arc with grab ring, dashed SVG trail, and cursor pill (`label`, default `"Dragging"`) -> release on `target` (`"Moved"`). |
| `caption(text, options?)` | Update the top Dynamic Island (`text`, optional `tag` chip, optional `progress` `0–100` hairline) and record a chapter timestamp; pass `null` to hide. |
| `chapters(trimStartSec?)` | Return recorded `ChapterMark[]` adjusted for `trimStartSec` (`index`, `tag`, `title`, `timeSec`). |
| `notice(text, options?)` | Surface non-pointer events (`tone`, `persist`, `holdMs`) in the Island tray (`holdMs: 0` stays until cleared); pass `null` to clear. |
| `highlight(locator, options?)` | Wait visible -> scroll into view -> show padded focus frame (`mode: "box" \| "spotlight"`, `label`, `color`, `padding`, `badge: { text, tone }`) with edge-clamped pills. |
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

Every injected DOM node (`#pw-stage-style`, `#pw-stage-root` on `document.documentElement`, `#pw-stage-island`, `#pw-stage-highlight`, `#pw-stage-cursor-pill`, `#pw-stage-cursor`, and transient `.pw-stage-ripple` elements) carries:

- `aria-hidden="true"`
- `role="presentation"`
- `pointer-events: none`

This keeps `document.body` ARIA snapshots clean, prevents click/focus interception, and avoids false-positive axe violations during `box` mode, Dynamic Island captions/alerts, cursor pills, and pointer actions.

## Consumer Binding

Bind from sibling skills or projects via local package indirection (e.g. `"playwright-stage": "file:../../playwright-stage"` or the global skills directory path `~/.agents/skills/playwright-stage`) so promoting or sharing across machines via `ai-custom` requires zero consumer code edits.
