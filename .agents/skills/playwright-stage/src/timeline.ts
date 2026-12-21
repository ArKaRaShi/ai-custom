export interface TimeSpan {
  startSec: number
  endSec: number
}

export interface TimelineSegment {
  rawStart: number
  rawEnd: number
  outStart: number
  outEnd: number
  speed: number
}

export function mergeSpans(spans: TimeSpan[], totalSec: number, gapThresholdSec = 0.6): TimeSpan[] {
  if (spans.length === 0 || !Number.isFinite(totalSec) || totalSec <= 0) {
    return []
  }
  const clamped = spans
    .map((span) => ({
      startSec: Math.max(0, span.startSec),
      endSec: Math.min(totalSec, span.endSec),
    }))
    .filter(
      (span) =>
        Number.isFinite(span.startSec) &&
        Number.isFinite(span.endSec) &&
        span.endSec > span.startSec,
    )
    .sort((a, b) => a.startSec - b.startSec)

  const merged: TimeSpan[] = []
  for (const span of clamped) {
    const prev = merged.at(-1)
    if (prev !== undefined && span.startSec <= prev.endSec + gapThresholdSec) {
      prev.endSec = Math.max(prev.endSec, span.endSec)
    } else {
      merged.push({ startSec: span.startSec, endSec: span.endSec })
    }
  }
  return merged
}

export function buildSegments(
  totalRawSec: number,
  activeSpans: TimeSpan[],
  idleSpeed: number,
  gapThresholdSec = 0.6,
): TimelineSegment[] {
  if (!Number.isFinite(totalRawSec) || totalRawSec <= 0) {
    return []
  }
  if (!Number.isFinite(idleSpeed) || idleSpeed <= 1 || activeSpans.length === 0) {
    return [{ rawStart: 0, rawEnd: totalRawSec, outStart: 0, outEnd: totalRawSec, speed: 1 }]
  }

  const merged = mergeSpans(activeSpans, totalRawSec, gapThresholdSec)
  if (merged.length === 0) {
    return [{ rawStart: 0, rawEnd: totalRawSec, outStart: 0, outEnd: totalRawSec, speed: 1 }]
  }

  const segments: TimelineSegment[] = []
  let rawCursor = 0
  let outCursor = 0

  const pushSegment = (rawStart: number, rawEnd: number, speed: number): void => {
    if (rawEnd <= rawStart) {
      return
    }
    const outDuration = (rawEnd - rawStart) / speed
    segments.push({
      rawStart,
      rawEnd,
      outStart: outCursor,
      outEnd: outCursor + outDuration,
      speed,
    })
    outCursor += outDuration
  }

  for (const span of merged) {
    if (span.startSec > rawCursor) {
      pushSegment(rawCursor, span.startSec, idleSpeed)
    }
    pushSegment(span.startSec, span.endSec, 1)
    rawCursor = span.endSec
  }
  if (rawCursor < totalRawSec) {
    pushSegment(rawCursor, totalRawSec, idleSpeed)
  }

  return segments
}

export function mapRawToOut(rawSec: number, segments: TimelineSegment[]): number {
  if (segments.length === 0) {
    return 0
  }
  for (const seg of segments) {
    if (rawSec <= seg.rawEnd) {
      const local = Math.max(0, rawSec - seg.rawStart)
      return seg.outStart + local / seg.speed
    }
  }
  return segments.at(-1)?.outEnd ?? 0
}

export function mapOutToRaw(outSec: number, segments: TimelineSegment[]): number {
  if (segments.length === 0) {
    return 0
  }
  for (const seg of segments) {
    if (outSec <= seg.outEnd) {
      const local = Math.max(0, outSec - seg.outStart)
      return seg.rawStart + local * seg.speed
    }
  }
  return segments.at(-1)?.rawEnd ?? 0
}
