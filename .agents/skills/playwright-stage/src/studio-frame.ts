import { deflateSync } from "node:zlib"

export type StudioPreset = "aurora" | "slate" | "midnight"

export interface StudioFrameSpec {
  contentW: number
  contentH: number
  padding: number
  radius: number
  preset: StudioPreset
}

export interface StudioFrameResult {
  png: Buffer
  canvasW: number
  canvasH: number
  pad: number
}

type Rgb = readonly [number, number, number]

interface GlowStop {
  cx: number
  cy: number
  rx: number
  ry: number
  color: Rgb
  alpha: number
}

interface PresetPalette {
  bgStart: Rgb
  bgMid: Rgb
  bgEnd: Rgb
  glows: GlowStop[]
  borderColor: Rgb
  borderAlpha: number
  shadowColor: Rgb
  keyShadowAlpha: number
  ambientShadowAlpha: number
}

const PRESETS: Record<StudioPreset, PresetPalette> = {
  aurora: {
    bgStart: [226, 232, 240],
    bgMid: [241, 245, 249],
    bgEnd: [224, 231, 255],
    glows: [
      { cx: 0.15, cy: 0.15, rx: 0.58, ry: 0.55, color: [125, 211, 252], alpha: 0.48 },
      { cx: 0.85, cy: 0.2, rx: 0.52, ry: 0.52, color: [196, 181, 253], alpha: 0.44 },
      { cx: 0.6, cy: 0.95, rx: 0.58, ry: 0.58, color: [253, 186, 116], alpha: 0.24 },
    ],
    borderColor: [15, 23, 42],
    borderAlpha: 0.08,
    shadowColor: [15, 23, 42],
    keyShadowAlpha: 0.28,
    ambientShadowAlpha: 0.14,
  },
  slate: {
    bgStart: [219, 227, 238],
    bgMid: [232, 237, 244],
    bgEnd: [238, 242, 246],
    glows: [
      { cx: 0.2, cy: 0.15, rx: 0.62, ry: 0.56, color: [255, 255, 255], alpha: 0.45 },
      { cx: 0.84, cy: 0.82, rx: 0.56, ry: 0.56, color: [148, 163, 184], alpha: 0.24 },
    ],
    borderColor: [15, 23, 42],
    borderAlpha: 0.09,
    shadowColor: [15, 23, 42],
    keyShadowAlpha: 0.28,
    ambientShadowAlpha: 0.14,
  },
  midnight: {
    bgStart: [11, 17, 32],
    bgMid: [15, 23, 42],
    bgEnd: [17, 24, 39],
    glows: [
      { cx: 0.18, cy: 0.18, rx: 0.56, ry: 0.52, color: [56, 189, 248], alpha: 0.2 },
      { cx: 0.82, cy: 0.22, rx: 0.54, ry: 0.52, color: [99, 102, 241], alpha: 0.24 },
      { cx: 0.55, cy: 0.92, rx: 0.56, ry: 0.48, color: [30, 58, 138], alpha: 0.22 },
    ],
    borderColor: [255, 255, 255],
    borderAlpha: 0.14,
    shadowColor: [2, 6, 23],
    keyShadowAlpha: 0.52,
    ambientShadowAlpha: 0.28,
  },
}

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i += 1) {
    let c = i
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff
  for (let i = 0; i < buffer.length; i += 1) {
    const byte = buffer[i] ?? 0
    crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBytes = Buffer.from(type, "ascii")
  const lengthBytes = Buffer.alloc(4)
  lengthBytes.writeUInt32BE(data.length, 0)
  const body = Buffer.concat([typeBytes, data])
  const crcBytes = Buffer.alloc(4)
  crcBytes.writeUInt32BE(crc32(body), 0)
  return Buffer.concat([lengthBytes, body, crcBytes])
}

function encodeRgbaPng(width: number, height: number, scanlines: Buffer): Buffer {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  ihdr[10] = 0 // compression
  ihdr[11] = 0 // filter
  ihdr[12] = 0 // interlace

  const idat = deflateSync(scanlines, { level: 1 })
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ])
}

function sdRoundedBox(
  px: number,
  py: number,
  halfW: number,
  halfH: number,
  radius: number,
): number {
  const r = Math.min(radius, halfW, halfH)
  const qx = Math.abs(px) - (halfW - r)
  const qy = Math.abs(py) - (halfH - r)
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0))
  const inside = Math.min(Math.max(qx, qy), 0)
  return outside + inside - r
}

function clamp01(value: number): number {
  return value <= 0 ? 0 : value >= 1 ? 1 : value
}

export function renderStudioFramePng(spec: StudioFrameSpec): StudioFrameResult {
  const contentW = Math.max(2, Math.floor(spec.contentW / 2) * 2)
  const contentH = Math.max(2, Math.floor(spec.contentH / 2) * 2)
  const pad = Math.max(0, Math.round(spec.padding / 2) * 2)
  const canvasW = contentW + pad * 2
  const canvasH = contentH + pad * 2
  const halfW = contentW / 2
  const halfH = contentH / 2
  const cx = canvasW / 2
  const cy = canvasH / 2
  const radius = Math.max(0, Math.min(spec.radius, halfW, halfH))
  const palette = PRESETS[spec.preset]

  const keySigma = 28
  const keyInvTwoSigmaSq = 1 / (2 * keySigma * keySigma)
  const ambientSigma = 12
  const ambientInvTwoSigmaSq = 1 / (2 * ambientSigma * ambientSigma)

  const glowParams = palette.glows.map((g) => ({
    x: g.cx * canvasW,
    y: g.cy * canvasH,
    invRx: 1 / Math.max(1, g.rx * canvasW),
    invRy: 1 / Math.max(1, g.ry * canvasH),
    r: g.color[0],
    g: g.color[1],
    b: g.color[2],
    a: g.alpha,
  }))

  const stride = canvasW * 4 + 1
  const raw = Buffer.allocUnsafe(stride * canvasH)

  const invDiag = 1 / (canvasW + canvasH)
  const [bsR, bsG, bsB] = palette.bgStart
  const [bmR, bmG, bmB] = palette.bgMid
  const [beR, beG, beB] = palette.bgEnd
  const [shR, shG, shB] = palette.shadowColor
  const [brR, brG, brB] = palette.borderColor

  for (let y = 0; y < canvasH; y += 1) {
    const rowOffset = y * stride
    raw[rowOffset] = 0 // PNG filter type: None
    const py = y + 0.5
    const relY = py - cy

    for (let x = 0; x < canvasW; x += 1) {
      const px = x + 0.5
      const relX = px - cx
      const d = sdRoundedBox(relX, relY, halfW, halfH, radius)
      const outOffset = rowOffset + 1 + x * 4

      if (d <= -0.5) {
        raw[outOffset] = 0
        raw[outOffset + 1] = 0
        raw[outOffset + 2] = 0
        raw[outOffset + 3] = 0
        continue
      }

      // Base 3-stop diagonal linear gradient (135deg)
      const t = (x + y) * invDiag
      let r: number
      let g: number
      let b: number
      if (t <= 0.5) {
        const k = t * 2
        r = bsR + (bmR - bsR) * k
        g = bsG + (bmG - bsG) * k
        b = bsB + (bmB - bsB) * k
      } else {
        const k = (t - 0.5) * 2
        r = bmR + (beR - bmR) * k
        g = bmG + (beG - bmG) * k
        b = bmB + (beB - bmB) * k
      }

      // Soft radial mesh glows
      for (let i = 0; i < glowParams.length; i += 1) {
        const glow = glowParams[i]
        if (glow === undefined) continue
        const dx = (px - glow.x) * glow.invRx
        const dy = (py - glow.y) * glow.invRy
        const distSq = dx * dx + dy * dy
        if (distSq < 1) {
          const w = 1 - Math.sqrt(distSq)
          const ga = glow.a * w * w
          r += (glow.r - r) * ga
          g += (glow.g - g) * ga
          b += (glow.b - b) * ga
        }
      }

      // Two-layer analytical Gaussian drop shadow outside the rounded window
      const dKey = sdRoundedBox(relX, relY - 20, halfW, halfH, radius)
      const dAmbient = sdRoundedBox(relX, relY - 8, halfW, halfH, radius)
      const keyFactor = dKey <= 0 ? 1 : Math.exp(-dKey * dKey * keyInvTwoSigmaSq)
      const ambientFactor =
        dAmbient <= 0 ? 1 : Math.exp(-dAmbient * dAmbient * ambientInvTwoSigmaSq)
      const keyA = palette.keyShadowAlpha * keyFactor
      const ambA = palette.ambientShadowAlpha * ambientFactor
      const shadowA = keyA + ambA * (1 - keyA)
      if (shadowA > 0.001) {
        r += (shR - r) * shadowA
        g += (shG - g) * shadowA
        b += (shB - b) * shadowA
      }

      // Crisp 1px border hairline around the window cutout
      if (d >= -0.5 && d < 1.2) {
        const band = 1 - Math.abs(d - 0.35) / 0.85
        if (band > 0) {
          const ba = palette.borderAlpha * clamp01(band)
          r += (brR - r) * ba
          g += (brG - g) * ba
          b += (brB - b) * ba
        }
      }

      const alpha = Math.round(clamp01(d + 0.5) * 255)
      raw[outOffset] = Math.min(255, Math.max(0, Math.round(r)))
      raw[outOffset + 1] = Math.min(255, Math.max(0, Math.round(g)))
      raw[outOffset + 2] = Math.min(255, Math.max(0, Math.round(b)))
      raw[outOffset + 3] = alpha
    }
  }

  return {
    png: encodeRgbaPng(canvasW, canvasH, raw),
    canvasW,
    canvasH,
    pad,
  }
}
