import { afterAll, expect, test } from "bun:test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from "../scripts/generate-contracts.ts";
import { canonicalizeJson } from "../src/admin/registry.ts";
import { READYZ_IDS, readyzContract, type ReadyzId } from "./fixtures/pinned-readyz-contract.fixture.ts";
import { createHealthzOnlyFixture } from "./fixtures/pinned-healthz-only.fixture.ts";
import { loadPinnedModule } from "./fixtures/pinned-handler.fixture.ts";

type Observation = { before: { lagSamples: number }; after: { lagSamples: number }; result: { status: number; body: string } };
const observations: Partial<Record<ReadyzId, Observation>> = {};
afterAll(async () => {
  const testId = "test/admin-readyz-source.test.ts";
  const caseSha256 = testCaseSourceHash(testId);
  for (const id of READYZ_IDS) {
    const observation = observations[id];
    if (!observation) throw new Error(`Missing readiness observation: ${id}`);
    const contract = readyzContract(id), binding = operationEvidenceBinding(id, contract), artifact = outcomeArtifactPath(id);
    await mkdir(resolve(process.cwd(), ".agents/state/omp-provider-release/qualification-observations"), { recursive: true, mode: 0o700 });
    await writeFile(resolve(process.cwd(), artifact), `${canonicalizeJson({ operationId: id, testId, caseSha256, binding, observation })}\n`, { mode: 0o600 });
    testOutcomeHash(id, testId, caseSha256, binding, contract, artifact);
  }
});

test("pinned readiness alias executes both exported handlers through every lifecycle phase", async () => {
  const state = globalThis as typeof globalThis & { __omnirouteServerLifecycle?: "starting" | "ready" | "stopping" };
  const previous = state.__omnirouteServerLifecycle;
  const fixture = createHealthzOnlyFixture();
  try {
    delete state.__omnirouteServerLifecycle;
    const alias = loadPinnedModule("src/app/readyz/route.ts", name => {
      if (name === "../healthz/route") return fixture.handler;
      throw new Error(`Unexpected readiness import: ${name}`);
    }) as { dynamic: string; GET(): Response; HEAD(): Response };
    expect(alias.dynamic).toBe("force-dynamic");
    expect(alias.GET).toBe(fixture.handler.GET);
    expect(alias.HEAD).toBe(fixture.handler.HEAD);
    for (const [phase, status, body] of [["starting", 503, "starting\n"], ["ready", 200, "ok\n"], ["stopping", 503, "stopping\n"]] as const) {
      if (phase === "ready") fixture.lifecycle.markServerReady();
      if (phase === "stopping") fixture.lifecycle.markServerStopping();
      const before = fixture.lagSamples();
      const head = alias.HEAD();
      expect(fixture.lagSamples()).toBe(before);
      const get = alias.GET();
      expect(fixture.lagSamples()).toBe(before + 1);
      for (const response of [get, head]) {
        expect(response.status).toBe(status);
        expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
        expect(response.headers.get("cache-control")).toBe("no-store");
        expect(response.headers.get("content-length")).toBe(String(body.length));
      }
      expect(head.body).toBeNull();
      const headBody = await head.text(), getBody = await get.text();
      expect(headBody).toBe("");
      expect(getBody).toBe(body);
      if (phase === "ready") {
        observations["HEAD /readyz"] = { before: { lagSamples: before }, after: { lagSamples: before }, result: { status: head.status, body: headBody } };
        observations["GET /readyz"] = { before: { lagSamples: before }, after: { lagSamples: before + 1 }, result: { status: get.status, body: getBody } };
      }
    }
  } finally {
    if (previous === undefined) delete state.__omnirouteServerLifecycle;
    else state.__omnirouteServerLifecycle = previous;
  }
});
