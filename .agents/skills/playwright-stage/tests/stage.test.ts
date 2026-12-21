import { describe, expect, it } from "bun:test"
import * as os from "node:os"
import * as path from "node:path"

import { computeFittsDurationMs } from "../src/geometry.ts"
import type {
  StageBoundingBox,
  StageLocator,
  StageNetworkRequest,
  StageNetworkResponse,
  StagePage,
  StageScreencastFrame,
} from "../src/index.ts"
import { attachStage } from "../src/index.ts"
import { renderStudioFramePng } from "../src/studio-frame.ts"
import { buildSegments, mapOutToRaw, mapRawToOut, mergeSpans } from "../src/timeline.ts"

interface RecordedEvaluation {
  fnName: string
  arg: unknown
}

interface FakePageHandle {
  page: StagePage
  initScripts: (() => void)[]
  evaluations: RecordedEvaluation[]
  mouseMoves: { x: number; y: number }[]
  mouseDownCount: number
  mouseUpCount: number
  dblclicks: { x: number; y: number }[]
  keyboardPresses: string[]
  waits: number[]
  actionLog: string[]
  emitRequest: (req: StageNetworkRequest) => void
  emitResponse: (res: StageNetworkResponse) => void
  emitRequestFailed: (req: StageNetworkRequest) => void
  emitPageError: (error: Error) => void
}

interface FakeLocatorHandle {
  locator: StageLocator
  waitForCalls: { state?: "attached" | "detached" | "visible" | "hidden" }[]
  scrollCount: number
  fillCalls: string[]
  pressCalls: { text: string; delay: number | undefined }[]
}

function createFakePage(options?: {
  viewport?: { width: number; height: number } | null
  throwOnFirstEvaluate?: boolean
}): FakePageHandle {
  const initScripts: (() => void)[] = []
  const evaluations: RecordedEvaluation[] = []
  const mouseMoves: { x: number; y: number }[] = []
  const dblclicks: { x: number; y: number }[] = []
  const keyboardPresses: string[] = []
  const waits: number[] = []
  const actionLog: string[] = []
  let mouseDownCount = 0
  let mouseUpCount = 0
  let firstEvalPending = options?.throwOnFirstEvaluate ?? false
  const listeners: Record<string, ((arg: unknown) => void)[]> = {}

  const page: StagePage = {
    context: () => ({
      addInitScript: async (script: () => void) => {
        initScripts.push(script)
      },
    }),
    mouse: {
      move: async (x: number, y: number) => {
        mouseMoves.push({ x, y })
        actionLog.push("mouse.move")
      },
      down: async () => {
        mouseDownCount += 1
        actionLog.push("mouse.down")
      },
      up: async () => {
        mouseUpCount += 1
        actionLog.push("mouse.up")
      },
      dblclick: async (x: number, y: number) => {
        dblclicks.push({ x, y })
        actionLog.push("mouse.dblclick")
      },
    },
    keyboard: {
      press: async (key: string) => {
        keyboardPresses.push(key)
        actionLog.push(`keyboard.press:${key}`)
      },
    },
    waitForTimeout: async (timeout: number) => {
      waits.push(timeout)
    },
    viewportSize: () =>
      options && "viewport" in options ? (options.viewport ?? null) : { width: 1280, height: 720 },
    evaluate: async <Arg>(pageFunction: (arg: Arg) => void | Promise<void>, arg: Arg) => {
      if (firstEvalPending) {
        firstEvalPending = false
        throw new Error("Execution context was destroyed")
      }
      evaluations.push({ fnName: pageFunction.name, arg })
      actionLog.push(`evaluate:${pageFunction.name}`)
    },
    on: (event: string, listener: (arg: never) => void) => {
      const bucket = listeners[event] ?? []
      bucket.push(listener as (arg: unknown) => void)
      listeners[event] = bucket
    },
  }

  const dispatchEvent = (event: string, payload: unknown): void => {
    for (const cb of listeners[event] ?? []) {
      cb(payload)
    }
  }

  return {
    page,
    initScripts,
    evaluations,
    mouseMoves,
    get mouseDownCount() {
      return mouseDownCount
    },
    get mouseUpCount() {
      return mouseUpCount
    },
    dblclicks,
    keyboardPresses,
    waits,
    actionLog,
    emitRequest: (req) => dispatchEvent("request", req),
    emitResponse: (res) => dispatchEvent("response", res),
    emitRequestFailed: (req) => dispatchEvent("requestfailed", req),
    emitPageError: (err) => dispatchEvent("pageerror", err),
  }
}

function createFakeLocator(box: StageBoundingBox | null, actionLog?: string[]): FakeLocatorHandle {
  const waitForCalls: { state?: "attached" | "detached" | "visible" | "hidden" }[] = []
  const fillCalls: string[] = []
  const pressCalls: { text: string; delay: number | undefined }[] = []
  let scrollCount = 0

  const locator: StageLocator = {
    waitFor: async (opts) => {
      waitForCalls.push(opts ?? {})
      actionLog?.push(`locator.waitFor:${opts?.state ?? "default"}`)
    },
    scrollIntoViewIfNeeded: async () => {
      scrollCount += 1
      actionLog?.push("locator.scrollIntoViewIfNeeded")
    },
    boundingBox: async () => {
      actionLog?.push("locator.boundingBox")
      return box
    },
    fill: async (value: string) => {
      fillCalls.push(value)
      actionLog?.push(`locator.fill:${value}`)
    },
    pressSequentially: async (text: string, opts) => {
      pressCalls.push({ text, delay: opts?.delay })
      actionLog?.push(`locator.pressSequentially:${text}`)
    },
  }

  return {
    locator,
    waitForCalls,
    get scrollCount() {
      return scrollCount
    },
    fillCalls,
    pressCalls,
  }
}

describe("given attachStage, when attaching before or after navigation, then overlays register safely with no ordering constraint", () => {
  it("registers an init script and evaluates the installer on the active page", async () => {
    const fake = createFakePage()
    await attachStage(fake.page)

    expect(fake.initScripts).toHaveLength(1)
    expect(fake.evaluations).toHaveLength(1)
    expect(fake.evaluations[0]?.fnName).toBe("installStageOverlaysInPage")
  })

  it("ignores an initial evaluate error so callers can attach before first navigation", async () => {
    const fake = createFakePage({ throwOnFirstEvaluate: true })
    const stage = await attachStage(fake.page)

    expect(fake.initScripts).toHaveLength(1)
    expect(fake.evaluations).toHaveLength(0)
    expect(typeof stage.click).toBe("function")
  })
})

describe("given pointer actions, when clicking, double-clicking, or hovering, then smooth Bezier trajectories and mouse events follow", () => {
  it("clicks at target center after waiting visible, scrolling, and moving smoothly", async () => {
    const fake = createFakePage()
    const target = createFakeLocator({ x: 100, y: 200, width: 120, height: 40 }, fake.actionLog)
    const stage = await attachStage(fake.page, { startX: 640, startY: 360, durationMs: 200 })

    await stage.click(target.locator)

    expect(target.waitForCalls).toEqual([{ state: "visible" }])
    expect(target.scrollCount).toBe(1)
    expect(fake.mouseMoves.length).toBeGreaterThanOrEqual(18)
    expect(fake.mouseMoves.length).toBeLessThanOrEqual(45)
    expect(fake.mouseMoves.at(-1)).toEqual({ x: 160, y: 220 })
    expect(fake.mouseDownCount).toBe(1)
    expect(fake.mouseUpCount).toBe(1)

    const waitIdx = fake.actionLog.indexOf("locator.waitFor:visible")
    const scrollIdx = fake.actionLog.indexOf("locator.scrollIntoViewIfNeeded")
    const moveIdx = fake.actionLog.indexOf("mouse.move")
    const downIdx = fake.actionLog.indexOf("mouse.down")
    const upIdx = fake.actionLog.indexOf("mouse.up")
    expect(waitIdx).toBeLessThan(scrollIdx)
    expect(scrollIdx).toBeLessThan(moveIdx)
    expect(moveIdx).toBeLessThan(downIdx)
    expect(downIdx).toBeLessThan(upIdx)
  })

  it("dblclicks at target center without single mouse down/up events", async () => {
    const fake = createFakePage()
    const target = createFakeLocator({ x: 300, y: 100, width: 80, height: 30 })
    const stage = await attachStage(fake.page)

    await stage.dblclick(target.locator)

    expect(fake.mouseMoves.at(-1)).toEqual({ x: 340, y: 115 })
    expect(fake.dblclicks).toEqual([{ x: 340, y: 115 }])
    expect(fake.mouseDownCount).toBe(0)
    expect(fake.mouseUpCount).toBe(0)
  })

  it("hovers at target center without clicking", async () => {
    const fake = createFakePage()
    const target = createFakeLocator({ x: 400, y: 250, width: 100, height: 50 })
    const stage = await attachStage(fake.page)

    await stage.hover(target.locator)

    expect(fake.mouseMoves.at(-1)).toEqual({ x: 450, y: 275 })
    expect(fake.mouseDownCount).toBe(0)
    expect(fake.mouseUpCount).toBe(0)
    expect(fake.dblclicks).toHaveLength(0)
  })

  it("handles zero-distance moves without NaN coordinates", async () => {
    const fake = createFakePage()
    const target = createFakeLocator({ x: 600, y: 340, width: 80, height: 40 })
    const stage = await attachStage(fake.page, { startX: 640, startY: 360 })

    await stage.hover(target.locator)

    expect(fake.mouseMoves).toHaveLength(18)
    for (const point of fake.mouseMoves) {
      expect(Number.isFinite(point.x)).toBe(true)
      expect(Number.isFinite(point.y)).toBe(true)
    }
    expect(fake.mouseMoves.at(-1)).toEqual({ x: 640, y: 360 })
  })

  it("alternates perpendicular Bezier curve arcs between consecutive moves", async () => {
    const fake = createFakePage()
    const first = createFakeLocator({ x: 450, y: 340, width: 100, height: 40 })
    const second = createFakeLocator({ x: 850, y: 340, width: 100, height: 40 })
    const stage = await attachStage(fake.page, { startX: 100, startY: 360 })

    await stage.hover(first.locator)
    const firstMovePoints = fake.mouseMoves.slice()
    fake.mouseMoves.length = 0

    await stage.hover(second.locator)
    const secondMovePoints = fake.mouseMoves.slice()

    const firstMidpoints = firstMovePoints.slice(1, -1)
    const secondMidpoints = secondMovePoints.slice(1, -1)
    expect(firstMidpoints.some((p) => p.y > 360)).toBe(true)
    expect(firstMidpoints.every((p) => p.y >= 360)).toBe(true)
    expect(secondMidpoints.some((p) => p.y < 360)).toBe(true)
    expect(secondMidpoints.every((p) => p.y <= 360)).toBe(true)
  })
})

describe("given fill action, when populating text inputs, then prior values clear and typing delays cap cleanly", () => {
  it("clicks, clears with empty fill, and types short strings with configured typingDelayMs", async () => {
    const fake = createFakePage()
    const input = createFakeLocator({ x: 200, y: 180, width: 220, height: 36 }, fake.actionLog)
    const stage = await attachStage(fake.page, { typingDelayMs: 45, maxTypingDurationMs: 2000 })

    await stage.fill(input.locator, "PUMP-42")

    expect(fake.mouseDownCount).toBe(1)
    expect(input.fillCalls).toEqual([""])
    expect(input.pressCalls).toEqual([{ text: "PUMP-42", delay: 45 }])
  })

  it("caps per-character typing delay for long strings and enforces a 5ms minimum", async () => {
    const fake = createFakePage()
    const input = createFakeLocator({ x: 200, y: 180, width: 220, height: 36 })
    const stage = await attachStage(fake.page, { typingDelayMs: 50, maxTypingDurationMs: 2000 })

    const mediumPayload = "a".repeat(200)
    await stage.fill(input.locator, mediumPayload)
    expect(input.pressCalls[0]).toEqual({ text: mediumPayload, delay: 10 })

    const hugePayload = "b".repeat(1000)
    await stage.fill(input.locator, hugePayload)
    expect(input.pressCalls[1]).toEqual({ text: hugePayload, delay: 5 })
  })

  it("clears without calling pressSequentially when given an empty string", async () => {
    const fake = createFakePage()
    const input = createFakeLocator({ x: 200, y: 180, width: 220, height: 36 })
    const stage = await attachStage(fake.page)

    await stage.fill(input.locator, "")

    expect(input.fillCalls).toEqual([""])
    expect(input.pressCalls).toHaveLength(0)
  })
})

describe("given highlight and clearHighlight, when focusing elements, then box/spotlight payloads clamp labels and clear cleanly", () => {
  it("applies default box highlight using 1280x720 fallback when viewportSize is null", async () => {
    const fake = createFakePage({ viewport: null })
    const target = createFakeLocator({ x: 100, y: 120, width: 200, height: 50 })
    const stage = await attachStage(fake.page)
    fake.evaluations.length = 0
    fake.waits.length = 0

    await stage.highlight(target.locator)

    expect(fake.evaluations).toHaveLength(1)
    expect(fake.evaluations[0]).toEqual({
      fnName: "applyHighlightInPage",
      arg: {
        x: 92,
        y: 112,
        width: 216,
        height: 66,
        mode: "box",
        label: undefined,
        color: "#38bdf8",
        labelBelow: false,
        labelAlignRight: false,
      },
    })
    expect(fake.waits).toEqual([240])
  })

  it("applies spotlight mode and flips/aligns labels near top and right viewport edges", async () => {
    const fake = createFakePage({ viewport: { width: 1280, height: 720 } })
    const topRightTarget = createFakeLocator({ x: 1040, y: 20, width: 180, height: 40 })
    const stage = await attachStage(fake.page)
    fake.evaluations.length = 0

    await stage.highlight(topRightTarget.locator, {
      mode: "spotlight",
      label: "Saved!",
      color: "#22c55e",
      padding: 10,
    })

    expect(fake.evaluations[0]).toEqual({
      fnName: "applyHighlightInPage",
      arg: {
        x: 1030,
        y: 10,
        width: 200,
        height: 60,
        mode: "spotlight",
        label: "Saved!",
        color: "#22c55e",
        labelBelow: true,
        labelAlignRight: true,
      },
    })
  })

  it("clears the active highlight and waits for fade-out", async () => {
    const fake = createFakePage()
    const stage = await attachStage(fake.page)
    fake.evaluations.length = 0
    fake.waits.length = 0

    await stage.clearHighlight()

    expect(fake.evaluations).toEqual([{ fnName: "clearHighlightInPage", arg: undefined }])
    expect(fake.waits).toEqual([220])
  })
})

describe("given missing or zero-size targets, when running staged actions, then clear errors are thrown", () => {
  it("rejects null bounding boxes on click, dblclick, hover, fill, and highlight", async () => {
    const fake = createFakePage()
    const missing = createFakeLocator(null)
    const stage = await attachStage(fake.page)

    await expect(stage.click(missing.locator)).rejects.toThrow("no visible bounding box")
    await expect(stage.dblclick(missing.locator)).rejects.toThrow("no visible bounding box")
    await expect(stage.hover(missing.locator)).rejects.toThrow("no visible bounding box")
    await expect(stage.fill(missing.locator, "abc")).rejects.toThrow("no visible bounding box")
    await expect(stage.highlight(missing.locator)).rejects.toThrow("no visible bounding box")
  })

  it("rejects zero-width or zero-height bounding boxes", async () => {
    const fake = createFakePage()
    const zeroWidth = createFakeLocator({ x: 10, y: 10, width: 0, height: 24 })
    const zeroHeight = createFakeLocator({ x: 10, y: 10, width: 24, height: 0 })
    const stage = await attachStage(fake.page)

    await expect(stage.click(zeroWidth.locator)).rejects.toThrow("no visible bounding box")
    await expect(stage.highlight(zeroHeight.locator)).rejects.toThrow("no visible bounding box")
  })

  it("rejects non-6-digit hex colors and negative padding on highlight", async () => {
    const fake = createFakePage()
    const target = createFakeLocator({ x: 100, y: 100, width: 120, height: 40 })
    const stage = await attachStage(fake.page)

    await expect(stage.highlight(target.locator, { color: "red" })).rejects.toThrow("6-digit hex")
    await expect(stage.highlight(target.locator, { color: "#fff" })).rejects.toThrow("6-digit hex")
    await expect(stage.highlight(target.locator, { padding: -4 })).rejects.toThrow(
      "non-negative number",
    )
    await expect(stage.highlight(target.locator, { badge: { text: "   " } })).rejects.toThrow(
      "non-empty string",
    )
  })
})

describe("given highlight badge, press, scrollTo, and caption, when staged, then overlays and input actions compose cleanly", () => {
  it("passes badge tone and text through highlight payload with info default", async () => {
    const fake = createFakePage()
    const target = createFakeLocator({ x: 100, y: 120, width: 200, height: 40 })
    const stage = await attachStage(fake.page)
    fake.evaluations.length = 0

    await stage.highlight(target.locator, {
      mode: "spotlight",
      label: "New Record",
      badge: { text: "Saved", tone: "success" },
    })

    expect(fake.evaluations[0]).toEqual({
      fnName: "applyHighlightInPage",
      arg: {
        x: 92,
        y: 112,
        width: 216,
        height: 56,
        mode: "spotlight",
        label: "New Record",
        color: "#38bdf8",
        labelBelow: false,
        labelAlignRight: false,
        badge: { text: "Saved", tone: "success" },
      },
    })
  })

  it("shows formatted keycaps around keyboard.press and hides them afterward", async () => {
    const fake = createFakePage()
    const stage = await attachStage(fake.page)
    fake.evaluations.length = 0
    fake.actionLog.length = 0

    await stage.press("Meta+V", { holdMs: 400 })
    await stage.press("Enter")

    expect(fake.keyboardPresses).toEqual(["Meta+V", "Enter"])
    expect(fake.evaluations).toEqual([
      { fnName: "showKeysInPage", arg: ["⌘", "V"] },
      { fnName: "hideKeysInPage", arg: undefined },
      { fnName: "showKeysInPage", arg: ["Enter"] },
      { fnName: "hideKeysInPage", arg: undefined },
    ])
    await expect(stage.press("   ")).rejects.toThrow("non-empty string")
  })

  it("smoothly scrolls to off-screen targets without calling scrollIntoViewIfNeeded", async () => {
    const fake = createFakePage({ viewport: { width: 1280, height: 720 } })
    const belowFold = createFakeLocator({ x: 100, y: 980, width: 300, height: 60 }, fake.actionLog)
    const stage = await attachStage(fake.page)
    fake.evaluations.length = 0

    await stage.scrollTo(belowFold.locator, { durationMs: 600 })

    expect(belowFold.scrollCount).toBe(0)
    expect(fake.evaluations).toEqual([
      { fnName: "smoothScrollInPage", arg: { deltaY: 650, durationMs: 600 } },
    ])

    const missing = createFakeLocator(null)
    await expect(stage.scrollTo(missing.locator)).rejects.toThrow("no visible bounding box")
  })

  it("sets and clears the top floating caption bar with progress and records chapters", async () => {
    const fake = createFakePage()
    const stage = await attachStage(fake.page)
    fake.evaluations.length = 0

    await stage.caption("Filter by plant", { tag: "STEP 1/3", progress: 33 })
    await stage.caption(null)

    expect(fake.evaluations).toEqual([
      {
        fnName: "applyCaptionInPage",
        arg: { text: "Filter by plant", tag: "STEP 1/3", progress: 33 },
      },
      {
        fnName: "applyCaptionInPage",
        arg: { text: null, tag: undefined, progress: undefined },
      },
    ])
    const chapters = stage.chapters()
    expect(chapters).toHaveLength(1)
    expect(chapters[0]).toMatchObject({ index: 1, tag: "STEP 1/3", title: "Filter by plant" })
    expect(chapters[0]?.timeSec).toBeGreaterThanOrEqual(0)
    const clamped = stage.chapters(999)
    expect(clamped[0]?.timeSec).toBe(0)
    if (chapters[0]) {
      chapters[0].title = "mutated"
    }
    expect(stage.chapters()[0]?.title).toBe("Filter by plant")
    await expect(stage.caption("Bad", { progress: 120 })).rejects.toThrow("between 0 and 100")
  })

  it("shows transient, hold-until-cleared, and persistent notices and honors urlBar false", async () => {
    const fake = createFakePage()
    const stage = await attachStage(fake.page, { urlBar: false })
    expect(fake.initScripts.map((fn) => fn.name)).toEqual([
      "installStageOverlaysInPage",
      "hideUrlBarInPage",
    ])
    fake.evaluations.length = 0
    fake.waits.length = 0

    await stage.notice("Navigated", { tone: "info", holdMs: 500 })
    await stage.notice("Waiting...", { holdMs: 0 })
    await stage.notice(null, { persist: false })
    await stage.notice("Simulated 503", { tone: "warning", persist: true })
    await stage.notice(null, { persist: true })
    await stage.notice(null)

    expect(fake.evaluations).toEqual([
      { fnName: "applyNoticeInPage", arg: { text: "Navigated", tone: "info", persist: false } },
      { fnName: "applyNoticeInPage", arg: { text: null, tone: "info", persist: false } },
      { fnName: "applyNoticeInPage", arg: { text: "Waiting...", tone: "info", persist: false } },
      { fnName: "applyNoticeInPage", arg: { text: null, tone: "info", persist: false } },
      {
        fnName: "applyNoticeInPage",
        arg: { text: "Simulated 503", tone: "warning", persist: true },
      },
      { fnName: "applyNoticeInPage", arg: { text: null, tone: "info", persist: true } },
      { fnName: "clearAllNoticesInPage", arg: undefined },
    ])
    expect(fake.waits).toEqual([500, 160, 80, 140, 160, 140, 140])
    await expect(stage.notice("Bad", { holdMs: -1 })).rejects.toThrow("non-negative number")
  })
})

describe("given zoomTo, resetZoom, drag, theme, and live network/error HUD, when staged, then Dynamic Island and cursor pill coordinate cleanly", () => {
  it("computes clamped zoom transforms, honors durationMs, and resets zoom cleanly", async () => {
    const fake = createFakePage({ viewport: { width: 1280, height: 720 } })
    const target = createFakeLocator({ x: 80, y: 120, width: 120, height: 40 })
    const stage = await attachStage(fake.page)
    fake.evaluations.length = 0
    fake.waits.length = 0

    await stage.zoomTo(target.locator, { scale: 1.7, durationMs: 400 })
    expect(fake.evaluations[0]).toEqual({
      fnName: "applyZoomInPage",
      arg: { scale: 1.7, tx: 0, ty: 0, durationMs: 400 },
    })
    expect(fake.waits).toEqual([460])

    fake.evaluations.length = 0
    fake.waits.length = 0
    await stage.resetZoom({ durationMs: 300 })
    expect(fake.evaluations[0]).toEqual({ fnName: "resetZoomInPage", arg: 300 })
    expect(fake.waits).toEqual([360])

    await expect(stage.zoomTo(target.locator, { scale: 4 })).rejects.toThrow("between 1.1 and 3.0")
    await expect(stage.resetZoom({ durationMs: -10 })).rejects.toThrow("non-negative number")
  })

  it("drags smoothly from source center to target center with grab visual trail", async () => {
    const fake = createFakePage()
    const src = createFakeLocator({ x: 100, y: 200, width: 100, height: 60 }, fake.actionLog)
    const dst = createFakeLocator({ x: 600, y: 220, width: 100, height: 60 }, fake.actionLog)
    const stage = await attachStage(fake.page, { startX: 640, startY: 360, durationMs: 180 })
    fake.evaluations.length = 0

    await stage.drag(src.locator, dst.locator, { durationMs: 240, label: "Moving item" })

    expect(fake.mouseDownCount).toBe(1)
    expect(fake.mouseUpCount).toBe(1)
    expect(fake.mouseMoves.at(-1)).toEqual({ x: 650, y: 250 })
    expect(fake.evaluations[0]).toEqual({
      fnName: "setDragVisualInPage",
      arg: { active: true, originX: 150, originY: 230, x: 150, y: 230, label: "Moving item" },
    })
    expect(fake.evaluations.at(-2)).toEqual({
      fnName: "setDragVisualInPage",
      arg: { active: false },
    })
    expect(fake.evaluations.at(-1)).toEqual({
      fnName: "showCursorPillInPage",
      arg: { mode: "ok", text: "Moved", holdMs: 750 },
    })
  })

  it("registers glass theme init scripts and strips query tokens on network HUD events", async () => {
    const darkFake = createFakePage()
    await attachStage(darkFake.page, { theme: "glass-dark" })
    expect(darkFake.initScripts.map((fn) => fn.name)).toEqual([
      "installStageOverlaysInPage",
      "setDarkThemeInPage",
    ])

    const fake = createFakePage()
    await attachStage(fake.page, { theme: "glass-light" })
    expect(fake.initScripts.map((fn) => fn.name)).toEqual([
      "installStageOverlaysInPage",
      "setLightThemeInPage",
    ])
    fake.evaluations.length = 0

    const reqOk: StageNetworkRequest = {
      url: () => "https://app.local/api/pumps/P-481/config?token=secret123#hash",
      method: () => "POST",
      resourceType: () => "fetch",
    }
    const reqErr: StageNetworkRequest = {
      url: () => "https://app.local/api/sensors/sync?secret=abc",
      method: () => "POST",
      resourceType: () => "xhr",
    }
    const reqImage: StageNetworkRequest = {
      url: () => "https://app.local/logo.png",
      method: () => "GET",
      resourceType: () => "image",
    }

    fake.emitRequest(reqImage)
    fake.emitRequest(reqOk)
    fake.emitResponse({ status: () => 201, request: () => reqOk })
    fake.emitRequest(reqErr)
    fake.emitResponse({ status: () => 503, request: () => reqErr })
    fake.emitPageError(new Error("Cannot read Bearer secretToken123"))

    const pillCalls = fake.evaluations.filter((e) => e.fnName === "showCursorPillInPage")
    const errCalls = fake.evaluations.filter((e) => e.fnName === "showErrorAlertInPage")
    expect(pillCalls).toHaveLength(3)
    expect(pillCalls[0]?.arg).toEqual({ mode: "pending", text: "POST …/config", holdMs: 0 })
    expect(pillCalls[1]?.arg).toMatchObject({ mode: "ok", holdMs: 850 })
    expect(errCalls).toHaveLength(2)
    expect(errCalls[0]?.arg).toMatchObject({
      code: "HTTP 503",
      message: "POST /api/sensors/sync",
      holdMs: 1900,
    })
    expect(errCalls[1]?.arg).toMatchObject({
      code: "Error",
      message: "Cannot read Bearer ***",
      meta: "uncaught",
    })
  })

  it("supports opting out of networkHud and errorHud cleanly", async () => {
    const fake = createFakePage()
    await attachStage(fake.page, { networkHud: false, errorHud: false })
    fake.evaluations.length = 0

    const req: StageNetworkRequest = {
      url: () => "https://app.local/api/sync",
      method: () => "POST",
      resourceType: () => "fetch",
    }
    fake.emitRequest(req)
    fake.emitResponse({ status: () => 500, request: () => req })
    fake.emitPageError(new Error("boom"))

    expect(fake.evaluations).toHaveLength(0)
  })
})

describe("given Clean-Cut v2 timeline, Fitts pacing, studio frame, and recorder, when invoked, then outputs and validation behave cleanly", () => {
  it("merges nearby spans, compresses idle gaps at idleSpeed, and maps timestamps round-trip", () => {
    const merged = mergeSpans(
      [
        { startSec: -1, endSec: 2 },
        { startSec: 2.4, endSec: 4 },
        { startSec: 7.5, endSec: 12 },
      ],
      10,
      0.6,
    )
    expect(merged).toEqual([
      { startSec: 0, endSec: 4 },
      { startSec: 7.5, endSec: 10 },
    ])

    const segments = buildSegments(10, merged, 3.5)
    expect(segments).toEqual([
      { rawStart: 0, rawEnd: 4, outStart: 0, outEnd: 4, speed: 1 },
      { rawStart: 4, rawEnd: 7.5, outStart: 4, outEnd: 5, speed: 3.5 },
      { rawStart: 7.5, rawEnd: 10, outStart: 5, outEnd: 7.5, speed: 1 },
    ])
    expect(mapRawToOut(5.75, segments)).toBeCloseTo(4.5, 5)
    expect(mapOutToRaw(4.5, segments)).toBeCloseTo(5.75, 5)
    expect(mapRawToOut(9, segments)).toBeCloseTo(6.5, 5)

    expect(buildSegments(6, [], 3)).toEqual([
      { rawStart: 0, rawEnd: 6, outStart: 0, outEnd: 6, speed: 1 },
    ])
    expect(buildSegments(6, [{ startSec: 1, endSec: 2 }], 1)).toEqual([
      { rawStart: 0, rawEnd: 6, outStart: 0, outEnd: 6, speed: 1 },
    ])
    expect(buildSegments(0, [{ startSec: 0, endSec: 1 }], 3)).toEqual([])
  })

  it("computes Fitts's Law durations bounded to 180..540ms and uses them when durationMs is omitted", async () => {
    const shortMs = computeFittsDurationMs(40, 200)
    const longMs = computeFittsDurationMs(920, 32)
    expect(shortMs).toBeGreaterThanOrEqual(180)
    expect(longMs).toBeLessThanOrEqual(540)
    expect(longMs).toBeGreaterThan(shortMs)
    expect(computeFittsDurationMs(0, 0)).toBe(180)
    expect(computeFittsDurationMs(50_000, 1)).toBe(540)

    const fakeShort = createFakePage()
    const nearWide = createFakeLocator({ x: 560, y: 340, width: 160, height: 40 })
    const stageShort = await attachStage(fakeShort.page, { startX: 600, startY: 360 })
    await stageShort.hover(nearWide.locator)
    const shortTotalWait = fakeShort.waits.reduce((sum, ms) => sum + ms, 0)

    const fakeLong = createFakePage()
    const farSmall = createFakeLocator({ x: 1120, y: 60, width: 28, height: 28 })
    const stageLong = await attachStage(fakeLong.page, { startX: 80, startY: 600 })
    await stageLong.hover(farSmall.locator)
    const longTotalWait = fakeLong.waits.reduce((sum, ms) => sum + ms, 0)

    expect(longTotalWait).toBeGreaterThan(shortTotalWait)
  })

  it("renders valid RGBA Studio frame PNGs with transparent centers for all presets", () => {
    const pngMagic = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    for (const preset of ["aurora", "slate", "midnight"] as const) {
      const result = renderStudioFramePng({
        contentW: 64,
        contentH: 48,
        padding: 16,
        radius: 10,
        preset,
      })
      expect(result.canvasW).toBe(96)
      expect(result.canvasH).toBe(80)
      expect(result.pad).toBe(16)
      expect(result.png.subarray(0, 8).equals(pngMagic)).toBe(true)
      expect(result.png.subarray(12, 16).toString("ascii")).toBe("IHDR")
      expect(result.png.readUInt32BE(16)).toBe(96)
      expect(result.png.readUInt32BE(20)).toBe(80)
      expect(result.png[25]).toBe(6) // RGBA
    }
  })

  it("validates startRecording/stopRecording options, lifecycle errors, and empty frames", async () => {
    const fakeNoScreencast = createFakePage()
    const stageNoCast = await attachStage(fakeNoScreencast.page)

    await expect(stageNoCast.startRecording({ output: "   " })).rejects.toThrow("non-empty")
    await expect(stageNoCast.startRecording({ output: "out.mp4", fps: 5 })).rejects.toThrow(
      "between 10 and 60",
    )
    await expect(stageNoCast.startRecording({ output: "out.mp4", crf: 60 })).rejects.toThrow(
      "between 0 and 51",
    )
    await expect(stageNoCast.startRecording({ output: "out.mp4", quality: 10 })).rejects.toThrow(
      "between 40 and 100",
    )
    await expect(stageNoCast.startRecording({ output: "out.mp4", idleSpeed: 12 })).rejects.toThrow(
      "between 1 and 10",
    )
    await expect(
      stageNoCast.startRecording({ output: "out.mp4", backdrop: { padding: 4 } }),
    ).rejects.toThrow("between 8 and 200")
    await expect(
      stageNoCast.startRecording({ output: "out.mp4", backdrop: { radius: 99 } }),
    ).rejects.toThrow("between 0 and 64")
    await expect(
      stageNoCast.startRecording({ output: "out.mp4", backdrop: "invalid" as "aurora" }),
    ).rejects.toThrow('one of "aurora"')
    await expect(stageNoCast.startRecording({ output: "out.mp4" })).rejects.toThrow(
      "page.screencast is unavailable",
    )
    await expect(stageNoCast.stopRecording()).rejects.toThrow("No active recording")

    let stopped = 0
    let onFrameCb: ((frame: StageScreencastFrame) => unknown) | undefined
    const fakeWithCast = createFakePage()
    fakeWithCast.page.screencast = {
      start: async (opts) => {
        onFrameCb = opts?.onFrame
      },
      stop: async () => {
        stopped += 1
      },
    }
    const stage = await attachStage(fakeWithCast.page)
    await stage.startRecording({ output: path.join(os.tmpdir(), "never-written.mp4") })
    await expect(stage.startRecording({ output: "second.mp4" })).rejects.toThrow("already active")
    expect(onFrameCb).toBeDefined()
    await expect(stage.stopRecording()).rejects.toThrow("No screencast frames were captured")
    expect(stopped).toBe(1)
  })
})
