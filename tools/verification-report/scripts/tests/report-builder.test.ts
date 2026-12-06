import { describe, expect, it } from "bun:test"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"

import { createArtifactStore } from "@/lib/artifacts.ts"
import { createCaseStore } from "@/lib/case-store.ts"
import { caseIdentity, createReportBuilder } from "@/lib/report-builder.ts"
import type { RunRef } from "@/lib/types.ts"

function makeTempDir(): string {
  const tmpBase = os.tmpdir()
  const prefix = path.join(tmpBase, "verify-report-builder-test-")
  const tempDir = fs.mkdtempSync(prefix)
  return tempDir
}

describe("given videos with different review states, when a report is built, then it displays each review independently of the verdict", () => {
  it("shows each video's review independently of the case verdict and escapes notes", async () => {
    const tempDir = makeTempDir()
    try {
      const run: RunRef = { id: "review-run", dir: tempDir }
      const caseDir = path.join(tempDir, "cases", "UI-1")
      fs.mkdirSync(caseDir, { recursive: true })
      fs.writeFileSync(path.join(caseDir, "one.webm"), "video")
      fs.writeFileSync(path.join(caseDir, "two.webm"), "video")
      const artifacts = createArtifactStore(run)
      artifacts.append(
        "UI-1",
        [
          { id: "one", kind: "video", file: "one.webm", label: "First video" },
          { id: "two", kind: "video", file: "two.webm", label: "Second video" },
          { id: "three", kind: "video", file: "missing.webm", label: "Missing video" },
        ],
        [],
      )
      artifacts.setVideoReview("UI-1", "one", {
        status: "reviewed",
        notes: "Saw <result> & confirmed it.",
      })
      artifacts.setVideoReview("UI-1", "two", { status: "inconclusive", notes: "Screen obscured." })
      const store = createCaseStore(run)
      store.add({
        id: "UI-1",
        layer: "UI",
        preconditions: "p",
        steps: "s",
        expected: "e",
        proof: "proof",
      })
      store.approveAll()
      store.record("UI-1", { actual: "a", checks: [{ name: "x", ok: true }] })
      const files = await createReportBuilder(artifacts).build({
        run,
        cases: store.list(),
        risk: [],
        meta: {
          commit: "abc1234",
          timestamp: "2026-11-28T10:00:00Z",
          beWorktree: "be",
          sandbox: "sandbox",
        },
      })
      const html = fs.readFileSync(files.html, "utf8")
      expect(html).toContain("การตรวจวิดีโอ: ตรวจแล้ว")
      expect(html).toContain("บันทึกการตรวจ: Saw &lt;result&gt; &amp; confirmed it.")
      expect(html).toContain("การตรวจวิดีโอ: ยังสรุปไม่ได้")
      expect(html).toContain("บันทึกการตรวจ: Screen obscured.")
      expect(html).toContain("การตรวจวิดีโอ: ยังไม่ได้ตรวจ")
      expect(html).toContain("ไม่สามารถอ่านวิดีโอได้")
      expect(store.list()[0]).toMatchObject({ status: "PASS" })
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true })
    }
  })
})

describe("given an empty run with no cases and no risk rows, when the report builder builds, then it writes report.html and evidence.zip and says no cases were recorded", () => {
  it("writes both files and reports that no cases were recorded", async () => {
    const tempDir = makeTempDir()
    try {
      const run: RunRef = {
        id: "<run> {{ caseCount }}",
        dir: tempDir,
      }

      const artifacts = createArtifactStore(run)
      const builder = createReportBuilder(artifacts)
      const files = await builder.build({
        run,
        cases: [],
        risk: [],
        meta: {
          commit: "abc1234",
          timestamp: "2026-11-28T10:00:00Z",
          beWorktree: "scgp-apm-be-test",
          sandbox: "apm_local_test",
        },
      })

      expect(fs.existsSync(files.html)).toBe(true)
      expect(fs.existsSync(files.zip)).toBe(true)
      expect(path.basename(files.html)).toBe("report.html")
      expect(path.basename(files.zip)).toBe("evidence.zip")

      const html = fs.readFileSync(files.html, "utf8")
      expect(html).toContain("ไม่มีกรณีทดสอบที่บันทึกไว้")
      expect(html).toContain('<code class="run-id">&lt;run&gt; {{ caseCount }}</code>')
      expect(html).toContain('<span class="top-count">0 กรณี</span>')
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true })
    }
  })
})

describe("given a recorded case with a trace artifact, when the report builder builds, then the report shows the case id, the trace label, and embeds the trace archive", () => {
  it("renders the case id, the trace label, and an inline data URI", async () => {
    const tempDir = makeTempDir()
    try {
      const run: RunRef = {
        id: "20261128100000",
        dir: tempDir,
      }

      const caseDir = path.join(tempDir, "cases", "E2E-1")
      fs.mkdirSync(caseDir, { recursive: true })
      fs.writeFileSync(path.join(caseDir, "trace.zip"), "zip-bytes")
      fs.writeFileSync(path.join(caseDir, "capture.PNG"), Buffer.from([137, 80, 78, 71]))
      fs.writeFileSync(path.join(caseDir, "capture.jpg"), Buffer.from([255, 216, 255]))
      fs.writeFileSync(path.join(caseDir, "note.txt"), "readable evidence")
      fs.writeFileSync(path.join(caseDir, "capture.webm"), "video-bytes")

      const artifacts = createArtifactStore(run)
      artifacts.append(
        "E2E-1",
        [
          {
            id: "trace-1",
            kind: "trace",
            file: "trace.zip",
            label: "Browser trace",
            viewer: "playwright",
          },
        ],
        [],
      )

      const store = createCaseStore(run)
      store.add({
        id: "E2E-1",
        layer: "API",
        preconditions: "p",
        steps: "s",
        expected: "e",
        proof: "proof",
      })
      store.approveAll()
      store.attach("E2E-1", "capture.PNG")
      store.attach("E2E-1", "capture.jpg")
      store.attach("E2E-1", "note.txt")
      artifacts.append("E2E-1", [{ id: "video-1", kind: "video", file: "capture.webm", label: "Video" }], [])
      store.record("E2E-1", {
        actual: "a",
        checks: [{ name: "x", ok: true }],
      })

      const builder = createReportBuilder(artifacts)
      const files = await builder.build({
        run,
        cases: store.list(),
        risk: [],
        meta: {
          commit: "abc1234",
          timestamp: "2026-11-28T10:00:00Z",
          beWorktree: "scgp-apm-be-test",
          sandbox: "apm_local_test",
        },
      })

      const html = fs.readFileSync(files.html, "utf8")
      expect(html).toContain("E2E-1")
      expect(html).toContain("Browser trace")
      expect(html).toContain('download="trace.zip"')
      expect(html).toContain("data:application/zip;base64,")
      expect(html).toContain('src="data:image/png;base64,iVBORw=="')
      expect(html).toContain('src="data:image/jpeg;base64,/9j/"')
      expect(html).toContain("readable evidence")
      expect(html).not.toContain("กรณีที่ต้องตรวจสอบ")
      expect(html).toContain('<video controls preload="none"')
      expect(html).not.toContain('<details class="media-details">')
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true })
    }
  })
})

describe("given case ids, when the report assigns header colours, then each colour is stable and comes from the identity palette", () => {
  it("returns the same identity for the same id and uses only theme colours", () => {
    const ids = Array.from({ length: 60 }, (_, index) => `HOME-${String(index).padStart(2, "0")}`)
    const identities = new Set<string>()
    for (const id of ids) {
      const identity = caseIdentity(id)
      expect(caseIdentity(id)).toEqual(identity)
      expect(identity.accent).toMatch(/^#[0-9a-f]{6}$/)
      identities.add(identity.key)
    }
    expect(identities.size).toBeGreaterThanOrEqual(4)
  })

  it("renders the identity on the case card and its index link next to the text verdict", async () => {
    const tempDir = makeTempDir()
    try {
      const run: RunRef = { id: "20261128100000", dir: tempDir }
      const artifacts = createArtifactStore(run)
      const store = createCaseStore(run)
      store.add({
        id: "HOME-01",
        layer: "UI",
        preconditions: "p",
        steps: "s",
        expected: "Home loads",
        proof: "proof",
      })
      store.approveAll()
      store.record("HOME-01", {
        actual: "Home returned <503>",
        checks: [{ name: "Expected HTTP 200", ok: false }],
      })

      const builder = createReportBuilder(artifacts)
      const files = await builder.build({
        run,
        cases: store.list(),
        risk: [],
        meta: {
          commit: "abc1234",
          timestamp: "2026-11-28T10:00:00Z",
          beWorktree: "scgp-apm-be-test",
          sandbox: "apm_local_test",
        },
      })

      const html = fs.readFileSync(files.html, "utf8")
      const identity = caseIdentity("HOME-01")
      const identityStyle = `style="--case-accent:${identity.accent};--case-ink:${identity.ink};--case-tint:${identity.tint};--case-line:${identity.line}" data-case-color="${identity.key}"`
      expect(html.split(identityStyle).length - 1).toBe(2)
      expect(html).toContain('<span class="case-id">HOME-01</span>')
      expect(html).toContain('<span class="verdict fail">ไม่ผ่าน</span>')
      expect(html).toContain('<a href="#case-HOME-01"><code>HOME-01</code>')
      expect(html).toContain('<h3 class="case-title">Home returned &lt;503&gt;</h3>')
      expect(html).toContain("ไม่มีหลักฐานแนบ")
      expect(html).not.toContain('href="#evidence-HOME-01"')
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true })
    }
  })
})
