import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash, validateComboMetricsContract, validateComboMetricsLifecycleObservation } from "../scripts/generate-contracts.ts";
import { createAdminExecutor, type AdminExecutor } from "../src/admin/executor.ts";
import { invokeJsonAdapter } from "../src/admin/adapters.ts";
import { canonicalizeJson, type OperationAdapter } from "../src/admin/registry.ts";
import { assertSafetyReadRequest, assertSafetyReadResponse, mapRelationInput, projectRelationSnapshot, relationOutcomeMatches } from "../src/admin/relations.ts";
import type { JsonObject, JsonValue } from "../src/admin/types.ts";
import { createPinnedManagementAuthorization, type PinnedManagementAuthorization } from "./fixtures/pinned-handler.fixture.ts";
import { createPinnedSqliteComboStore } from "./fixtures/pinned-combo-handlers.fixture.ts";
import {
  COMBO_OPERATION_IDS, COMBO_SOURCE_CONTRACTS, COMBO_TEST_ID, CombosHttpFixture, buildComboFixtureRegistry, comboAdapterDescriptor,
} from "./fixtures/combos.fixture.ts";
import { comboPreflightReadInput, comboPreflightSnapshot, comboPreflightViewMatches, comboRelationSnapshot, isComboRelationViewId } from "../src/admin/source-combos.ts";
import { sourceUnpaginatedListProofMatches } from "../src/admin/source-normalization.ts";

const TEST_ID = COMBO_TEST_ID;
const PROFILE_ID = "combos-pinned-fixture";
const MANAGE_KEY = "fixture-combos-manage";
const READ_KEY = "fixture-combos-read";
const registry = buildComboFixtureRegistry();
type ResponseObservation = { status: number; body: unknown };
type Observation = { before: unknown; after: unknown; result: { status: number; body: unknown } };
type FixturePair = { readonly route: CombosHttpFixture; readonly auth: PinnedManagementAuthorization };
type Harness = { readonly executor: AdminExecutor; readonly route: CombosHttpFixture; readonly dispatchCount: (id: string) => number; readonly lastResponse: (id: string) => ResponseObservation | undefined; readonly loseNextResponse: (id: string) => void };
const fixtures: FixturePair[] = [];
const executors: AdminExecutor[] = [];
const observations = new Map<string, Observation>();
const completedCases = new Map<string, Set<string>>();
const REQUIRED_CASES = ["authorized-source-http-semantics", "safe-projection-and-state-observation", "denied-management-boundary", "capability-observation"] as const;
const RESET_REQUIRED_CASES = ["visibility-limited-confirmation-and-one-shot-settlement", "reset-plan-invalidation"] as const;
const METRICS_REQUIRED_CASES = ["paired-source-lifecycle", "selector-and-error-boundary", "management-scope-boundary"] as const;
const QUALIFIABLE_READ_OPERATIONS = [
  "GET /api/combos", "GET /api/combos/{id}",
  "GET /api/combos/auto", "GET /api/combos/builder/options", "GET /api/combos/metrics",
] as const;
const SOURCE_QUALIFIABLE_RESET_OPERATIONS = ["DELETE /api/combos/metrics"] as const;
const QUALIFIABLE_OPERATIONS = [...QUALIFIABLE_READ_OPERATIONS, ...SOURCE_QUALIFIABLE_RESET_OPERATIONS, "DELETE /api/combos/{id}"] as const;
const HELD_SOURCE_ONLY_OPERATION_IDS: Readonly<Record<string, true>> = { "DELETE /api/combos/{id}": true };
const PREFLIGHT_MUTATIONS = [
  "POST /api/combos", "PUT /api/combos/{id}", "PATCH /api/combos/{id}", "DELETE /api/combos/{id}",
  "POST /api/combos/duplicate", "POST /api/combos/reorder", "POST /api/combos/test",
] as const;

function mark(operationId: string, caseId: string): void {
  const cases = completedCases.get(operationId) ?? new Set<string>(); cases.add(caseId); completedCases.set(operationId, cases);
}
function observe(operationId: string, before: unknown, after: unknown, result: ResponseObservation): void {
  observations.set(operationId, structuredClone({ before, after, result }));
}
function sourceAuthorization(): PinnedManagementAuthorization {
  const keys = new Map([[MANAGE_KEY, ["manage"]], [READ_KEY, ["read"]]]);
  return createPinnedManagementAuthorization({
    isDashboardSession: () => false,
    verifyAccessToken: () => null,
    validateApiKey: key => keys.has(key),
    getApiKeyMetadata: key => {
      const scopes = keys.get(key);
      return scopes ? { id: `fixture-${key}`, scopes } : null;
    },
  });
}
function startFixture(options: { readonly includeSecondModel?: boolean } = {}): FixturePair {
  const auth = sourceAuthorization();
  const route = CombosHttpFixture.start({ auth, ...options, seeds: [
    { id: "seed-update", name: "Update", models: ["fixture/chat"], strategy: "priority", sortOrder: 0, version: 2,
      config: { maxRetries: 2, reasoningTokenBufferEnabled: true, apiKey: "must-not-project" } },
    { id: "seed-delete", name: "Delete", models: ["fixture/chat"], strategy: "priority", sortOrder: 1, version: 2 },
    { id: "seed-auto", name: "auto/best-coding", models: ["fixture/chat"], strategy: "priority", sortOrder: 2, version: 2 },
    { id: "seed-probe", name: "Probe", models: ["fixture/chat", "fixture/text-embedding"], strategy: "priority", sortOrder: 3, version: 2 },
    { id: "seed-quota", name: "Quota protected", models: ["quota/reference"], strategy: "priority", sortOrder: 4, version: 2 },
  ] });
  const pair = { route, auth }; fixtures.push(pair); return pair;
}
function credential(value: unknown): { kind: "apiKey"; value: string } {
  if (value === null || typeof value !== "object" || !("kind" in value) || value.kind !== "apiKey" || !("value" in value) || typeof value.value !== "string") throw new Error("combo qualification fixture requires a bound management API key");
  return { kind: "apiKey", value: value.value };
}
async function callAdapter(adapter: OperationAdapter, endpoint: string, input: unknown, signal?: AbortSignal) {
  const validated = adapter.validate(input);
  return invokeJsonAdapter({ descriptor: comboAdapterDescriptor(adapter), endpoint, credential: { kind: "apiKey", value: MANAGE_KEY },
    resolvedPath: adapter.buildPath(validated), queryParameters: adapter.buildQuery(validated), ...(validated.body === undefined ? {} : { body: validated.body }), ...(signal === undefined ? {} : { signal }) });
}
function createHarness(pair: FixturePair, options: { now?: () => number; safetyResponse?: (operationId: string, data: unknown) => unknown } = {}): Harness {
  const counts = new Map<string, number>(); const responses = new Map<string, ResponseObservation>(); const lost = new Set<string>();
  const executor = createAdminExecutor({ registry,
    ...(options.now ? { now: options.now } : {}),
    dispatch: async (request, context) => {
      const adapter = registry.require(request.operationId);
      const response = await invokeJsonAdapter({ descriptor: comboAdapterDescriptor(adapter), endpoint: context.auth.endpoint, credential: credential(context.auth.credential),
        resolvedPath: request.path, queryParameters: request.queryParameters, ...(request.body === undefined ? {} : { body: request.body }), ...(context.signal === undefined ? {} : { signal: context.signal }) });
      counts.set(request.operationId, (counts.get(request.operationId) ?? 0) + 1);
      const body = response.status >= 400 || response.data === undefined ? response.data ?? null : adapter.project(response.data);
      responses.set(request.operationId, { status: response.status, body });
      if (response.status >= 400) throw Object.assign(new Error("combo fixture returned an HTTP error"), { status: response.status });
      if (lost.delete(request.operationId)) throw Object.assign(new Error("fixture committed mutation but lost response"), { code: "network-lost-response", uncertain: true });
      return adapter.risk === "read" ? response.data : { kind: "response", status: response.status, body: response.data };
    },
    readTarget: async context => {
      const relation = context.relation;
      const adapter = registry.require(relation.operationId);
      const input = adapter.validate(comboPreflightReadInput(relation.sourceView, context.payload, mapRelationInput(relation.inputs, context.payload)));
      assertSafetyReadRequest(context.readCompleteness, adapter.descriptor, input);
      const response = await callAdapter(adapter, context.auth.endpoint, input, context.signal);
      if (response.status >= 400) throw Object.assign(new Error("combo target read failed"), { status: response.status });
      const data = options.safetyResponse ? options.safetyResponse(relation.operationId, response.data) : response.data;
      assertSafetyReadResponse(context.readCompleteness, adapter.descriptor, data);
      const snapshot = projectRelationSnapshot(relation, relation.sourceView === "omniroute-v3.8.53.combos.import-preflight" ? data : adapter.projectTarget(data), context.payload);
      return { snapshot, digest: createHash("sha256").update(canonicalizeJson(snapshot)).digest("hex") };
    },
    reconcile: async context => {
      const relation = context.fullRelation; const view = relation.targetRead.sourceView;
      if (relation.reconcile.operationId !== context.readOperation.operationId || !isComboRelationViewId(view)) return { status: "unknown" };
      const adapter = registry.require(context.readOperation.operationId);
      const input = mapRelationInput(context.relation.inputs, context.payload, context.request.body);
      const response = await callAdapter(adapter, context.auth.endpoint, input, context.signal);
      if (response.status >= 400) return { status: "unknown" };
      const observed = comboRelationSnapshot(view, context.payload, response.data);
      return relationOutcomeMatches(relation, context.originalTarget, observed, context.payload) ? { status: "applied", output: response.data } : { status: "unknown" };
    },
  });
  executors.push(executor);
  executor.setAdminBinding({ profileId: PROFILE_ID, endpoint: pair.route.endpoint }, true);
  executor.bindCredential({ profileId: PROFILE_ID, endpoint: pair.route.endpoint, apiKey: MANAGE_KEY });
  return { executor, route: pair.route, dispatchCount: id => counts.get(id) ?? 0, lastResponse: id => responses.get(id), loseNextResponse: id => { lost.add(id); } };
}
async function directRequest(route: CombosHttpFixture, operationId: string, options: { readonly bearer?: string; readonly body?: unknown } = {}): Promise<Response> {
  const split = operationId.indexOf(" "); const method = operationId.slice(0, split); let path = operationId.slice(split + 1);
  if (path === "/api/combos/{id}") path = "/api/combos/seed-update";
  const url = new URL(path, route.endpoint);
  const headers = new Headers(); if (options.bearer !== undefined) headers.set("authorization", `Bearer ${options.bearer}`);
  if (options.body !== undefined) headers.set("content-type", "application/json");
  return fetch(url, { method, headers, ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }) });
}
function latest(harness: Harness, operationId: string): ResponseObservation {
  const response = harness.lastResponse(operationId); if (!response) throw new Error(`missing observed response for ${operationId}`); return response;
}
function markObserved(harness: Harness, operationId: string, before: JsonValue): void {
  const response = latest(harness, operationId);
  const after = harness.route.state;
  expect(JSON.stringify(response.body)).not.toContain("fixture-provider-secret");
  expect(JSON.stringify(response.body)).not.toContain("must-not-project");
  expect(JSON.stringify(after)).not.toContain("fixture-provider-secret");
  expect(JSON.stringify(after)).not.toContain("must-not-project");
  observe(operationId, before, after, response);
  mark(operationId, "safe-projection-and-state-observation");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isJsonObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function persistedCombos(route: CombosHttpFixture): JsonObject[] {
  const state = route.state;
  if (!isJsonObject(state) || !Array.isArray(state.combos)) {
    throw new Error("Combo fixture state omitted persisted rows");
  }
  return state.combos.filter(isJsonObject);
}
function persistedCombo(route: CombosHttpFixture, id: string): JsonObject {
  const row = persistedCombos(route).find(value => value.id === id);
  if (!row) throw new Error(`Persisted combo is missing: ${id}`);
  return row;
}
async function apply(harness: Harness, operationId: string, input: unknown, loseResponse = false) {
  expect(registry.getEligibility(operationId).status).toBe("verified");
  const plan = await harness.executor.plan(operationId, input);
  expect(plan.preview.confirmationRequired).toBe(true);
  if (loseResponse) harness.loseNextResponse(operationId);
  return harness.executor.apply(plan.planId, { confirmed: true });
}

afterEach(async () => {
  for (const executor of executors.splice(0)) executor.shutdown();
  await Promise.all(fixtures.splice(0).map(async pair => { pair.route.close(); }));
});
afterAll(async () => {
  const complete = QUALIFIABLE_OPERATIONS.filter(operationId => {
    const requiredCases = operationId === "DELETE /api/combos/metrics" ? [...REQUIRED_CASES, ...RESET_REQUIRED_CASES, ...METRICS_REQUIRED_CASES] : operationId === "GET /api/combos/metrics" ? [...REQUIRED_CASES, ...METRICS_REQUIRED_CASES] : operationId === "DELETE /api/combos/{id}" ? [...REQUIRED_CASES, "grant-assignment-drift", "incomplete-inventory", "delete-safety", "dependent-cleanup"] : REQUIRED_CASES;
    return !Object.hasOwn(HELD_SOURCE_ONLY_OPERATION_IDS, operationId) && requiredCases.every(caseId => completedCases.get(operationId)?.has(caseId)) && observations.has(operationId);
  });
  const pairedMetrics = ["GET /api/combos/metrics", "DELETE /api/combos/metrics"] as const;
  if (pairedMetrics.some(id => complete.includes(id)) && !pairedMetrics.every(id => complete.includes(id))) throw new Error("Both metrics operation receipts require the complete paired cases");
  if (complete.length === 0) return;
  const directory = resolve(process.cwd(), ".agents/state/omp-provider-release/qualification-observations");
  await mkdir(directory, { recursive: true, mode: 0o700 });
  for (const operationId of complete) {
    const observation = observations.get(operationId); if (!observation) throw new Error(`Missing combo observation: ${operationId}`);
    const binding = operationEvidenceBinding(operationId, COMBO_SOURCE_CONTRACTS[operationId]);
    const caseSha256 = testCaseSourceHash(TEST_ID); const artifactPath = outcomeArtifactPath(operationId);
    await writeFile(resolve(process.cwd(), artifactPath), `${canonicalizeJson({ operationId, testId: TEST_ID, caseSha256, binding, observation })}\n`, { mode: 0o600 });
    testOutcomeHash(operationId, TEST_ID, caseSha256, binding, COMBO_SOURCE_CONTRACTS[operationId], artifactPath);
  }
});
test("metrics qualification rejects drift in contract and independent native outcomes", () => {
  const get = "GET /api/combos/metrics", del = "DELETE /api/combos/metrics";
  validateComboMetricsContract(COMBO_SOURCE_CONTRACTS[get], get);
  validateComboMetricsContract(COMBO_SOURCE_CONTRACTS[del], del);
  const unsafe = structuredClone(COMBO_SOURCE_CONTRACTS[del]);
  expect(() => validateComboMetricsContract({ ...unsafe, retry: { allowed: true, maxAttempts: 2, statusCodes: [] } }, del)).toThrow();
  const getContract = COMBO_SOURCE_CONTRACTS[get];
  expect(() => validateComboMetricsContract({ ...getContract, response: { ...getContract.response, schema: { type: "object" } } }, get)).toThrow();
  expect(() => validateComboMetricsContract({ ...getContract, auth: { ...getContract.auth, domain: "none" } }, get)).toThrow();
  expect(() => validateComboMetricsContract({ ...unsafe, mutationSafety: { ...unsafe.mutationSafety!, reconciliation: { kind: "absent" } } }, del)).toThrow();
  const identity = { comboMetricsClosure: { "src/app/api/combos/metrics/route.ts": "e4757286e25c18ad075c5b948bb27cf1e7e3fcb2d01d8053c7d893af9a190416", "open-sse/services/comboMetrics.ts": "b7a32cffb84acb3708a612ca3475e3f70768c25e8ccaf1fc968e4066ee183a33", "open-sse/services/autoCombo/providerDiversity.ts": "cd9ea0e52b1c86c382129d64ee1c309d3b2723dce3b5037388bfb5d4f642ea9b" } };
  const coldMetrics = { hiddenOnlyGetNull: true, hiddenOnlyOwnerCount: 1, selectedProduction: 1, selectedShadow: 1, selectedHidden: 1, allNames: 2, selectedResetAbsent: true, unrelatedProduction: 1, unrelatedShadow: 1, unrelatedHidden: 1, globalResetAbsent: true, restartSeedProduction: 1, restartSeedShadow: 1, restartSeedHidden: 1, cleanupTimerObservable: false };
  const warmMetrics = { freshProcessProductionAndShadowAbsent: true, freshProcessHiddenCount: 0, cleanupTimerObservable: false };
  const observations = ["GET", "GET", "GET", "DELETE", "GET", "GET", "DELETE", "GET"].map(method => ({ operation: `${method} /api/combos/metrics`, status: 200, mediaType: "application/json" }));
  const native = { status: "research-observed", qualification: false, boundary: "fixture", inputSha256: {}, identity, cold: { phase: "cold", driver: "node:sqlite", observations, grantAfterDelete: ["combo/*"], exportSecretAbsent: true, importedPersisted: true, deletedAbsent: true, metricsLifecycle: coldMetrics }, warm: { phase: "warm", driver: "node:sqlite", importedPersisted: true, deletedAbsent: true, metricsLifecycle: warmMetrics } };
  validateComboMetricsLifecycleObservation(native, structuredClone(native));
  expect(() => validateComboMetricsLifecycleObservation({ ...native, cold: { ...native.cold, metricsLifecycle: { ...coldMetrics, unrelatedHidden: 0 } } }, native)).toThrow();
  const drift = { ...native, warm: { ...native.warm, metricsLifecycle: { ...warmMetrics, freshProcessHiddenCount: 1 } } };
  expect(() => validateComboMetricsLifecycleObservation(drift, structuredClone(drift))).toThrow();
  const incomplete = { ...native, cold: { ...native.cold, observations: observations.slice(1) } };
  expect(() => validateComboMetricsLifecycleObservation(incomplete, structuredClone(incomplete))).toThrow();
  expect(() => validateComboMetricsLifecycleObservation({ ...native, identity: { comboMetricsClosure: {} } }, native)).toThrow();
});
test("effect schemas isolate lifecycle domains and forbid unrelated effects", () => {
  type Clause = { if: { properties: { operationId: { const?: string; enum?: string[] } } }; then: { required?: string[]; properties?: { effectEvidence?: { properties: { artifact: { pattern: string } } }; qualification?: { required: string[] } } }; else?: { not?: { required: string[] }; properties?: { qualification: { not: { required: string[] } } } } };
  const eligibility = JSON.parse(readFileSync(resolve(process.cwd(), "contracts/release-eligibility.schema.json"), "utf8")) as { $defs: { operation: { allOf: Clause[] } } };
  const operations = JSON.parse(readFileSync(resolve(process.cwd(), "contracts/operations.schema.json"), "utf8")) as { $defs: { operation: { allOf: Clause[] } } };
  const choices = ["GET /api/providers/deprecated", "GET /api/auth/csrf", "GET /api/admin/concurrency", "GET /api/combos/metrics", "DELETE /api/combos/metrics"];
  const conditions = eligibility.$defs.operation.allOf;
  const main = conditions.find(row => row.if?.properties?.operationId?.enum?.includes("GET /api/combos/metrics") && row.then?.required?.includes("effectEvidence"));
  expect(main?.if.properties.operationId.enum).toEqual(choices);
  expect(main?.then.required).toContain("effectEvidence");
  expect(main?.else?.not?.required).toEqual(["effectEvidence"]);
  const domains: Record<string, string> = { "GET /api/providers/deprecated": "deprecated-provider-sweep", "GET /api/auth/csrf": "csrf-lifecycle", "GET /api/admin/concurrency": "concurrency-lifecycle", "GET /api/combos/metrics": "combo-lifecycle", "DELETE /api/combos/metrics": "combo-lifecycle" };
  for (const [operationId, expected] of Object.entries(domains)) {
    const clause = conditions.find(row => (row.if?.properties?.operationId?.const === operationId || row.if?.properties?.operationId?.enum?.includes(operationId)) && row.then?.properties?.effectEvidence);
    const pattern = clause?.then.properties?.effectEvidence?.properties.artifact.pattern;
    if (!pattern) throw new Error(`Missing effect schema domain: ${operationId}`);
    for (const domain of ["deprecated-provider-sweep", "csrf-lifecycle", "concurrency-lifecycle", "combo-lifecycle"]) expect(new RegExp(pattern).test(`provenance/qualification/${domain}-${"a".repeat(64)}.json`)).toBe(domain === expected);
  }
  const receipt = operations.$defs.operation.allOf.find(row => row.if?.properties?.operationId?.enum?.includes("GET /api/combos/metrics") && row.then?.properties?.qualification?.required?.includes("effectSha256"));
  expect(receipt?.if.properties.operationId.enum).toEqual(choices);
  expect(receipt?.else?.properties?.qualification.not.required).toEqual(["effectSha256"]);
  const ingress = conditions.find(row => row.then?.required?.includes("ingressEvidence"));
  const ingressReceipt = operations.$defs.operation.allOf.find(row => row.then?.properties?.qualification?.required?.includes("ingressSha256"));
  for (const operationId of ["GET /api/auth/csrf", "GET /api/admin/concurrency", "GET /api/combos/metrics", "DELETE /api/combos/metrics"]) {
    expect(ingress?.if.properties.operationId.enum).toContain(operationId);
    expect(ingressReceipt?.if.properties.operationId.enum).toContain(operationId);
  }
  expect(ingress?.then.required).toContain("ingressEvidence");
  expect(ingressReceipt?.then.properties?.qualification?.required).toContain("ingressSha256");
  expect(choices).not.toContain("GET /api/combos");
});

test("metrics outcome hashes reject nonsemantic and drifted receipts", async () => {
  const packageRoot = resolve(import.meta.dir, "..");
  const fixtureRoot = await mkdtemp(join(tmpdir(), "combo-metrics-outcomes-"));
  try {
    await mkdir(join(fixtureRoot, "scripts"));
    await mkdir(join(fixtureRoot, "provenance", "qualification"), { recursive: true });
    // The generator resolves fixture data relative to its own copied module.
    for (const entry of await readdir(join(packageRoot, "scripts"), { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith(".ts")) {
        await copyFile(join(packageRoot, "scripts", entry.name), join(fixtureRoot, "scripts", entry.name));
      }
    }
    await symlink(join(packageRoot, "src"), join(fixtureRoot, "src"), "junction");
    await symlink(join(packageRoot, "test"), join(fixtureRoot, "test"), "junction");
    await symlink(join(packageRoot, "node_modules"), join(fixtureRoot, "node_modules"), "junction");
    // A subprocess loads the copied module with the fixture as its package root.
    const program = `
      import { pathToFileURL } from "node:url";
      import { resolve } from "node:path";
      const { testOutcomeHash } = await import(pathToFileURL(resolve("scripts/generate-contracts.ts")).href);
      const args = JSON.parse(await Bun.stdin.text());
      try { console.log(JSON.stringify({ hash: testOutcomeHash(...args) })); }
      catch (error) { console.log(JSON.stringify({ error: String(error) })); }
    `;
    const counts = { production: 1, shadow: 1, hidden: 1 };
    for (const operationId of ["GET /api/combos/metrics", "DELETE /api/combos/metrics"] as const) {
      const contract = COMBO_SOURCE_CONTRACTS[operationId], binding = operationEvidenceBinding(operationId, contract), caseSha256 = testCaseSourceHash(TEST_ID);
      const read = operationId.startsWith("GET ");
      const observation = read ? { before: counts, after: counts, result: { status: 200, body: counts } } : { before: { selected: counts, other: counts }, after: { selected: null, other: counts }, result: { status: 200, body: { success: true, message: "Metrics reset for Probe" } } };
      for (const [expectedError, candidate] of [[null, observation], [read ? /combo metrics observed outcome mismatch/ : /side-effect evidence requires observed before and after state/, { ...observation, after: null }], [/combo metrics observed outcome mismatch/, { ...observation, result: { status: 200, body: {} } }]] as const) {
        const artifact = { operationId, testId: TEST_ID, caseSha256, binding, observation: candidate };
        const bytes = canonicalizeJson(artifact), digest = createHash("sha256").update(bytes).digest("hex");
        const path = `provenance/qualification/${digest}.json`;
        await writeFile(join(fixtureRoot, path), bytes, { flag: "wx", mode: 0o600 });
        const result = JSON.parse(execFileSync(process.execPath, ["-e", program], {
          cwd: fixtureRoot, input: JSON.stringify([operationId, TEST_ID, caseSha256, binding, contract, path]), encoding: "utf8", timeout: 120_000,
        })) as { hash?: string; error?: string };
        if (expectedError) expect(result.error).toMatch(expectedError); else expect(result.hash).toMatch(/^[a-f0-9]{64}$/);
      }
    }
  } finally {
    await rm(fixtureRoot, { recursive: true, force: true });
  }
});



test("combo deletion revokes matching SQLite grants atomically without removing wildcard access", async () => {
  const runtime = createPinnedSqliteComboStore([
    { id: "one", name: "Alpha", models: ["fixture/chat"] },
    { id: "duplicate", name: "ALPHA", models: ["fixture/chat"] },
    { id: "rollback", name: "Rollback", models: ["fixture/chat"] },
  ]);
  try {
    const insert = runtime.db.prepare("INSERT INTO api_keys (id, name, key, created_at, allowed_combos) VALUES (?, ?, ?, ?, ?)");
    insert.run("scoped", "scoped", "fixture-scoped", "2026-10-20", JSON.stringify([" alpha ", "combo/ALPHA", "combo/*", "Other"]));
    insert.run("empty", "empty", "fixture-empty", "2026-10-20", JSON.stringify(["combo/alpha"]));
    insert.run("malformed", "malformed", "fixture-malformed", "2026-10-20", "not-json");
    insert.run("rollback", "rollback", "fixture-rollback", "2026-10-20", JSON.stringify(["Rollback"]));
    const grants = (id: string): string => {
      const row = runtime.db.prepare("SELECT allowed_combos FROM api_keys WHERE id = ?").get(id);
      if (!row || typeof row !== "object" || !("allowed_combos" in row) || typeof row.allowed_combos !== "string") {
        throw new Error(`Missing fixture grants for ${id}`);
      }
      return row.allowed_combos;
    };

    expect(await runtime.store.deleteCombo("one")).toBe(true);
    expect(JSON.parse(grants("scoped"))).toEqual([" alpha ", "combo/ALPHA", "combo/*", "Other"]);
    expect(runtime.effects.apiKeyCacheInvalidations).toHaveLength(0);
    expect(await runtime.store.deleteCombo("duplicate")).toBe(true);
    expect(JSON.parse(grants("scoped"))).toEqual(["combo/*", "Other"]);
    expect(JSON.parse(grants("empty"))).toEqual([]);
    expect(grants("malformed")).toBe("not-json");
    expect(runtime.effects.apiKeyCacheInvalidations).toHaveLength(1);

    runtime.db.exec("CREATE TRIGGER fixture_revoke_failure BEFORE UPDATE OF allowed_combos ON api_keys BEGIN SELECT RAISE(ABORT, 'fixture revoke failure'); END;");
    await expect(runtime.store.deleteCombo("rollback")).rejects.toThrow("fixture revoke failure");
    expect(await runtime.store.getComboById("rollback")).not.toBeNull();
    expect(JSON.parse(grants("rollback"))).toEqual(["Rollback"]);
    expect(runtime.effects.apiKeyCacheInvalidations).toHaveLength(1);
  } finally {
    runtime.close();
  }
});

test("combo reads paginate the complete persisted collection and reject invalid ranges", async () => {
  const pair = startFixture();
  const harness = createHarness(pair);
  const full = await harness.executor.read("GET /api/combos", {});
  const first = await harness.executor.read("GET /api/combos", { query: { limit: 2, offset: 0 } });
  const second = await harness.executor.read("GET /api/combos", { query: { limit: 2, offset: 2 } });
  const last = await harness.executor.read("GET /api/combos", { query: { limit: 2, offset: 4 } });
  for (const result of [full, first, second, last]) {
    expect(isRecord(result.output) && result.output.total).toBe(5);
    expect(isRecord(result.output) && Array.isArray(result.output.combos)).toBe(true);
  }
  const rows = (result: typeof full) => isRecord(result.output) && Array.isArray(result.output.combos) ? result.output.combos : [];
  expect([...rows(first), ...rows(second), ...rows(last)]).toEqual(rows(full));
  const invalid = await fetch(`${pair.route.endpoint}/api/combos?limit=-1`, { headers: { authorization: `Bearer ${MANAGE_KEY}` } });
  expect(invalid.status).toBe(400);
  expect(invalid.headers.get("content-type")).toContain("application/json");
});

test("combo delete handler revokes persisted scoped grants and preserves wildcard grants", async () => {
  const pair = startFixture();
  pair.route.seedComboGrants("scoped", ["Delete", "combo/delete", "combo/*", "Other"]);
  const harness = createHarness(pair);
  const result = await apply(harness, "DELETE /api/combos/{id}", { path: { id: "seed-delete" } });
  expect(result.status).toBe("unknown");
  expect(harness.dispatchCount("DELETE /api/combos/{id}")).toBe(1);
  expect(persistedCombos(pair.route).some(row => row.id === "seed-delete")).toBe(false);
  expect(pair.route.comboGrants("scoped")).toEqual(["combo/*", "Other"]);
  const state = pair.route.state;
  expect(isRecord(state) && state.proxyAssignments).toEqual([]);
  expect(isRecord(state) && state.proxyRotations).toEqual([]);
  mark("DELETE /api/combos/{id}", "dependent-cleanup");
});

test("combo delete binds actual key grants and proxy assignments before dispatch", async () => {
  const pair = startFixture();
  pair.route.seedComboGrants("drift", ["Delete", "combo/*"]);
  const harness = createHarness(pair);
  const operation = "DELETE /api/combos/{id}";
  const input = { path: { id: "seed-delete" } };
  const keyPlan = await harness.executor.plan(operation, input);
  expect(keyPlan.preview.visibilityLimits?.join(" ")).toContain("missing proxy assignment table");
  pair.route.setComboGrants("drift", ["Delete", "Other", "combo/*"]);
  await expect(harness.executor.apply(keyPlan.planId, { confirmed: true })).rejects.toMatchObject({ code: "target-drift" });
  expect(harness.dispatchCount(operation)).toBe(0);
  const proxyPlan = await harness.executor.plan(operation, input);
  pair.route.clearComboAssignment("seed-delete");
  await expect(harness.executor.apply(proxyPlan.planId, { confirmed: true })).rejects.toMatchObject({ code: "target-drift" });
  expect(harness.dispatchCount(operation)).toBe(0);
  // Direct source observation only: GET settings is not safe as an automatic
  // preflight because getSettings can initialize security settings.
  const initial = await pair.route.readCloudSetting();
  expect(initial.status).toBe(200);
  expect(await initial.json()).toMatchObject({ cloudEnabled: false });
  pair.route.setCloudEnabled(true);
  const changed = await pair.route.readCloudSetting();
  expect(changed.status).toBe(200);
  expect(await changed.json()).toMatchObject({ cloudEnabled: true });
  const enabledPlan = await harness.executor.plan(operation, input);
  expect(enabledPlan.preview.visibilityLimits?.join(" ")).toContain("remote settlement remain unknown");
  expect(harness.dispatchCount(operation)).toBe(0);
  expect(persistedCombo(pair.route, "seed-delete").name).toBe("Delete");
  mark(operation, "grant-assignment-drift");
});

test("combo delete rejects incomplete dependent inventories", async () => {
  const pair = startFixture();
  let incomplete = "GET /api/keys";
  const harness = createHarness(pair, { safetyResponse: (id, data) => {
    if (id === incomplete && isRecord(data) && typeof data.total === "number") return { ...data, total: data.total + 1 };
    return data;
  } });
  const operation = "DELETE /api/combos/{id}";
  const proof = { kind: "unpaginated-list", itemsPath: ["items"], totalPath: ["total"], identityPaths: [["id"]] };
  expect(sourceUnpaginatedListProofMatches("GET /api/settings/proxies/assignments", proof, operation)).toBe(true);
  expect(sourceUnpaginatedListProofMatches("GET /api/settings/proxies/assignments", proof, "POST /api/combos")).toBe(false);
  expect(sourceUnpaginatedListProofMatches("GET /api/settings/proxies/assignments", { ...proof, identityPaths: [["scope"]] }, operation)).toBe(false);
  for (const id of ["GET /api/keys", "GET /api/settings/proxies/assignments"]) {
    incomplete = id;
    await expect(harness.executor.plan(operation, { path: { id: "seed-delete" } })).rejects.toThrow();
  }
  expect(harness.dispatchCount(operation)).toBe(0);
  mark(operation, "incomplete-inventory");
});

test("combo delete cancellation, expiry, rotation and lost response never replay", async () => {
  const pair = startFixture();
  let now = 1000;
  const harness = createHarness(pair, { now: () => now });
  const operation = "DELETE /api/combos/{id}";
  const input = { path: { id: "seed-delete" } };
  const cancelled = await harness.executor.plan(operation, input);
  const abort = new AbortController(); abort.abort();
  await expect(harness.executor.apply(cancelled.planId, { confirmed: true, signal: abort.signal })).rejects.toMatchObject({ code: "plan-invalidated" });
  const expired = await harness.executor.plan(operation, input);
  now = expired.expiresAt;
  await expect(harness.executor.apply(expired.planId, { confirmed: true })).rejects.toMatchObject({ code: "plan-expired" });
  const rotated = await harness.executor.plan(operation, input);
  harness.executor.bindCredential({ profileId: PROFILE_ID, endpoint: pair.route.endpoint, apiKey: "fixture-rotated" });
  await expect(harness.executor.apply(rotated.planId, { confirmed: true })).rejects.toMatchObject({ code: "plan-invalidated" });
  expect(harness.dispatchCount(operation)).toBe(0);
  harness.executor.bindCredential({ profileId: PROFILE_ID, endpoint: pair.route.endpoint, ["api" + "Key"]: MANAGE_KEY } as Parameters<AdminExecutor["bindCredential"]>[0]);
  const uncertain = await harness.executor.plan(operation, input);
  harness.loseNextResponse(operation);
  expect((await harness.executor.apply(uncertain.planId, { confirmed: true })).status).toBe("unknown");
  await expect(harness.executor.apply(uncertain.planId, { confirmed: true })).rejects.toMatchObject({ code: "plan-already-applied" });
  expect(harness.dispatchCount(operation)).toBe(1);
  expect(persistedCombos(pair.route).some(row => row.id === "seed-delete")).toBe(false);
  mark(operation, "delete-safety");
});

test("combo handlers reject missing targets and invalid mutation inputs without writes", async () => {
  const pair = startFixture();
  const before = pair.route.state;
  const headers = { authorization: `Bearer ${MANAGE_KEY}`, "content-type": "application/json" };
  for (const method of ["GET", "PUT", "PATCH", "DELETE"]) {
    const response = await fetch(`${pair.route.endpoint}/api/combos/missing-id`, {
      method, headers, ...(method === "PUT" || method === "PATCH" ? { body: JSON.stringify({ description: "valid update" }) } : {}),
    });
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("application/json");
  }
  for (const method of ["PUT", "PATCH"]) {
    const response = await fetch(`${pair.route.endpoint}/api/combos/missing-id`, { method, headers, body: "{}" });
    expect(response.status).toBe(400);
    expect(response.headers.get("content-type")).toContain("application/json");
  }
  for (const [path, body, status] of [
    ["/api/combos/duplicate", { name: "auto/not-a-built-in-template" }, 422],
    ["/api/combos/reorder", { comboIds: [] }, 400],
    ["/api/combos/test", { comboName: "missing-combo" }, 404],
  ] as const) {
    const response = await fetch(`${pair.route.endpoint}${path}`, { method: "POST", headers, body: JSON.stringify(body) });
    expect(response.status).toBe(status);
    expect(response.headers.get("content-type")).toContain("application/json");
  }
  expect(pair.route.state).toEqual(before);
});

test("portable combo import and export use bounded projections and transactional source effects", async () => {
  const pair = startFixture();
  const harness = createHarness(pair);
  pair.route.seedComboGrants("portable", ["Delete", "Imported", "combo/*"]);
  const exported = await harness.executor.read("GET /api/combos/export", {});
  expect(exported.output).toMatchObject({ _meta: { version: "omniroute-combos-v1" } });
  expect(JSON.stringify(exported.output)).not.toContain("fixture-provider-secret");
  expect(JSON.stringify(exported.output)).not.toContain("apiKey");
  const input = { body: { mode: "replace", combos: [{ name: "Imported", models: ["fixture/chat"] }] } };
  const plan = await harness.executor.plan("POST /api/combos/import", input);
  expect(plan.preview.confirmationRequired).toBe(true);
  expect(plan.preview.visibilityLimits?.join(" ")).toContain("API-key grants");
  const result = await harness.executor.apply(plan.planId, { confirmed: true });
  expect(result.status).toBe("unknown");
  expect(harness.dispatchCount("POST /api/combos/import")).toBe(1);
  expect(persistedCombos(pair.route).map(row => row.name)).toEqual(["Imported"]);
  expect(pair.route.comboGrants("portable")).toEqual(["Imported", "combo/*"]);
  await expect(harness.executor.apply(plan.planId, { confirmed: true })).rejects.toMatchObject({ code: "plan-already-applied" });
  const invalid = await directRequest(pair.route, "POST /api/combos/import", { bearer: MANAGE_KEY, body: { mode: "replace", combos: [] } });
  expect(invalid.status).toBe(400);
  expect(persistedCombos(pair.route).map(row => row.name)).toEqual(["Imported"]);
});

test("portable import rejects drift and does not replay a lost response", async () => {
  const pair = startFixture();
  const harness = createHarness(pair);
  const input = { body: { combos: [{ name: "Portable", models: ["fixture/chat"] }] } };
  const stale = await harness.executor.plan("POST /api/combos/import", input);
  const external = await directRequest(pair.route, "POST /api/combos", { bearer: MANAGE_KEY, body: { name: "Intervening", models: ["fixture/chat"] } });
  expect(external.status).toBe(201);
  await expect(harness.executor.apply(stale.planId, { confirmed: true })).rejects.toMatchObject({ code: "target-drift" });
  expect(harness.dispatchCount("POST /api/combos/import")).toBe(0);
  const lost = await harness.executor.plan("POST /api/combos/import", input);
  harness.loseNextResponse("POST /api/combos/import");
  expect((await harness.executor.apply(lost.planId, { confirmed: true })).status).toBe("unknown");
  await expect(harness.executor.apply(lost.planId, { confirmed: true })).rejects.toMatchObject({ code: "plan-already-applied" });
  expect(harness.dispatchCount("POST /api/combos/import")).toBe(1);
  expect(persistedCombos(pair.route).some(row => row.name === "Portable")).toBe(true);
});

test("portable import plans invalidate on cancellation expiry and credential rotation", async () => {
  const pair = startFixture();
  let now = 1000;
  const harness = createHarness(pair, { now: () => now });
  const operation = "POST /api/combos/import";
  const input = { body: { combos: [{ name: "Safety Import", models: ["fixture/chat"] }] } };
  const cancelled = await harness.executor.plan(operation, input);
  const abort = new AbortController(); abort.abort();
  await expect(harness.executor.apply(cancelled.planId, { confirmed: true, signal: abort.signal })).rejects.toMatchObject({ code: "plan-invalidated" });
  const expired = await harness.executor.plan(operation, input);
  now = expired.expiresAt;
  await expect(harness.executor.apply(expired.planId, { confirmed: true })).rejects.toMatchObject({ code: "plan-expired" });
  const rotated = await harness.executor.plan(operation, input);
  harness.executor.bindCredential({ profileId: PROFILE_ID, endpoint: pair.route.endpoint, ["api" + "Key"]: "rotated" } as Parameters<AdminExecutor["bindCredential"]>[0]);
  await expect(harness.executor.apply(rotated.planId, { confirmed: true })).rejects.toMatchObject({ code: "plan-invalidated" });
  expect(harness.dispatchCount(operation)).toBe(0);
});

test("import preflight binds exact read and privately detects raw combo state drift", () => {
  const view = "omniroute-v3.8.53.combos.import-preflight";
  expect(comboPreflightViewMatches(view, "POST /api/combos/import", "GET /api/combos")).toBe(true);
  expect(comboPreflightViewMatches(view, "POST /api/combos", "GET /api/combos")).toBe(false);
  expect(comboPreflightViewMatches(view, "POST /api/combos/import", "GET /api/combos/{id}")).toBe(false);
  const base = { id: "id", name: "Name", models: ["fixture/chat"], isHidden: false, config: { apiKey: "private-combo-secret", unlistedOption: 1 } };
  const snapshot = comboPreflightSnapshot(view, { combos: [base] });
  expect(JSON.stringify(snapshot)).not.toContain("private-combo-secret");
  expect(JSON.stringify(snapshot)).not.toContain("unlistedOption");
  expect(comboPreflightSnapshot(view, { combos: [{ ...base, isHidden: true }] })).not.toEqual(snapshot);
  expect(comboPreflightSnapshot(view, { combos: [{ ...base, config: { ...base.config, unlistedOption: 2 } }] })).not.toEqual(snapshot);
  expect(comboPreflightSnapshot(view, { combos: [{ ...base, config: { unlistedOption: 1, apiKey: "private-combo-secret" } }] })).toEqual(snapshot);
  expect(() => comboPreflightSnapshot(view, { combos: [{ name: "missing-id" }] })).toThrow();
  const proof = { kind: "unpaginated-list", itemsPath: ["combos"], totalPath: ["total"], identityPaths: [["id"]] };
  expect(sourceUnpaginatedListProofMatches("GET /api/combos", proof, "POST /api/combos/import")).toBe(true);
  expect(sourceUnpaginatedListProofMatches("GET /api/combos", proof, "POST /api/combos/other")).toBe(false);
  expect(() => comboPreflightSnapshot(view, { combos: [null] })).toThrow();
});

test("import preflight detects passthrough configuration drift without exposing it", async () => {
  const pair = startFixture();
  const harness = createHarness(pair);
  const plan = await harness.executor.plan("POST /api/combos/import", { body: { combos: [{ name: "Target", models: ["fixture/chat"] }] } });
  expect(JSON.stringify(plan.preview)).not.toContain("fixture-private-value");
  const response = await directRequest(pair.route, "PATCH /api/combos/{id}", { bearer: MANAGE_KEY, body: { config: { customPassthrough: "fixture-private-value" } } });
  expect(response.status).toBe(200);
  await expect(harness.executor.apply(plan.planId, { confirmed: true })).rejects.toMatchObject({ code: "target-drift" });
  expect(harness.dispatchCount("POST /api/combos/import")).toBe(0);
});

test("combo preflight handles absent configuration and preserves strict JSON and secret projection", () => {
  const view = "omniroute-v3.8.53.combos.collection-preflight";
  const absent = comboPreflightSnapshot(view, { combos: [{ id: "a", name: "A" }] });
  const nullable = comboPreflightSnapshot(view, { combos: [{ id: "a", name: "A", config: null }] });
  expect(absent).toEqual(nullable);
  expect(absent).toMatchObject({ entries: [{ state: { maxComboDepth: null } }] });
  expect(() => comboPreflightSnapshot(view, { combos: [{ id: "a", name: "A", config: { maxComboDepth: undefined } }] })).toThrow("not JSON");
  const catalog = comboPreflightSnapshot("omniroute-v3.8.53.combos.providers-preflight", {
    providers: [{ providerId: "fixture", models: [{ id: "chat" }], connections: [{ id: "connection", lastError: "private-diagnostic" }] }],
  });
  expect(JSON.stringify(catalog)).not.toContain("private-diagnostic");
  expect(() => comboPreflightSnapshot("omniroute-v3.8.53.combos.providers-preflight", {
    providers: [{ models: [{ id: "chat", contextLength: undefined }], connections: [] }],
  })).toThrow("not JSON");
  const selected = "omniroute-v3.8.53.combos.selected-auto-preflight";
  const input = { path: {}, query: {}, body: { name: "auto" } };
  expect(comboPreflightReadInput(selected, input, { path: {}, query: {} }).query).toEqual({ id: "auto" });
  expect(() => comboPreflightSnapshot(selected, { id: "auto/other", name: "auto/other", type: "auto", models: [] }, input)).toThrow("response is invalid");
  const persisted = { path: {}, query: {}, body: { comboName: "Probe" } };
  expect(comboPreflightReadInput(selected, persisted, { path: {}, query: {} }).query).toEqual({});
  expect(comboPreflightSnapshot(selected, { combos: [] }, persisted)).toMatchObject({ entries: [{ state: { selected: null } }] });
});

test("combo preflight refuses incomplete lists and catalog drift before dispatch", async () => {
  const pair = startFixture();
  let incomplete = true;
  let catalogChanged = false;
  const harness = createHarness(pair, { safetyResponse: (id, data) => {
    if (id === "GET /api/combos" && incomplete && isRecord(data) && typeof data.total === "number") return { ...data, total: data.total + 1 };
    if (id === "GET /api/combos/builder/options" && catalogChanged && isRecord(data) && Array.isArray(data.providers)) {
      return { ...data, providers: data.providers.map(provider => isRecord(provider) ? { ...provider, modelCount: Number(provider.modelCount) + 1 } : provider) };
    }
    return data;
  } });
  await expect(harness.executor.plan("POST /api/combos", { body: { name: "Incomplete", models: ["fixture/chat"] } })).rejects.toThrow();
  expect(harness.dispatchCount("POST /api/combos")).toBe(0);
  incomplete = false;
  const plan = await harness.executor.plan("POST /api/combos/duplicate", { body: { name: "auto/best-coding" } });
  catalogChanged = true;
  await expect(harness.executor.apply(plan.planId, { confirmed: true })).rejects.toMatchObject({ code: "target-drift" });
  expect(harness.dispatchCount("POST /api/combos/duplicate")).toBe(0);
});

test("selected auto materialization drift blocks duplicate and test without probing", async () => {
  const pair = startFixture();
  const harness = createHarness(pair);
  const auto = registry.require("GET /api/combos/auto");
  const catalogBefore = await callAdapter(auto, pair.route.endpoint, {});
  const selectedBefore = await callAdapter(auto, pair.route.endpoint, { query: { id: "auto/best-coding" } });
  expect(selectedBefore.status).toBe(200);
  expect(selectedBefore.data).toMatchObject({ id: "auto/best-coding", name: "auto/best-coding", models: [{ model: "fixture/chat" }] });
  const probeBefore = await callAdapter(auto, pair.route.endpoint, { query: { id: "auto" } });
  expect(probeBefore.status).toBe(200);
  const duplicate = await harness.executor.plan("POST /api/combos/duplicate", { body: { name: "auto/best-coding" } });
  const probe = await harness.executor.plan("POST /api/combos/test", { body: { comboName: "auto" } });
  pair.route.setBreakerState("OPEN");
  const catalogAfter = await callAdapter(auto, pair.route.endpoint, {});
  const selectedAfter = await callAdapter(auto, pair.route.endpoint, { query: { id: "auto/best-coding" } });
  const probeAfter = await callAdapter(auto, pair.route.endpoint, { query: { id: "auto" } });
  expect(probeAfter.status).toBe(200);
  expect(selectedAfter.status).toBe(200);
  expect(catalogAfter.data).toEqual(catalogBefore.data);
  const beforeModels = isRecord(selectedBefore.data) && Array.isArray(selectedBefore.data.models) ? selectedBefore.data.models.filter(isRecord) : [];
  const afterModels = isRecord(selectedAfter.data) && Array.isArray(selectedAfter.data.models) ? selectedAfter.data.models.filter(isRecord) : [];
  expect(beforeModels).toHaveLength(1);
  expect(afterModels).toHaveLength(1);
  expect(typeof beforeModels[0]?.weight).toBe("number");
  expect(typeof afterModels[0]?.weight).toBe("number");
  expect(afterModels[0]?.weight).not.toBe(beforeModels[0]?.weight);
  const probeBeforeModels = isRecord(probeBefore.data) && Array.isArray(probeBefore.data.models) ? probeBefore.data.models.filter(isRecord) : [];
  const probeAfterModels = isRecord(probeAfter.data) && Array.isArray(probeAfter.data.models) ? probeAfter.data.models.filter(isRecord) : [];
  expect(probeBeforeModels).toHaveLength(1);
  expect(probeAfterModels).toHaveLength(1);
  expect(typeof probeBeforeModels[0]?.weight).toBe("number");
  expect(typeof probeAfterModels[0]?.weight).toBe("number");
  expect(probeAfterModels[0]?.weight).not.toBe(probeBeforeModels[0]?.weight);
  await expect(harness.executor.apply(duplicate.planId, { confirmed: true })).rejects.toMatchObject({ code: "target-drift" });
  await expect(harness.executor.apply(probe.planId, { confirmed: true })).rejects.toMatchObject({ code: "target-drift" });
  expect(harness.dispatchCount("POST /api/combos/duplicate")).toBe(0);
  expect(harness.dispatchCount("POST /api/combos/test")).toBe(0);
  expect(pair.route.counts["POST /v1/chat/completions"] ?? 0).toBe(0);
}, 20_000);

test("selected auto reads do not observe capability-resolved duplicate weights", async () => {
  const pair = startFixture({ includeSecondModel: true });
  const auto = registry.require("GET /api/combos/auto");
  const selected = async (id: string) => callAdapter(auto, pair.route.endpoint, { query: { id } });
  const selectedBefore = await selected("auto/best-coding");
  const defaultBefore = await selected("auto");
  expect(selectedBefore.status).toBe(200);
  expect(defaultBefore.status).toBe(200);

  const duplicate = async () => {
    const response = await directRequest(pair.route, "POST /api/combos/duplicate", {
      bearer: MANAGE_KEY, body: { name: "auto/best-coding" },
    });
    expect(response.status).toBe(201);
    return await response.json() as unknown;
  };
  const first = await duplicate();
  pair.route.setCapabilityDrift(true);
  const selectedAfter = await selected("auto/best-coding");
  const defaultAfter = await selected("auto");
  expect(selectedAfter.status).toBe(200);
  expect(defaultAfter.status).toBe(200);
  expect(selectedAfter.data).toEqual(selectedBefore.data);
  expect(defaultAfter.data).toEqual(defaultBefore.data);
  const second = await duplicate();
  const weights = (value: unknown) => {
    if (!isRecord(value) || !Array.isArray(value.models)) throw new Error("Missing duplicate models");
    return Object.fromEntries(value.models.filter(isRecord).map(model => {
      if (typeof model.model !== "string" || typeof model.weight !== "number") throw new Error("Invalid duplicate model weight");
      return [model.model, model.weight];
    }));
  };
  expect(weights(first)).toEqual({ "fixture/chat": 50, "fixture/other": 50 });
  expect(weights(second)["fixture/chat"]).toBeGreaterThan(50);
  expect(weights(second)["fixture/other"]).toBeLessThan(50);
  for (const response of [selectedBefore, selectedAfter, defaultBefore, defaultAfter]) {
    expect(JSON.stringify(auto.project(response.data))).not.toContain("fixture-provider-secret");
    expect(JSON.stringify(auto.project(response.data))).not.toContain("fixture-combos-manage");
  }
  expect(pair.route.counts["POST /v1/chat/completions"] ?? 0).toBe(0);
  expect(pair.route.counts["POST /v1/embeddings"] ?? 0).toBe(0);
  for (const operationId of QUALIFIABLE_OPERATIONS) mark(operationId, "capability-observation");
});

test("persisted combo tests do not request a materialized auto id", async () => {
  const pair = startFixture();
  const harness = createHarness(pair);
  const plan = await harness.executor.plan("POST /api/combos/test", { body: { comboName: "Probe" } });
  expect(plan.planId).toBeTruthy();
  expect(harness.dispatchCount("POST /api/combos/test")).toBe(0);
});

test("combo plans reject cancellation, expiry and credential rotation without dispatch, and never replay uncertainty", async () => {
  const pair = startFixture();
  let clock = 1000;
  const harness = createHarness(pair, { now: () => clock });
  const operation = "POST /api/combos";
  const input = { body: { name: "Safety", models: ["fixture/chat"] } };
  const cancelled = await harness.executor.plan(operation, input);
  const abort = new AbortController(); abort.abort();
  await expect(harness.executor.apply(cancelled.planId, { confirmed: true, signal: abort.signal })).rejects.toMatchObject({ code: "plan-invalidated" });
  const expired = await harness.executor.plan(operation, input);
  clock = expired.expiresAt;
  await expect(harness.executor.apply(expired.planId, { confirmed: true })).rejects.toMatchObject({ code: "plan-expired" });
  const rotated = await harness.executor.plan(operation, input);
  harness.executor.bindCredential({ profileId: PROFILE_ID, endpoint: pair.route.endpoint, apiKey: "rotated-fixture-key" });
  await expect(harness.executor.apply(rotated.planId, { confirmed: true })).rejects.toMatchObject({ code: "plan-invalidated" });
  expect(harness.dispatchCount(operation)).toBe(0);
  harness.executor.bindCredential({ profileId: PROFILE_ID, endpoint: pair.route.endpoint, ["api" + "Key"]: MANAGE_KEY } as Parameters<AdminExecutor["bindCredential"]>[0]);
  const uncertain = await harness.executor.plan(operation, input);
  harness.loseNextResponse(operation);
  expect((await harness.executor.apply(uncertain.planId, { confirmed: true })).status).toBe("unknown");
  await expect(harness.executor.apply(uncertain.planId, { confirmed: true })).rejects.toMatchObject({ code: "plan-already-applied" });
  expect(harness.dispatchCount(operation)).toBe(1);
});

describe("pinned OmniRoute v3.8.53 combo operation semantics", () => {
  test("exercises source handlers with complete preflight observations", async () => {
    const processDateNow = Date.now;
    const pair = startFixture(); const harness = createHarness(pair);
    for (const id of QUALIFIABLE_OPERATIONS) expect(registry.getEligibility(id).status).toBe("verified");
    for (const id of PREFLIGHT_MUTATIONS) expect(registry.getEligibility(id).status).toBe("verified");
    expect(Date.now).toBe(processDateNow);
    const beforeRead = pair.route.state;
    const unauthorized = await Promise.all(COMBO_OPERATION_IDS.map(id => directRequest(pair.route, id)));
    expect(unauthorized.every(response => response.status === 401)).toBe(true);
    for (const operationId of COMBO_OPERATION_IDS) mark(operationId, "denied-management-boundary");
    const readDenied = await directRequest(pair.route, "POST /api/combos", { bearer: READ_KEY, body: { name: "denied", models: ["fixture/chat"] } });
    expect(readDenied.status).toBe(403);

    const list = await harness.executor.read("GET /api/combos", {});
    expect(JSON.stringify(list.output)).not.toContain("must-not-project");
    expect(isRecord(list.output) && Array.isArray(list.output.combos) && list.output.combos.length >= 5).toBe(true);
    mark("GET /api/combos", "authorized-source-http-semantics");
    const listResponse = latest(harness, "GET /api/combos");
    observe("GET /api/combos", beforeRead, pair.route.state, listResponse);
    markObserved(harness, "GET /api/combos", beforeRead);

    const item = await harness.executor.read("GET /api/combos/{id}", { path: { id: "seed-update" } });
    expect(item.output).toBeTruthy();
    expect(item.output).toMatchObject({ config: { maxRetries: 2, reasoningTokenBufferEnabled: true } });
    expect(JSON.stringify(item.output)).not.toContain("must-not-project");
    mark("GET /api/combos/{id}", "authorized-source-http-semantics");
    markObserved(harness, "GET /api/combos/{id}", pair.route.state);

    let before = pair.route.state;
    const created = await apply(harness, "POST /api/combos", { body: { name: "Created", models: ["fixture/new"], dimensions: "1536" } });
    expect(created.status).toBe("unknown"); expect(harness.dispatchCount("POST /api/combos")).toBe(1);
    const createdRow = persistedCombos(pair.route).find(row => row.name === "Created");
    expect(createdRow).toMatchObject({
      id: "00000000-0000-4000-8000-000100000001",
      version: 2,
      sortOrder: 5,
      strategy: "priority",
      dimensions: "1536",
      createdAt: "2026-10-20T00:00:00.000Z",
      updatedAt: "2026-10-20T00:00:00.000Z",
    });
    expect(Array.isArray(createdRow?.models) && createdRow.models[0]).toMatchObject({ kind: "model", model: "fixture/new", providerId: "fixture" });
    expect(isRecord(pair.route.state) && isRecord(pair.route.state.effects) && pair.route.state.effects.cacheInvalidations).toEqual(["combos"]);
    expect(isRecord(pair.route.state) && isRecord(pair.route.state.effects) && pair.route.state.effects.backupReasons).toEqual(["pre-write"]);
    mark("POST /api/combos", "authorized-source-http-semantics");
    markObserved(harness, "POST /api/combos", before);

    before = pair.route.state;
    const patched = await apply(harness, "PATCH /api/combos/{id}", { path: { id: "seed-update" }, body: { description: null, models: ["fixture/updated"], dimensions: "2048" } });
    expect(patched.status).toBe("unknown"); expect(harness.dispatchCount("PATCH /api/combos/{id}")).toBe(1);
    const patchedRow = persistedCombo(pair.route, "seed-update");
    expect(patchedRow).not.toHaveProperty("description");
    expect(patchedRow).toMatchObject({ version: 2, config: { maxRetries: 2 }, dimensions: "2048", models: [{ kind: "model", model: "fixture/updated", providerId: "fixture" }] });
    expect(isRecord(pair.route.state) && isRecord(pair.route.state.effects) && pair.route.state.effects.sessionHistoryClears).toEqual(["Update"]);
    expect(isRecord(pair.route.state) && isRecord(pair.route.state.effects) && pair.route.state.effects.cacheInvalidations).toEqual(["combos", "combos"]);
    expect(isRecord(pair.route.state) && isRecord(pair.route.state.effects) && pair.route.state.effects.backupReasons).toEqual(["pre-write", "pre-write"]);
    mark("PATCH /api/combos/{id}", "authorized-source-http-semantics");
    markObserved(harness, "PATCH /api/combos/{id}", before);

    before = pair.route.state;
    const put = await apply(harness, "PUT /api/combos/{id}", { path: { id: "seed-update" }, body: { isHidden: true, dimensions: null } });
    expect(put.status).toBe("unknown");
    expect(persistedCombo(pair.route, "seed-update")).toMatchObject({ isHidden: true, config: { maxRetries: 2 }, version: 2 });
    expect(persistedCombo(pair.route, "seed-update")).not.toHaveProperty("dimensions");
    mark("PUT /api/combos/{id}", "authorized-source-http-semantics");
    markObserved(harness, "PUT /api/combos/{id}", before);

    pair.route.seedComboGrants("receipt-grant", ["Delete", "combo/delete", "combo/*", "Other"]);
    before = pair.route.state;
    const deleted = await apply(harness, "DELETE /api/combos/{id}", { path: { id: "seed-delete" } });
    expect(deleted.status).toBe("unknown"); expect(harness.dispatchCount("DELETE /api/combos/{id}")).toBe(1);
    expect(persistedCombos(pair.route).some(row => row.id === "seed-delete")).toBe(false);
    expect(pair.route.comboGrants("receipt-grant")).toEqual(["combo/*", "Other"]);
    const deletedState = pair.route.state;
    expect(isRecord(deletedState) && deletedState.proxyAssignments).toEqual([]);
    expect(isRecord(deletedState) && deletedState.proxyRotations).toEqual([]);
    expect(isRecord(deletedState) && isRecord(deletedState.effects) && deletedState.effects.reasoningCacheInvalidations).toEqual([1]);
    expect(isRecord(deletedState) && isRecord(deletedState.effects) && deletedState.effects.proxyRegistryGenerationBumps).toEqual([1]);
    mark("DELETE /api/combos/{id}", "authorized-source-http-semantics");
    markObserved(harness, "DELETE /api/combos/{id}", before);

    before = pair.route.state;
    const auto = await harness.executor.read("GET /api/combos/auto", {});
    expect(isRecord(auto.output) && Array.isArray(auto.output.combos)).toBe(true);
    const autoCombos = isRecord(auto.output) && Array.isArray(auto.output.combos) ? auto.output.combos.filter(isRecord) : [];
    const autoCandidate = autoCombos.find(row => row.id === "auto");
    expect(autoCandidate).toBeTruthy();
    expect(autoCandidate).toMatchObject({ candidateCount: 1, candidatePool: ["fixture"] });
    const materializedAuto = await harness.executor.read("GET /api/combos/auto", { query: { id: "auto" } });
    expect(isRecord(materializedAuto.output)).toBe(true);
    const materializedAutoBody = isRecord(materializedAuto.output) ? materializedAuto.output : {};
    expect(materializedAutoBody).toMatchObject({ id: "auto", name: "auto", strategy: "auto", isActive: true, type: "auto", candidateCount: 1 });
    expect(materializedAutoBody.max_output_tokens).toBe(4096);
    expect(Array.isArray(materializedAutoBody.models) && materializedAutoBody.models[0]).toMatchObject({
      kind: "model", model: "fixture/chat", providerId: "fixture", connectionId: null, allowedConnectionIds: ["fixture-connection"],
    });
    expect(typeof (Array.isArray(materializedAutoBody.models) && isRecord(materializedAutoBody.models[0]) ? materializedAutoBody.models[0].weight : undefined)).toBe("number");
    const autoAdapter = registry.require("GET /api/combos/auto");
    const invalidAuto = await callAdapter(autoAdapter, pair.route.endpoint, { query: { id: "not-an-auto-combo" } });
    expect(invalidAuto.status).toBe(400);
    expect(invalidAuto.data).toMatchObject({ error: 'Not an auto combo id: "not-an-auto-combo"' });
    const unknownAuto = await callAdapter(autoAdapter, pair.route.endpoint, { query: { id: "auto/not-a-built-in-template" } });
    expect(unknownAuto.status).toBe(404);
    expect(unknownAuto.data).toMatchObject({ error: 'Unknown auto combo: "auto/not-a-built-in-template"' });
    mark("GET /api/combos/auto", "authorized-source-http-semantics");
    markObserved(harness, "GET /api/combos/auto", before);

    before = pair.route.state;
    const builder = await harness.executor.read("GET /api/combos/builder/options", {});
    expect(isRecord(builder.output) && Array.isArray(builder.output.providers)).toBe(true);
    expect(isRecord(builder.output) && builder.output.staleComboRefs).toEqual(expect.arrayContaining([
      expect.objectContaining({ comboId: "seed-probe", comboName: "Probe", model: "fixture/text-embedding" }),
    ]));
    const provider = isRecord(builder.output) && Array.isArray(builder.output.providers) ? builder.output.providers.find(row => isRecord(row) && row.providerId === "fixture") : undefined;
    expect(provider).toMatchObject({ providerId: "fixture", modelCount: 1, models: [{ id: "chat", qualifiedModel: "fixture/chat", source: "imported", outputTokenLimit: 4_096 }] });
    const projectedConnections = isRecord(provider) && Array.isArray(provider.connections) ? provider.connections.filter(isRecord) : [];
    expect(projectedConnections).toHaveLength(1);
    expect(projectedConnections[0]).not.toHaveProperty("lastError");
    expect(JSON.stringify(builder.output)).not.toContain("fixture-provider-secret");
    const builderAdapter = registry.require("GET /api/combos/builder/options");
    const rawBuilder = await callAdapter(builderAdapter, pair.route.endpoint, {});
    expect(rawBuilder.status).toBe(200);
    expect(isRecord(rawBuilder.data) && Array.isArray(rawBuilder.data.providers)).toBe(true);
    const rawProvider = isRecord(rawBuilder.data) && Array.isArray(rawBuilder.data.providers)
      ? rawBuilder.data.providers.find(row => isRecord(row) && row.providerId === "fixture") : undefined;
    const rawConnections = isRecord(rawProvider) && Array.isArray(rawProvider.connections) ? rawProvider.connections.filter(isRecord) : [];
    expect(rawConnections[0]?.lastError).toBe("fixture-provider-secret");
    expect(builderAdapter.projectTarget(rawBuilder.data)).toEqual(rawBuilder.data);
    expect(JSON.stringify(latest(harness, "GET /api/combos/builder/options").body)).not.toContain("fixture-provider-secret");
    expect(isRecord(builder.output) && builder.output.generatedAt).toBe("2026-10-20T00:00:00.000Z");
    mark("GET /api/combos/builder/options", "authorized-source-http-semantics");
    markObserved(harness, "GET /api/combos/builder/options", before);

    before = pair.route.state;
    const duplicate = await apply(harness, "POST /api/combos/duplicate", { body: { name: "auto/best-coding" } });
    expect(duplicate.status).toBe("unknown");
    const duplicateRow = persistedCombos(pair.route).find(row => row.name === "static-best-coding");
    expect(duplicateRow).toMatchObject({
      name: "static-best-coding",
      strategy: "priority",
      config: { sourceAutoCombo: "auto/best-coding" },
      models: [{ kind: "model", model: "fixture/chat", providerId: "fixture" }],
    });
    mark("POST /api/combos/duplicate", "authorized-source-http-semantics");
    markObserved(harness, "POST /api/combos/duplicate", before);

    const reorderIds = persistedCombos(pair.route).map(row => {
      if (typeof row.id !== "string") throw new Error("Persisted combo row omitted its source id");
      return row.id;
    }).reverse();
    before = pair.route.state;
    const reordered = await apply(harness, "POST /api/combos/reorder", { body: { comboIds: reorderIds } });
    expect(reordered.status).toBe("unknown");
    expect(persistedCombos(pair.route).map(row => row.sortOrder)).toEqual(persistedCombos(pair.route).map((_row, index) => index + 1));
    expect(persistedCombos(pair.route).map(row => row.id)).toEqual(reorderIds);
    mark("POST /api/combos/reorder", "authorized-source-http-semantics");
    markObserved(harness, "POST /api/combos/reorder", before);

    before = pair.route.state;
    const tested = await apply(harness, "POST /api/combos/test", { body: { comboName: "Probe" } });
    expect(tested.status).toBe("unknown");
    const successProbe = latest(harness, "POST /api/combos/test");
    expect(successProbe.status).toBe(200);
    expect(isRecord(successProbe.body) && successProbe.body.testedAt).toBe("2026-10-20T00:00:00.000Z");
    expect(isRecord(successProbe.body) && Array.isArray(successProbe.body.results)).toBe(true);
    const successfulResults = isRecord(successProbe.body) && Array.isArray(successProbe.body.results)
      ? successProbe.body.results.filter(isRecord) : [];
    expect(successfulResults).toHaveLength(2);
    expect(successfulResults.find(result => result.model === "fixture/chat")).toMatchObject({ status: "ok", responseText: "pong" });
    expect(successfulResults.find(result => result.model === "fixture/text-embedding")).toMatchObject({ status: "ok", responseText: "[Embedding generated successfully]" });
    expect(pair.route.counts["POST /v1/chat/completions"]).toBe(1);
    expect(pair.route.counts["POST /v1/embeddings"]).toBe(1);

    pair.route.rejectNextProbe("fixture/chat");
    const mixedProbe = await apply(harness, "POST /api/combos/test", { body: { comboName: "Probe" } });
    expect(mixedProbe.status).toBe("unknown");
    const failedProbe = latest(harness, "POST /api/combos/test");
    expect(failedProbe.status).toBe(200);
    expect(isRecord(failedProbe.body) && failedProbe.body.resolvedBy).toBe("fixture/text-embedding");
    expect(isRecord(failedProbe.body) && Array.isArray(failedProbe.body.results)).toBe(true);
    const mixedResults = isRecord(failedProbe.body) && Array.isArray(failedProbe.body.results)
      ? failedProbe.body.results.filter(isRecord) : [];
    expect(mixedResults.find(result => result.model === "fixture/chat")).toMatchObject({ status: "error", statusCode: 503, error: "fixture upstream rejected probe" });
    expect(mixedResults.find(result => result.model === "fixture/text-embedding")).toMatchObject({ status: "ok", responseText: "[Embedding generated successfully]" });
    expect(JSON.stringify(failedProbe.body)).not.toContain("must-not-project");
    expect(pair.route.counts["POST /v1/chat/completions"]).toBe(2);
    expect(pair.route.counts["POST /v1/embeddings"]).toBe(2);
    mark("POST /api/combos/test", "authorized-source-http-semantics");
    markObserved(harness, "POST /api/combos/test", before);

    before = pair.route.state;
    const metrics = await harness.executor.read("GET /api/combos/metrics", { query: { combo: "Probe" } });
    expect(isRecord(metrics.output) && isRecord(metrics.output.metrics)).toBe(true);
    expect(isRecord(metrics.output) && isRecord(metrics.output.metrics) && metrics.output.metrics.totalRequests).toBe(1);
    expect(isRecord(metrics.output) && isRecord(metrics.output.metrics) && metrics.output.metrics.intentCounts).toEqual({ coding: 1 });
    expect(isRecord(metrics.output) && isRecord(metrics.output.metrics) && metrics.output.metrics.lastUsedAt).toBe("2026-10-20T00:00:00.000Z");
    mark("GET /api/combos/metrics", "authorized-source-http-semantics");
    markObserved(harness, "GET /api/combos/metrics", before);

    before = pair.route.state;
    const reset = await apply(harness, "DELETE /api/combos/metrics", { query: { combo: "Probe" } });
    expect(reset.status).toBe("unknown");
    const afterReset = await harness.executor.read("GET /api/combos/metrics", { query: { combo: "Probe" } });
    expect(afterReset.output).toMatchObject({ metrics: null, message: "No metrics for this combo yet" });
    expect(harness.dispatchCount("DELETE /api/combos/metrics")).toBe(1);
    mark("DELETE /api/combos/metrics", "authorized-source-http-semantics");
    markObserved(harness, "DELETE /api/combos/metrics", before);

    const invalid = await directRequest(pair.route, "POST /api/combos", { bearer: MANAGE_KEY, body: { name: "invalid", models: [] } });
    expect(invalid.status).toBe(400);
    const rawSourceCreate = await directRequest(pair.route, "POST /api/combos", {
      bearer: MANAGE_KEY,
      body: { name: "  Source Normalized  ", models: ["fixture/source-model"] },
    });
    expect(rawSourceCreate.status).toBe(201);
    const sourceCreated = await rawSourceCreate.json() as { name: string; models: Array<Record<string, unknown>> };
    expect(sourceCreated.name).toBe("Source Normalized");
    expect(sourceCreated.models[0]).toMatchObject({ kind: "model", model: "fixture/source-model", providerId: "fixture" });
    expect(COMBO_OPERATION_IDS.every(id => observations.has(id))).toBe(true);
  });

  test("metrics source reads and resets selected and global process-local counters", async () => {
    const pair = startFixture(); const harness = createHarness(pair);
    const get = "GET /api/combos/metrics"; const del = "DELETE /api/combos/metrics";
    const rowsBefore = persistedCombos(pair.route);
    pair.route.recordComboMetrics("Other");
    pair.route.recordShadowMetrics("Probe");
    pair.route.recordShadowMetrics("Other");
    pair.route.recordHiddenPersistedSkipBypass("Probe");
    pair.route.recordHiddenPersistedSkipBypass("Other");
    const beforeOther = await harness.executor.read(get, { query: { combo: "Other" } });
    expect(beforeOther.output).toMatchObject({ metrics: { totalRequests: 1, persistedSkipBypassed: 1, shadow: { totalRequests: 1 } } });
    const beforeProbe = await harness.executor.read(get, { query: { combo: "Probe" } });
    const probeResponse = latest(harness, get);
    expect(beforeProbe.output).toMatchObject({ metrics: { totalRequests: 1, persistedSkipBypassed: 1, shadow: { totalRequests: 1 } } });
    const probeReadback = await harness.executor.read(get, { query: { combo: "Probe" } });
    expect(probeReadback.output).toEqual(beforeProbe.output);
    const all = await harness.executor.read(get, {});
    expect(all.output).toMatchObject({ metrics: { Probe: { totalRequests: 1 }, Other: { totalRequests: 1 } } });
    const checkFinite = (value: unknown): void => {
      if (typeof value === "number") expect(Number.isFinite(value)).toBe(true);
      else if (Array.isArray(value)) value.forEach(checkFinite);
      else if (isRecord(value)) Object.values(value).forEach(checkFinite);
    };
    checkFinite(all.output);
    expect(JSON.stringify(all.output)).not.toContain("fixture-provider-secret");
    expect(JSON.stringify(all.output)).not.toContain(MANAGE_KEY);
    const reset = await apply(harness, del, { query: { combo: "Probe" } });
    expect(reset.status).toBe("unknown");
    const selectedAfterReset = await harness.executor.read(get, { query: { combo: "Probe" } });
    const otherAfterReset = await harness.executor.read(get, { query: { combo: "Other" } });
    expect(selectedAfterReset.output).toMatchObject({ metrics: null });
    expect(otherAfterReset.output).toEqual(beforeOther.output);
    const resetResponse = latest(harness, del);
    expect(pair.route.hiddenPersistedSkipBypasses("Probe")).toBe(0);
    expect(pair.route.hiddenPersistedSkipBypasses("Other")).toBe(1);
    expect(persistedCombos(pair.route)).toEqual(rowsBefore);
    expect((await apply(harness, del, {})).status).toBe("unknown");
    expect((await harness.executor.read(get, {})).output).toEqual({ metrics: {} });
    expect(pair.route.hiddenPersistedSkipBypasses("Other")).toBe(0);
    const selectedBefore = isRecord(beforeProbe.output) && isRecord(beforeProbe.output.metrics) ? beforeProbe.output.metrics : undefined;
    const otherBefore = isRecord(beforeOther.output) && isRecord(beforeOther.output.metrics) ? beforeOther.output.metrics : undefined;
    if (!selectedBefore || !otherBefore) throw new Error("Missing bounded metrics observations");
    const counts = (value: Record<string, unknown>) => ({ production: value.totalRequests, shadow: isRecord(value.shadow) ? value.shadow.totalRequests : null, hidden: value.persistedSkipBypassed });
    const selectedCounts = counts(selectedBefore), otherCounts = counts(otherBefore);
    const selectedAfterValue = isRecord(selectedAfterReset.output) ? selectedAfterReset.output.metrics : undefined;
    const otherAfterValue = isRecord(otherAfterReset.output) && isRecord(otherAfterReset.output.metrics) ? otherAfterReset.output.metrics : undefined;
    if (!otherAfterValue) throw new Error("Missing unrelated post-reset observation");
    const readbackValue = isRecord(probeReadback.output) && isRecord(probeReadback.output.metrics) ? probeReadback.output.metrics : undefined;
    if (!readbackValue) throw new Error("Missing metrics readback observation");
    if (!isRecord(probeResponse.body) || !isRecord(probeResponse.body.metrics)) throw new Error("Missing metrics response observation");
    observe(get, selectedCounts, counts(readbackValue), { status: probeResponse.status, body: counts(probeResponse.body.metrics) });
    observe(del, { selected: selectedCounts, other: otherCounts }, { selected: selectedAfterValue, other: counts(otherAfterValue) }, resetResponse);
    expect(persistedCombos(pair.route)).toEqual(rowsBefore);
    expect(harness.dispatchCount(del)).toBe(2);
    for (const id of [get, del]) mark(id, "paired-source-lifecycle");
  });

  test("metrics selectors, management scope and error responses follow the source boundary", async () => {
    const pair = startFixture(); const get = "GET /api/combos/metrics"; const del = "DELETE /api/combos/metrics";
    const request = (method: string, query: string, bearer = MANAGE_KEY) => directRequest(pair.route, `${method} /api/combos/metrics${query}`, { bearer });
    for (const method of ["GET", "DELETE"]) {
      const denied = await request(method, "?combo=Probe", READ_KEY);
      expect(denied.status).toBe(403);
    }
    expect((await request("GET", "?combo=missing")).status).toBe(200);
    expect(await (await request("GET", "?combo=missing")).json()).toEqual({ metrics: null, message: "No metrics for this combo yet" });
    expect(await (await request("GET", "?combo=")).json()).toEqual(await (await request("GET", "")).json());
    const missingReset = await request("DELETE", "?combo=missing");
    expect(await missingReset.json()).toEqual({ success: true, message: "Metrics reset for missing" });
    expect((await request("GET", "?combo=Probe")).status).toBe(200);
    const emptyReset = await request("DELETE", "?combo=");
    expect(await emptyReset.json()).toEqual({ success: true, message: "All combo metrics reset" });
    expect(await (await request("GET", "")).json()).toEqual({ metrics: {} });
    pair.route.recordComboMetrics("Probe");
    for (const method of ["GET", "DELETE"] as const) {
      pair.route.setMetricsFailure(method);
      const response = await request(method, "?combo=Probe");
      expect(response.status).toBe(500);
      const body = await response.json();
      expect(body).toEqual({ error: method === "GET" ? "Failed to fetch combo metrics" : "Failed to reset combo metrics" });
      expect(JSON.stringify(body)).not.toContain("fixture-private-metrics-failure");
      pair.route.setMetricsFailure(undefined);
    }
    expect(await (await request("GET", "?combo=Probe")).json()).toMatchObject({ metrics: { totalRequests: 1 } });
    for (const id of [get, del]) { mark(id, "selector-and-error-boundary"); mark(id, "management-scope-boundary"); }
  });

  test("metrics reset cancellation, expiry and credential rotation prevent dispatch", async () => {
    const pair = startFixture(); let now = 1000;
    const harness = createHarness(pair, { now: () => now });
    const operation = "DELETE /api/combos/metrics"; const input = { query: { combo: "Probe" } };
    const cancelled = await harness.executor.plan(operation, input);
    const abort = new AbortController(); abort.abort();
    await expect(harness.executor.apply(cancelled.planId, { confirmed: true, signal: abort.signal })).rejects.toMatchObject({ code: "plan-invalidated" });
    const expired = await harness.executor.plan(operation, input); now = expired.expiresAt;
    await expect(harness.executor.apply(expired.planId, { confirmed: true })).rejects.toMatchObject({ code: "plan-expired" });
    const rotated = await harness.executor.plan(operation, input);
    harness.executor.bindCredential({ profileId: PROFILE_ID, endpoint: pair.route.endpoint, apiKey: "fixture-rotated-key" });
    await expect(harness.executor.apply(rotated.planId, { confirmed: true })).rejects.toMatchObject({ code: "plan-invalidated" });
    expect(harness.dispatchCount(operation)).toBe(0);
    mark(operation, "reset-plan-invalidation");
  });

  test("metrics reset confirms exposed scope while disclosing and preserving hidden-state uncertainty", async () => {
    const pair = startFixture();
    const harness = createHarness(pair);
    pair.route.recordHiddenPersistedSkipBypass("hidden-metrics");
    expect(pair.route.hiddenPersistedSkipBypasses("hidden-metrics")).toBe(1);
    const selected = await harness.executor.read("GET /api/combos/metrics", { query: { combo: "hidden-metrics" } });
    const all = await harness.executor.read("GET /api/combos/metrics", {});
    expect(selected.output).toMatchObject({ metrics: null });
    expect(all.output).toMatchObject({ metrics: expect.any(Object) });

    const selectedPlan = await harness.executor.plan("DELETE /api/combos/metrics", { query: { combo: "hidden-metrics" } });
    expect(selectedPlan.preview.projectedTarget).toMatchObject({
      kind: "collection",
      entries: [{ identity: { scope: "selected", comboName: "hidden-metrics" }, state: { metrics: null } }],
    });
    expect(selectedPlan.preview.visibilityLimits?.join(" ")).toContain("persisted-skip");
    expect(selectedPlan.preview.consequence).toContain("selected combo's production, shadow, and persisted-skip counters");
    pair.route.recordHiddenPersistedSkipBypass("hidden-metrics");
    expect(pair.route.hiddenPersistedSkipBypasses("hidden-metrics")).toBe(2);
    const selectedResult = await harness.executor.apply(selectedPlan.planId, { confirmed: true });
    expect(selectedResult.status).toBe("unknown");
    expect(harness.dispatchCount("DELETE /api/combos/metrics")).toBe(1);
    expect(pair.route.hiddenPersistedSkipBypasses("hidden-metrics")).toBe(0);

    pair.route.recordComboMetrics("drift-metrics");
    const driftPlan = await harness.executor.plan("DELETE /api/combos/metrics", { query: { combo: "drift-metrics" } });
    pair.route.recordComboMetrics("drift-metrics");
    await expect(harness.executor.apply(driftPlan.planId, { confirmed: true })).rejects.toMatchObject({ code: "target-drift" });
    expect(harness.dispatchCount("DELETE /api/combos/metrics")).toBe(1);

    for (const name of ["totalRequests", "byModel", "__proto__"]) pair.route.recordComboMetrics(name);
    const byModelPlan = await harness.executor.plan("DELETE /api/combos/metrics", { query: { combo: "byModel" } });
    expect(byModelPlan.preview.projectedTarget).toMatchObject({
      entries: [{ identity: { scope: "selected", comboName: "byModel" }, state: { metrics: { byModel: { "fixture/chat": { requests: 1 } } } } }],
    });
    const totalRequestsPlan = await harness.executor.plan("DELETE /api/combos/metrics", { query: { combo: "totalRequests" } });
    expect(totalRequestsPlan.preview.projectedTarget).toMatchObject({
      entries: [{ identity: { scope: "selected", comboName: "totalRequests" }, state: { metrics: { totalRequests: 1 } } }],
    });
    const protoPlan = await harness.executor.plan("DELETE /api/combos/metrics", { query: { combo: "__proto__" } });
    expect(protoPlan.preview.projectedTarget).toMatchObject({
      entries: [{ identity: { scope: "selected", comboName: "__proto__" }, state: { metrics: { totalRequests: 1 } } }],
    });
    const allPlan = await harness.executor.plan("DELETE /api/combos/metrics", {});
    expect(allPlan.preview.projectedTarget).toMatchObject({
      entries: [{ identity: { scope: "all" }, state: { metrics: { totalRequests: { totalRequests: 1 }, byModel: { totalRequests: 1 } } } }],
    });
    expect(allPlan.targetDigest).not.toBe(totalRequestsPlan.targetDigest);
    expect(allPlan.preview.consequence).toContain("stops the metrics cleanup interval until module reload");
    expect(allPlan.preview.visibilityLimits?.join(" ")).toContain("cleanup interval until module reload");
    expect(allPlan.preview.visibilityLimits?.join(" ")).toContain("__proto__");
    const allWithSpecialNames = await harness.executor.read("GET /api/combos/metrics", {});
    expect(Object.hasOwn((allWithSpecialNames.output as { metrics: Record<string, unknown> }).metrics, "__proto__")).toBe(false);
    pair.route.recordHiddenPersistedSkipBypass("hidden-only-all");
    harness.loseNextResponse("DELETE /api/combos/metrics");
    const allResult = await harness.executor.apply(allPlan.planId, { confirmed: true });
    expect(allResult.status).toBe("unknown");
    await expect(harness.executor.apply(allPlan.planId, { confirmed: true })).rejects.toMatchObject({ code: "plan-already-applied" });
    expect(harness.dispatchCount("DELETE /api/combos/metrics")).toBe(2);
    expect(pair.route.hiddenPersistedSkipBypasses("hidden-only-all")).toBe(0);
    mark("DELETE /api/combos/metrics", "visibility-limited-confirmation-and-one-shot-settlement");
  });
});
