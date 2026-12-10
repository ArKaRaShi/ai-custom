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

      highlight.appendChild(label)
      document.body.appendChild(highlight)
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
  if (labelEl === null) {
    return
  }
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
}
