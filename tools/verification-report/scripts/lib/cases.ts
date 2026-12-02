import * as fs from "node:fs"
import * as path from "node:path"

import { z } from "zod"

import type { CaseDef, CaseRecord, CheckResult, RunRef, Status } from "./types.ts"
import { LAYERS } from "./types.ts"

const checkResultSchema = z.object({
  name: z.string(),
  ok: z.union([z.boolean(), z.null()]),
  detail: z.string().optional(),
  path: z.string().min(1).optional(),
})

const caseRecordSchema = z.object({
  id: z.string(),
  layer: z.enum(LAYERS),
  preconditions: z.string(),
  steps: z.string(),
  expected: z.string(),
  proof: z.string(),
  approved: z.boolean(),
  actual: z.string(),
  status: z.enum(["PASS", "FAIL", "BLOCKED", "NOT RUN"]),
  checks: z.array(checkResultSchema),
  evidence: z.array(z.string()),
})

const casesFileSchema = z.array(caseRecordSchema)

function readCasesFile(casesPath: string): CaseRecord[] {
  const exists = fs.existsSync(casesPath)
  if (!exists) {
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
  return validationResult.data
}

function writeCasesFile(casesPath: string, cases: CaseRecord[]): void {
  const dirPath = path.dirname(casesPath)
  fs.mkdirSync(dirPath, { recursive: true })
  const jsonText = JSON.stringify(cases, null, 2)
  const fileContent = `${jsonText}\n`
  fs.writeFileSync(casesPath, fileContent, "utf8")
}

function validateEvidencePath(evidencePath: string): void {
  if (evidencePath.length === 0) {
    throw new Error("Evidence path must not be empty")
  }
  const isAbs = path.isAbsolute(evidencePath)
  if (isAbs) {
    throw new Error(`Evidence path must be relative: ${evidencePath}`)
  }
  const segments = evidencePath.split(/[/\\]/)
  for (const seg of segments) {
    if (seg === "..") {
      throw new Error(`Evidence path must not contain '..': ${evidencePath}`)
    }
  }
}

function isEvidenceRegularFile(runDir: string, relativePath: string): boolean {
  try {
    const candidatePath = path.resolve(runDir, relativePath)
    const exists = fs.existsSync(candidatePath)
    if (!exists) {
      return false
    }
    const realRunDir = fs.realpathSync(runDir)
    const realFilePath = fs.realpathSync(candidatePath)
    const prefix = `${realRunDir}${path.sep}`
    const isInsideRunDir = realFilePath.startsWith(prefix)
    if (!isInsideRunDir) {
      return false
    }
    const stat = fs.statSync(realFilePath)
    const isFile = stat.isFile()
    return isFile
  } catch {
    return false
  }
}

function computeStatus(runDir: string, checks: CheckResult[], evidence: string[]): Status {
  for (const check of checks) {
    if (check.ok === false) {
      return "FAIL"
    }
  }

  for (const check of checks) {
    if (check.ok === null) {
      return "BLOCKED"
    }
  }

  if (checks.length === 0) {
    return "BLOCKED"
  }

  if (evidence.length === 0) {
    return "BLOCKED"
  }

  for (const ev of evidence) {
    const isFile = isEvidenceRegularFile(runDir, ev)
    if (!isFile) {
      return "BLOCKED"
    }
  }
  return "PASS"
}

export function addCase(run: RunRef, c: Omit<CaseDef, "approved">): void {
  const casesPath = path.join(run.dir, "cases.json")
  const existingCases = readCasesFile(casesPath)

  for (const existing of existingCases) {
    if (existing.id === c.id) {
      throw new Error(`Case with id already exists: ${c.id}`)
    }
  }

  const newRecord: CaseRecord = {
    id: c.id,
    layer: c.layer,
    preconditions: c.preconditions,
    steps: c.steps,
    expected: c.expected,
    proof: c.proof,
    approved: false,
    actual: "",
    status: "NOT RUN",
    checks: [],
    evidence: [],
  }

  const updatedCases = [...existingCases, newRecord]
  writeCasesFile(casesPath, updatedCases)
}

export function approveAll(run: RunRef): void {
  const casesPath = path.join(run.dir, "cases.json")
  const existingCases = readCasesFile(casesPath)

  const updatedCases: CaseRecord[] = []
  for (const item of existingCases) {
    const updated: CaseRecord = {
      ...item,
      approved: true,
    }
    updatedCases.push(updated)
  }

  writeCasesFile(casesPath, updatedCases)
}

export function recordResult(
  run: RunRef,
  id: string,
  r: { actual: string; checks: CheckResult[]; evidence: string[] },
): Status {
  const casesPath = path.join(run.dir, "cases.json")
  const existingCases = readCasesFile(casesPath)

  let foundIndex = -1
  const len = existingCases.length
  for (let i = 0; i < len; i += 1) {
    const item = existingCases[i]
    if (item && item.id === id) {
      foundIndex = i
      break
    }
  }

  if (foundIndex === -1) {
    throw new Error(`Case not found: ${id}`)
  }

  const targetCase = existingCases[foundIndex]
  if (!targetCase?.approved) {
    throw new Error(`Case is not approved: ${id}`)
  }

  for (const ev of r.evidence) {
    validateEvidencePath(ev)
  }

  const status = computeStatus(run.dir, r.checks, r.evidence)

  const updatedCases: CaseRecord[] = []
  for (let i = 0; i < len; i += 1) {
    const item = existingCases[i]
    if (!item) {
      continue
    }
    if (i === foundIndex) {
      const updated: CaseRecord = {
        ...item,
        actual: r.actual,
        status,
        checks: r.checks,
        evidence: r.evidence,
      }
      updatedCases.push(updated)
    } else {
      updatedCases.push(item)
    }
  }

  writeCasesFile(casesPath, updatedCases)
  return status
}

export function listCases(run: RunRef): CaseRecord[] {
  const casesPath = path.join(run.dir, "cases.json")
  const existingCases = readCasesFile(casesPath)
  return existingCases
}
