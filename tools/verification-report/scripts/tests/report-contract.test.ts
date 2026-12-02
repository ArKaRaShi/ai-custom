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
  const prefix = path.join(tmpBase, "verify-report-contract-test-")
  const tempDir = fs.mkdtempSync(prefix)
  return tempDir
}

describe("given a recorded case with a contract artifact and a contract observation, when the report builder builds, then the report shows the contract label, the failing path, and the message", () => {
  it("renders the contract label, body.count, and expected number", async () => {
    const tempDir = makeTempDir()
    try {
      const run: RunRef = {
        id: "20261128100000",
        dir: tempDir,
      }

      const caseDir = path.join(tempDir, "cases", "CONTRACT-1")
      fs.mkdirSync(caseDir, { recursive: true })
      const contractFile = path.join(caseDir, "contract.json")
      fs.writeFileSync(contractFile, '{"count":"two"}')

      const artifacts = createArtifactStore(run)
      artifacts.append(
        "CONTRACT-1",
        [
          {
            id: "contract-1",
            kind: "contract",
            file: "contract.json",
            label: "Pump contract",
            schema: "contracts/pumps.ts",
          },
        ],
        [
          {
            kind: "contract",
            path: "body.count",
            message: "expected number",
          },
        ],
      )

      const store = createCaseStore(run)
      store.add({
        id: "CONTRACT-1",
        layer: "API",
        preconditions: "p",
        steps: "s",
        expected: "e",
        proof: "proof",
      })
      store.approveAll()
      store.record("CONTRACT-1", {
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
      expect(html).toContain("Pump contract")
      expect(html).toContain("body.count")
      expect(html).toContain("expected number")
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true })
    }
  })
})
