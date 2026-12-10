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
