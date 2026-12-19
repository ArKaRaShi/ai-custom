import { spawnSync } from "node:child_process"

export interface ExportMp4Options {
  trimStartSec?: number | undefined
  cropHeight?: number | undefined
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
