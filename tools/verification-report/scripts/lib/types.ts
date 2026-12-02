export const LAYERS = ["UI", "API", "DB", "File", "Worker"] as const

export type Layer = (typeof LAYERS)[number]

export type Status = "PASS" | "FAIL" | "BLOCKED" | "NOT RUN"

/** One run of the verification stack. `dir` is `~/.local/state/scgp-apm-e2e/<worktree>/<id>`. */
export interface RunRef {
  id: string
  dir: string
}

/** `ok: null` means the check could not run. */
export interface CheckResult {
  name: string
  ok: boolean | null
  detail?: string | undefined
  /** Accepted answer path, such as `response.body.results[0].status`. */
  path?: string | undefined
}

export interface CaseDef {
  id: string
  layer: Layer
  preconditions: string
  steps: string
  expected: string
  proof: string
  approved: boolean
}

export interface CaseRecord extends CaseDef {
  actual: string
  status: Status
  checks: CheckResult[]
  /** Paths relative to `RunRef.dir`. */
  evidence: string[]
}

export type RiskVerdict = "OK" | "WARN" | "HIGH"

export interface RiskRow {
  system: string
  host: string
  reachable: "yes" | "no" | "n/a"
  handling: "blocked" | "mocked" | "open"
  verdict: RiskVerdict
}
