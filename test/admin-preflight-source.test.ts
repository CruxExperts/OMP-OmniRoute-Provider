import { afterAll, expect, test } from "bun:test";
import { randomUUID, createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import profile from "./fixtures/ingress-cohorts/api-preflight.json";
import { createPinnedManagementAuthorization, readPinnedSource } from "./fixtures/pinned-handler.fixture.ts";
import { preflightContract } from "./fixtures/pinned-preflight-contract.fixture.ts";
import { preflightOperation } from "../src/admin/preflight-operations.ts";
import { operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from "../scripts/generate-contracts.ts";
import { canonicalizeJson } from "../src/admin/registry.ts";

const observations = new Map<string, { before: null; after: null; result: { status: number; body: null } }>();
afterAll(async () => {
  if (observations.size !== 142) return;
  const testId = "test/admin-preflight-source.test.ts", caseSha256 = testCaseSourceHash(testId);
  for (const operation of profile.operations) {
    const id = operation.operationId, observation = observations.get(id);
    if (!observation) throw new Error(`Missing source observation: ${id}`);
    const contract = preflightContract(id), binding = operationEvidenceBinding(id, contract), artifact = outcomeArtifactPath(id);
    await mkdir(resolve(artifact, ".."), { recursive: true, mode: 0o700 });
    await writeFile(resolve(artifact), `${canonicalizeJson({ operationId: id, testId, caseSha256, binding, observation })}\n`, { mode: 0o600 });
    testOutcomeHash(id, testId, caseSha256, binding, contract, artifact);
  }
});

test("each signed route is intercepted before authentication and handler dispatch", async () => {
  let authCalls = 0, handlerCalls = 0;
  const auth = createPinnedManagementAuthorization({
    isDashboardSession: () => { authCalls++; return false; }, verifyAccessToken: () => { authCalls++; return null; },
    validateApiKey: () => { authCalls++; return false; }, getApiKeyMetadata: () => { authCalls++; return null; },
  });
  for (const operation of profile.operations) {
    const entry = preflightOperation(operation.operationId);
    if (!entry) throw new Error(`Missing source identity: ${operation.operationId}`);
    expect(entry.source.file).toBe(operation.source);
    expect(createHash("sha256").update(readPinnedSource(operation.source)).digest("hex")).toBe(entry.source.sha256);
    for (const credential of [false, true]) {
      const headers = new Headers();
      if (credential) headers.set("authorization", `Bearer ${randomUUID()}`);
      const response = await auth.dispatch(new Request(`http://127.0.0.1${operation.path}`, { method: "OPTIONS", headers }),
        { centralAuthRequired: true, handlerAuthRequired: true }, async () => { handlerCalls++; return new Response(null, { status: 418 }); });
      expect(response.status).toBe(204);
      expect(await response.text()).toBe("");
      expect(response.headers.get("x-omniroute-route-class")).toBe(operation.routeClass);
    }
    observations.set(operation.operationId, { before: null, after: null, result: { status: 204, body: null } });
  }
  expect(authCalls).toBe(0);
  expect(handlerCalls).toBe(0);
}, 120_000);
