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
  const prefix = path.join(tmpBase, "verify-report-api-exchange-test-")
  const tempDir = fs.mkdtempSync(prefix)
  return tempDir
}

describe("given an api-exchange artifact and a failing case check, when the report builder builds, then the report shows the request, the response status, and the asserted check path", () => {
  it("renders the exchange label, method, path, status, and the failing check detail", async () => {
    const tempDir = makeTempDir()
    try {
      const run: RunRef = {
        id: "20261128100000",
        dir: tempDir,
      }

      const caseDir = path.join(tempDir, "cases", "E2E-API")
      fs.mkdirSync(caseDir, { recursive: true })
      const exchange = {
        request: { method: "GET", path: "/api/v1/pumps", body: null },
        response: {
          status: 200,
          headers: { "content-type": "application/json" },
          body: { count: 1, results: [{ status: "paused" }] },
        },
      }
      fs.writeFileSync(path.join(caseDir, "api.json"), `${JSON.stringify(exchange, null, 2)}\n`)

      const artifacts = createArtifactStore(run)
      artifacts.append(
        "E2E-API",
        [
          {
            id: "api-1",
            kind: "api-exchange",
            file: "api.json",
            label: "Pumps response",
          },
        ],
        [],
      )

      const store = createCaseStore(run)
      store.add({
        id: "E2E-API",
        layer: "API",
        preconditions: "None",
        steps: "GET /api/v1/pumps",
        expected: "Pump list is returned",
        proof: "api.json",
      })
      store.approveAll()
      const recorded = store.record("E2E-API", {
        actual: "Pump status is paused",
        checks: [
          {
            name: "pump status",
            ok: false,
            detail: "paused",
            path: "response.body.results[0].status",
          },
        ],
      })
      if (recorded.state !== "recorded") {
        throw new Error("expected a recorded case")
      }
      expect(recorded.status).toBe("FAIL")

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
      expect(html).toContain("Pumps response")
      expect(html).toContain("GET")
      expect(html).toContain("/api/v1/pumps")
      expect(html).toContain("200")
      expect(html).toContain("response.body.results[0].status")
      expect(html).toContain("paused")
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true })
    }
  })
})
