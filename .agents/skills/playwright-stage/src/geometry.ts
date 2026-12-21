export interface Point {
  x: number
  y: number
}

export interface StageBoundingBox {
  x: number
  y: number
  width: number
  height: number
}

export interface HighlightLayout {
  x: number
  y: number
  width: number
  height: number
  labelBelow: boolean
  labelAlignRight: boolean
}

export function computeBezierPoints(start: Point, end: Point, moveIndex: number): Point[] {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const dist = Math.hypot(dx, dy)
  const steps = Math.max(18, Math.min(45, Math.round(dist / 12)))

  const sign = moveIndex % 2 === 0 ? 1 : -1
  const curve = Math.min(80, dist * 0.18) * sign
  const nx = dist > 0 ? -dy / dist : 0
  const ny = dist > 0 ? dx / dist : 0

  const cp1x = start.x + dx * 0.3 + nx * curve
  const cp1y = start.y + dy * 0.3 + ny * curve
  const cp2x = start.x + dx * 0.7 + nx * curve * 0.5
  const cp2y = start.y + dy * 0.7 + ny * curve * 0.5

  const points: Point[] = []
  for (let i = 1; i <= steps; i++) {
    if (i === steps) {
      points.push({ x: end.x, y: end.y })
      continue
    }
    const linearT = i / steps
    const t = linearT < 0.5 ? 4 * linearT ** 3 : 1 - (-2 * linearT + 2) ** 3 / 2
    const u = 1 - t
    const x = u * u * u * start.x + 3 * u * u * t * cp1x + 3 * u * t * t * cp2x + t * t * t * end.x
    const y = u * u * u * start.y + 3 * u * u * t * cp1y + 3 * u * t * t * cp2y + t * t * t * end.y
    points.push({ x, y })
  }
  return points
}

export function computeFittsDurationMs(distPx: number, targetWidthPx: number): number {
  const safeDist = Number.isFinite(distPx) && distPx > 0 ? distPx : 0
  const safeWidth =
    Number.isFinite(targetWidthPx) && targetWidthPx > 0 ? Math.max(24, targetWidthPx) : 64
  return Math.round(Math.min(540, Math.max(180, 140 + 90 * Math.log2(safeDist / safeWidth + 1))))
}

export function computeHighlightLayout(
  box: StageBoundingBox,
  viewport: { width: number; height: number },
  padding: number,
): HighlightLayout {
  const x = box.x - padding
  const y = box.y - padding
  const width = box.width + padding * 2
  const height = box.height + padding * 2
  return {
    x,
    y,
    width,
    height,
    labelBelow: y < 44,
    labelAlignRight: x + width > viewport.width - 260,
  }
}

const KEY_LABELS: Record<string, string> = {
  Meta: "⌘",
  Control: "Ctrl",
  ControlOrMeta: "⌘",
  Alt: "Alt",
  Shift: "⇧",
  Escape: "Esc",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  Backspace: "⌫",
  Delete: "Del",
  Enter: "Enter",
  Tab: "Tab",
  Space: "Space",
}

export function formatKeyCaps(key: string): string[] {
  const trimmed = key.trim()
  if (trimmed === "+") {
    return ["+"]
  }
  const parts = trimmed.endsWith("++")
    ? [...trimmed.slice(0, -2).split("+"), "+"]
    : trimmed.split("+")
  return parts
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .map((part) => KEY_LABELS[part] ?? part)
}

export function computeScrollDeltaY(box: StageBoundingBox, viewportHeight: number): number {
  return Math.round(box.y + box.height / 2 - viewportHeight / 2)
}

export function computeTypingDelay(
  length: number,
  typingDelayMs: number,
  maxTypingDurationMs: number,
): number {
  if (length <= 0) {
    return typingDelayMs
  }
  return Math.min(typingDelayMs, Math.max(5, Math.floor(maxTypingDurationMs / length)))
}

export interface ZoomTransform {
  scale: number
  tx: number
  ty: number
}

export function computeZoomTransform(
  box: StageBoundingBox,
  currentZoom: ZoomTransform,
  targetScale: number,
  viewport: { width: number; height: number; safeHeight?: number },
): ZoomTransform {
  const safeHeight =
    viewport.safeHeight ??
    (viewport.height >= 700 ? Math.min(viewport.height, 630) : viewport.height)
  const cx = (box.x + box.width / 2 - currentZoom.tx) / currentZoom.scale
  const cy = (box.y + box.height / 2 - currentZoom.ty) / currentZoom.scale
  const minTx = Math.min(0, -(viewport.width * targetScale - viewport.width))
  const minTy = Math.min(0, -(safeHeight * targetScale - safeHeight))
  const tx = Math.round(Math.max(minTx, Math.min(0, viewport.width / 2 - cx * targetScale)))
  const ty = Math.round(Math.max(minTy, Math.min(0, safeHeight / 2 - cy * targetScale)))
  return { scale: targetScale, tx, ty }
}

export function formatShortEndpoint(rawUrlOrPath: string): string {
  const withoutOrigin = rawUrlOrPath.replace(/^[a-z]+:\/\/[^/]+/i, "")
  const pathname = (withoutOrigin.split("?")[0] ?? withoutOrigin).split("#")[0] ?? "/"
  const parts = pathname.split("/").filter((part) => part.length > 0)
  if (parts.length <= 1) {
    return `/${parts.join("/")}`
  }
  return `…/${parts[parts.length - 1]}`
}

export function sanitizeErrorMessage(message: string, maxLen = 64): string {
  const redacted = message
    .replace(/\bBearer\s+\S+/gi, "Bearer ***")
    .replace(/\b(?:password|token|authorization|cookie|secret)\s*[:=]\s*\S+/gi, "***")
    .replace(/\b[A-Za-z0-9_-]{32,}(?:\.[A-Za-z0-9_-]+)*\b/g, "***")
    .replace(/\s+/g, " ")
    .trim()
  if (redacted.length <= maxLen) {
    return redacted
  }
  return `${redacted.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`
}
