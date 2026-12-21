import { formatShortEndpoint, sanitizeErrorMessage } from "./geometry.ts"
import { showCursorPillInPage, showErrorAlertInPage } from "./overlay-actions.ts"

export interface StageNetworkRequest {
  url: () => string
  method: () => string
  resourceType: () => string
}

export interface StageNetworkResponse {
  status: () => number
  request: () => StageNetworkRequest
}

export interface StageTelemetryPage {
  evaluate: <Arg>(pageFunction: (arg: Arg) => void | Promise<void>, arg: Arg) => Promise<void>
  on?(event: "request", listener: (request: StageNetworkRequest) => void): unknown
  on?(event: "response", listener: (response: StageNetworkResponse) => void): unknown
  on?(event: "requestfailed", listener: (request: StageNetworkRequest) => void): unknown
  on?(event: "pageerror", listener: (error: Error) => void): unknown
}

function safePathname(rawUrl: string): string {
  try {
    return new URL(rawUrl).pathname || "/"
  } catch {
    return (rawUrl.split("?")[0] ?? rawUrl).split("#")[0] || "/"
  }
}

export function attachTelemetry(
  page: StageTelemetryPage,
  options: {
    networkHud: boolean
    errorHud: boolean
    onActivity?: ((holdMs: number) => void) | undefined
  },
): void {
  if (typeof page.on !== "function") {
    return
  }

  if (options.networkHud) {
    const pendingRequests = new WeakMap<
      StageNetworkRequest,
      { method: string; pathname: string; startedAt: number }
    >()

    page.on("request", (request) => {
      const type = request.resourceType()
      if (type !== "fetch" && type !== "xhr") {
        return
      }
      const pathname = safePathname(request.url())
      const method = request.method()
      pendingRequests.set(request, { method, pathname, startedAt: performance.now() })
      void page
        .evaluate(showCursorPillInPage, {
          mode: "pending",
          text: `${method} ${formatShortEndpoint(pathname)}`,
          holdMs: 0,
        })
        .catch(() => {})
    })

    page.on("response", (response) => {
      const entry = pendingRequests.get(response.request())
      if (entry === undefined) {
        return
      }
      const elapsedMs = Math.round(performance.now() - entry.startedAt)
      const status = response.status()
      if (status < 400) {
        options.onActivity?.(850)
        void page
          .evaluate(showCursorPillInPage, {
            mode: "ok",
            text: `${status} · ${elapsedMs}ms`,
            holdMs: 850,
          })
          .catch(() => {})
        return
      }
      options.onActivity?.(1900)
      void page
        .evaluate(showErrorAlertInPage, {
          code: `HTTP ${status}`,
          message: `${entry.method} ${entry.pathname}`,
          meta: `${elapsedMs}ms`,
          holdMs: 1900,
        })
        .catch(() => {})
    })

    page.on("requestfailed", (request) => {
      const entry = pendingRequests.get(request)
      if (entry === undefined) {
        return
      }
      const elapsedMs = Math.round(performance.now() - entry.startedAt)
      options.onActivity?.(1900)
      void page
        .evaluate(showErrorAlertInPage, {
          code: "FAILED",
          message: `${entry.method} ${entry.pathname}`,
          meta: `${elapsedMs}ms`,
          holdMs: 1900,
        })
        .catch(() => {})
    })
  }

  if (options.errorHud) {
    page.on("pageerror", (error) => {
      const code = error.name.trim().length > 0 ? error.name : "Error"
      options.onActivity?.(2100)
      void page
        .evaluate(showErrorAlertInPage, {
          code,
          message: sanitizeErrorMessage(error.message),
          meta: "uncaught",
          holdMs: 2100,
        })
        .catch(() => {})
    })
  }
}
