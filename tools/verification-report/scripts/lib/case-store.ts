import * as fs from "node:fs"
import * as path from "node:path"

import { z } from "zod"

import type { Artifact } from "./artifacts.ts"
import { createArtifactStore } from "./artifacts.ts"
import { listCases } from "./cases.ts"
import type { CheckResult, Layer, RunRef } from "./types.ts"
import { LAYERS } from "./types.ts"

export type CaseDefinition = {
  id: string
  layer: Layer
  preconditions: string
  steps: string
  expected: string
  proof: string
  approved: boolean
}

export type CaseRecord =
  | { state: "not-run"; definition: CaseDefinition }
  | {
      state: "recorded"
      definition: CaseDefinition
      actual: string
      checks: CheckResult[]
      status: "PASS" | "FAIL" | "BLOCKED"
    }

export interface CaseStore {
  add(input: Omit<CaseDefinition, "approved">): void
  approveAll(): void
  list(): CaseRecord[]
  record(caseId: string, input: { actual: string; checks: CheckResult[] }): CaseRecord
  attach(caseId: string, file: string): Artifact
}

const checkResultSchema = z.object({
  name: z.string(),
  ok: z.union([z.boolean(), z.null()]),
  detail: z.string().optional(),
  path: z.string().min(1).optional(),
})

const caseDefinitionSchema = z.object({
  id: z.string(),
  layer: z.enum(LAYERS),
  preconditions: z.string(),
  steps: z.string(),
  expected: z.string(),
  proof: z.string(),
  approved: z.boolean(),
})

const caseRecordSchema = z.discriminatedUnion("state", [
  z.object({
    state: z.literal("not-run"),
    definition: caseDefinitionSchema,
  }),
  z.object({
    state: z.literal("recorded"),
    definition: caseDefinitionSchema,
    actual: z.string(),
    checks: z.array(checkResultSchema),
    status: z.enum(["PASS", "FAIL", "BLOCKED"]),
  }),
])

const casesFileSchema = z.array(caseRecordSchema)

function statusFor(checks: CheckResult[], artifactCount: number): "PASS" | "FAIL" | "BLOCKED" {
  if (checks.some((check) => check.ok === false)) {
    return "FAIL"
  }
  if (checks.some((check) => check.ok === null) || checks.length === 0) {
    return "BLOCKED"
  }
  if (artifactCount === 0) {
    return "BLOCKED"
  }
  return "PASS"
}

function readCases(casesPath: string): CaseRecord[] {
  if (!fs.existsSync(casesPath)) {
    return []
  }
  const raw = fs.readFileSync(casesPath, "utf8")
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error(`Cases file is corrupt: ${casesPath}`)
  }
  const validationResult = casesFileSchema.safeParse(parsed)
  if (!validationResult.success) {
    throw new Error(`Cases file is corrupt: ${casesPath}`)
  }
  const cases: CaseRecord[] = validationResult.data
  return cases
}

function writeCases(casesPath: string, cases: CaseRecord[]): void {
  fs.mkdirSync(path.dirname(casesPath), { recursive: true })
  const serialized = `${JSON.stringify(cases, null, 2)}\n`
  const tempPath = `${casesPath}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tempPath, serialized, { encoding: "utf8", mode: 0o600 })
  fs.renameSync(tempPath, casesPath)
}

function isInsideDir(dir: string, target: string): boolean {
  const relative = path.relative(dir, target)
  const escapes = relative === ".." || relative.startsWith(`..${path.sep}`)
  return relative !== "" && !escapes && !path.isAbsolute(relative)
}

function legacyFileArtifacts(run: RunRef, caseId: string, evidence: string[]): Artifact[] {
  const caseDir = path.join(run.dir, "cases", caseId)
  const artifacts: Artifact[] = []
  for (const evidencePath of evidence) {
    const source = path.resolve(run.dir, evidencePath)
    if (isInsideDir(caseDir, source)) {
      artifacts.push({
        id: `legacy-${artifacts.length + 1}`,
        kind: "file",
        file: path.relative(caseDir, source).split(path.sep).join("/"),
        label: path.basename(source),
      })
      continue
    }
    if (!fs.existsSync(source) || !fs.statSync(source).isFile()) {
      continue
    }
    const number = artifacts.length + 1
    const fileName = `legacy-${number}-${path.basename(source)}`
    fs.mkdirSync(caseDir, { recursive: true })
    fs.copyFileSync(source, path.join(caseDir, fileName))
    artifacts.push({
      id: `legacy-${number}`,
      kind: "file",
      file: fileName,
      label: path.basename(source),
    })
  }
  return artifacts
}

/** Migrates `cases.json` into `case-store.json` plus per-case manifests. */
function migrateLegacyCases(run: RunRef, casesPath: string): CaseRecord[] {
  const legacyPath = path.join(run.dir, "cases.json")
  if (!fs.existsSync(legacyPath)) {
    return []
  }
  const artifacts = createArtifactStore(run)
  const records: CaseRecord[] = listCases(run).map((legacy) => {
    const definition: CaseDefinition = {
      id: legacy.id,
      layer: legacy.layer,
      preconditions: legacy.preconditions,
      steps: legacy.steps,
      expected: legacy.expected,
      proof: legacy.proof,
      approved: legacy.approved,
    }
    artifacts.append(legacy.id, legacyFileArtifacts(run, legacy.id, legacy.evidence), [])
    if (legacy.status === "NOT RUN") {
      return { state: "not-run", definition }
    }
    return {
      state: "recorded",
      definition,
      actual: legacy.actual,
      checks: legacy.checks,
      status: legacy.status,
    }
  })
  writeCases(casesPath, records)
  return records
}

function loadCases(run: RunRef, casesPath: string): CaseRecord[] {
  if (!fs.existsSync(casesPath)) {
    return migrateLegacyCases(run, casesPath)
  }
  return readCases(casesPath)
}

export function createCaseStore(run: RunRef): CaseStore {
  const casesPath = path.join(run.dir, "case-store.json")
  const artifacts = createArtifactStore(run)

  return {
    add(input: Omit<CaseDefinition, "approved">): void {
      const cases = loadCases(run, casesPath)
      const duplicate = cases.some((c) => c.definition.id === input.id)
      if (duplicate) {
        throw new Error(`Duplicate case id: ${input.id}`)
      }
      const definition: CaseDefinition = { ...input, approved: false }
      writeCases(casesPath, [...cases, { state: "not-run", definition }])
    },

    list(): CaseRecord[] {
      return loadCases(run, casesPath)
    },

    approveAll(): void {
      const cases = loadCases(run, casesPath)
      const approved = cases.map((record) => ({
        ...record,
        definition: { ...record.definition, approved: true },
      }))
      writeCases(casesPath, approved)
    },

    record(caseId: string, input: { actual: string; checks: CheckResult[] }): CaseRecord {
      const cases = loadCases(run, casesPath)
      const existing = cases.find((record) => record.definition.id === caseId)
      if (existing === undefined) {
        throw new Error(`Unknown case id: ${caseId}`)
      }
      if (!existing.definition.approved) {
        throw new Error(`Case is not approved: ${caseId}`)
      }
      const artifactCount = artifacts.read(caseId).artifacts.length
      const recorded: CaseRecord = {
        state: "recorded",
        definition: existing.definition,
        actual: input.actual,
        checks: input.checks,
        status: statusFor(input.checks, artifactCount),
      }
      const nextCases = cases.map((record) => (record.definition.id === caseId ? recorded : record))
      writeCases(casesPath, nextCases)
      return recorded
    },

    attach(caseId: string, file: string): Artifact {
      const cases = loadCases(run, casesPath)
      if (!cases.some((record) => record.definition.id === caseId)) {
        throw new Error(`Unknown case id: ${caseId}`)
      }
      const caseDir = path.join(run.dir, "cases", caseId)
      const outsideError = new Error(`Attachment path is outside cases/${caseId}/: ${file}`)
      let caseDirReal: string
      let targetReal: string
      let targetStat: fs.Stats
      try {
        caseDirReal = fs.realpathSync(caseDir)
        targetReal = fs.realpathSync(path.resolve(caseDir, file))
        targetStat = fs.statSync(targetReal)
      } catch {
        throw outsideError
      }
      if (!isInsideDir(caseDirReal, targetReal) || !targetStat.isFile()) {
        throw outsideError
      }
      const normalized = path.relative(caseDirReal, targetReal).split(path.sep).join("/")
      const manifest = artifacts.read(caseId)
      const artifact: Artifact = {
        id: `file-${manifest.artifacts.length + 1}`,
        kind: "file",
        file: normalized,
        label: path.basename(normalized),
      }
      artifacts.append(caseId, [artifact], [])
      return artifact
    },
  }
}
