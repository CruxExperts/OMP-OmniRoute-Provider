import { afterAll, expect, test } from "bun:test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { operationContractTemplate, operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash, validateHealthIngressEvidence } from "../scripts/generate-contracts.ts";
import { invokeJsonAdapter } from "../src/admin/adapters.ts";
import { operationRequiresEffectEvidence, operationRequiresIngressEvidence, type OperationSourceContract } from "../src/admin/eligibility.ts";
import { createAdminExecutor } from "../src/admin/executor.ts";
import { getOperation, isSecretOutputField, canonicalizeJson, projectResponse } from "../src/admin/registry.ts";
import { dispatchResult } from "../src/admin/runtime.ts";
import { sqliteReadContract } from "../src/admin/source-sqlite-settings-usage-contracts.ts";
import { SQLITE_READ_IDENTITIES } from "../src/admin/source-sqlite-settings-usage-reads.ts";
import { SQLITE_INGRESS_SHA256, SQLITE_NATIVE_SHA256, validateSqliteReadEvidence, validateSqliteReadReferences } from "../scripts/sqlite-read-evidence.ts";
import { buildSqliteReadCandidate } from "../scripts/build-sqlite-read-candidate.ts";
import { validateFreshSqliteController, verifyFreshSqliteReads } from "../scripts/sqlite-read-fresh.ts";
import { fixtureRegistry } from "./fixtures/admin-qualification.fixture.ts";

const ids = ["GET /api/settings/database", "GET /api/settings/codex-wakeups", "GET /api/settings/pii", "GET /api/usage/call-logs/filters", "GET /api/usage/requests-by-provider-date", "GET /api/usage/utilization"];
const observed = new Map<string, unknown>();
const contract = (id: string) => sqliteReadContract(id, operationContractTemplate(id) as unknown as OperationSourceContract);
const descriptor = (id: string) => {
  const original = getOperation(id); if (!original) throw new Error("missing operation");
  const candidate = contract(id);
  return { ...original, ...candidate, mediaType: { request: null, response: candidate.response.mediaType }, coverage: { status: "invokable" as const, adapterId: "typed.fixture.sqlite-read", reason: null } };
};
afterAll(async () => {
  if (observed.size !== ids.length) return;
  const testId = "test/sqlite-read-candidates.test.ts", caseSha256 = testCaseSourceHash(testId);
  for (const id of ids) {
    const c = contract(id), binding = operationEvidenceBinding(id, c), path = outcomeArtifactPath(id);
    await mkdir(resolve(path, ".."), { recursive: true, mode: 0o700 });
    await writeFile(resolve(path), `${canonicalizeJson({ operationId: id, testId, caseSha256, binding, observation: observed.get(id) })}\n`, { mode: 0o600 });
    testOutcomeHash(id, testId, caseSha256, binding, c, path);
  }
});

test("SQLite read contracts match their source and require independent evidence", () => {
  for (const id of ids) {
    const [sha256, gitBlobSha] = SQLITE_READ_IDENTITIES[id]!;
    expect(getOperation(id)?.source).toMatchObject({sha256, gitBlobSha});
    expect(operationRequiresEffectEvidence(id)).toBe(true);
    expect(operationRequiresIngressEvidence(id)).toBe(true);
    const c = contract(id), binding = operationEvidenceBinding(id, c);
    expect(binding.sideEffect).toBe("lifecycle");
    expect(c.confirmation.required).toBe(true);
    expect(c.retry.allowed).toBe(false);
    expect(c.mutationSafety?.reconciliation.kind).toBe("unknown");
  }
  const [sha256, gitBlobSha] = SQLITE_READ_IDENTITIES[ids[3]!]!;
  expect(isSecretOutputField("apiKeyCount", 1, [], [], { operationId: ids[3]!, sha256, gitBlobSha })).toBe(false);
  expect(isSecretOutputField("apiKeyCount", "private", [], [], { operationId: ids[3]!, sha256, gitBlobSha })).toBe(true);
  expect(isSecretOutputField("apiKeyCount", 1, [], [], { operationId: ids[3]!, sha256: "0".repeat(64), gitBlobSha })).toBe(true);
  expect(projectResponse(descriptor(ids[3]!), { providers: ["private"], models: [], accounts: ["private"], apiKeys: [{ id: "secret" }], configuredKeys: [] })).toEqual({ providerCount: 1, modelCount: 0, accountCount: 1, apiKeyCount: 1, configuredKeyCount: 0 });
});

test("candidate inputs and credentials are limited to observed HTTP cases", () => {
  const dates = fixtureRegistry([descriptor(ids[4]!)]).require(ids[4]!);
  const utilization = fixtureRegistry([descriptor(ids[5]!)]).require(ids[5]!);
  expect(() => dates.validate({ query: { range: "all" } })).not.toThrow();
  expect(() => dates.validate({ query: { range: "30d" } })).toThrow();
  expect(() => dates.validate({ query: { range: "all", date: "2025-01-02" } })).toThrow();
  expect(() => utilization.validate({ query: { range: "24h" } })).not.toThrow();
  expect(() => utilization.validate({ query: { range: "1h" } })).toThrow();
  expect(() => utilization.validate({})).toThrow();
  for (const id of ids) {
    const policy = contract(id).auth.sourcePolicy;
    expect(policy.status === "qualified" && policy.alternatives).toEqual([{ kind: "dashboard-session" }]);
  }
});

test("registry adapters apply the closed projection for each synthetic response", async () => {
  const fixture = JSON.parse(await readFile(new URL("../provenance/qualification/sqlite-read-http-result-67cdb9bbfcc33ae75858ef47a457c7d0efeecbd6c67de263d1dc3e025a6ae43d.json", import.meta.url), "utf8"));
  const samples = [
    { logs: {}, backup: {}, cache: { password: "secret" }, retention: {}, aggregation: {}, optimization: {}, location: { databasePath: "/private" } },
    { tasks: [], runs: [] },
    { requestMaskingEnabled: false, responseSanitizationEnabled: false, availableTypes: Array(23).fill("private"), enabledTypes: null, customPatterns: [], stats: { secret: "private" } },
    { providers: ["private"], models: ["private"], accounts: ["private"], apiKeys: [{ id: "secret" }], configuredKeys: [] },
    { rows: [{ model: "private" }], range: "all", date: null },
    { timeRange: "24h", bucketSizeMinutes: 10, providers: ["private"], data: [{ email: "secret" }], connectionMeta: { private: {} } },
  ];
  for (const [index, id] of ids.entries()) {
    const adapter = fixtureRegistry([descriptor(id)]).require(id);
    expect(adapter.risk).toBe("lifecycle");
    expect(adapter.project(samples[index])).toEqual(fixture.cases[String(index)].seeded);
    expect(JSON.stringify(adapter.project(samples[index]))).not.toMatch(/private|secret/);
  }
});

test("evidence references reject substituted or absent capsules", () => {
  const effect = { artifact: `provenance/qualification/sqlite-read-native-${SQLITE_NATIVE_SHA256}.json`, sha256: SQLITE_NATIVE_SHA256 };
  const ingress = { artifact: `provenance/qualification/ingress-${SQLITE_INGRESS_SHA256}.json`, sha256: SQLITE_INGRESS_SHA256 };
  expect(() => validateSqliteReadReferences(effect, ingress)).not.toThrow();
  expect(() => validateSqliteReadReferences({ ...effect, sha256: "0".repeat(64) }, ingress)).toThrow();
  expect(() => validateSqliteReadReferences(effect, { ...ingress, artifact: "../outside.json" })).toThrow();
  expect(() => validateSqliteReadReferences(null, ingress)).toThrow();
});

test("retained source-bound native and HTTP evidence produces per-operation outcomes", async () => {
  expect(validateSqliteReadEvidence()).toEqual({ classification: "research-only", operations: 6, warmUtilization: "held" });
  const fixture = JSON.parse(await readFile(new URL("../provenance/qualification/sqlite-read-http-result-67cdb9bbfcc33ae75858ef47a457c7d0efeecbd6c67de263d1dc3e025a6ae43d.json", import.meta.url), "utf8"));
  for (const [index, id] of ids.entries()) {
    const row = fixture.cases[String(index)];
    expect(row.nativeColdMatched).toBe(true);
    expect(row.stateChecks.seeded).toBe(true);
    observed.set(id, { before: { relevantStateObserved: true }, after: { relevantStateUnchanged: true }, result: { status: row.seededStatus, body: row.seeded } });
  }
});

test("generator entrypoint requires the bound family evidence and no unobserved conditional HTTP media", () => {
  const effect = { artifact: `provenance/qualification/sqlite-read-native-${SQLITE_NATIVE_SHA256}.json`, sha256: SQLITE_NATIVE_SHA256 };
  const ingress = { artifact: `provenance/qualification/ingress-${SQLITE_INGRESS_SHA256}.json`, sha256: SQLITE_INGRESS_SHA256 };
  for (const id of ids) {
    const c = contract(id), binding = operationEvidenceBinding(id, c);
    const context = { contract: c, directOutcomePath: outcomeArtifactPath(id), nativeReference: effect };
    expect(() => validateHealthIngressEvidence(ingress, binding, id, [], context)).not.toThrow();
    expect(() => validateHealthIngressEvidence(ingress, binding, id, ["500"], context)).toThrow("conditional media");
    expect(() => validateHealthIngressEvidence(ingress, { ...binding, handlerSha256: "0".repeat(64) }, id, [], context)).toThrow("source binding");
    expect(() => validateHealthIngressEvidence(ingress, { ...binding, effectiveTreeSha256: "0".repeat(64) }, id, [], context)).toThrow("source binding");
    expect(() => validateHealthIngressEvidence(ingress, binding, id, [], { ...context, nativeReference: { ...effect, sha256: "0".repeat(64) } })).toThrow();
  }
});

test("candidate builder refuses output outside private task state", () => {
  expect(() => buildSqliteReadCandidate("/tmp/sqlite-read-candidate-not-owned")).toThrow("private task directory");
});

test("fresh replay fails closed on incomplete groups and controller drift", () => {
  expect(verifyFreshSqliteReads([], process.cwd())).toBe(0);
  expect(() => verifyFreshSqliteReads([{ operationId: ids[0], status: "verified" }], process.cwd())).toThrow("incomplete candidate group");
  const digest = "a".repeat(64);
  const expected = { producer: digest, driver: digest, native: digest, group: digest, result: digest };
  const controller = { schemaVersion: 1, backend: "rootless-podman", profile: "sqlite-read", group: "projections", manifest: "sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32", config: "sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680", platform: "linux/amd64", readonlyBind: true, readonlyRoot: true, uid: 1000, network: "none", memoryBytes: 4294967296, cpuQuota: 200000, isolatedNamespaceChecksPassed: true, removed: true, freshData: true, completed: true, producerSha256: digest, driverSha256: digest, nativeCapsuleSha256: digest, groupSha256: digest, resultSha256: digest };
  expect(() => validateFreshSqliteController(controller, expected)).not.toThrow();
  expect(() => validateFreshSqliteController({ ...controller, network: "host" }, expected)).toThrow();
  expect(() => validateFreshSqliteController({ ...controller, groupSha256: "b".repeat(64) }, expected)).toThrow();
  expect(() => validateFreshSqliteController({ ...controller, removed: false }, expected)).toThrow();
});

test("lifecycle executor hides synthetic upstream 500 body and never retries", async () => {
  const id = "GET /api/usage/requests-by-provider-date", registry = fixtureRegistry([descriptor(id)]);
  let requests = 0;
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch() { requests++; return Response.json({ error: "fixture-private-database-marker" }, { status: 500 }); } });
  const endpoint = `http://127.0.0.1:${server.port}`;
  const executor = createAdminExecutor({ registry, dispatch: async (request, context) => {
    const adapter = registry.require(request.operationId);
    const response = await invokeJsonAdapter({ descriptor: { ...adapter.descriptor, adapterId: adapter.adapterId }, endpoint: context.auth.endpoint, resolvedPath: request.path, queryParameters: request.queryParameters, ...(context.auth.credential ? { credential: context.auth.credential } : {}) });
    return dispatchResult(response, adapter.risk);
  } });
  try {
    executor.setAdminBinding({ profileId: "fixture", endpoint }, true);
    executor.bindCredential({ profileId: "fixture", endpoint, cookie: "auth_token=fixture" });
    const plan = await executor.plan(id, { query: { range: "all" } });
    expect((await executor.apply(plan.planId, { confirmed: false })).status).toBe("denied");
    expect(requests).toBe(0);
    const result = await executor.apply(plan.planId, { confirmed: true });
    expect(result.status).toBe("unknown");
    expect(JSON.stringify(result)).not.toContain("fixture-private-database-marker");
    await expect(executor.apply(plan.planId, { confirmed: true })).rejects.toMatchObject({ code: "plan-already-applied" });
    expect(requests).toBe(1);
  } finally { executor.shutdown(); server.stop(true); }
});
