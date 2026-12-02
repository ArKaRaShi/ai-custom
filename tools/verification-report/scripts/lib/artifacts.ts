import * as fs from "node:fs"
import * as path from "node:path"

import { z } from "zod"

import type { RunRef } from "./types.ts"

export interface TraceArtifact {
  id: string
  kind: "trace"
  file: string
  label: string
  viewer: "playwright"
}

export interface ScreenshotArtifact {
  id: string
  kind: "screenshot"
  file: string
  label: string
  mime: string
}

export interface VideoReview {
  status: "reviewed" | "inconclusive" | "not-reviewed"
  notes: string
}

export interface VideoArtifact {
  id: string
  kind: "video"
  file: string
  label: string
  review?: VideoReview | undefined
}

export interface FileArtifact {
  id: string
  kind: "file"
  file: string
  label: string
}

export interface ApiExchangeArtifact {
  id: string
  kind: "api-exchange"
  file: string
  label: string
}

export interface DbRowsArtifact {
  id: string
  kind: "db-rows"
  file: string
  label: string
}

export interface DiagnosticsArtifact {
  id: string
  kind: "diagnostics"
  file: string
  label: string
}

export interface A11yArtifact {
  id: string
  kind: "a11y"
  file: string
  label: string
  tool: "axe"
}

export interface ContractArtifact {
  id: string
  kind: "contract"
  file: string
  label: string
  schema: string
}

export interface AriaArtifact {
  id: string
  kind: "aria"
  file: string
  label: string
}

export interface TextArtifact {
  id: string
  kind: "text"
  file: string
  label: string
}

export type Artifact =
  | TraceArtifact
  | ScreenshotArtifact
  | VideoArtifact
  | FileArtifact
  | ApiExchangeArtifact
  | DbRowsArtifact
  | DiagnosticsArtifact
  | A11yArtifact
  | ContractArtifact
  | AriaArtifact
  | TextArtifact

export type A11yImpact = "minor" | "moderate" | "serious" | "critical"

export interface ConsoleObservation {
  kind: "console"
  severity: "error" | "warning"
  message: string
  artifactId?: string | undefined
}

export interface PageErrorObservation {
  kind: "pageerror"
  severity: "error"
  message: string
  artifactId?: string | undefined
}

export interface RequestFailedObservation {
  kind: "requestfailed"
  severity: "error"
  message: string
  artifactId?: string | undefined
}

export interface HttpObservation {
  kind: "http"
  severity: "error" | "warning"
  status: number
  url: string
}

export interface A11yObservation {
  kind: "a11y"
  ruleId: string
  impact: A11yImpact | null
  target: string[]
  helpUrl: string
}

export interface ContractObservation {
  kind: "contract"
  path: string
  message: string
}

export interface BrowserStepObservation {
  kind: "browser-step"
  batchId: string
  index: number
  action: string
  ok: boolean
  detail: string
  target?: string | undefined
}

export interface BrowserFaultObservation {
  kind: "browser-fault"
  batchId: string
  severity: "error" | "warning"
  message: string
  method?: string | undefined
  url?: string | undefined
  mode?: string | undefined
  status?: number | undefined
}

export type Observation =
  | ConsoleObservation
  | PageErrorObservation
  | RequestFailedObservation
  | HttpObservation
  | A11yObservation
  | ContractObservation
  | BrowserStepObservation
  | BrowserFaultObservation

export interface CaseManifest {
  version: 2
  caseId: string
  artifacts: Artifact[]
  observations: Observation[]
}

export interface ArtifactStore {
  append(caseId: string, artifacts: Artifact[], observations: Observation[]): void
  setVideoReview(caseId: string, artifactId: string, review: VideoReview): void
  read(caseId: string): CaseManifest
  resolveFile(caseId: string, file: string): string
}

const MANIFEST_FILE = "case.json"
const MANIFEST_MODE = 0o600
const CASE_ID_PATTERN = /^[A-Za-z0-9_-]{1,40}$/

const traceArtifactSchema = z.object({
  id: z.string(),
  kind: z.literal("trace"),
  file: z.string(),
  label: z.string(),
  viewer: z.literal("playwright"),
})

const screenshotArtifactSchema = z.object({
  id: z.string(),
  kind: z.literal("screenshot"),
  file: z.string(),
  label: z.string(),
  mime: z.string(),
})

const videoReviewSchema = z
  .object({
    status: z.enum(["reviewed", "inconclusive", "not-reviewed"]),
    notes: z.string(),
  })
  .refine((review) => review.status === "not-reviewed" || review.notes.trim().length > 0, {
    message: "Reviewed and inconclusive videos require review notes",
  })

const videoArtifactSchema = z.object({
  id: z.string(),
  kind: z.literal("video"),
  file: z.string(),
  label: z.string(),
  review: videoReviewSchema.optional(),
})

const fileArtifactSchema = z.object({
  id: z.string(),
  kind: z.literal("file"),
  file: z.string(),
  label: z.string(),
})

const apiExchangeArtifactSchema = z.object({
  id: z.string(),
  kind: z.literal("api-exchange"),
  file: z.string(),
  label: z.string(),
})

const dbRowsArtifactSchema = z.object({
  id: z.string(),
  kind: z.literal("db-rows"),
  file: z.string(),
  label: z.string(),
})

const diagnosticsArtifactSchema = z.object({
  id: z.string(),
  kind: z.literal("diagnostics"),
  file: z.string(),
  label: z.string(),
})

const a11yArtifactSchema = z.object({
  id: z.string(),
  kind: z.literal("a11y"),
  file: z.string(),
  label: z.string(),
  tool: z.literal("axe"),
})

const contractArtifactSchema = z.object({
  id: z.string(),
  kind: z.literal("contract"),
  file: z.string(),
  label: z.string(),
  schema: z.string(),
})

const ariaArtifactSchema = z.object({
  id: z.string(),
  kind: z.literal("aria"),
  file: z.string(),
  label: z.string(),
})

const textArtifactSchema = z.object({
  id: z.string(),
  kind: z.literal("text"),
  file: z.string(),
  label: z.string(),
})

const artifactSchema = z.discriminatedUnion("kind", [
  traceArtifactSchema,
  screenshotArtifactSchema,
  videoArtifactSchema,
  fileArtifactSchema,
  apiExchangeArtifactSchema,
  dbRowsArtifactSchema,
  diagnosticsArtifactSchema,
  a11yArtifactSchema,
  contractArtifactSchema,
  ariaArtifactSchema,
  textArtifactSchema,
])

const consoleObservationSchema = z.object({
  kind: z.literal("console"),
  severity: z.enum(["error", "warning"]),
  message: z.string(),
  artifactId: z.string().optional(),
})

const pageErrorObservationSchema = z.object({
  kind: z.literal("pageerror"),
  severity: z.literal("error"),
  message: z.string(),
  artifactId: z.string().optional(),
})

const requestFailedObservationSchema = z.object({
  kind: z.literal("requestfailed"),
  severity: z.literal("error"),
  message: z.string(),
  artifactId: z.string().optional(),
})

const httpObservationSchema = z.object({
  kind: z.literal("http"),
  severity: z.enum(["error", "warning"]),
  status: z.number(),
  url: z.string(),
})

const a11yObservationSchema = z.object({
  kind: z.literal("a11y"),
  ruleId: z.string(),
  impact: z.enum(["minor", "moderate", "serious", "critical"]).nullable(),
  target: z.array(z.string()),
  helpUrl: z.string(),
})

const contractObservationSchema = z.object({
  kind: z.literal("contract"),
  path: z.string(),
  message: z.string(),
})

const browserStepObservationSchema = z.object({
  kind: z.literal("browser-step"),
  batchId: z.string().min(1),
  index: z.number().int().nonnegative(),
  action: z.string(),
  ok: z.boolean(),
  detail: z.string(),
  target: z.string().optional(),
})

const browserFaultObservationSchema = z.object({
  kind: z.literal("browser-fault"),
  batchId: z.string().min(1),
  severity: z.enum(["error", "warning"]),
  message: z.string(),
  method: z.string().optional(),
  url: z.string().optional(),
  mode: z.string().optional(),
  status: z.number().int().optional(),
})

const observationSchema = z.discriminatedUnion("kind", [
  consoleObservationSchema,
  pageErrorObservationSchema,
  requestFailedObservationSchema,
  httpObservationSchema,
  a11yObservationSchema,
  contractObservationSchema,
  browserStepObservationSchema,
  browserFaultObservationSchema,
])

const caseManifestSchema = z.object({
  version: z.literal(2),
  caseId: z.string(),
  artifacts: z.array(artifactSchema),
  observations: z.array(observationSchema),
})

export function assertCaseId(caseId: string): void {
  if (!CASE_ID_PATTERN.test(caseId)) {
    throw new Error(`Invalid case id: ${caseId}`)
  }
}

function caseFilePath(run: RunRef, caseId: string): string {
  assertCaseId(caseId)
  return path.join(run.dir, "cases", caseId, MANIFEST_FILE)
}

function parseCaseManifest(raw: string, filePath: string, caseId: string): CaseManifest {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error(`Case manifest is corrupt: ${filePath}`)
  }
  const result = caseManifestSchema.safeParse(parsed)
  if (!result.success || result.data.caseId !== caseId) {
    throw new Error(`Case manifest is corrupt: ${filePath}`)
  }
  return result.data
}

function readExistingManifest(filePath: string, caseId: string): CaseManifest | null {
  if (!fs.existsSync(filePath)) {
    return null
  }
  const raw = fs.readFileSync(filePath, "utf8")
  return parseCaseManifest(raw, filePath, caseId)
}

function writeManifestAtomically(filePath: string, manifest: CaseManifest): void {
  const fileContent = `${JSON.stringify(manifest, null, 2)}\n`
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tempPath, fileContent, {
    encoding: "utf8",
    mode: MANIFEST_MODE,
  })
  fs.renameSync(tempPath, filePath)
}

function validateArtifactFilePath(file: string): void {
  if (file.length === 0 || path.isAbsolute(file)) {
    throw new Error(`Invalid artifact file path: ${file}`)
  }
  const segments = file.split(/[\\/]/)
  if (segments.some((segment) => segment === "" || segment === "..")) {
    throw new Error(`Invalid artifact file path: ${file}`)
  }
}

function isMissingFileError(error: unknown): error is NodeJS.ErrnoException {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT"
}

function resolveCaseFile(run: RunRef, caseId: string, file: string): string {
  assertCaseId(caseId)
  validateArtifactFilePath(file)
  const caseDir = path.join(run.dir, "cases", caseId)
  const candidatePath = path.join(caseDir, file)
  let realFilePath: string
  let realCaseDir: string
  try {
    realFilePath = fs.realpathSync(candidatePath)
    realCaseDir = fs.realpathSync(caseDir)
  } catch (error) {
    if (isMissingFileError(error)) {
      throw new Error(`Artifact file not found: ${candidatePath}`, { cause: error })
    }
    throw error
  }
  const relative = path.relative(realCaseDir, realFilePath)
  if (
    relative === "" ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new Error(`Artifact file resolves outside the case directory: ${file}`)
  }
  if (!fs.statSync(realFilePath).isFile()) {
    throw new Error(`Artifact path is not a regular file: ${file}`)
  }
  return realFilePath
}

export function createArtifactStore(run: RunRef): ArtifactStore {
  return {
    append(caseId: string, artifacts: Artifact[], observations: Observation[]): void {
      const filePath = caseFilePath(run, caseId)
      fs.mkdirSync(path.dirname(filePath), { recursive: true })
      const existing = readExistingManifest(filePath, caseId)
      writeManifestAtomically(filePath, {
        version: 2,
        caseId,
        artifacts: [...(existing?.artifacts ?? []), ...artifacts],
        observations: [...(existing?.observations ?? []), ...observations],
      })
    },

    setVideoReview(caseId: string, artifactId: string, review: VideoReview): void {
      const parsed = videoReviewSchema.parse(review)
      const filePath = caseFilePath(run, caseId)
      const manifest = readExistingManifest(filePath, caseId)
      const matches = manifest?.artifacts.filter((artifact) => artifact.id === artifactId)
      const video = matches?.[0]
      if (!manifest || !matches || matches.length !== 1 || !video || video.kind !== "video") {
        throw new Error(`Expected one video artifact with id: ${artifactId}`)
      }
      video.review = parsed
      writeManifestAtomically(filePath, manifest)
    },

    read(caseId: string): CaseManifest {
      const filePath = caseFilePath(run, caseId)
      const existing = readExistingManifest(filePath, caseId)
      if (existing === null) {
        return { version: 2, caseId, artifacts: [], observations: [] }
      }
      return existing
    },

    resolveFile(caseId: string, file: string): string {
      return resolveCaseFile(run, caseId, file)
    },
  }
}
