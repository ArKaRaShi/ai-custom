import { spawn } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"

import type { StudioPreset } from "./studio-frame.ts"
import { renderStudioFramePng } from "./studio-frame.ts"
import type { TimelineSegment, TimeSpan } from "./timeline.ts"
import { buildSegments, mapOutToRaw, mapRawToOut } from "./timeline.ts"

export type { StudioPreset } from "./studio-frame.ts"

export interface StudioBackdropOptions {
  preset?: StudioPreset | undefined
  padding?: number | undefined
  radius?: number | undefined
}

export interface RecordOptions {
  output: string
  fps?: number | undefined
  crf?: number | undefined
  quality?: number | undefined
  idleSpeed?: number | undefined
  backdrop?: false | StudioPreset | StudioBackdropOptions | undefined
}

export interface RecorderChapterMark {
  index: number
  tag?: string | undefined
  title: string
  timeSec: number
}

export interface RecordingResult {
  output: string
  width: number
  height: number
  fps: number
  rawDurationSec: number
  durationSec: number
  frameCount: number
  chapters: RecorderChapterMark[]
}

export interface StageScreencastFrame {
  data: Buffer
  viewportWidth: number
  viewportHeight: number
}

export interface StageScreencast {
  start: (options?: {
    onFrame?: (frame: StageScreencastFrame) => unknown
    size?: { width: number; height: number }
    quality?: number
    fps?: number
  }) => Promise<unknown>
  stop: () => Promise<void>
}

export interface StageRecorderPage {
  screencast?: StageScreencast | undefined
  viewportSize: () => { width: number; height: number } | null
  waitForTimeout: (timeout: number) => Promise<void>
}

interface CapturedFrame {
  data: Buffer
  tsSec: number
  vw: number
  vh: number
}

interface NormalizedBackdrop {
  preset: StudioPreset
  padding: number
  radius: number
}

interface NormalizedRecordOptions {
  output: string
  fps: number
  crf: number
  quality: number
  idleSpeed: number
  backdrop: NormalizedBackdrop | null
}

interface ActiveSession {
  options: NormalizedRecordOptions
  startedAtMs: number
  frames: CapturedFrame[]
  activeSpans: TimeSpan[]
}

const VALID_PRESETS = new Set<StudioPreset>(["aurora", "slate", "midnight"])

function assertPreset(value: unknown): StudioPreset {
  if (typeof value === "string" && VALID_PRESETS.has(value as StudioPreset)) {
    return value as StudioPreset
  }
  throw new Error('backdrop preset must be one of "aurora", "slate", or "midnight"')
}

function normalizeRecordOptions(options: RecordOptions): NormalizedRecordOptions {
  if (typeof options.output !== "string" || options.output.trim().length === 0) {
    throw new Error("output must be a non-empty file path")
  }
  const fps = options.fps ?? 30
  if (!Number.isInteger(fps) || fps < 10 || fps > 60) {
    throw new Error("fps must be an integer between 10 and 60")
  }
  const crf = options.crf ?? 22
  if (!Number.isInteger(crf) || crf < 0 || crf > 51) {
    throw new Error("crf must be an integer between 0 and 51")
  }
  const quality = options.quality ?? 90
  if (!Number.isInteger(quality) || quality < 40 || quality > 100) {
    throw new Error("quality must be an integer between 40 and 100")
  }
  const idleSpeed = options.idleSpeed ?? 3
  if (!Number.isFinite(idleSpeed) || idleSpeed < 1 || idleSpeed > 10) {
    throw new Error("idleSpeed must be a number between 1 and 10")
  }

  let backdrop: NormalizedBackdrop | null = null
  const rawBackdrop = options.backdrop
  if (rawBackdrop !== undefined && rawBackdrop !== false) {
    if (typeof rawBackdrop === "string") {
      backdrop = { preset: assertPreset(rawBackdrop), padding: 64, radius: 18 }
    } else {
      const preset = rawBackdrop.preset === undefined ? "aurora" : assertPreset(rawBackdrop.preset)
      const padding = rawBackdrop.padding ?? 64
      if (!Number.isInteger(padding) || padding < 8 || padding > 200) {
        throw new Error("backdrop padding must be an integer between 8 and 200")
      }
      const radius = rawBackdrop.radius ?? 18
      if (!Number.isInteger(radius) || radius < 0 || radius > 64) {
        throw new Error("backdrop radius must be an integer between 0 and 64")
      }
      backdrop = { preset, padding, radius }
    }
  }

  return { output: options.output, fps, crf, quality, idleSpeed, backdrop }
}

async function encodeFramesWithFfmpeg(
  args: string[],
  frames: CapturedFrame[],
  segments: TimelineSegment[],
  fps: number,
): Promise<void> {
  const outTotal = segments.at(-1)?.outEnd ?? 0
  const totalOutFrames = Math.max(1, Math.ceil(outTotal * fps))

  const proc = spawn("ffmpeg", args, { stdio: ["pipe", "ignore", "pipe"] })
  let stderr = ""
  let spawnError: Error | null = null
  let stdinClosed = false

  proc.stdin.on("error", () => {
    stdinClosed = true
  })
  proc.stderr.on("data", (chunk: Buffer) => {
    stderr += chunk.toString("utf8")
  })
  proc.on("error", (err) => {
    spawnError = err
  })

  let frameIdx = 0
  for (let i = 0; i < totalOutFrames; i += 1) {
    if (stdinClosed || spawnError !== null) {
      break
    }
    const outT = i / fps
    const rawT = mapOutToRaw(outT, segments)
    while (
      frameIdx + 1 < frames.length &&
      (frames[frameIdx + 1]?.tsSec ?? Number.POSITIVE_INFINITY) <= rawT
    ) {
      frameIdx += 1
    }
    const frame = frames[frameIdx]
    if (frame === undefined) {
      continue
    }
    const ok = proc.stdin.write(frame.data)
    if (!ok && !stdinClosed) {
      await new Promise<void>((resolve) => {
        const done = (): void => {
          proc.stdin.off("drain", done)
          proc.stdin.off("error", done)
          proc.stdin.off("close", done)
          resolve()
        }
        proc.stdin.once("drain", done)
        proc.stdin.once("error", done)
        proc.stdin.once("close", done)
      })
    }
  }

  if (!stdinClosed) {
    proc.stdin.end()
  }

  const exitCode = await new Promise<number | null>((resolve) => {
    if (spawnError !== null) {
      resolve(null)
      return
    }
    proc.once("close", (code) => resolve(code))
    proc.once("error", (err) => {
      spawnError = err
      resolve(null)
    })
  })

  if (spawnError !== null) {
    const err = spawnError as NodeJS.ErrnoException
    if (err.code === "ENOENT") {
      throw new Error("ffmpeg binary not found in PATH; install ffmpeg to record MP4")
    }
    throw new Error(`Failed to run ffmpeg: ${err.message}`)
  }

  if (exitCode !== 0) {
    const detail = stderr.trim().slice(-500)
    throw new Error(
      `ffmpeg failed with exit code ${String(exitCode)}${detail.length > 0 ? `: ${detail}` : ""}`,
    )
  }
}

export interface StageRecorder {
  start: (options: RecordOptions) => Promise<void>
  stop: (chapters: RecorderChapterMark[]) => Promise<RecordingResult>
  nowSec: () => number | null
  markActive: (startSec: number, endSec: number) => void
  trackActive: <T>(fn: () => Promise<T>) => Promise<T>
  isRecording: () => boolean
}

export function createStageRecorder(page: StageRecorderPage): StageRecorder {
  let session: ActiveSession | null = null

  const nowSec = (): number | null => {
    if (session === null) {
      return null
    }
    return (performance.now() - session.startedAtMs) / 1000
  }

  const markActive = (startSec: number, endSec: number): void => {
    if (session === null || !Number.isFinite(startSec) || !Number.isFinite(endSec)) {
      return
    }
    if (endSec > startSec) {
      session.activeSpans.push({ startSec, endSec })
    }
  }

  const trackActive = async <T>(fn: () => Promise<T>): Promise<T> => {
    if (session === null) {
      return fn()
    }
    const activeSession = session
    const startSec = (performance.now() - activeSession.startedAtMs) / 1000 - 0.2
    try {
      return await fn()
    } finally {
      const endSec = (performance.now() - activeSession.startedAtMs) / 1000 + 0.25
      if (endSec > startSec) {
        activeSession.activeSpans.push({ startSec, endSec })
      }
    }
  }

  const start = async (options: RecordOptions): Promise<void> => {
    const normalized = normalizeRecordOptions(options)
    if (session !== null) {
      throw new Error("A recording is already active; call stopRecording() first")
    }
    const screencast = page.screencast
    if (screencast === undefined || typeof screencast.start !== "function") {
      throw new Error(
        "page.screencast is unavailable; Playwright 1.59+ is required for stage recording",
      )
    }

    const activeSession: ActiveSession = {
      options: normalized,
      startedAtMs: performance.now(),
      frames: [],
      activeSpans: [],
    }
    session = activeSession

    const viewport = page.viewportSize()
    try {
      await screencast.start({
        quality: normalized.quality,
        fps: normalized.fps,
        ...(viewport === null ? {} : { size: viewport }),
        onFrame: (frame) => {
          activeSession.frames.push({
            data: frame.data,
            tsSec: (performance.now() - activeSession.startedAtMs) / 1000,
            vw: frame.viewportWidth,
            vh: frame.viewportHeight,
          })
        },
      })
    } catch (error) {
      session = null
      throw error
    }
  }

  const stop = async (chapters: RecorderChapterMark[]): Promise<RecordingResult> => {
    if (session === null) {
      throw new Error("No active recording to stop")
    }
    const activeSession = session
    const screencast = page.screencast
    try {
      await page.waitForTimeout(60)
      await screencast?.stop()
    } finally {
      session = null
    }

    const totalRawSec = Math.max(0.01, (performance.now() - activeSession.startedAtMs) / 1000)
    const last = activeSession.frames.at(-1)
    if (last === undefined) {
      throw new Error("No screencast frames were captured")
    }

    const evenW = Math.max(2, Math.floor(last.vw / 2) * 2)
    const evenH = Math.max(2, Math.floor(last.vh / 2) * 2)
    const { output, fps, crf, idleSpeed, backdrop } = activeSession.options
    const segments = buildSegments(totalRawSec, activeSession.activeSpans, idleSpeed)
    const outDurationSec = segments.at(-1)?.outEnd ?? totalRawSec

    fs.mkdirSync(path.dirname(output), { recursive: true })

    let outWidth = evenW
    let outHeight = evenH

    if (backdrop === null) {
      await encodeFramesWithFfmpeg(
        [
          "-y",
          "-f",
          "image2pipe",
          "-vcodec",
          "mjpeg",
          "-r",
          String(fps),
          "-i",
          "pipe:0",
          "-vf",
          `scale=${evenW}:${evenH}`,
          "-c:v",
          "libx264",
          "-crf",
          String(crf),
          "-preset",
          "fast",
          "-pix_fmt",
          "yuv420p",
          "-movflags",
          "+faststart",
          output,
        ],
        activeSession.frames,
        segments,
        fps,
      )
    } else {
      const studio = renderStudioFramePng({
        contentW: evenW,
        contentH: evenH,
        padding: backdrop.padding,
        radius: backdrop.radius,
        preset: backdrop.preset,
      })
      outWidth = studio.canvasW
      outHeight = studio.canvasH
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-stage-studio-"))
      const framePngPath = path.join(tmpDir, "frame.png")
      try {
        fs.writeFileSync(framePngPath, studio.png)
        await encodeFramesWithFfmpeg(
          [
            "-y",
            "-f",
            "image2pipe",
            "-vcodec",
            "mjpeg",
            "-r",
            String(fps),
            "-i",
            "pipe:0",
            "-i",
            framePngPath,
            "-filter_complex",
            `[0:v]scale=${evenW}:${evenH},pad=${studio.canvasW}:${studio.canvasH}:${studio.pad}:${studio.pad}:color=black[vid];[vid][1:v]overlay=0:0:eof_action=repeat,format=yuv420p`,
            "-c:v",
            "libx264",
            "-crf",
            String(crf),
            "-preset",
            "fast",
            "-movflags",
            "+faststart",
            output,
          ],
          activeSession.frames,
          segments,
          fps,
        )
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true })
      }
    }

    const remappedChapters = chapters.map((mark) => ({
      ...mark,
      timeSec: Number(mapRawToOut(mark.timeSec, segments).toFixed(2)),
    }))

    return {
      output,
      width: outWidth,
      height: outHeight,
      fps,
      rawDurationSec: Number(totalRawSec.toFixed(2)),
      durationSec: Number(outDurationSec.toFixed(2)),
      frameCount: activeSession.frames.length,
      chapters: remappedChapters,
    }
  }

  return {
    start,
    stop,
    nowSec,
    markActive,
    trackActive,
    isRecording: () => session !== null,
  }
}
