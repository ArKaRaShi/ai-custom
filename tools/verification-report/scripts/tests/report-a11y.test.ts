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
  const prefix = path.join(tmpBase, "verify-report-a11y-test-")
  const tempDir = fs.mkdtempSync(prefix)
  return tempDir
}

describe("given a recorded case with an axe a11y artifact and an a11y observation, when the report builder builds, then the report shows the artifact label and the violation rule id and impact", () => {
  it("renders A11y audit, the rule id, and the impact", async () => {
    const tempDir = makeTempDir()
    try {
      const run: RunRef = {
        id: "20261128090000",
        dir: tempDir,
      }

      const caseDir = path.join(tempDir, "cases", "E2E-A11Y")
      fs.mkdirSync(caseDir, { recursive: true })
      const audit = JSON.stringify({ violations: [{ id: "label" }] })
      fs.writeFileSync(path.join(caseDir, "a11y.json"), audit)

      const artifacts = createArtifactStore(run)
      artifacts.append(
        "E2E-A11Y",
        [
          {
            id: "a11y-1",
            kind: "a11y",
            file: "a11y.json",
            label: "A11y audit",
            tool: "axe",
          },
        ],
        [
          {
            kind: "a11y",
            ruleId: "label",
            impact: "serious",
            target: ["#search"],
            helpUrl: "https://dequeuniversity.com/rules/axe/4.14/label",
          },
        ],
      )

      const store = createCaseStore(run)
      store.add({
        id: "E2E-A11Y",
        layer: "UI",
        preconditions: "p",
        steps: "s",
        expected: "e",
        proof: "proof",
      })
      store.approveAll()
      store.record("E2E-A11Y", {
        actual: "a",
        checks: [{ name: "search input has an accessible name", ok: true }],
      })

      const builder = createReportBuilder(artifacts)
      const files = await builder.build({
        run,
        cases: store.list(),
        risk: [],
        meta: {
          commit: "abc1234",
          timestamp: "2026-11-28T09:00:00Z",
          beWorktree: "scgp-apm-be-test",
          sandbox: "apm_local_test",
        },
      })

      const html = fs.readFileSync(files.html, "utf8")
      expect(html).toContain("A11y audit")
      expect(html).toContain("label")
      expect(html).toContain("serious")
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true })
    }
  })
})
