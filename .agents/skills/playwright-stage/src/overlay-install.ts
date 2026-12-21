export type OverlayTone = "info" | "success" | "warning" | "error"
export type StageThemeMode = "auto" | "glass-light" | "glass-dark"

export type CursorPillPayload =
  | { mode: "hide" }
  | {
      mode: "pending" | "ok" | "info"
      text: string
      holdMs: number
    }

export interface StageWindowHooks {
  __pwStageThemeMode?: "light" | "dark" | undefined
  __pwStageUrlHidden?: boolean | undefined
  __pwStageCursor?: { x: number; y: number } | undefined
  __pwStageCtxTimer?: number | undefined
  __pwStagePillTimer?: number | undefined
  __pwStageAlertTimer?: number | undefined
  __pwStageSyncIsland?: () => void
  __pwStageFlashRoute?: (isReload: boolean) => void
  __pwStagePositionPill?: () => void
  __pwStageSpawnHalo?: (x: number, y: number, isError: boolean) => void
  __pwStageUpdatePill?: (payload: CursorPillPayload) => void
}

export function installStageOverlaysInPage(): void {
  const detectIsDark = (): boolean => {
    const forced = (window as unknown as StageWindowHooks).__pwStageThemeMode
    if (forced === "dark") return true
    if (forced === "light") return false

    const parseRgb = (raw: string): [number, number, number, number] | null => {
      const match = raw.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)/i)
      if (!match) return null
      const alpha = match[4] !== undefined ? Number(match[4]) : 1
      if (alpha === 0) return null
      return [Number(match[1]), Number(match[2]), Number(match[3]), alpha]
    }

    const candidates = [
      document.fullscreenElement
        ? getComputedStyle(document.fullscreenElement).backgroundColor
        : "",
      document.body ? getComputedStyle(document.body).backgroundColor : "",
      getComputedStyle(document.documentElement).backgroundColor,
    ]
    for (const bg of candidates) {
      const rgb = parseRgb(bg)
      if (rgb) {
        const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255
        return lum < 0.45
      }
    }
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false
  }

  const syncTheme = (): void => {
    const island = document.getElementById("pw-stage-island")
    const pill = document.getElementById("pw-stage-cursor-pill")
    const mode = detectIsDark() ? "dark" : "light"
    if (island !== null) island.dataset.theme = mode
    if (pill !== null) pill.dataset.theme = mode
  }

  const install = (): void => {
    const root = document.documentElement
    if (!root || !document.body || document.getElementById("pw-stage-root") !== null) {
      return
    }

    const w = window as unknown as StageWindowHooks
    w.__pwStageCursor = w.__pwStageCursor ?? { x: 640, y: 360 }

    const SVG_GLOBE =
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" role="presentation"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>'
    const SVG_RELOAD =
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" role="presentation"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>'
    const SVG_ZOOM =
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" role="presentation"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="M11 8v6"/><path d="M8 11h6"/></svg>'
    const SVG_SPINNER =
      '<svg class="pw-stage-spin" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true" role="presentation"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>'
    const SVG_CHECK =
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" role="presentation"><path d="M20 6 9 17l-5-5"/></svg>'
    const SVG_MOVE =
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" role="presentation"><path d="M5 9l-3 3 3 3"/><path d="M9 5l3-3 3 3"/><path d="M15 19l-3 3-3-3"/><path d="M19 9l3 3-3 3"/><path d="M2 12h20"/><path d="M12 2v20"/></svg>'

    if (document.getElementById("pw-stage-style") === null) {
      const style = document.createElement("style")
      style.id = "pw-stage-style"
      style.setAttribute("aria-hidden", "true")
      style.setAttribute("role", "presentation")
      style.textContent = [
        "#pw-stage-root {",
        "  position: fixed; inset: 0; pointer-events: none; z-index: 2147483647;",
        '  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Segoe UI", sans-serif;',
        "  -webkit-font-smoothing: antialiased;",
        "  text-align: left; line-height: normal; letter-spacing: normal; text-transform: none;",
        "  font-style: normal; font-weight: 400; visibility: visible; opacity: 1;",
        "}",
        "#pw-stage-island {",
        "  position: fixed; top: 12px; left: 0; right: 0; margin: 0 auto;",
        "  width: fit-content; min-width: 200px; max-width: min(680px, calc(100vw - 48px));",
        "  box-sizing: border-box; padding: 8px 16px 10px; border-radius: 22px; overflow: hidden; opacity: 0;",
        "  transition: opacity 200ms ease, padding 260ms cubic-bezier(0.34, 1.38, 0.64, 1), border-color 240ms ease, box-shadow 260ms ease;",
        "}",
        '#pw-stage-island[data-theme="light"] {',
        "  background: linear-gradient(155deg, rgba(255, 255, 255, 0.64) 0%, rgba(255, 255, 255, 0.36) 52%, rgba(241, 245, 249, 0.54) 100%);",
        "  backdrop-filter: blur(22px) saturate(195%) brightness(1.06);",
        "  -webkit-backdrop-filter: blur(22px) saturate(195%) brightness(1.06);",
        "  border: 1px solid rgba(255, 255, 255, 0.80);",
        "  box-shadow: inset 0 1.5px 1px rgba(255, 255, 255, 0.94), inset 0 -1px 1px rgba(15, 23, 42, 0.08), inset 1px 0 1px rgba(255, 255, 255, 0.55), 0 16px 38px -8px rgba(15, 23, 42, 0.16), 0 4px 12px rgba(15, 23, 42, 0.08);",
        "  color: #0f172a;",
        "}",
        '#pw-stage-island[data-theme="dark"] {',
        "  background: rgba(12, 16, 24, 0.90);",
        "  backdrop-filter: blur(18px) saturate(160%);",
        "  -webkit-backdrop-filter: blur(18px) saturate(160%);",
        "  border: 1px solid rgba(255, 255, 255, 0.14);",
        "  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 16px 38px -8px rgba(15, 23, 42, 0.36), 0 2px 8px rgba(15, 23, 42, 0.18);",
        "  color: #f8fafc;",
        "}",
        '#pw-stage-island[data-theme="light"]::before {',
        '  content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 0;',
        "  background: linear-gradient(180deg, rgba(255, 255, 255, 0.52) 0%, rgba(255, 255, 255, 0) 58%);",
        "}",
        '#pw-stage-island.has-alert[data-theme="light"] {',
        "  border-color: rgba(254, 202, 202, 0.88);",
        "  box-shadow: inset 0 1.5px 1px rgba(255, 255, 255, 0.94), inset 0 -1px 1px rgba(220, 38, 38, 0.10), 0 18px 40px -8px rgba(220, 38, 38, 0.18), 0 4px 12px rgba(15, 23, 42, 0.08);",
        "  padding: 9px 16px 12px;",
        "}",
        '#pw-stage-island.has-alert[data-theme="dark"] {',
        "  border-color: rgba(248, 113, 113, 0.40);",
        "  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 18px 42px -8px rgba(185, 28, 28, 0.32), 0 2px 8px rgba(15, 23, 42, 0.24);",
        "  padding: 9px 16px 12px;",
        "}",
        "#pw-stage-island-main {",
        "  position: relative; z-index: 1; display: flex; align-items: center; justify-content: center;",
        "  gap: 10px; font-size: 12.5px; font-weight: 600; line-height: 1.35; letter-spacing: -0.008em;",
        "}",
        "#pw-stage-caption-tag {",
        "  flex: none; display: none; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;",
        "  font-variant-numeric: tabular-nums; font-size: 11px; font-weight: 600;",
        "  padding-right: 10px; border-right: 1px solid rgba(15, 23, 42, 0.16); color: #334155;",
        "  white-space: nowrap;",
        "}",
        '#pw-stage-island[data-theme="dark"] #pw-stage-caption-tag {',
        "  color: #cbd5e1; border-right-color: rgba(255, 255, 255, 0.16);",
        "}",
        "#pw-stage-caption-text {",
        "  flex: 0 1 auto; min-width: 0; white-space: normal; overflow-wrap: anywhere; text-align: left;",
        "  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2;",
        "  overflow: hidden; text-overflow: ellipsis;",
        "}",
        "#pw-stage-caption-text:empty { display: none; }",
        "#pw-stage-island-ctx {",
        "  flex: none; display: inline-flex; align-items: center; gap: 5px;",
        "  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 600;",
        "  border-radius: 999px; white-space: nowrap; overflow: hidden;",
        "  max-width: 0; opacity: 0; padding: 0; margin-left: 0;",
        "  transition: max-width 260ms cubic-bezier(0.34, 1.38, 0.64, 1), opacity 200ms ease, padding 220ms ease;",
        "}",
        "#pw-stage-island-ctx.visible { max-width: 240px; opacity: 1; padding: 2px 8px; }",
        '#pw-stage-island[data-theme="light"] #pw-stage-island-ctx.route { background: rgba(2, 132, 199, 0.12); border: 1px solid rgba(2, 132, 199, 0.24); color: #0369a1; }',
        '#pw-stage-island[data-theme="dark"] #pw-stage-island-ctx.route { background: rgba(56, 189, 248, 0.14); border: 1px solid rgba(56, 189, 248, 0.28); color: #7dd3fc; }',
        '#pw-stage-island[data-theme="light"] #pw-stage-island-ctx.zoom { background: rgba(124, 58, 237, 0.12); border: 1px solid rgba(124, 58, 237, 0.24); color: #6d28d9; }',
        '#pw-stage-island[data-theme="dark"] #pw-stage-island-ctx.zoom { background: rgba(167, 139, 250, 0.16); border: 1px solid rgba(167, 139, 250, 0.30); color: #ddd6fe; }',
        '#pw-stage-island[data-theme="light"] #pw-stage-island-ctx.reload { background: rgba(180, 83, 9, 0.14); border: 1px solid rgba(180, 83, 9, 0.28); color: #92400e; }',
        '#pw-stage-island[data-theme="dark"] #pw-stage-island-ctx.reload { background: rgba(245, 158, 11, 0.18); border: 1px solid rgba(251, 191, 36, 0.34); color: #fde68a; }',
        "#pw-stage-url-path { overflow: hidden; text-overflow: ellipsis; max-width: 170px; }",
        "#pw-stage-reload-pill { display: none; font-weight: 700; }",
        "#pw-stage-notice-toast, #pw-stage-persist-chip {",
        "  position: relative; z-index: 1; display: none; align-items: center; justify-content: center;",
        "  box-sizing: border-box; gap: 8px; border-radius: 12px; overflow: hidden;",
        "  margin-top: 7px; padding: 5px 11px; max-width: 100%;",
        "  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; font-weight: 600;",
        "}",
        "#pw-stage-notice-toast.visible, #pw-stage-persist-chip.visible { display: flex; }",
        '#pw-stage-island[data-theme="light"] .pw-stage-tray-info { background: rgba(2, 132, 199, 0.12); border: 1px solid rgba(2, 132, 199, 0.24); color: #075985; }',
        '#pw-stage-island[data-theme="light"] .pw-stage-tray-success { background: rgba(16, 185, 129, 0.14); border: 1px solid rgba(5, 150, 105, 0.26); color: #065f46; }',
        '#pw-stage-island[data-theme="light"] .pw-stage-tray-warning { background: rgba(245, 158, 11, 0.16); border: 1px solid rgba(180, 83, 9, 0.28); color: #92400e; }',
        '#pw-stage-island[data-theme="light"] .pw-stage-tray-error { background: rgba(239, 68, 68, 0.13); border: 1px solid rgba(220, 38, 38, 0.26); color: #7f1d1d; }',
        '#pw-stage-island[data-theme="dark"] .pw-stage-tray-info { background: rgba(56, 189, 248, 0.16); border: 1px solid rgba(56, 189, 248, 0.30); color: #bae6fd; }',
        '#pw-stage-island[data-theme="dark"] .pw-stage-tray-success { background: rgba(16, 185, 129, 0.18); border: 1px solid rgba(52, 211, 153, 0.32); color: #a7f3d0; }',
        '#pw-stage-island[data-theme="dark"] .pw-stage-tray-warning { background: rgba(245, 158, 11, 0.18); border: 1px solid rgba(251, 191, 36, 0.32); color: #fde68a; }',
        '#pw-stage-island[data-theme="dark"] .pw-stage-tray-error { background: rgba(239, 68, 68, 0.18); border: 1px solid rgba(248, 113, 113, 0.34); color: #fee2e2; }',
        ".pw-stage-err-dot { width: 6px; height: 6px; flex: none; border-radius: 999px; background: #dc2626; }",
        '#pw-stage-island[data-theme="dark"] .pw-stage-err-dot { background: #f87171; }',
        ".pw-stage-err-code { flex: none; padding: 1px 6px; border-radius: 5px; font-size: 11px; font-weight: 700; }",
        '#pw-stage-island[data-theme="light"] .pw-stage-err-code { background: rgba(220, 38, 38, 0.14); color: #991b1b; }',
        '#pw-stage-island[data-theme="dark"] .pw-stage-err-code { background: rgba(239, 68, 68, 0.28); color: #fecaca; }',
        ".pw-stage-tray-text, .pw-stage-err-msg {",
        "  flex: 0 1 auto; min-width: 0; white-space: normal; overflow-wrap: anywhere; text-align: left;",
        "  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2;",
        "  overflow: hidden; text-overflow: ellipsis; line-height: 1.35;",
        "}",
        ".pw-stage-err-meta { flex: none; opacity: 0.85; font-size: 11px; }",
        "#pw-stage-progress-track {",
        "  position: absolute; left: 0; right: 0; bottom: 0; height: 2px; z-index: 1;",
        "  background: rgba(15, 23, 42, 0.08); display: none;",
        "}",
        '#pw-stage-island[data-theme="dark"] #pw-stage-progress-track { background: rgba(255, 255, 255, 0.08); }',
        "#pw-stage-progress-fill {",
        "  width: 0%; height: 100%; background: linear-gradient(90deg, #0284c7, #38bdf8);",
        "  transition: width 360ms cubic-bezier(0.22, 1, 0.36, 1);",
        "}",
        "#pw-stage-cursor-pill {",
        "  position: fixed; top: 0; left: 0; display: inline-flex; align-items: center; gap: 6px;",
        "  padding: 5px 10px; border-radius: 999px; white-space: nowrap;",
        "  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 600;",
        "  opacity: 0; transition: opacity 150ms ease, background 160ms ease, border-color 160ms ease;",
        "}",
        "#pw-stage-cursor-pill.visible { opacity: 1; }",
        '#pw-stage-cursor-pill[data-theme="light"] {',
        "  background: linear-gradient(150deg, rgba(255, 255, 255, 0.78), rgba(255, 255, 255, 0.52));",
        "  backdrop-filter: blur(18px) saturate(185%) brightness(1.05);",
        "  -webkit-backdrop-filter: blur(18px) saturate(185%) brightness(1.05);",
        "  border: 1px solid rgba(255, 255, 255, 0.86);",
        "  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.92), 0 8px 22px rgba(15, 23, 42, 0.14);",
        "  color: #0f172a;",
        "}",
        '#pw-stage-cursor-pill[data-theme="dark"] {',
        "  background: rgba(12, 16, 24, 0.90);",
        "  backdrop-filter: blur(14px) saturate(150%);",
        "  -webkit-backdrop-filter: blur(14px) saturate(150%);",
        "  border: 1px solid rgba(255, 255, 255, 0.16);",
        "  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.10), 0 8px 20px rgba(15, 23, 42, 0.28);",
        "  color: #f8fafc;",
        "}",
        '#pw-stage-cursor-pill[data-theme="light"].ok { background: linear-gradient(150deg, rgba(236, 253, 245, 0.86), rgba(209, 250, 229, 0.68)); border-color: rgba(16, 185, 129, 0.45); color: #065f46; }',
        '#pw-stage-cursor-pill[data-theme="light"].info { background: linear-gradient(150deg, rgba(224, 242, 254, 0.86), rgba(186, 230, 253, 0.68)); border-color: rgba(2, 132, 199, 0.42); color: #075985; }',
        '#pw-stage-cursor-pill[data-theme="dark"].ok { background: rgba(6, 78, 59, 0.92); border-color: rgba(52, 211, 153, 0.40); color: #a7f3d0; }',
        '#pw-stage-cursor-pill[data-theme="dark"].info { background: rgba(12, 74, 110, 0.92); border-color: rgba(56, 189, 248, 0.40); color: #bae6fd; }',
        "#pw-stage-keys { display: inline-flex; align-items: center; gap: 5px; }",
        "#pw-stage-keys kbd {",
        "  display: inline-flex; align-items: center; justify-content: center;",
        "  min-width: 22px; height: 22px; padding: 0 6px; border-radius: 5px;",
        "  background: rgba(15, 23, 42, 0.08); border: 1px solid rgba(15, 23, 42, 0.22);",
        "  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; font-weight: 700;",
        "}",
        '#pw-stage-cursor-pill[data-theme="dark"] #pw-stage-keys kbd { background: #1e293b; border-color: #475569; color: #f8fafc; }',
        ".pw-stage-key-sep { opacity: 0.7; font-size: 11px; font-weight: 700; }",
        ".pw-stage-spin { animation: pw-stage-rotate 750ms linear infinite; }",
        "@keyframes pw-stage-rotate { to { transform: rotate(360deg); } }",
        "#pw-stage-drag-svg { position: fixed; inset: 0; width: 100vw; height: 100vh; }",
        "#pw-stage-grab-ring {",
        "  position: fixed; top: 0; left: 0; width: 28px; height: 28px; border-radius: 999px;",
        "  border: 2px solid rgba(56, 189, 248, 0.85); background: rgba(56, 189, 248, 0.14);",
        "  opacity: 0; transform: translate(-100px, -100px); transition: opacity 140ms ease;",
        "}",
        "#pw-stage-grab-ring.active { opacity: 1; }",
        "#pw-stage-cursor {",
        "  position: fixed; left: 640px; top: 360px; width: 22px; height: 22px;",
        "  transform: translate(-3px, -2px) scale(1); transform-origin: 4px 3px;",
        "  filter: drop-shadow(0 3px 6px rgba(15, 23, 42, 0.30));",
        "  transition: transform 60ms ease-out;",
        "}",
        ".pw-stage-ripple {",
        "  position: fixed; width: 20px; height: 20px; border-radius: 999px;",
        "  background: radial-gradient(circle, rgba(56, 189, 248, 0.45) 0%, rgba(56, 189, 248, 0) 70%);",
        "  border: 1.5px solid rgba(56, 189, 248, 0.55);",
        "  transform: translate(-50%, -50%) scale(0.7);",
        "  animation: pw-stage-halo-out 440ms cubic-bezier(0.22, 1, 0.36, 1) forwards;",
        "}",
        ".pw-stage-ripple.err {",
        "  background: radial-gradient(circle, rgba(239, 68, 68, 0.48) 0%, rgba(239, 68, 68, 0) 70%);",
        "  border-color: rgba(248, 113, 113, 0.72);",
        "}",
        "@keyframes pw-stage-halo-out { to { transform: translate(-50%, -50%) scale(2.6); opacity: 0; } }",
        "#pw-stage-highlight {",
        "  position: fixed; left: 0; top: 0; width: 0; height: 0;",
        "  border: 2.5px solid #38bdf8; border-radius: 10px; box-sizing: border-box; opacity: 0;",
        "  transition: left 0.28s cubic-bezier(0.22, 1, 0.36, 1), top 0.28s cubic-bezier(0.22, 1, 0.36, 1), width 0.28s cubic-bezier(0.22, 1, 0.36, 1), height 0.28s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.28s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s cubic-bezier(0.22, 1, 0.36, 1);",
        "}",
        "#pw-stage-highlight-label {",
        "  position: absolute; display: none; padding: 4px 10px; border-radius: 9999px;",
        "  font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;",
        "  font-size: 12px; font-weight: 600; line-height: 1.4; color: #0f172a;",
        "  white-space: nowrap; max-width: 240px; overflow: hidden; text-overflow: ellipsis;",
        "  box-shadow: 0 4px 12px rgba(2, 6, 23, 0.25);",
        "}",
        "#pw-stage-badge {",
        "  position: absolute; display: none; padding: 4px 11px; border-radius: 9999px;",
        "  font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;",
        "  font-size: 12px; font-weight: 700; line-height: 1.4; color: #ffffff;",
        "  white-space: nowrap; max-width: 240px; overflow: hidden; text-overflow: ellipsis;",
        "  box-shadow: 0 4px 14px rgba(2, 6, 23, 0.30);",
        "}",
      ].join("\n")
      ;(document.head ?? root).appendChild(style)
    }

    const stageRoot = document.createElement("div")
    stageRoot.id = "pw-stage-root"
    stageRoot.setAttribute("aria-hidden", "true")
    stageRoot.setAttribute("role", "presentation")
    stageRoot.innerHTML = [
      '<div id="pw-stage-highlight" aria-hidden="true" role="presentation">',
      '  <div id="pw-stage-highlight-label" aria-hidden="true" role="presentation"></div>',
      '  <div id="pw-stage-badge" aria-hidden="true" role="presentation"></div>',
      "</div>",
      '<div id="pw-stage-island" aria-hidden="true" role="presentation">',
      '  <div id="pw-stage-island-main" aria-hidden="true" role="presentation">',
      '    <span id="pw-stage-caption-tag" aria-hidden="true" role="presentation"></span>',
      '    <span id="pw-stage-caption-text" aria-hidden="true" role="presentation"></span>',
      '    <span id="pw-stage-island-ctx" aria-hidden="true" role="presentation">',
      '      <span id="pw-stage-ctx-icon" aria-hidden="true" role="presentation"></span>',
      '      <span id="pw-stage-url-path" aria-hidden="true" role="presentation"></span>',
      '      <span id="pw-stage-reload-pill" aria-hidden="true" role="presentation"></span>',
      "    </span>",
      "  </div>",
      '  <div id="pw-stage-notice-toast" aria-hidden="true" role="presentation"></div>',
      '  <div id="pw-stage-persist-chip" aria-hidden="true" role="presentation"></div>',
      '  <div id="pw-stage-progress-track" aria-hidden="true" role="presentation">',
      '    <div id="pw-stage-progress-fill" aria-hidden="true" role="presentation"></div>',
      "  </div>",
      "</div>",
      '<svg id="pw-stage-drag-svg" aria-hidden="true" role="presentation">',
      '  <line id="pw-stage-drag-line" x1="0" y1="0" x2="0" y2="0" stroke="rgba(2, 132, 199, 0.75)" stroke-width="2" stroke-dasharray="5 5" opacity="0" />',
      '  <circle id="pw-stage-drag-origin" cx="0" cy="0" r="4" fill="#0284c7" opacity="0" />',
      "</svg>",
      '<div id="pw-stage-grab-ring" aria-hidden="true" role="presentation"></div>',
      '<div id="pw-stage-cursor-pill" aria-hidden="true" role="presentation">',
      '  <span id="pw-stage-pill-content" aria-hidden="true" role="presentation"></span>',
      '  <div id="pw-stage-keys" aria-hidden="true" role="presentation"></div>',
      "</div>",
      '<div id="pw-stage-cursor" aria-hidden="true" role="presentation">',
      '  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true" role="presentation" focusable="false">',
      '    <path d="M4 2L20 11.5L12.5 13.5L9.5 21L4 2Z" fill="#0f172a" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round" />',
      "  </svg>",
      "</div>",
    ].join("")
    const NON_CONTAINER_TAGS = new Set([
      "VIDEO",
      "IMG",
      "CANVAS",
      "IFRAME",
      "EMBED",
      "OBJECT",
      "AUDIO",
      "SVG",
      "INPUT",
      "TEXTAREA",
    ])

    const resolveStageHost = (): Element => {
      const fsEl = document.fullscreenElement
      if (fsEl !== null && !NON_CONTAINER_TAGS.has(fsEl.tagName.toUpperCase())) {
        return fsEl
      }
      return root
    }

    const syncStageHost = (): void => {
      const el = document.getElementById("pw-stage-root")
      const host = resolveStageHost()
      if (el !== null && el.parentElement !== host) {
        try {
          host.appendChild(el)
        } catch {
          root.appendChild(el)
        }
        syncTheme()
        w.__pwStagePositionPill?.()
      }
    }

    try {
      resolveStageHost().appendChild(stageRoot)
    } catch {
      root.appendChild(stageRoot)
    }
    syncTheme()

    if (root.dataset.pwStageFullscreen !== "1") {
      root.dataset.pwStageFullscreen = "1"
      document.addEventListener("fullscreenchange", syncStageHost)
      document.addEventListener("webkitfullscreenchange", syncStageHost)
    }

    w.__pwStageSyncIsland = () => {
      syncStageHost()
      syncTheme()
      const island = document.getElementById("pw-stage-island")
      const capText = document.getElementById("pw-stage-caption-text")?.textContent ?? ""
      const ctxVisible =
        document.getElementById("pw-stage-island-ctx")?.classList.contains("visible") ?? false
      const toastVisible =
        document.getElementById("pw-stage-notice-toast")?.classList.contains("visible") ?? false
      const persistVisible =
        document.getElementById("pw-stage-persist-chip")?.classList.contains("visible") ?? false
      const anyVisible = capText.length > 0 || ctxVisible || toastVisible || persistVisible
      if (island !== null) {
        island.style.opacity = anyVisible ? "1" : "0"
      }
    }

    w.__pwStagePositionPill = () => {
      const pill = document.getElementById("pw-stage-cursor-pill")
      const pos = w.__pwStageCursor ?? { x: 640, y: 360 }
      if (pill === null) return
      const vw = window.innerWidth || 1280
      const vh = window.innerHeight || 720
      const safeBottom = (vh >= 700 ? Math.min(vh, 630) : vh) - 44
      const pillW = pill.offsetWidth || 140
      const preferLeft = pos.x + 22 + pillW > vw - 16
      const px = preferLeft ? Math.max(12, pos.x - pillW - 12) : pos.x + 18
      const py = Math.max(76, Math.min(pos.y + 18, safeBottom))
      pill.style.transform = `translate(${px}px, ${py}px)`
    }

    w.__pwStageSpawnHalo = (x: number, y: number, isError: boolean) => {
      const container = document.getElementById("pw-stage-root")
      if (container === null) return
      const halo = document.createElement("div")
      halo.className = isError ? "pw-stage-ripple err" : "pw-stage-ripple"
      halo.setAttribute("aria-hidden", "true")
      halo.setAttribute("role", "presentation")
      halo.style.left = `${x}px`
      halo.style.top = `${y}px`
      container.appendChild(halo)
      window.setTimeout(() => halo.remove(), 460)
    }

    w.__pwStageUpdatePill = (payload: CursorPillPayload) => {
      syncTheme()
      const pill = document.getElementById("pw-stage-cursor-pill")
      const content = document.getElementById("pw-stage-pill-content")
      const keys = document.getElementById("pw-stage-keys")
      if (pill === null || content === null || keys === null) return
      if (w.__pwStagePillTimer !== undefined) {
        clearTimeout(w.__pwStagePillTimer)
        w.__pwStagePillTimer = undefined
      }
      keys.replaceChildren()
      if (payload.mode === "hide") {
        pill.className = ""
        content.replaceChildren()
        return
      }
      const icon =
        payload.mode === "pending" ? SVG_SPINNER : payload.mode === "ok" ? SVG_CHECK : SVG_MOVE
      content.innerHTML = icon
      const labelSpan = document.createElement("span")
      labelSpan.textContent = payload.text
      content.appendChild(labelSpan)
      pill.className = payload.mode === "pending" ? "visible" : `visible ${payload.mode}`
      w.__pwStagePositionPill?.()
      if (payload.holdMs > 0) {
        w.__pwStagePillTimer = window.setTimeout(() => {
          pill.className = ""
          content.replaceChildren()
        }, payload.holdMs)
      }
    }

    w.__pwStageFlashRoute = (isReload: boolean) => {
      const ctx = document.getElementById("pw-stage-island-ctx")
      const iconEl = document.getElementById("pw-stage-ctx-icon")
      const urlPath = document.getElementById("pw-stage-url-path")
      const reloadPill = document.getElementById("pw-stage-reload-pill")
      if (urlPath !== null) {
        urlPath.textContent = window.location.pathname || "/"
      }
      if (w.__pwStageUrlHidden === true || ctx === null || iconEl === null) {
        return
      }
      if (ctx.classList.contains("zoom")) {
        return
      }
      if (w.__pwStageCtxTimer !== undefined) {
        clearTimeout(w.__pwStageCtxTimer)
      }
      if (isReload) {
        iconEl.innerHTML = SVG_RELOAD
        ctx.className = "visible reload"
        if (urlPath !== null) urlPath.style.display = "inline"
        if (reloadPill !== null) {
          reloadPill.textContent = "Reloaded"
          reloadPill.style.display = "inline"
        }
      } else {
        iconEl.innerHTML = SVG_GLOBE
        ctx.className = "visible route"
        if (urlPath !== null) urlPath.style.display = "inline"
        if (reloadPill !== null) {
          reloadPill.textContent = ""
          reloadPill.style.display = "none"
        }
      }
      w.__pwStageSyncIsland?.()
      w.__pwStageCtxTimer = window.setTimeout(() => {
        if (ctx.classList.contains("zoom")) return
        ctx.className = ""
        if (reloadPill !== null) {
          reloadPill.style.display = "none"
          reloadPill.textContent = ""
        }
        w.__pwStageSyncIsland?.()
      }, 1400)
    }

    if (root.dataset.pwStageHistory !== "1") {
      root.dataset.pwStageHistory = "1"
      const origPush = window.history.pushState.bind(window.history)
      const origReplace = window.history.replaceState.bind(window.history)
      window.history.pushState = (
        data: unknown,
        unused: string,
        url?: string | URL | null,
      ): void => {
        origPush(data, unused, url)
        w.__pwStageFlashRoute?.(false)
      }
      window.history.replaceState = (
        data: unknown,
        unused: string,
        url?: string | URL | null,
      ): void => {
        origReplace(data, unused, url)
        w.__pwStageFlashRoute?.(false)
      }
      window.addEventListener("popstate", () => w.__pwStageFlashRoute?.(false))
    }

    const navEntry = performance.getEntriesByType("navigation")[0]
    const isReload = navEntry !== undefined && "type" in navEntry && navEntry.type === "reload"
    if (isReload) {
      w.__pwStageFlashRoute?.(true)
      const toast = document.getElementById("pw-stage-notice-toast")
      const island = document.getElementById("pw-stage-island")
      if (toast !== null && w.__pwStageUrlHidden !== true) {
        const trayText = document.createElement("span")
        trayText.className = "pw-stage-tray-text"
        trayText.setAttribute("aria-hidden", "true")
        trayText.setAttribute("role", "presentation")
        trayText.textContent = "Browser reloaded"
        toast.replaceChildren(trayText)
        toast.className = "visible pw-stage-tray-warning"
        island?.classList.remove("has-alert")
        w.__pwStageSyncIsland?.()
        window.setTimeout(() => {
          if (toast.textContent === "Browser reloaded") {
            toast.className = ""
            toast.replaceChildren()
            w.__pwStageSyncIsland?.()
          }
        }, 1400)
      }
    } else if (w.__pwStageUrlHidden !== true) {
      w.__pwStageFlashRoute?.(false)
    }

    if (root.dataset.pwStageZoomIcon === undefined) {
      root.dataset.pwStageZoomIcon = SVG_ZOOM
    }

    const cursor = document.getElementById("pw-stage-cursor")
    document.addEventListener("mousemove", (event) => {
      w.__pwStageCursor = { x: event.clientX, y: event.clientY }
      if (cursor !== null) {
        cursor.style.left = `${event.clientX}px`
        cursor.style.top = `${event.clientY}px`
      }
      w.__pwStagePositionPill?.()
    })

    document.addEventListener("mousedown", (event) => {
      w.__pwStageCursor = { x: event.clientX, y: event.clientY }
      if (cursor !== null) {
        cursor.style.left = `${event.clientX}px`
        cursor.style.top = `${event.clientY}px`
        cursor.style.transform = "translate(-3px, -2px) scale(0.86)"
      }
      w.__pwStageSpawnHalo?.(event.clientX, event.clientY, false)
    })

    document.addEventListener("mouseup", () => {
      if (cursor !== null) {
        cursor.style.transform = "translate(-3px, -2px) scale(1)"
      }
    })
  }

  if (document.readyState !== "loading" && document.body !== null) {
    install()
  } else {
    window.addEventListener("DOMContentLoaded", install, { once: true })
  }
}

export function setLightThemeInPage(): void {
  const w = window as unknown as StageWindowHooks
  w.__pwStageThemeMode = "light"
  w.__pwStageSyncIsland?.()
}

export function setDarkThemeInPage(): void {
  const w = window as unknown as StageWindowHooks
  w.__pwStageThemeMode = "dark"
  w.__pwStageSyncIsland?.()
}

export function hideUrlBarInPage(): void {
  const w = window as unknown as StageWindowHooks
  w.__pwStageUrlHidden = true
  const ctx = document.getElementById("pw-stage-island-ctx")
  if (ctx !== null && !ctx.classList.contains("zoom")) {
    ctx.className = ""
  }
  w.__pwStageSyncIsland?.()
}
