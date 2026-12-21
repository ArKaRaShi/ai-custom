---
name: playwright-stage
description: Playwright video staging library (smooth cursor, Dynamic Island HUD, zoom, highlights, direct MP4 screencast). Use when recording Playwright QA/demo videos or integrating staging into browser workflows.
---

Zero-dependency TypeScript/Bun library compatible with `playwright` and `playwright-core` via structural interfaces in [`src/index.ts`](src/index.ts).

## Quick Start

```ts
import { attachStage } from "playwright-stage"

const stage = await attachStage(page, { theme: "auto" })
await stage.startRecording({
  output: "artifacts/walkthrough.mp4",
  backdrop: false, // or "aurora" | "slate" | "midnight" | { preset, padding, radius }
})

await stage.caption("Adjust pump threshold", { tag: "1 / 3", progress: 33 })
await stage.zoomTo(page.locator("#threshold-input"), { scale: 1.7 })
await stage.fill(page.locator("#threshold-input"), "4.8")
await stage.resetZoom()
await stage.click(page.locator("#save-btn"))
await stage.highlight(page.locator("#toast"), {
  mode: "spotlight",
  label: "Record created",
  badge: { text: "Saved", tone: "success" },
})
await stage.clearHighlight()

const recording = await stage.stopRecording()
console.log(recording.output, recording.durationSec, recording.chapters)
```

## Recording Workflow & Defaults

1. **Discovery pass:** Run plain Playwright actions directly without `attachStage` so discovery stays fast and DOM-clean.
2. **Evidence / demo pass:** Sign in separately first, then attach `playwright-stage` and wrap the flow with `startRecording` / `stopRecording`.
3. **Prerequisites & defaults:** Requires Playwright `1.59+` (`page.screencast`) and host `ffmpeg` on `PATH`. Captures unpadded JPEG frames straight to H.264 MP4 (`libx264`, `yuv420p`, `+faststart`, `fps: 30`, `crf: 22`, `quality: 90`, `idleSpeed: 3`). Use `backdrop: false` for QA evidence and `"aurora" | "slate" | "midnight"` for polished demos. Full option types live in [`src/index.ts`](src/index.ts).

## `Stage` Methods

| Method | Behavior |
| :--- | :--- |
| `click(locator)` | Wait visible -> scroll -> smooth Bezier move (Fitts pacing by default) -> press with halo ripple. |
| `dblclick(locator)` | Wait visible -> scroll -> smooth Bezier move -> `mouse.dblclick` at center. |
| `hover(locator)` | Wait visible -> scroll -> smooth Bezier move -> short settle pause. |
| `fill(locator, value)` | Click -> clear -> `pressSequentially` capped by `maxTypingDurationMs` (5ms floor). |
| `press(key, options?)` | Flash keycaps in cursor pill -> `keyboard.press` -> hold (`650ms` default) -> hide. |
| `scrollTo(locator, options?)` | Smooth cubic ease-in-out scroll to target (`700ms` default). |
| `zoomTo(locator, options?)` | Zoom `document.body` (`1.1–3.0`, default `1.7`) while keeping HUD `1×` sharp. |
| `resetZoom(options?)` | Smoothly restore `document.body` zoom to `1×` and hide the zoom chip. |
| `drag(source, target, options?)` | Glide from `source` to `target` with grab ring, dashed trail, and cursor pill. |
| `caption(text, options?)` | Update Dynamic Island (`text`, `tag`, `progress` `0–100`) and record a chapter; `null` hides. |
| `chapters(trimStartSec?)` | Return recorded `ChapterMark[]` adjusted for `trimStartSec`. |
| `notice(text, options?)` | Show Island tray message (`tone`, `persist`, `holdMs`; `0` stays until `null`). |
| `highlight(locator, options?)` | Padded focus frame (`box` or `spotlight`, `label`, 6-digit hex `color`, `padding`, `badge`). |
| `clearHighlight()` | Fade highlight frame, label, and badge to `opacity: 0`. |
| `startRecording(options)` | Start `page.screencast.start({ onFrame })` capture into the configured MP4 path. |
| `stopRecording()` | Compress idle gaps at `idleSpeed` (keeping actions and telemetry at `1×`), encode MP4, and return `RecordingResult` with remapped `chapters`. |

## Contracts & Gotchas

- **Attachment & fullscreen:** Call `attachStage` before or after `page.goto`; overlays persist via `addInitScript` and reparent into `document.fullscreenElement` on `fullscreenchange`.
- **Highlights & `axe-core`:** Use `box` (default) when surrounding context matters and `spotlight` sparingly for critical outcomes. Run `axe-core` audits under `box` mode or after `clearHighlight()`; `spotlight`'s dark backdrop causes false-positive contrast failures on surrounding text.
- **Accessibility & privacy:** Every injected node carries `aria-hidden="true"`, `role="presentation"`, and `pointer-events: none` to keep ARIA snapshots and clicks unaffected. Route, network, and error HUDs emit pathname-only URLs and redacted messages (omitting query strings, hashes, headers, and bodies).
- **Consumer binding:** Reference via local package indirection (`"playwright-stage": "file:../../playwright-stage"` or `~/.agents/skills/playwright-stage`) so `ai-custom` promotion requires zero consumer code edits.
