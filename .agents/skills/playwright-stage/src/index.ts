import type { ZoomTransform } from "./geometry.ts"
import {
  computeBezierPoints,
  computeFittsDurationMs,
  computeHighlightLayout,
  computeScrollDeltaY,
  computeTypingDelay,
  computeZoomTransform,
  formatKeyCaps,
} from "./geometry.ts"
import type { HighlightPayload } from "./overlay-actions.ts"
import {
  applyCaptionInPage,
  applyHighlightInPage,
  applyNoticeInPage,
  applyZoomInPage,
  clearAllNoticesInPage,
  clearHighlightInPage,
  hideKeysInPage,
  resetZoomInPage,
  setDragVisualInPage,
  showCursorPillInPage,
  showKeysInPage,
  smoothScrollInPage,
} from "./overlay-actions.ts"
import {
  hideUrlBarInPage,
  installStageOverlaysInPage,
  setDarkThemeInPage,
  setLightThemeInPage,
} from "./overlay-install.ts"
import type {
  RecorderChapterMark,
  RecordingResult,
  RecordOptions,
  StageScreencast,
} from "./recorder.ts"
import { createStageRecorder } from "./recorder.ts"
import type { StageNetworkRequest, StageNetworkResponse } from "./telemetry.ts"
import { attachTelemetry } from "./telemetry.ts"

export type {
  RecordingResult,
  RecordOptions,
  StageScreencast,
  StageScreencastFrame,
  StudioBackdropOptions,
  StudioPreset,
} from "./recorder.ts"
export type { StageNetworkRequest, StageNetworkResponse } from "./telemetry.ts"

export interface StageContext {
  addInitScript: (script: () => void) => Promise<unknown>
}

export interface StageBoundingBox {
  x: number
  y: number
  width: number
  height: number
}

export interface StageLocator {
  waitFor: (options?: { state?: "attached" | "detached" | "visible" | "hidden" }) => Promise<void>
  scrollIntoViewIfNeeded: () => Promise<void>
  boundingBox: () => Promise<StageBoundingBox | null>
  fill: (value: string) => Promise<void>
  pressSequentially: (text: string, options?: { delay?: number }) => Promise<void>
}

export interface StagePage {
  context: () => StageContext
  mouse: {
    move: (x: number, y: number) => Promise<void>
    down: () => Promise<void>
    up: () => Promise<void>
    dblclick: (x: number, y: number) => Promise<void>
  }
  keyboard: {
    press: (key: string) => Promise<void>
  }
  waitForTimeout: (timeout: number) => Promise<void>
  viewportSize: () => { width: number; height: number } | null
  evaluate: <Arg>(pageFunction: (arg: Arg) => void | Promise<void>, arg: Arg) => Promise<void>
  screencast?: StageScreencast | undefined
  on?(event: "request", listener: (request: StageNetworkRequest) => void): unknown
  on?(event: "response", listener: (response: StageNetworkResponse) => void): unknown
  on?(event: "requestfailed", listener: (request: StageNetworkRequest) => void): unknown
  on?(event: "pageerror", listener: (error: Error) => void): unknown
}

export type StageTheme = "auto" | "glass-light" | "glass-dark"

export interface StageOptions {
  startX?: number | undefined
  startY?: number | undefined
  durationMs?: number | undefined
  typingDelayMs?: number | undefined
  maxTypingDurationMs?: number | undefined
  urlBar?: boolean | undefined
  theme?: StageTheme | undefined
  networkHud?: boolean | undefined
  errorHud?: boolean | undefined
}

export type HighlightMode = "box" | "spotlight"
export type BadgeTone = "info" | "success" | "warning" | "error"

export interface HighlightBadge {
  text: string
  tone?: BadgeTone | undefined
}

export interface HighlightOptions {
  mode?: HighlightMode | undefined
  label?: string | undefined
  color?: string | undefined
  padding?: number | undefined
  badge?: HighlightBadge | undefined
}

export interface PressOptions {
  holdMs?: number | undefined
}

export interface ScrollOptions {
  durationMs?: number | undefined
}

export interface CaptionOptions {
  tag?: string | undefined
  progress?: number | undefined
}

export interface NoticeOptions {
  tone?: BadgeTone | undefined
  persist?: boolean | undefined
  holdMs?: number | undefined
}

export interface ZoomOptions {
  scale?: number | undefined
  durationMs?: number | undefined
}

export interface DragOptions {
  durationMs?: number | undefined
  label?: string | undefined
}

export type ChapterMark = RecorderChapterMark

export interface Stage {
  click: (locator: StageLocator) => Promise<void>
  dblclick: (locator: StageLocator) => Promise<void>
  hover: (locator: StageLocator) => Promise<void>
  fill: (locator: StageLocator, value: string) => Promise<void>
  press: (key: string, options?: PressOptions) => Promise<void>
  scrollTo: (locator: StageLocator, options?: ScrollOptions) => Promise<void>
  caption: (text: string | null, options?: CaptionOptions) => Promise<void>
  notice: (text: string | null, options?: NoticeOptions) => Promise<void>
  highlight: (locator: StageLocator, options?: HighlightOptions) => Promise<void>
  clearHighlight: () => Promise<void>
  zoomTo: (locator: StageLocator, options?: ZoomOptions) => Promise<void>
  resetZoom: (options?: Pick<ZoomOptions, "durationMs">) => Promise<void>
  drag: (source: StageLocator, target: StageLocator, options?: DragOptions) => Promise<void>
  chapters: (trimStartSec?: number) => ChapterMark[]
  startRecording: (options: RecordOptions) => Promise<void>
  stopRecording: () => Promise<RecordingResult>
}

const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/

async function resolveTargetBox(
  locator: StageLocator,
  scrollFirst = true,
): Promise<StageBoundingBox> {
  await locator.waitFor({ state: "visible" })
  if (scrollFirst) {
    await locator.scrollIntoViewIfNeeded()
  }
  const box = await locator.boundingBox()
  if (box === null || box.width <= 0 || box.height <= 0) {
    throw new Error("Target element has no visible bounding box")
  }
  return box
}

export async function attachStage(page: StagePage, options: StageOptions = {}): Promise<Stage> {
  const ctx = page.context()
  await ctx.addInitScript(installStageOverlaysInPage)
  if (options.theme === "glass-light") {
    await ctx.addInitScript(setLightThemeInPage)
  } else if (options.theme === "glass-dark") {
    await ctx.addInitScript(setDarkThemeInPage)
  }
  if (options.urlBar === false) {
    await ctx.addInitScript(hideUrlBarInPage)
  }

  try {
    await page.evaluate(installStageOverlaysInPage, undefined)
    if (options.theme === "glass-light") {
      await page.evaluate(setLightThemeInPage, undefined)
    } else if (options.theme === "glass-dark") {
      await page.evaluate(setDarkThemeInPage, undefined)
    }
    if (options.urlBar === false) {
      await page.evaluate(hideUrlBarInPage, undefined)
    }
  } catch {
    // Page may not have an active document yet; init script handles upcoming navigations.
  }

  const recorder = createStageRecorder(page)

  attachTelemetry(page, {
    networkHud: options.networkHud !== false,
    errorHud: options.errorHud !== false,
    onActivity: (holdMs) => {
      const t = recorder.nowSec()
      if (t !== null) {
        recorder.markActive(Math.max(0, t - 0.2), t + holdMs / 1000 + 0.3)
      }
    },
  })

  const attachedAtMs = performance.now()
  let chapterMarks: ChapterMark[] = []
  let recordingChapters: ChapterMark[] = []
  let zoomState: ZoomTransform = { scale: 1, tx: 0, ty: 0 }
  let currentX = options.startX ?? 640
  let currentY = options.startY ?? 360
  const fixedDurationMs = options.durationMs
  const typingDelayMs = options.typingDelayMs ?? 50
  const maxTypingDurationMs = options.maxTypingDurationMs ?? 2000
  let moveIndex = 0

  const moveTo = async (
    targetX: number,
    targetY: number,
    targetWidthPx = 64,
    customDurationMs?: number,
    onStep?: (x: number, y: number) => Promise<void>,
  ): Promise<void> => {
    const distPx = Math.hypot(targetX - currentX, targetY - currentY)
    const moveDurationMs =
      customDurationMs ?? fixedDurationMs ?? computeFittsDurationMs(distPx, targetWidthPx)
    const points = computeBezierPoints(
      { x: currentX, y: currentY },
      { x: targetX, y: targetY },
      moveIndex,
    )
    moveIndex += 1
    const stepDelay = Math.max(8, Math.round(moveDurationMs / points.length))

    for (const point of points) {
      await page.mouse.move(point.x, point.y)
      if (onStep !== undefined) {
        await onStep(point.x, point.y)
      }
      await page.waitForTimeout(stepDelay)
    }

    currentX = targetX
    currentY = targetY
  }

  const click = async (locator: StageLocator): Promise<void> =>
    recorder.trackActive(async () => {
      const box = await resolveTargetBox(locator)
      await moveTo(box.x + box.width / 2, box.y + box.height / 2, box.width)
      await page.waitForTimeout(80)
      await page.mouse.down()
      await page.waitForTimeout(60)
      await page.mouse.up()
      await page.waitForTimeout(180)
    })

  const dblclick = async (locator: StageLocator): Promise<void> =>
    recorder.trackActive(async () => {
      const box = await resolveTargetBox(locator)
      const centerX = box.x + box.width / 2
      const centerY = box.y + box.height / 2
      await moveTo(centerX, centerY, box.width)
      await page.waitForTimeout(80)
      await page.mouse.dblclick(centerX, centerY)
      await page.waitForTimeout(180)
    })

  const hover = async (locator: StageLocator): Promise<void> =>
    recorder.trackActive(async () => {
      const box = await resolveTargetBox(locator)
      await moveTo(box.x + box.width / 2, box.y + box.height / 2, box.width)
      await page.waitForTimeout(150)
    })

  const fill = async (locator: StageLocator, value: string): Promise<void> =>
    recorder.trackActive(async () => {
      await click(locator)
      await locator.fill("")
      if (value.length > 0) {
        const delay = computeTypingDelay(value.length, typingDelayMs, maxTypingDurationMs)
        await locator.pressSequentially(value, { delay })
        await page.waitForTimeout(150)
      }
    })

  const press = async (key: string, pressOptions?: PressOptions): Promise<void> =>
    recorder.trackActive(async () => {
      if (key.trim().length === 0) {
        throw new Error("Key must be a non-empty string")
      }
      const holdMs = pressOptions?.holdMs ?? 650
      if (!Number.isFinite(holdMs) || holdMs < 0) {
        throw new Error("Key holdMs must be a non-negative number")
      }
      const caps = formatKeyCaps(key)
      await page.evaluate(showKeysInPage, caps)
      await page.waitForTimeout(140)
      await page.keyboard.press(key)
      await page.waitForTimeout(holdMs)
      await page.evaluate(hideKeysInPage, undefined)
      await page.waitForTimeout(140)
    })

  const scrollTo = async (locator: StageLocator, scrollOptions?: ScrollOptions): Promise<void> =>
    recorder.trackActive(async () => {
      const scrollDurationMs = scrollOptions?.durationMs ?? 700
      if (!Number.isFinite(scrollDurationMs) || scrollDurationMs < 0) {
        throw new Error("Scroll durationMs must be a non-negative number")
      }
      const box = await resolveTargetBox(locator, false)
      const viewport = page.viewportSize() ?? { width: 1280, height: 720 }
      const deltaY = computeScrollDeltaY(box, viewport.height)
      await page.evaluate(smoothScrollInPage, { deltaY, durationMs: scrollDurationMs })
      await page.waitForTimeout(200)
    })

  const caption = async (text: string | null, captionOptions?: CaptionOptions): Promise<void> =>
    recorder.trackActive(async () => {
      const progress = captionOptions?.progress
      if (
        progress !== undefined &&
        (!Number.isFinite(progress) || progress < 0 || progress > 100)
      ) {
        throw new Error("Caption progress must be a number between 0 and 100")
      }
      const normalizedText = text !== null && text.trim().length > 0 ? text : null
      if (normalizedText !== null) {
        const recTime = recorder.nowSec()
        const mark: ChapterMark = {
          index: chapterMarks.length + 1,
          ...(captionOptions?.tag === undefined ? {} : { tag: captionOptions.tag }),
          title: normalizedText,
          timeSec: Number(((performance.now() - attachedAtMs) / 1000).toFixed(2)),
        }
        chapterMarks.push(mark)
        if (recTime !== null) {
          recordingChapters.push({
            ...mark,
            index: recordingChapters.length + 1,
            timeSec: Number(recTime.toFixed(2)),
          })
        }
      }
      await page.evaluate(applyCaptionInPage, {
        text: normalizedText,
        tag: captionOptions?.tag,
        progress,
      })
      await page.waitForTimeout(160)
    })

  const notice = async (text: string | null, noticeOptions?: NoticeOptions): Promise<void> =>
    recorder.trackActive(async () => {
      const tone = noticeOptions?.tone ?? "info"
      const holdMs = noticeOptions?.holdMs ?? 900
      if (!Number.isFinite(holdMs) || holdMs < 0) {
        throw new Error("Notice holdMs must be a non-negative number")
      }
      const normalizedText = text !== null && text.trim().length > 0 ? text : null
      if (normalizedText === null) {
        if (noticeOptions?.persist === true) {
          await page.evaluate(applyNoticeInPage, { text: null, tone, persist: true })
        } else if (noticeOptions?.persist === false) {
          await page.evaluate(applyNoticeInPage, { text: null, tone, persist: false })
        } else {
          await page.evaluate(clearAllNoticesInPage, undefined)
        }
        await page.waitForTimeout(140)
        return
      }
      if (noticeOptions?.persist === true) {
        await page.evaluate(applyNoticeInPage, { text: normalizedText, tone, persist: true })
        await page.waitForTimeout(160)
        return
      }
      await page.evaluate(applyNoticeInPage, { text: normalizedText, tone, persist: false })
      if (holdMs > 0) {
        await page.waitForTimeout(holdMs)
        await page.evaluate(applyNoticeInPage, { text: null, tone, persist: false })
        await page.waitForTimeout(160)
      } else {
        await page.waitForTimeout(80)
      }
    })

  const highlight = async (
    locator: StageLocator,
    highlightOptions?: HighlightOptions,
  ): Promise<void> =>
    recorder.trackActive(async () => {
      const mode = highlightOptions?.mode ?? "box"
      const color = highlightOptions?.color ?? "#38bdf8"
      const padding = highlightOptions?.padding ?? 8
      if (!HEX_COLOR_PATTERN.test(color)) {
        throw new Error("Highlight color must be a 6-digit hex string like #38bdf8")
      }
      if (!Number.isFinite(padding) || padding < 0) {
        throw new Error("Highlight padding must be a non-negative number")
      }
      let badgePayload: HighlightPayload["badge"]
      if (highlightOptions?.badge !== undefined) {
        if (highlightOptions.badge.text.trim().length === 0) {
          throw new Error("Highlight badge text must be a non-empty string")
        }
        badgePayload = {
          text: highlightOptions.badge.text,
          tone: highlightOptions.badge.tone ?? "info",
        }
      }
      const box = await resolveTargetBox(locator)
      const viewport = page.viewportSize() ?? { width: 1280, height: 720 }
      const layout = computeHighlightLayout(box, viewport, padding)
      const payload: HighlightPayload = {
        ...layout,
        mode,
        label: highlightOptions?.label,
        color,
        badge: badgePayload,
      }
      await page.evaluate(applyHighlightInPage, payload)
      await page.waitForTimeout(240)
    })

  const clearHighlight = async (): Promise<void> =>
    recorder.trackActive(async () => {
      await page.evaluate(clearHighlightInPage, undefined)
      await page.waitForTimeout(220)
    })

  const zoomTo = async (locator: StageLocator, zoomOptions?: ZoomOptions): Promise<void> =>
    recorder.trackActive(async () => {
      const scale = zoomOptions?.scale ?? 1.7
      const zoomDurationMs = zoomOptions?.durationMs ?? 600
      if (!Number.isFinite(scale) || scale < 1.1 || scale > 3) {
        throw new Error("Zoom scale must be between 1.1 and 3.0")
      }
      if (!Number.isFinite(zoomDurationMs) || zoomDurationMs < 0) {
        throw new Error("Zoom durationMs must be a non-negative number")
      }
      const box = await resolveTargetBox(locator)
      const viewport = page.viewportSize() ?? { width: 1280, height: 720 }
      zoomState = computeZoomTransform(box, zoomState, scale, viewport)
      await page.evaluate(applyZoomInPage, { ...zoomState, durationMs: zoomDurationMs })
      await page.waitForTimeout(zoomDurationMs + 60)
    })

  const resetZoom = async (zoomOptions?: Pick<ZoomOptions, "durationMs">): Promise<void> =>
    recorder.trackActive(async () => {
      const zoomDurationMs = zoomOptions?.durationMs ?? 560
      if (!Number.isFinite(zoomDurationMs) || zoomDurationMs < 0) {
        throw new Error("Zoom durationMs must be a non-negative number")
      }
      zoomState = { scale: 1, tx: 0, ty: 0 }
      await page.evaluate(resetZoomInPage, zoomDurationMs)
      await page.waitForTimeout(zoomDurationMs + 60)
    })

  const drag = async (
    source: StageLocator,
    target: StageLocator,
    dragOptions?: DragOptions,
  ): Promise<void> =>
    recorder.trackActive(async () => {
      const dragDurationMs = dragOptions?.durationMs ?? 520
      if (!Number.isFinite(dragDurationMs) || dragDurationMs < 0) {
        throw new Error("Drag durationMs must be a non-negative number")
      }
      const label = dragOptions?.label ?? "Dragging"
      const srcBox = await resolveTargetBox(source)
      const dstBox = await resolveTargetBox(target, false)
      const sx = srcBox.x + srcBox.width / 2
      const sy = srcBox.y + srcBox.height / 2
      const dx = dstBox.x + dstBox.width / 2
      const dy = dstBox.y + dstBox.height / 2

      await moveTo(sx, sy, srcBox.width)
      await page.waitForTimeout(70)
      await page.mouse.down()
      await page.evaluate(setDragVisualInPage, {
        active: true,
        originX: sx,
        originY: sy,
        x: sx,
        y: sy,
        label,
      })
      await page.waitForTimeout(140)
      await moveTo(dx, dy, dstBox.width, dragDurationMs, async (x, y) => {
        await page.evaluate(setDragVisualInPage, {
          active: true,
          originX: sx,
          originY: sy,
          x,
          y,
          label: undefined,
        })
      })
      await page.waitForTimeout(100)
      await page.mouse.up()
      await page.evaluate(setDragVisualInPage, { active: false })
      await page.evaluate(showCursorPillInPage, {
        mode: "ok",
        text: "Moved",
        holdMs: 750,
      })
      await page.waitForTimeout(180)
    })

  const startRecording = async (recordOptions: RecordOptions): Promise<void> => {
    recordingChapters = []
    await recorder.start(recordOptions)
  }

  const stopRecording = async (): Promise<RecordingResult> => {
    const result = await recorder.stop(recordingChapters)
    chapterMarks = result.chapters.map((mark) => ({ ...mark }))
    recordingChapters = []
    return result
  }

  const chapters = (trimStartSec = 0): ChapterMark[] => {
    const offset = Number.isFinite(trimStartSec) && trimStartSec > 0 ? trimStartSec : 0
    return chapterMarks.map((mark) => ({
      ...mark,
      timeSec: Number(Math.max(0, mark.timeSec - offset).toFixed(2)),
    }))
  }

  return {
    click,
    dblclick,
    hover,
    fill,
    press,
    scrollTo,
    caption,
    notice,
    highlight,
    clearHighlight,
    zoomTo,
    resetZoom,
    drag,
    chapters,
    startRecording,
    stopRecording,
  }
}
