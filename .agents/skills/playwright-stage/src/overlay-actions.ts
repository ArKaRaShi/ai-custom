import type { CursorPillPayload, OverlayTone, StageWindowHooks } from "./overlay-install.ts"

export interface HighlightBadgePayload {
  text: string
  tone: OverlayTone
}

export interface HighlightPayload {
  x: number
  y: number
  width: number
  height: number
  mode: "box" | "spotlight"
  label: string | undefined
  color: string
  labelBelow: boolean
  labelAlignRight: boolean
  badge: HighlightBadgePayload | undefined
}

export interface CaptionPayload {
  text: string | null
  tag: string | undefined
  progress: number | undefined
}

export interface SmoothScrollPayload {
  deltaY: number
  durationMs: number
}

export interface NoticePayload {
  text: string | null
  tone: OverlayTone
  persist: boolean
}

export interface ZoomPayload {
  tx: number
  ty: number
  scale: number
  durationMs: number
}

export type DragVisualPayload =
  | { active: false }
  | {
      active: true
      originX: number
      originY: number
      x: number
      y: number
      label: string | undefined
    }

export interface ErrorAlertPayload {
  code: string
  message: string
  meta: string
  holdMs: number
}

export function applyHighlightInPage(payload: HighlightPayload): void {
  const TONE_COLORS: Record<OverlayTone, string> = {
    info: "#0369a1",
    success: "#15803d",
    warning: "#b45309",
    error: "#b91c1c",
  }

  const el = document.getElementById("pw-stage-highlight")
  if (el === null) {
    return
  }
  el.style.left = `${payload.x}px`
  el.style.top = `${payload.y}px`
  el.style.width = `${payload.width}px`
  el.style.height = `${payload.height}px`
  el.style.borderColor = payload.color
  el.style.boxShadow =
    payload.mode === "spotlight"
      ? `0 0 0 9999px rgba(2, 6, 23, 0.66), 0 0 24px ${payload.color}66`
      : `0 0 0 2px ${payload.color}44, 0 0 22px ${payload.color}55`
  el.style.opacity = "1"

  const labelEl = document.getElementById("pw-stage-highlight-label")
  if (labelEl !== null) {
    if (payload.label !== undefined && payload.label.length > 0) {
      labelEl.textContent = payload.label
      labelEl.style.display = "block"
      labelEl.style.background = payload.color
      if (payload.labelBelow) {
        labelEl.style.top = "calc(100% + 10px)"
        labelEl.style.bottom = "auto"
      } else {
        labelEl.style.bottom = "calc(100% + 10px)"
        labelEl.style.top = "auto"
      }
      if (payload.labelAlignRight) {
        labelEl.style.right = "0"
        labelEl.style.left = "auto"
      } else {
        labelEl.style.left = "0"
        labelEl.style.right = "auto"
      }
    } else {
      labelEl.textContent = ""
      labelEl.style.display = "none"
    }
  }

  const badgeEl = document.getElementById("pw-stage-badge")
  if (badgeEl !== null) {
    if (payload.badge !== undefined && payload.badge.text.trim().length > 0) {
      badgeEl.textContent = payload.badge.text
      badgeEl.style.display = "block"
      badgeEl.style.background = TONE_COLORS[payload.badge.tone]
      if (payload.labelBelow) {
        badgeEl.style.top = "calc(100% + 10px)"
        badgeEl.style.bottom = "auto"
      } else {
        badgeEl.style.bottom = "calc(100% + 10px)"
        badgeEl.style.top = "auto"
      }
      if (payload.labelAlignRight) {
        badgeEl.style.left = "0"
        badgeEl.style.right = "auto"
      } else {
        badgeEl.style.right = "0"
        badgeEl.style.left = "auto"
      }
    } else {
      badgeEl.textContent = ""
      badgeEl.style.display = "none"
    }
  }
}

export function clearHighlightInPage(): void {
  const el = document.getElementById("pw-stage-highlight")
  if (el !== null) {
    el.style.opacity = "0"
    el.style.boxShadow = "none"
  }
  const labelEl = document.getElementById("pw-stage-highlight-label")
  if (labelEl !== null) {
    labelEl.style.display = "none"
    labelEl.textContent = ""
  }
  const badgeEl = document.getElementById("pw-stage-badge")
  if (badgeEl !== null) {
    badgeEl.style.display = "none"
    badgeEl.textContent = ""
  }
}

export function applyCaptionInPage(payload: CaptionPayload): void {
  const tagEl = document.getElementById("pw-stage-caption-tag")
  const textEl = document.getElementById("pw-stage-caption-text")
  const trackEl = document.getElementById("pw-stage-progress-track")
  const fillEl = document.getElementById("pw-stage-progress-fill")
  if (tagEl === null || textEl === null) {
    return
  }
  if (payload.text === null) {
    tagEl.style.display = "none"
    tagEl.textContent = ""
    textEl.textContent = ""
    if (trackEl !== null) {
      trackEl.style.display = "none"
    }
    if (fillEl !== null) {
      fillEl.style.width = "0%"
    }
  } else {
    if (payload.tag !== undefined && payload.tag.trim().length > 0) {
      tagEl.textContent = payload.tag
      tagEl.style.display = "inline-flex"
    } else {
      tagEl.textContent = ""
      tagEl.style.display = "none"
    }
    textEl.textContent = payload.text
    if (payload.progress !== undefined && trackEl !== null && fillEl !== null) {
      trackEl.style.display = "block"
      fillEl.style.width = `${payload.progress}%`
    }
  }
  const w = window as unknown as StageWindowHooks
  w.__pwStageSyncIsland?.()
}

export function showKeysInPage(keys: string[]): void {
  const pill = document.getElementById("pw-stage-cursor-pill")
  const content = document.getElementById("pw-stage-pill-content")
  const keysEl = document.getElementById("pw-stage-keys")
  if (pill === null || content === null || keysEl === null) {
    return
  }
  const w = window as unknown as StageWindowHooks
  if (w.__pwStagePillTimer !== undefined) {
    clearTimeout(w.__pwStagePillTimer)
    w.__pwStagePillTimer = undefined
  }
  content.replaceChildren()
  keysEl.replaceChildren()
  for (let i = 0; i < keys.length; i += 1) {
    const keyLabel = keys[i]
    if (keyLabel === undefined) {
      continue
    }
    if (i > 0) {
      const sep = document.createElement("span")
      sep.className = "pw-stage-key-sep"
      sep.setAttribute("aria-hidden", "true")
      sep.setAttribute("role", "presentation")
      sep.textContent = "+"
      keysEl.appendChild(sep)
    }
    const kbd = document.createElement("kbd")
    kbd.setAttribute("aria-hidden", "true")
    kbd.setAttribute("role", "presentation")
    kbd.textContent = keyLabel
    keysEl.appendChild(kbd)
  }
  pill.className = "visible"
  w.__pwStagePositionPill?.()
}

export function hideKeysInPage(): void {
  const pill = document.getElementById("pw-stage-cursor-pill")
  const keysEl = document.getElementById("pw-stage-keys")
  if (keysEl !== null) {
    keysEl.replaceChildren()
  }
  if (pill !== null && document.getElementById("pw-stage-pill-content")?.childNodes.length === 0) {
    pill.className = ""
  }
}

export function applyNoticeInPage(payload: NoticePayload): void {
  const TONE_CLASS: Record<OverlayTone, string> = {
    info: "pw-stage-tray-info",
    success: "pw-stage-tray-success",
    warning: "pw-stage-tray-warning",
    error: "pw-stage-tray-error",
  }
  const w = window as unknown as StageWindowHooks
  const island = document.getElementById("pw-stage-island")

  const createTrayTextSpan = (text: string): HTMLSpanElement => {
    const span = document.createElement("span")
    span.className = "pw-stage-tray-text"
    span.setAttribute("aria-hidden", "true")
    span.setAttribute("role", "presentation")
    span.textContent = text
    return span
  }

  if (payload.persist) {
    const chip = document.getElementById("pw-stage-persist-chip")
    if (chip === null) return
    if (payload.text === null) {
      chip.className = ""
      chip.replaceChildren()
    } else {
      chip.replaceChildren(createTrayTextSpan(payload.text))
      chip.className = `visible ${TONE_CLASS[payload.tone]}`
    }
    w.__pwStageSyncIsland?.()
    return
  }

  const toast = document.getElementById("pw-stage-notice-toast")
  if (toast === null) return
  if (w.__pwStageAlertTimer !== undefined) {
    clearTimeout(w.__pwStageAlertTimer)
    w.__pwStageAlertTimer = undefined
  }
  if (payload.text === null) {
    toast.className = ""
    toast.replaceChildren()
    island?.classList.remove("has-alert")
  } else {
    toast.replaceChildren(createTrayTextSpan(payload.text))
    toast.className = `visible ${TONE_CLASS[payload.tone]}`
    if (payload.tone === "error") {
      island?.classList.add("has-alert")
    } else {
      island?.classList.remove("has-alert")
    }
  }
  w.__pwStageSyncIsland?.()
}

export function clearAllNoticesInPage(): void {
  const w = window as unknown as StageWindowHooks
  if (w.__pwStageAlertTimer !== undefined) {
    clearTimeout(w.__pwStageAlertTimer)
    w.__pwStageAlertTimer = undefined
  }
  document.getElementById("pw-stage-island")?.classList.remove("has-alert")
  const toast = document.getElementById("pw-stage-notice-toast")
  if (toast !== null) {
    toast.className = ""
    toast.replaceChildren()
  }
  const chip = document.getElementById("pw-stage-persist-chip")
  if (chip !== null) {
    chip.className = ""
    chip.replaceChildren()
  }
  w.__pwStageSyncIsland?.()
}

export function applyZoomInPage(payload: ZoomPayload): void {
  if (!document.body) return
  document.documentElement.style.overflow = "hidden"
  document.body.style.transformOrigin = "0 0"
  document.body.style.transition = `transform ${payload.durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`
  document.body.style.transform = `translate(${payload.tx}px, ${payload.ty}px) scale(${payload.scale})`

  const ctx = document.getElementById("pw-stage-island-ctx")
  const iconEl = document.getElementById("pw-stage-ctx-icon")
  const urlPath = document.getElementById("pw-stage-url-path")
  const reloadPill = document.getElementById("pw-stage-reload-pill")
  const w = window as unknown as StageWindowHooks
  if (w.__pwStageCtxTimer !== undefined) {
    clearTimeout(w.__pwStageCtxTimer)
    w.__pwStageCtxTimer = undefined
  }
  if (ctx !== null && iconEl !== null && urlPath !== null) {
    iconEl.innerHTML =
      document.documentElement.dataset.pwStageZoomIcon ??
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>'
    urlPath.textContent = `${payload.scale.toFixed(1)}×`
    urlPath.style.display = "inline"
    if (reloadPill !== null) reloadPill.style.display = "none"
    ctx.className = "visible zoom"
    w.__pwStageSyncIsland?.()
  }
}

export function resetZoomInPage(durationMs: number): void {
  if (!document.body) return
  document.body.style.transition = `transform ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`
  document.body.style.transform = "translate(0px, 0px) scale(1)"

  const ctx = document.getElementById("pw-stage-island-ctx")
  const iconEl = document.getElementById("pw-stage-ctx-icon")
  const urlPath = document.getElementById("pw-stage-url-path")
  if (ctx?.classList.contains("zoom")) {
    ctx.className = ""
    if (iconEl !== null) iconEl.replaceChildren()
    if (urlPath !== null) urlPath.textContent = window.location.pathname || "/"
  }
  const w = window as unknown as StageWindowHooks
  w.__pwStageSyncIsland?.()
}

export function setDragVisualInPage(payload: DragVisualPayload): void {
  const ring = document.getElementById("pw-stage-grab-ring")
  const origin = document.getElementById("pw-stage-drag-origin")
  const line = document.getElementById("pw-stage-drag-line")
  const cursor = document.getElementById("pw-stage-cursor")
  const w = window as unknown as StageWindowHooks

  if (!payload.active) {
    ring?.classList.remove("active")
    line?.setAttribute("opacity", "0")
    origin?.setAttribute("opacity", "0")
    return
  }

  w.__pwStageCursor = { x: payload.x, y: payload.y }
  if (cursor !== null) {
    cursor.style.left = `${payload.x}px`
    cursor.style.top = `${payload.y}px`
  }
  if (ring !== null) {
    ring.classList.add("active")
    ring.style.transform = `translate(${payload.x - 14}px, ${payload.y - 14}px)`
  }
  if (origin !== null) {
    origin.setAttribute("cx", String(payload.originX))
    origin.setAttribute("cy", String(payload.originY))
    origin.setAttribute("opacity", "1")
  }
  if (line !== null) {
    line.setAttribute("x1", String(payload.originX))
    line.setAttribute("y1", String(payload.originY))
    line.setAttribute("x2", String(payload.x))
    line.setAttribute("y2", String(payload.y))
    line.setAttribute("opacity", "1")
  }
  if (payload.label !== undefined) {
    w.__pwStageUpdatePill?.({ mode: "info", text: payload.label, holdMs: 0 })
  } else {
    w.__pwStagePositionPill?.()
  }
}

export function showCursorPillInPage(payload: CursorPillPayload): void {
  const w = window as unknown as StageWindowHooks
  w.__pwStageUpdatePill?.(payload)
}

export function showErrorAlertInPage(payload: ErrorAlertPayload): void {
  const w = window as unknown as StageWindowHooks
  w.__pwStageUpdatePill?.({ mode: "hide" })
  if (w.__pwStageCursor !== undefined) {
    w.__pwStageSpawnHalo?.(w.__pwStageCursor.x, w.__pwStageCursor.y, true)
  }

  const island = document.getElementById("pw-stage-island")
  const toast = document.getElementById("pw-stage-notice-toast")
  if (island === null || toast === null) return
  if (w.__pwStageAlertTimer !== undefined) {
    clearTimeout(w.__pwStageAlertTimer)
    w.__pwStageAlertTimer = undefined
  }
  toast.replaceChildren()

  const dot = document.createElement("span")
  dot.className = "pw-stage-err-dot"
  dot.setAttribute("aria-hidden", "true")
  dot.setAttribute("role", "presentation")

  const code = document.createElement("span")
  code.className = "pw-stage-err-code"
  code.setAttribute("aria-hidden", "true")
  code.setAttribute("role", "presentation")
  code.textContent = payload.code

  const msg = document.createElement("span")
  msg.className = "pw-stage-err-msg"
  msg.setAttribute("aria-hidden", "true")
  msg.setAttribute("role", "presentation")
  msg.textContent = payload.message

  const meta = document.createElement("span")
  meta.className = "pw-stage-err-meta"
  meta.setAttribute("aria-hidden", "true")
  meta.setAttribute("role", "presentation")
  meta.textContent = payload.meta

  toast.appendChild(dot)
  toast.appendChild(code)
  toast.appendChild(msg)
  toast.appendChild(meta)
  toast.className = "visible pw-stage-tray-error"
  island.classList.add("has-alert")
  w.__pwStageSyncIsland?.()

  if (payload.holdMs > 0) {
    w.__pwStageAlertTimer = window.setTimeout(() => {
      toast.className = ""
      toast.replaceChildren()
      island.classList.remove("has-alert")
      w.__pwStageSyncIsland?.()
    }, payload.holdMs)
  }
}

export function smoothScrollInPage(payload: SmoothScrollPayload): Promise<void> {
  const startY = window.scrollY
  const targetY = Math.max(0, startY + payload.deltaY)
  if (payload.durationMs <= 0 || Math.abs(targetY - startY) < 1) {
    window.scrollTo(0, targetY)
    return Promise.resolve()
  }
  const delta = targetY - startY
  const start = performance.now()
  return new Promise((resolve) => {
    const tick = (now: number): void => {
      const progress = Math.min(1, (now - start) / payload.durationMs)
      const eased =
        progress < 0.5 ? 4 * progress * progress * progress : 1 - (-2 * progress + 2) ** 3 / 2
      window.scrollTo(0, startY + delta * eased)
      if (progress < 1) {
        requestAnimationFrame(tick)
      } else {
        resolve()
      }
    }
    requestAnimationFrame(tick)
  })
}
