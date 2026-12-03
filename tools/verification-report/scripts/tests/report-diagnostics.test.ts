import { describe, expect, it } from "bun:test"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"

import { createArtifactStore } from "@/lib/artifacts.ts"
import { createCaseStore } from "@/lib/case-store.ts"
import { createReportBuilder } from "@/lib/report-builder.ts"
import type { RunRef } from "@/lib/types.ts"

function makeTempDir(): string {
  const tmpBase = os.tmpdir()
  const prefix = path.join(tmpBase, "verify-report-diagnostics-test-")
  const tempDir = fs.mkdtempSync(prefix)
  return tempDir
}

describe("given a recorded case with a browser diagnostics artifact and a console error observation, when the report builder builds, then the report shows the diagnostics label and the console message", () => {
  it("renders the diagnostics label and the console message", async () => {
    const tempDir = makeTempDir()
    try {
      const run: RunRef = {
        id: "20261128100000",
        dir: tempDir,
      }

      const caseDir = path.join(tempDir, "cases", "E2E-1")
      const diagPath = path.join(caseDir, "diag.json")
      fs.mkdirSync(caseDir, { recursive: true })
      fs.writeFileSync(diagPath, "{}")

      const artifacts = createArtifactStore(run)
      artifacts.append(
        "E2E-1",
        [
          {
            id: "diag-1",
            kind: "diagnostics",
            file: "diag.json",
            label: "Browser diagnostics",
          },
        ],
        [
          { kind: "console", severity: "error", message: "boom" },
          {
            kind: "browser-step",
            batchId: "batch-1",
            index: 0,
            action: "text",
            ok: true,
            detail: "Ready <now>",
            target: "heading <main>",
          },
          {
            kind: "browser-step",
            batchId: "batch-1",
            index: 1,
            action: "click",
            ok: false,
            detail: "Not found",
          },
          {
            kind: "browser-fault",
            batchId: "batch-1",
            severity: "warning",
            message: "Capture <failed>",
            method: "GET",
            url: "/api?a=1&b=2",
            mode: "abort",
            status: 503,
          },
        ],
      )

      const store = createCaseStore(run)
      store.add({
        id: "E2E-1",
        layer: "UI",
        preconditions: "p",
        steps: "s",
        expected: "e",
        proof: "proof",
      })
      store.approveAll()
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
      expect(html).toContain("Browser diagnostics")
      expect(html).toContain("boom")
      expect(html).toContain("ขั้นตอนเบราว์เซอร์ text: Ready &lt;now&gt;")
      expect(html).toContain("ขั้นตอนเบราว์เซอร์ click: Not found")
      expect(html).toContain("ข้อผิดพลาดเบราว์เซอร์: Capture &lt;failed&gt;")
      expect(html).toContain("ไม่มีผลต่อสถานะ")
      expect(html).toContain("ชุด batch-1 · ลำดับ 0 · เป้าหมาย heading &lt;main&gt;")
      expect(html).toContain("GET · /api?a=1&amp;b=2 · abort · 503")
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true })
    }
  })
})
