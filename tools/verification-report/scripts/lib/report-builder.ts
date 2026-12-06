import * as fs from "node:fs"
import * as path from "node:path"

import * as fflate from "fflate"
import { z } from "zod"

import type { ApiExchangeArtifact, Artifact, ArtifactStore, Observation } from "./artifacts.ts"
import type { CaseRecord } from "./case-store.ts"
import type { CheckResult, RiskRow, RunRef } from "./types.ts"

export interface ReportMeta {
  commit: string
  timestamp: string
  beWorktree: string
  sandbox: string
}

export interface ReportInput {
  run: RunRef
  cases: CaseRecord[]
  risk: RiskRow[]
  meta: ReportMeta
}

export interface ReportFiles {
  html: string
  zip: string
}

export interface ReportBuilder {
  build(input: ReportInput): Promise<ReportFiles>
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function renderMeta(meta: ReportMeta): string {
  const rows: [string, string][] = [
    ["commit", meta.commit],
    ["เวลา", meta.timestamp],
    ["worktree", meta.beWorktree],
    ["sandbox", meta.sandbox],
  ]
  return `<dl class="run-meta">${rows
    .map(
      ([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`,
    )
    .join("")}</dl>`
}

function statusOf(c: CaseRecord): string {
  return c.state === "recorded" ? c.status : "NOT RUN"
}

function statusClass(status: string): string {
  return status.toLowerCase().replace(/\s+/g, "-")
}

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    PASS: "ผ่าน",
    FAIL: "ไม่ผ่าน",
    BLOCKED: "ติดปัญหา",
    "NOT RUN": "ยังไม่ได้ทดสอบ",
    INCOMPLETE: "ยังไม่ครบ",
    pass: "ผ่าน",
    fail: "ไม่ผ่าน",
    unknown: "ไม่ทราบ",
  }
  return labels[status] ?? status
}

function countStatuses(cases: CaseRecord[]): Record<string, number> {
  const counts: Record<string, number> = { PASS: 0, FAIL: 0, BLOCKED: 0, "NOT RUN": 0 }
  for (const c of cases) {
    const status = statusOf(c)
    counts[status] = (counts[status] ?? 0) + 1
  }
  return counts
}

function overallStatus(counts: Record<string, number>): string {
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0)
  if (total === 0) {
    return "INCOMPLETE"
  }
  if ((counts.FAIL ?? 0) > 0) {
    return "FAIL"
  }
  if ((counts.BLOCKED ?? 0) > 0) {
    return "BLOCKED"
  }
  if ((counts["NOT RUN"] ?? 0) > 0) {
    return "INCOMPLETE"
  }
  return "PASS"
}

function overallReason(counts: Record<string, number>, total: number): string {
  if (total === 0) {
    return "ยังไม่มีกรณีทดสอบที่บันทึกไว้"
  }
  for (const status of ["FAIL", "BLOCKED", "NOT RUN"]) {
    const count = counts[status] ?? 0
    if (count > 0) {
      return `${statusLabel(status)} ${count} กรณี`
    }
  }
  return "ผ่านทุกกรณีทดสอบ"
}

function renderDistribution(counts: Record<string, number>): string {
  const rows: [string, string, string][] = [
    ["pass", "ผ่าน", "PASS"],
    ["fail", "ไม่ผ่าน", "FAIL"],
    ["blocked", "ติดปัญหา", "BLOCKED"],
    ["open", "ยังไม่ได้ทดสอบ", "NOT RUN"],
  ]
  const total = rows.reduce((sum, [, , key]) => sum + (counts[key] ?? 0), 0)
  const segments = rows
    .filter(([, , key]) => (counts[key] ?? 0) > 0)
    .map(([tone, , key]) => {
      const width = total === 0 ? 0 : ((counts[key] ?? 0) / total) * 100
      return `<span class="${tone}" style="width:${width.toFixed(2)}%"></span>`
    })
    .join("")
  const legend = rows
    .map(
      ([tone, label, key]) => `<li><span class="${tone}"></span>${label} ${counts[key] ?? 0}</li>`,
    )
    .join("")
  return `<div class="distribution"><div class="dist-head"><span>สรุปสถานะ</span><span>${total} กรณี</span></div><div class="bar">${segments}</div><ul class="legend">${legend}</ul></div>`
}

function fileMime(file: string): string {
  switch (path.extname(file).toLowerCase()) {
    case ".png":
      return "image/png"
    case ".jpg":
    case ".jpeg":
      return "image/jpeg"
    case ".webm":
      return "video/webm"
    case ".mp4":
      return "video/mp4"
    case ".zip":
      return "application/zip"
    case ".json":
      return "application/json"
    case ".html":
      return "text/html"
    default:
      return "text/plain"
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return null
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function textOf(value: unknown): string | null {
  return typeof value === "string" ? value : null
}

function readArtifact(caseId: string, artifact: Artifact, artifacts: ArtifactStore): Buffer | null {
  try {
    return fs.readFileSync(artifacts.resolveFile(caseId, artifact.file))
  } catch {
    return null
  }
}

function readArtifactText(
  caseId: string,
  artifact: Artifact,
  artifacts: ArtifactStore,
): string | null {
  try {
    return fs.readFileSync(artifacts.resolveFile(caseId, artifact.file), "utf8")
  } catch {
    return null
  }
}

function artifactFailure(label: string, message: string): string {
  return `<section class="artifact"><h4>${escapeHtml(label)}</h4><p class="artifact-error">${escapeHtml(message)}</p></section>`
}

function renderDownload(label: string, file: string, bytes: Buffer, mime: string): string {
  return `<a class="download" download="${escapeHtml(file)}" href="data:${escapeHtml(mime)};base64,${bytes.toString("base64")}">ดาวน์โหลด ${escapeHtml(label)} (${formatBytes(bytes.length)})</a>`
}

function renderJsonArtifact(
  caseId: string,
  artifact: Artifact,
  artifacts: ArtifactStore,
  note?: string,
): string {
  const raw = readArtifactText(caseId, artifact, artifacts)
  if (raw === null) {
    return artifactFailure(artifact.label, "ไม่สามารถอ่านหลักฐานได้")
  }
  let body = raw
  try {
    body = JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    body = raw
  }
  const noteHtml = note === undefined ? "" : `<p class="artifact-note">${escapeHtml(note)}</p>`
  return `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">${escapeHtml(artifact.kind)}</span></h4>${noteHtml}<pre class="json">${escapeHtml(body)}</pre></section>`
}

const apiExchangeSchema = z.object({
  request: z.object({
    method: z.string(),
    path: z.string(),
    body: z.unknown().optional(),
  }),
  response: z.object({
    status: z.number(),
    headers: z.record(z.string(), z.string()).optional(),
    body: z.unknown().optional(),
  }),
})

function contentTypeOf(headers: Record<string, string> | undefined): string | null {
  if (headers === undefined) {
    return null
  }
  for (const [name, value] of Object.entries(headers)) {
    if (name.toLowerCase() === "content-type") {
      return value
    }
  }
  return null
}

function renderApiExchange(
  caseId: string,
  artifact: ApiExchangeArtifact,
  artifacts: ArtifactStore,
): string {
  const heading = `<h4>${escapeHtml(artifact.label)}<span class="artifact-kind">API</span></h4>`
  const failure = (message: string): string =>
    `<section class="artifact">${heading}<p class="artifact-error">${escapeHtml(message)}</p></section>`

  const raw = readArtifactText(caseId, artifact, artifacts)
  if (raw === null) {
    return failure("ไม่สามารถอ่านข้อมูลคำขอและคำตอบได้")
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    return failure(`รูปแบบ JSON ของคำขอและคำตอบไม่ถูกต้อง: ${reason}`)
  }

  const result = apiExchangeSchema.safeParse(parsed)
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => {
        const location = issue.path.length === 0 ? "(root)" : issue.path.map(String).join(".")
        return `${location}: ${issue.message}`
      })
      .join("; ")
    return failure(`โครงสร้างข้อมูลคำขอและคำตอบไม่ถูกต้อง: ${issues}`)
  }

  const exchange = result.data
  const status = exchange.response.status
  const statusBand = `http-${Math.trunc(status / 100)}`
  const contentType = contentTypeOf(exchange.response.headers)
  const contentTypeHtml =
    contentType === null ? "" : `<span class="artifact-note">${escapeHtml(contentType)}</span>`
  const pretty = JSON.stringify(exchange, null, 2)
  return `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">API</span></h4><div class="exchange-head"><span class="http-status ${statusBand}">${escapeHtml(String(status))}</span><span class="exchange-title">${escapeHtml(exchange.request.method)} ${escapeHtml(exchange.request.path)}</span>${contentTypeHtml}</div><details open><summary>คำขอและคำตอบทั้งหมด</summary><pre class="json">${escapeHtml(pretty)}</pre></details></section>`
}

function renderA11yNode(node: unknown): string {
  const record = asRecord(node)
  if (record === null) {
    return ""
  }
  const targets = asArray(record.target)
    .map((target) => textOf(target))
    .filter((target): target is string => target !== null)
  const html = textOf(record.html)
  const failure = textOf(record.failureSummary)
  return `<div class="node">${targets.length > 0 ? `<code>${targets.map(escapeHtml).join(", ")}</code>` : ""}${html === null ? "" : `<pre>${escapeHtml(html)}</pre>`}${failure === null ? "" : `<pre>${escapeHtml(failure)}</pre>`}</div>`
}

function renderA11yViolation(violation: unknown): string {
  const record = asRecord(violation)
  if (record === null) {
    return ""
  }
  const id = textOf(record.id) ?? "unknown"
  const impact = textOf(record.impact) ?? "unknown"
  const impactClass = ["critical", "serious", "moderate", "minor"].includes(impact)
    ? impact
    : "unknown"
  const help = textOf(record.help) ?? textOf(record.description) ?? ""
  const helpUrl = textOf(record.helpUrl)
  const nodes = asArray(record.nodes)
  const nodeHtml = nodes.map(renderA11yNode).join("")
  return `<article class="violation impact-${impactClass}"><div class="violation-head"><span class="impact impact-${impactClass}">${escapeHtml(impact)}</span><strong>${escapeHtml(id)}</strong></div><p>${escapeHtml(help)}</p>${helpUrl === null ? "" : `<p><a href="${escapeHtml(helpUrl)}">${escapeHtml(helpUrl)}</a></p>`}${nodes.length === 0 ? "" : `<details><summary>${nodes.length} รายการ</summary>${nodeHtml}</details>`}</article>`
}

function renderA11yArtifact(caseId: string, artifact: Artifact, artifacts: ArtifactStore): string {
  const raw = readArtifactText(caseId, artifact, artifacts)
  if (raw === null) {
    return artifactFailure(artifact.label, "ไม่สามารถอ่านผลตรวจการเข้าถึงได้")
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    return artifactFailure(artifact.label, `รูปแบบ JSON ผลตรวจการเข้าถึงไม่ถูกต้อง: ${reason}`)
  }
  const root = asRecord(parsed)
  if (root === null) {
    return artifactFailure(artifact.label, "โครงสร้างผลตรวจการเข้าถึงไม่ถูกต้อง")
  }
  const violations = asArray(root.violations)
  const engine = asRecord(root.testEngine)
  const engineName = engine === null ? "axe" : (textOf(engine.name) ?? "axe")
  const engineVersion = engine === null ? "" : (textOf(engine.version) ?? "")
  const url = textOf(root.url)
  const timestamp = textOf(root.timestamp)
  const meta = [url, `${engineName} ${engineVersion}`.trim(), timestamp].filter(
    (part): part is string => part !== null && part.length > 0,
  )
  return `<section class="artifact a11y"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">A11Y · พบปัญหา ${violations.length} รายการ</span></h4>${meta.length === 0 ? "" : `<p class="artifact-note">${meta.map(escapeHtml).join(" · ")}</p>`}${violations.length === 0 ? `<p class="muted">ไม่พบปัญหาที่บันทึกไว้</p>` : violations.map(renderA11yViolation).join("")}</section>`
}

function renderDbRows(caseId: string, artifact: Artifact, artifacts: ArtifactStore): string {
  const raw = readArtifactText(caseId, artifact, artifacts)
  if (raw === null) {
    return artifactFailure(artifact.label, "ไม่สามารถอ่านผลการสืบค้นได้")
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">DB rows</span></h4><pre class="json">${escapeHtml(raw)}</pre></section>`
  }
  const root = asRecord(parsed)
  const candidate = Array.isArray(parsed) ? parsed : root === null ? [] : asArray(root.rows)
  const records = candidate
    .map(asRecord)
    .filter((row): row is Record<string, unknown> => row !== null)
  if (records.length === 0) {
    return renderJsonArtifact(caseId, artifact, artifacts, "ไม่มีข้อมูลที่ส่งกลับ")
  }
  const columns = [...new Set(records.flatMap((row) => Object.keys(row)))]
  const head = columns.map((column) => `<th scope="col">${escapeHtml(column)}</th>`).join("")
  const body = records
    .map((row) => {
      const cells = columns
        .map((column) => {
          const value = row[column]
          const text =
            typeof value === "string"
              ? value
              : value === undefined || value === null
                ? ""
                : JSON.stringify(value)
          return `<td>${escapeHtml(text)}</td>`
        })
        .join("")
      return `<tr>${cells}</tr>`
    })
    .join("")
  return `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">แถว · ${records.length}</span></h4><div class="db-scroll" role="region" aria-label="${escapeHtml(artifact.label)}" tabindex="0"><table class="db-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div></section>`
}

function renderArtifact(caseId: string, artifact: Artifact, artifacts: ArtifactStore): string {
  switch (artifact.kind) {
    case "screenshot": {
      const bytes = readArtifact(caseId, artifact, artifacts)
      if (bytes === null) {
        return artifactFailure(artifact.label, "ไม่สามารถอ่านภาพหน้าจอได้")
      }
      return `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">รูปภาพ</span></h4><img src="data:${escapeHtml(artifact.mime)};base64,${bytes.toString("base64")}" alt="${escapeHtml(artifact.label)}"></section>`
    }
    case "video": {
      const status = artifact.review?.status ?? "not-reviewed"
      const statusLabel =
        status === "not-reviewed"
          ? "ยังไม่ได้ตรวจ"
          : status === "inconclusive"
            ? "ยังสรุปไม่ได้"
            : "ตรวจแล้ว"
      const notes = artifact.review?.notes
      const review = `<p class="artifact-note">การตรวจวิดีโอ: ${statusLabel}</p>${notes ? `<p class="artifact-note">บันทึกการตรวจ: ${escapeHtml(notes)}</p>` : ""}`
      const bytes = readArtifact(caseId, artifact, artifacts)
      const media =
        bytes === null
          ? `<p class="artifact-error">ไม่สามารถอ่านวิดีโอได้</p>`
          : `<video controls preload="none" src="data:${fileMime(artifact.file)};base64,${bytes.toString("base64")}"></video>`
      return `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">สื่อ</span></h4>${review}${media}</section>`
    }
    case "trace": {
      const bytes = readArtifact(caseId, artifact, artifacts)
      if (bytes === null) {
        return artifactFailure(artifact.label, "ไม่สามารถอ่านไฟล์ trace ได้")
      }
      return `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">ไฟล์บีบอัด</span></h4><p class="artifact-note">ไฟล์ trace ฝังอยู่ในรายงานนี้ ดาวน์โหลดเมื่อต้องการเปิดด้วย Playwright</p>${renderDownload(artifact.label, artifact.file, bytes, "application/zip")}</section>`
    }
    case "api-exchange":
      return renderApiExchange(caseId, artifact, artifacts)
    case "db-rows":
      return renderDbRows(caseId, artifact, artifacts)
    case "a11y":
      return renderA11yArtifact(caseId, artifact, artifacts)
    case "contract":
      return renderJsonArtifact(caseId, artifact, artifacts, `Schema: ${artifact.schema}`)
    case "diagnostics":
      return renderJsonArtifact(caseId, artifact, artifacts)
    case "aria":
    case "text":
    case "file": {
      if (
        artifact.kind === "file" &&
        ["image/png", "image/jpeg"].includes(fileMime(artifact.file))
      ) {
        const bytes = readArtifact(caseId, artifact, artifacts)
        if (bytes === null) {
          return artifactFailure(artifact.label, "ไม่สามารถอ่านรูปภาพได้")
        }
        return `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">รูปภาพ</span></h4><img src="data:${fileMime(artifact.file)};base64,${bytes.toString("base64")}" alt="${escapeHtml(artifact.label)}"></section>`
      }
      const raw = readArtifactText(caseId, artifact, artifacts)
      if (raw === null) {
        const bytes = readArtifact(caseId, artifact, artifacts)
        return bytes === null
          ? artifactFailure(artifact.label, "ไม่สามารถอ่านหลักฐานได้")
          : `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">${escapeHtml(artifact.kind)}</span></h4>${renderDownload(artifact.label, artifact.file, bytes, fileMime(artifact.file))}</section>`
      }
      return `<section class="artifact"><h4>${escapeHtml(artifact.label)}<span class="artifact-kind">${escapeHtml(artifact.kind)}</span></h4><pre class="json">${escapeHtml(raw)}</pre></section>`
    }
  }
}

function renderArtifactDetails(caseId: string, entries: Artifact[], artifacts: ArtifactStore): string {
  const details = entries.map((artifact) => renderArtifact(caseId, artifact, artifacts)).join("")
  return details.length === 0 ? "" : `<div class="evidence">${details}</div>`
}

function renderChecks(checks: CheckResult[]): string {
  if (checks.length === 0) {
    return ""
  }
  const items = checks
    .map((check) => {
      const outcome = check.ok === true ? "pass" : check.ok === false ? "fail" : "unknown"
      const checkPath = check.path === undefined ? "" : ` <code>${escapeHtml(check.path)}</code>`
      const detail = check.detail === undefined ? "" : `: ${escapeHtml(check.detail)}`
      return `<li class="check-${outcome}"><strong>${escapeHtml(statusLabel(outcome))}</strong> ${escapeHtml(check.name)}${checkPath}${detail}</li>`
    })
    .join("")
  return `<ul class="checks">${items}</ul>`
}

function renderObservation(observation: Observation): string {
  switch (observation.kind) {
    case "console":
    case "pageerror":
    case "requestfailed": {
      return `<li><strong>${escapeHtml(observation.severity)}</strong> ${escapeHtml(observation.kind)}: ${escapeHtml(observation.message)}</li>`
    }
    case "http": {
      return `<li><strong>${escapeHtml(observation.severity)}</strong> http ${escapeHtml(String(observation.status))}: ${escapeHtml(observation.url)}</li>`
    }
    case "a11y": {
      const impact = observation.impact === null ? "unknown" : observation.impact
      const targets =
        observation.target.length === 0
          ? "(ไม่มีเป้าหมาย)"
          : observation.target.map((target) => `<code>${escapeHtml(target)}</code>`).join(", ")
      return `<li><strong>${escapeHtml(impact)}</strong> a11y ${escapeHtml(observation.ruleId)}: ${targets} <a href="${escapeHtml(observation.helpUrl)}">${escapeHtml(observation.helpUrl)}</a></li>`
    }
    case "contract": {
      return `<li><strong>contract</strong> ${escapeHtml(observation.path)}: ${escapeHtml(observation.message)}</li>`
    }
    case "browser-step": {
      const outcome = observation.ok ? "pass" : "fail"
      const target =
        observation.target === undefined ? "" : ` · เป้าหมาย ${escapeHtml(observation.target)}`
      return `<li><strong>${statusLabel(outcome)}</strong> ขั้นตอนเบราว์เซอร์ ${escapeHtml(observation.action)}: ${escapeHtml(observation.detail)} <span>(ชุด ${escapeHtml(observation.batchId)} · ลำดับ ${observation.index}${target})</span></li>`
    }
    case "browser-fault": {
      const metadata = [observation.method, observation.url, observation.mode, observation.status]
        .filter((value) => value !== undefined)
        .map((value) => escapeHtml(String(value)))
        .join(" · ")
      const detail = metadata.length === 0 ? "" : ` · ${metadata}`
      return `<li><strong>${escapeHtml(observation.severity)}</strong> ข้อผิดพลาดเบราว์เซอร์: ${escapeHtml(observation.message)} <span>(ชุด ${escapeHtml(observation.batchId)}${detail})</span></li>`
    }
  }
}

function renderObservations(observations: Observation[]): string {
  if (observations.length === 0) {
    return ""
  }
  return `<details class="observations"><summary>ข้อสังเกต <span>${observations.length}</span></summary><ul>${observations.map(renderObservation).join("")}</ul></details>`
}

export interface CaseIdentity {
  key: "blue" | "teal" | "indigo" | "sky" | "violet" | "plum"
  accent: string
  ink: string
  tint: string
  line: string
}

// The identity palette is the theme's non-semantic range. Red, amber, and
// green are excluded so a case header cannot be mistaken for a verdict.
const CASE_IDENTITIES: readonly CaseIdentity[] = [
  { key: "blue", accent: "#1d4ed8", ink: "#1e3a8a", tint: "#e0e7ff", line: "#a5b4fc" },
  { key: "teal", accent: "#0f766e", ink: "#134e4a", tint: "#ccfbf1", line: "#5eead4" },
  { key: "violet", accent: "#6d28d9", ink: "#4c1d95", tint: "#ede9fe", line: "#c4b5fd" },
  { key: "sky", accent: "#0369a1", ink: "#0c4a6e", tint: "#e0f2fe", line: "#7dd3fc" },
  { key: "plum", accent: "#a21caf", ink: "#701a75", tint: "#fae8ff", line: "#f0abfc" },
  { key: "indigo", accent: "#4338ca", ink: "#312e81", tint: "#e0e7ff", line: "#c7d2fe" },
]

/**
 * Stable per-case identity colour. A hash picks a slot in the theme's
 * non-semantic palette; the report resolves collisions across the visible
 * cases so adjacent tests cannot share a header colour.
 */
export function caseIdentity(caseId: string): CaseIdentity {
  let hash = 0x811c9dc5
  for (let index = 0; index < caseId.length; index++) {
    hash ^= caseId.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  hash ^= hash >>> 16
  hash = Math.imul(hash, 0x85ebca6b)
  hash ^= hash >>> 13
  const identity = CASE_IDENTITIES[(hash >>> 0) % CASE_IDENTITIES.length]
  if (identity === undefined) {
    throw new Error("Case identity palette is empty")
  }
  return identity
}

function caseIdentityAttrs(identity: CaseIdentity): string {
  return `style="--case-accent:${identity.accent};--case-ink:${identity.ink};--case-tint:${identity.tint};--case-line:${identity.line}" data-case-color="${identity.key}"`
}

function assignCaseIdentities(caseIds: string[]): Map<string, CaseIdentity> {
  const assigned = new Map<string, CaseIdentity>()
  if (caseIds.length === 0) {
    return assigned
  }
  const seeded = caseIdentity(caseIds.join("|"))
  const offset = CASE_IDENTITIES.findIndex((identity) => identity.key === seeded.key)
  for (const [index, caseId] of caseIds.entries()) {
    const identity = CASE_IDENTITIES[(offset + index) % CASE_IDENTITIES.length]
    if (identity !== undefined) {
      assigned.set(caseId, identity)
    }
  }
  return assigned
}

const CASE_PRIORITY = ["FAIL", "BLOCKED", "NOT RUN", "PASS"]

function caseOutcome(c: Extract<CaseRecord, { state: "recorded" }>): string {
  const actual = c.actual.trim()
  if (actual !== "") {
    return actual
  }
  const check = c.checks.find((entry) => entry.ok === false || entry.ok === null)
  return check?.detail?.trim() || check?.name || "ไม่ได้ระบุผลที่เกิดขึ้น"
}

function renderTriage(orderedCases: CaseRecord[]): string {
  const rows: string[] = []
  for (const c of orderedCases) {
    if (c.state !== "recorded" || (c.status !== "FAIL" && c.status !== "BLOCKED")) {
      continue
    }
    const id = escapeHtml(c.definition.id)
    const label = statusLabel(c.status)
    rows.push(`<li><a href="#case-${id}"><code>${id}</code> <span class="verdict ${statusClass(c.status)}">${label}</span></a><p>${escapeHtml(caseOutcome(c))}</p></li>`)
  }
  if (rows.length === 0) {
    return ""
  }
  const visibleCount = 3
  const remaining = rows.length - visibleCount
  const more = remaining > 0
    ? `<details class="triage-more"><summary>ดูอีก ${remaining} กรณี</summary><ul role="list">${rows.slice(visibleCount).join("")}</ul></details>`
    : ""
  return `<section class="triage"><h2>กรณีที่ต้องตรวจสอบ</h2><ul role="list">${rows.slice(0, visibleCount).join("")}</ul>${more}</section>`
}

function renderCaseIndex(cases: CaseRecord[], identities: Map<string, CaseIdentity>): string {
  if (cases.length === 0) {
    return ""
  }
  const links = cases
    .map((c) => {
      const status = statusOf(c)
      const identity = identities.get(c.definition.id) ?? caseIdentity(c.definition.id)
      return `<a class="case-hue ${statusClass(status)}" ${caseIdentityAttrs(identity)} href="#case-${escapeHtml(c.definition.id)}"><span class="dot" aria-hidden="true"></span><code>${escapeHtml(c.definition.id)}</code><strong>${escapeHtml(statusLabel(status))}</strong></a>`
    })
    .join("")
  return `<nav class="case-index" aria-label="กรณีทดสอบ"><div class="case-index-links">${links}</div><span class="case-index-pos">${cases.length} กรณี</span></nav>`
}

function renderCaseEvidence(caseId: string, artifacts: ArtifactStore): string {
  const manifest = artifacts.read(caseId)
  const artifactCount = manifest.artifacts.length
  const observationCount = manifest.observations.length
  if (artifactCount === 0 && observationCount === 0) {
    return `<p class="case-empty">ไม่มีหลักฐานแนบ</p>`
  }
  const artifactMark = `หลักฐาน ${artifactCount} รายการ`
  const observationMark = `ข้อสังเกต ${observationCount} รายการ`
  const observationNote = observationCount === 0 ? "" : " · ไม่มีผลต่อสถานะ"
  return `<details class="case-evidence" id="evidence-${escapeHtml(caseId)}"><summary><strong>หลักฐาน</strong> <span>${artifactMark} · ${observationMark}${observationNote}</span></summary>${renderArtifactDetails(caseId, manifest.artifacts, artifacts)}${renderObservations(manifest.observations)}</details>`
}

function renderCases(cases: CaseRecord[], artifacts: ArtifactStore): string {
  if (cases.length === 0) {
    return `<p class="empty">ไม่มีกรณีทดสอบที่บันทึกไว้สำหรับการทดสอบครั้งนี้</p>`
  }
  const identities = assignCaseIdentities(cases.map((c) => c.definition.id))
  const entries = cases
    .map((c) => {
      const status = statusOf(c)
      const identity = identities.get(c.definition.id) ?? caseIdentity(c.definition.id)
      const needsReview = c.state === "recorded" && (status === "FAIL" || status === "BLOCKED")
      const title = needsReview ? caseOutcome(c) : c.definition.expected
      const failedChecks = needsReview ? c.checks.filter((check) => check.ok === false) : []
      const otherChecks = c.state === "recorded" ? c.checks.filter((check) => !needsReview || check.ok !== false) : []
      const expected = needsReview ? `<p class="case-expected"><strong>ผลที่คาดหวัง:</strong> ${escapeHtml(c.definition.expected)}</p>` : ""
      const actual = c.state === "recorded" && !needsReview ? `<div><dt>ผลที่เกิดขึ้น</dt><dd>${escapeHtml(caseOutcome(c))}</dd></div>` : ""
      return `<article class="run-case case-hue" ${caseIdentityAttrs(identity)} id="case-${escapeHtml(c.definition.id)}" tabindex="-1">
<header class="run-case-head"><div class="case-meta"><span class="case-dot" aria-hidden="true"></span><span class="case-id">${escapeHtml(c.definition.id)}</span><span class="case-layer">${escapeHtml(c.definition.layer)}</span></div><span class="verdict ${statusClass(status)}">${escapeHtml(statusLabel(status))}</span><h3 class="case-title">${escapeHtml(title)}</h3>${expected}</header>
${failedChecks.length === 0 ? "" : `<div class="case-findings">${renderChecks(failedChecks)}</div>`}
${renderCaseEvidence(c.definition.id, artifacts)}
<details class="case-context"><summary>ขั้นตอนและรายละเอียดการทดสอบ</summary><div class="case-body"><dl class="facts"><div><dt>เงื่อนไขก่อนทดสอบ</dt><dd>${escapeHtml(c.definition.preconditions)}</dd></div><div><dt>ขั้นตอน</dt><dd>${escapeHtml(c.definition.steps)}</dd></div>${actual}<div><dt>หลักฐานที่ต้องการ</dt><dd>${escapeHtml(c.definition.proof)}</dd></div></dl>${otherChecks.length === 0 ? "" : `<div class="checks-block"><p class="mini-label">รายการตรวจสอบ</p>${renderChecks(otherChecks)}</div>`}</div></details>
</article>`
    })
    .join("")
  return `<div class="cases-layout">${renderCaseIndex(cases, identities)}<div class="cases">${entries}</div></div>`
}

function renderRisk(risk: RiskRow[]): string {
  if (risk.length === 0) {
    return `<p class="empty">ไม่มีรายการความเสี่ยงที่บันทึกไว้สำหรับการทดสอบครั้งนี้</p>`
  }
  const rows = risk
    .map(
      (row) =>
        `<tr><td>${escapeHtml(row.system)}</td><td>${escapeHtml(row.host)}</td><td>${escapeHtml(row.reachable)}</td><td>${escapeHtml(row.handling)}</td><td>${escapeHtml(row.verdict)}</td></tr>`,
    )
    .join("")
  return `<div class="risk-scroll" role="region" aria-label="ตารางความเสี่ยง" tabindex="0"><table class="risk-table"><thead><tr><th scope="col">ระบบ</th><th scope="col">โฮสต์</th><th scope="col">การเชื่อมต่อ</th><th scope="col">การจัดการ</th><th scope="col">ผลสรุป</th></tr></thead><tbody>${rows}</tbody></table></div>`
}

async function buildHtml(input: ReportInput, artifacts: ArtifactStore): Promise<string> {
  const counts = countStatuses(input.cases)
  const overall = overallStatus(counts)
  const reason = overallReason(counts, input.cases.length)
  const orderedCases = [...input.cases].sort(
    (a, b) => CASE_PRIORITY.indexOf(statusOf(a)) - CASE_PRIORITY.indexOf(statusOf(b)),
  )
  // Scalar values are escaped here. HTML slots come from the report renderers.
  const slots: Readonly<Record<string, string | number>> = {
    overall: escapeHtml(statusLabel(overall)),
    runId: escapeHtml(input.run.id),
    statusClass: statusClass(overall),
    reason: escapeHtml(reason),
    caseCount: input.cases.length,
    triageHtml: renderTriage(orderedCases),
    metadataHtml: renderMeta(input.meta),
    distributionHtml: renderDistribution(counts),
    casesHtml: renderCases(orderedCases, artifacts),
    riskCount: input.risk.length,
    riskHtml: renderRisk(input.risk),
    passCount: counts.PASS ?? 0,
    notRunCount: counts["NOT RUN"] ?? 0,
  }
  const template = await fs.promises.readFile(new URL("./report.template.html", import.meta.url), "utf8")
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => {
    const value = Object.hasOwn(slots, key) ? slots[key] : undefined
    if (value === undefined) {
      throw new Error(`Unknown report template slot: ${key}`)
    }
    return String(value)
  })
}

interface Builder extends ReportBuilder {
  readonly artifacts: ArtifactStore
}

export function createReportBuilder(artifacts: ArtifactStore): ReportBuilder {
  const builder: Builder = {
    artifacts,
    async build(input: ReportInput): Promise<ReportFiles> {
      const html = await buildHtml(input, artifacts)
      const htmlBytes = new TextEncoder().encode(html)

      const htmlPath = path.join(input.run.dir, "report.html")
      await fs.promises.mkdir(input.run.dir, { recursive: true })
      await fs.promises.writeFile(htmlPath, htmlBytes)

      const zipEntries: Record<string, Uint8Array> = { "report.html": htmlBytes }
      const zipPath = path.join(input.run.dir, "evidence.zip")
      await fs.promises.writeFile(zipPath, new Uint8Array(fflate.zipSync(zipEntries)))

      return { html: htmlPath, zip: zipPath }
    },
  }
  return builder
}
