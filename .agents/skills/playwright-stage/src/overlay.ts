export interface HighlightBadgePayload {
  text: string
  tone: "info" | "success" | "warning" | "error"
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
}

export interface SmoothScrollPayload {
  deltaY: number
  durationMs: number
}

export function installStageOverlaysInPage(): void {
  const install = (): void => {
    if (!document.body || document.getElementById("pw-stage-cursor") !== null) {
      return
    }

    if (document.getElementById("pw-stage-style") === null) {
      const style = document.createElement("style")
      style.id = "pw-stage-style"
      style.setAttribute("aria-hidden", "true")
      style.setAttribute("role", "presentation")
      style.textContent = [
        "#pw-stage-cursor {",
        "  position: fixed; left: 640px; top: 360px; width: 22px; height: 22px;",
        "  pointer-events: none; z-index: 2147483647;",
        "  transform: translate(-3px, -2px);",
        "  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.45));",
        "}",
        ".pw-stage-ripple {",
        "  position: fixed; width: 14px; height: 14px; border-radius: 50%;",
        "  border: 2.5px solid #38bdf8; background: rgba(56, 189, 248, 0.25);",
        "  pointer-events: none; z-index: 2147483646;",
        "  transform: translate(-50%, -50%) scale(0.5);",
        "  animation: pw-stage-ripple-anim 0.45s ease-out forwards;",
        "}",
        "@keyframes pw-stage-ripple-anim {",
        "  to { transform: translate(-50%, -50%) scale(2.8); opacity: 0; }",
        "}",
        "#pw-stage-highlight {",
        "  position: fixed; left: 0; top: 0; width: 0; height: 0;",
        "  border: 2.5px solid #38bdf8; border-radius: 10px;",
        "  box-sizing: border-box; pointer-events: none; z-index: 2147483645;",
        "  opacity: 0;",
        "  transition:",
        "    left 0.28s cubic-bezier(0.22, 1, 0.36, 1),",
        "    top 0.28s cubic-bezier(0.22, 1, 0.36, 1),",
        "    width 0.28s cubic-bezier(0.22, 1, 0.36, 1),",
        "    height 0.28s cubic-bezier(0.22, 1, 0.36, 1),",
        "    border-color 0.28s cubic-bezier(0.22, 1, 0.36, 1),",
        "    box-shadow 0.28s cubic-bezier(0.22, 1, 0.36, 1),",
        "    opacity 0.28s cubic-bezier(0.22, 1, 0.36, 1);",
        "}",
        "#pw-stage-highlight-label {",
        "  position: absolute; display: none; padding: 4px 10px; border-radius: 9999px;",
        "  font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;",
        "  font-size: 12px; font-weight: 600; line-height: 1.4; color: #0f172a;",
        "  white-space: nowrap; max-width: 240px; overflow: hidden; text-overflow: ellipsis;",
        "  box-shadow: 0 4px 12px rgba(2, 6, 23, 0.35); pointer-events: none;",
        "}",
        "#pw-stage-badge {",
        "  position: absolute; display: none; padding: 4px 11px; border-radius: 9999px;",
        "  font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;",
        "  font-size: 12px; font-weight: 700; line-height: 1.4; color: #ffffff;",
        "  white-space: nowrap; max-width: 240px; overflow: hidden; text-overflow: ellipsis;",
        "  box-shadow: 0 4px 14px rgba(2, 6, 23, 0.4); pointer-events: none;",
        "}",
        "#pw-stage-caption {",
        "  position: fixed; top: 12px; left: 50%; transform: translateX(-50%);",
        "  display: inline-flex; align-items: center; gap: 10px; max-width: calc(100vw - 48px);",
        "  padding: 8px 16px; border-radius: 9999px;",
        "  background: rgba(15, 23, 42, 0.92); border: 1px solid rgba(148, 163, 184, 0.3);",
        "  box-shadow: 0 12px 28px rgba(2, 6, 23, 0.45);",
        "  font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;",
        "  font-size: 13px; font-weight: 500; color: #f8fafc;",
        "  pointer-events: none; z-index: 2147483645; opacity: 0; transition: opacity 0.2s ease;",
        "}",
        "#pw-stage-caption-tag {",
        "  display: none; padding: 2px 8px; border-radius: 9999px;",
        "  background: #38bdf8; color: #0f172a; font-size: 11px; font-weight: 800;",
        "  letter-spacing: 0.04em; white-space: nowrap;",
        "}",
        "#pw-stage-caption-text {",
        "  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;",
        "}",
        "#pw-stage-keys {",
        "  position: fixed; bottom: 112px; right: 24px;",
        "  display: inline-flex; align-items: center; gap: 6px; padding: 8px 12px;",
        "  border-radius: 10px; background: rgba(15, 23, 42, 0.94);",
        "  border: 1px solid rgba(148, 163, 184, 0.35);",
        "  box-shadow: 0 10px 24px rgba(2, 6, 23, 0.45);",
        "  pointer-events: none; z-index: 2147483645; opacity: 0; transform: translateY(8px);",
        "  transition: opacity 0.16s ease, transform 0.16s ease;",
        "}",
        "#pw-stage-keys kbd {",
        "  display: inline-flex; align-items: center; justify-content: center;",
        "  min-width: 26px; height: 26px; padding: 0 8px; border-radius: 6px;",
        "  background: #1e293b; border: 1px solid #475569; border-bottom-width: 3px;",
        "  color: #f8fafc; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;",
        "  font-size: 13px; font-weight: 700;",
        "}",
        ".pw-stage-key-sep {",
        "  color: #94a3b8; font-size: 12px; font-weight: 700;",
        "}",
      ].join("\n")
      const styleParent = document.head ?? document.body
      styleParent.appendChild(style)
    }

    if (document.getElementById("pw-stage-highlight") === null) {
      const highlight = document.createElement("div")
      highlight.id = "pw-stage-highlight"
      highlight.setAttribute("aria-hidden", "true")
      highlight.setAttribute("role", "presentation")

      const label = document.createElement("div")
      label.id = "pw-stage-highlight-label"
      label.setAttribute("aria-hidden", "true")
      label.setAttribute("role", "presentation")

      const badge = document.createElement("div")
      badge.id = "pw-stage-badge"
      badge.setAttribute("aria-hidden", "true")
      badge.setAttribute("role", "presentation")

      highlight.appendChild(label)
      highlight.appendChild(badge)
      document.body.appendChild(highlight)
    }

    if (document.getElementById("pw-stage-caption") === null) {
      const caption = document.createElement("div")
      caption.id = "pw-stage-caption"
      caption.setAttribute("aria-hidden", "true")
      caption.setAttribute("role", "presentation")

      const tag = document.createElement("span")
      tag.id = "pw-stage-caption-tag"
      tag.setAttribute("aria-hidden", "true")
      tag.setAttribute("role", "presentation")

      const text = document.createElement("span")
      text.id = "pw-stage-caption-text"
      text.setAttribute("aria-hidden", "true")
      text.setAttribute("role", "presentation")

      caption.appendChild(tag)
      caption.appendChild(text)
      document.body.appendChild(caption)
    }

    if (document.getElementById("pw-stage-keys") === null) {
      const keys = document.createElement("div")
      keys.id = "pw-stage-keys"
      keys.setAttribute("aria-hidden", "true")
      keys.setAttribute("role", "presentation")
      document.body.appendChild(keys)
    }

    const cursor = document.createElement("div")
    cursor.id = "pw-stage-cursor"
    cursor.setAttribute("aria-hidden", "true")
    cursor.setAttribute("role", "presentation")
    cursor.innerHTML = [
      '<svg width="22" height="22" viewBox="0 0 24 24" fill="none"',
      ' aria-hidden="true" role="presentation" focusable="false">',
      '<path d="M4 2L20 11.5L12.5 13.5L9.5 21L4 2Z"',
      ' fill="#ffffff" stroke="#0f172a" stroke-width="1.8" stroke-linejoin="round" />',
      "</svg>",
    ].join("")
    document.body.appendChild(cursor)

    document.addEventListener("mousemove", (event) => {
      cursor.style.left = `${event.clientX}px`
      cursor.style.top = `${event.clientY}px`
    })

    document.addEventListener("mousedown", (event) => {
      cursor.style.transform = "translate(-3px, -2px) scale(0.88)"
      const ripple = document.createElement("div")
      ripple.className = "pw-stage-ripple"
      ripple.setAttribute("aria-hidden", "true")
      ripple.setAttribute("role", "presentation")
      ripple.style.left = `${event.clientX}px`
      ripple.style.top = `${event.clientY}px`
      document.body.appendChild(ripple)
      window.setTimeout(() => ripple.remove(), 460)
    })

    document.addEventListener("mouseup", () => {
      cursor.style.transform = "translate(-3px, -2px) scale(1)"
    })
  }

  if (document.readyState !== "loading") {
    install()
  } else {
    window.addEventListener("DOMContentLoaded", install, { once: true })
  }
}

export function applyHighlightInPage(payload: HighlightPayload): void {
  const BADGE_COLORS: Record<"info" | "success" | "warning" | "error", string> = {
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
      badgeEl.style.background = BADGE_COLORS[payload.badge.tone]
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
  const capEl = document.getElementById("pw-stage-caption")
  const tagEl = document.getElementById("pw-stage-caption-tag")
  const textEl = document.getElementById("pw-stage-caption-text")
  if (capEl === null || tagEl === null || textEl === null) {
    return
  }
  if (payload.text === null) {
    capEl.style.opacity = "0"
    tagEl.style.display = "none"
    tagEl.textContent = ""
    textEl.textContent = ""
    return
  }
  if (payload.tag !== undefined && payload.tag.trim().length > 0) {
    tagEl.textContent = payload.tag
    tagEl.style.display = "inline-flex"
  } else {
    tagEl.textContent = ""
    tagEl.style.display = "none"
  }
  textEl.textContent = payload.text
  capEl.style.opacity = "1"
}

export function showKeysInPage(keys: string[]): void {
  const keysEl = document.getElementById("pw-stage-keys")
  if (keysEl === null) {
    return
  }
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
  keysEl.style.opacity = "1"
  keysEl.style.transform = "translateY(0)"
}

export function hideKeysInPage(): void {
  const keysEl = document.getElementById("pw-stage-keys")
  if (keysEl !== null) {
    keysEl.style.opacity = "0"
    keysEl.style.transform = "translateY(8px)"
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
