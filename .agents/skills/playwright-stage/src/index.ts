import { spawnSync } from "node:child_process"

import {
  computeBezierPoints,
  computeHighlightLayout,
  computeScrollDeltaY,
  computeTypingDelay,
  formatKeyCaps,
} from "./geometry.ts"
import type { HighlightPayload } from "./overlay.ts"
import {
  applyCaptionInPage,
  applyHighlightInPage,
  clearHighlightInPage,
  hideKeysInPage,
  installStageOverlaysInPage,
  showKeysInPage,
  smoothScrollInPage,
} from "./overlay.ts"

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
}

export interface StageOptions {
  startX?: number | undefined
  startY?: number | undefined
  durationMs?: number | undefined
  typingDelayMs?: number | undefined
  maxTypingDurationMs?: number | undefined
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
}

export interface ExportMp4Options {
  trimStartSec?: number | undefined
  cropHeight?: number | undefined
}

export interface Stage {
  click: (locator: StageLocator) => Promise<void>
  dblclick: (locator: StageLocator) => Promise<void>
  hover: (locator: StageLocator) => Promise<void>
  fill: (locator: StageLocator, value: string) => Promise<void>
  press: (key: string, options?: PressOptions) => Promise<void>
  scrollTo: (locator: StageLocator, options?: ScrollOptions) => Promise<void>
  caption: (text: string | null, options?: CaptionOptions) => Promise<void>
  highlight: (locator: StageLocator, options?: HighlightOptions) => Promise<void>
  clearHighlight: () => Promise<void>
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
  await page.context().addInitScript(installStageOverlaysInPage)
  try {
    await page.evaluate(installStageOverlaysInPage, undefined)
  } catch {
    // Page may not have an active document yet; init script handles upcoming navigations.
  }

  let currentX = options.startX ?? 640
  let currentY = options.startY ?? 360
  const durationMs = options.durationMs ?? 420
  const typingDelayMs = options.typingDelayMs ?? 50
  const maxTypingDurationMs = options.maxTypingDurationMs ?? 2000
  let moveIndex = 0

  const moveTo = async (targetX: number, targetY: number): Promise<void> => {
    const points = computeBezierPoints(
      { x: currentX, y: currentY },
      { x: targetX, y: targetY },
      moveIndex,
    )
    moveIndex += 1
    const stepDelay = Math.max(8, Math.round(durationMs / points.length))

    for (const point of points) {
      await page.mouse.move(point.x, point.y)
      await page.waitForTimeout(stepDelay)
    }

    currentX = targetX
    currentY = targetY
  }

  const click = async (locator: StageLocator): Promise<void> => {
    const box = await resolveTargetBox(locator)
    await moveTo(box.x + box.width / 2, box.y + box.height / 2)
    await page.waitForTimeout(80)
    await page.mouse.down()
    await page.waitForTimeout(60)
    await page.mouse.up()
    await page.waitForTimeout(180)
  }

  const dblclick = async (locator: StageLocator): Promise<void> => {
    const box = await resolveTargetBox(locator)
    const centerX = box.x + box.width / 2
    const centerY = box.y + box.height / 2
    await moveTo(centerX, centerY)
    await page.waitForTimeout(80)
    await page.mouse.dblclick(centerX, centerY)
    await page.waitForTimeout(180)
  }

  const hover = async (locator: StageLocator): Promise<void> => {
    const box = await resolveTargetBox(locator)
    await moveTo(box.x + box.width / 2, box.y + box.height / 2)
    await page.waitForTimeout(150)
  }

  const fill = async (locator: StageLocator, value: string): Promise<void> => {
    await click(locator)
    await locator.fill("")
    if (value.length > 0) {
      const delay = computeTypingDelay(value.length, typingDelayMs, maxTypingDurationMs)
      await locator.pressSequentially(value, { delay })
      await page.waitForTimeout(150)
    }
  }

  const press = async (key: string, pressOptions?: PressOptions): Promise<void> => {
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
  }

  const scrollTo = async (locator: StageLocator, scrollOptions?: ScrollOptions): Promise<void> => {
    const scrollDurationMs = scrollOptions?.durationMs ?? 700
    if (!Number.isFinite(scrollDurationMs) || scrollDurationMs < 0) {
      throw new Error("Scroll durationMs must be a non-negative number")
    }
    const box = await resolveTargetBox(locator, false)
    const viewport = page.viewportSize() ?? { width: 1280, height: 720 }
    const deltaY = computeScrollDeltaY(box, viewport.height)
    await page.evaluate(smoothScrollInPage, { deltaY, durationMs: scrollDurationMs })
    await page.waitForTimeout(200)
  }

  const caption = async (text: string | null, captionOptions?: CaptionOptions): Promise<void> => {
    const normalizedText = text !== null && text.trim().length > 0 ? text : null
    await page.evaluate(applyCaptionInPage, {
      text: normalizedText,
      tag: captionOptions?.tag,
    })
    await page.waitForTimeout(160)
  }

  const highlight = async (
    locator: StageLocator,
    highlightOptions?: HighlightOptions,
  ): Promise<void> => {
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
  }

  const clearHighlight = async (): Promise<void> => {
    await page.evaluate(clearHighlightInPage, undefined)
    await page.waitForTimeout(220)
  }

  return {
    click,
    dblclick,
    hover,
    fill,
    press,
    scrollTo,
    caption,
    highlight,
    clearHighlight,
  }
}

export function exportMp4(
  inputWebm: string,
  outputMp4: string,
  options: ExportMp4Options = {},
): void {
  const { trimStartSec, cropHeight } = options
  if (trimStartSec !== undefined && (!Number.isFinite(trimStartSec) || trimStartSec < 0)) {
    throw new Error("trimStartSec must be a non-negative number")
  }
  if (cropHeight !== undefined && (!Number.isInteger(cropHeight) || cropHeight <= 0)) {
    throw new Error("cropHeight must be a positive integer")
  }

  const args = ["-y"]
  if (trimStartSec !== undefined && trimStartSec > 0) {
    args.push("-ss", String(trimStartSec))
  }
  args.push("-i", inputWebm)
  if (cropHeight !== undefined) {
    args.push("-vf", `crop=iw:${cropHeight}:0:0`)
  }
  args.push("-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", outputMp4)

  const result = spawnSync("ffmpeg", args, { encoding: "utf8", timeout: 120_000 })

  if (result.error !== undefined) {
    const errCode = "code" in result.error ? result.error.code : undefined
    if (errCode === "ENOENT") {
      throw new Error("ffmpeg binary not found in PATH; install ffmpeg to export MP4")
    }
    throw new Error(`Failed to run ffmpeg: ${result.error.message}`)
  }

  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || "").trim()
    throw new Error(
      `ffmpeg failed with exit code ${String(result.status)}${detail.length > 0 ? `: ${detail}` : ""}`,
    )
  }
}
