import { describe, expect, it } from "bun:test"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"

import type { StageBoundingBox, StageLocator, StagePage } from "../src/index.ts"
import { attachStage, exportMp4 } from "../src/index.ts"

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

  it("sets and clears the top floating caption bar", async () => {
    const fake = createFakePage()
    const stage = await attachStage(fake.page)
    fake.evaluations.length = 0

    await stage.caption("Filter by plant", { tag: "STEP 1/3" })
    await stage.caption(null)

    expect(fake.evaluations).toEqual([
      { fnName: "applyCaptionInPage", arg: { text: "Filter by plant", tag: "STEP 1/3" } },
      { fnName: "applyCaptionInPage", arg: { text: null, tag: undefined } },
    ])
  })
})

describe("given exportMp4, when given invalid options or nonexistent input, then clear errors are thrown", () => {
  it("rejects negative trimStartSec and non-positive or fractional cropHeight", () => {
    expect(() => exportMp4("in.webm", "out.mp4", { trimStartSec: -0.5 })).toThrow(
      "non-negative number",
    )
    expect(() => exportMp4("in.webm", "out.mp4", { trimStartSec: Number.NaN })).toThrow(
      "non-negative number",
    )
    expect(() => exportMp4("in.webm", "out.mp4", { cropHeight: 0 })).toThrow("positive integer")
    expect(() => exportMp4("in.webm", "out.mp4", { cropHeight: 12.5 })).toThrow("positive integer")
  })

  it("throws when inputWebm does not exist", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-stage-test-"))
    const missingInput = path.join(tmpDir, "missing.webm")
    const outputMp4 = path.join(tmpDir, "out.mp4")

    try {
      expect(() =>
        exportMp4(missingInput, outputMp4, { trimStartSec: 0.4, cropHeight: 630 }),
      ).toThrow(/ffmpeg/i)
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })
})
