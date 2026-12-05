import { afterAll, expect, test } from "bun:test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from "../scripts/generate-contracts.ts";
import { canonicalizeJson } from "../src/admin/registry.ts";
import { LATENCY_ID, usageContract, usageDescriptor } from "./fixtures/stored-usage.fixture.ts";
import { Database } from "bun:sqlite";
import { getOperation, projectResponse, type JsonSchema } from "../src/admin/registry.ts";
import { createPinnedManagementAuthorization, loadExtractedPinnedDeclarations, loadPinnedModule, readPinnedSource } from "./fixtures/pinned-handler.fixture.ts";


let qualifiedObservation: { before: unknown; after: unknown; result: { status: number; body: unknown } } | undefined;
afterAll(async () => {
  if (!qualifiedObservation) return;
  const id = LATENCY_ID, testId = "test/admin-stored-usage-details-direct.test.ts", contract = usageContract(id);
  const binding = operationEvidenceBinding(id, contract), caseSha256 = testCaseSourceHash(testId), artifactPath = outcomeArtifactPath(id);
  await mkdir(resolve(process.cwd(), ".agents/state/omp-provider-release/qualification-observations"), { recursive: true, mode: 0o700 });
  await writeFile(resolve(process.cwd(), artifactPath), `${canonicalizeJson({ operationId: id, testId, caseSha256, binding, observation: qualifiedObservation })}\n`, { mode: 0o600 });
  testOutcomeHash(id, testId, caseSha256, binding, contract, artifactPath);
});

const unexpected = (specifier: string): never => { throw new Error(`Unexpected pinned import: ${specifier}`); };
const guard = createPinnedManagementAuthorization({
  isDashboardSession: () => false, verifyAccessToken: () => null,
  validateApiKey: key => key === "fixture-manage",
  getApiKeyMetadata: key => key === "fixture-manage" ? { id: "fixture", scopes: ["manage"] } : null,
});
const next = { NextResponse: { json: Response.json.bind(Response) } };
const errorBody = { buildErrorBody: (_status: number, message: string) => ({ error: { message } }) };
async function dispatch(path: string, handler: (request: Request) => Promise<Response>, key = "fixture-manage") {
  const request = new Request(`http://fixture.invalid/api/usage/${path}`, { headers: { authorization: `Bearer ${key}` } });
  return guard.dispatch(request, { centralAuthRequired: true, handlerAuthRequired: true }, handler);
}
function route(path: string, imports: Record<string, unknown>) {
  return loadPinnedModule(`src/app/api/usage/${path}/route.ts`, specifier => {
    if (specifier === "next/server") return next;
    if (specifier === "@/lib/api/requireManagementAuth") return { requireManagementAuth: guard.requireManagementAuth };
    if (specifier === "@omniroute/open-sse/utils/error.ts") return errorBody;
    return imports[specifier] ?? unexpected(specifier);
  }).GET as (request: Request, context?: unknown) => Promise<Response>;
}

test("model latency uses real source aggregation on warm storage and validates query bounds", async () => {
  const db = new Database(":memory:");
  try {
    const ddl = readPinnedSource("src/lib/db/migrations/001_initial_schema.sql").match(/CREATE TABLE IF NOT EXISTS usage_history \([\s\S]*?\n\);/);
    if (!ddl) throw new Error("Missing pinned usage history DDL");
    db.exec(ddl[0]);
    const numeric = loadPinnedModule("open-sse/utils/numeric.ts", unexpected);
    const tps = loadPinnedModule("src/shared/utils/logTps.ts", unexpected);
    const helpers = loadPinnedModule("src/lib/usage/usageHistory/helpers.ts", specifier => {
      if (specifier === "@/shared/utils/numeric") return numeric;
      if (specifier === "@/shared/utils/logTps") return tps;
      if (specifier === "../storedUsageEvidence") return {};
      return unexpected(specifier);
    });
    let fail = false;
    // Bun's SQLite adapter requires sigils on object keys; production uses better-sqlite's bare keys.
    const sqlite = { prepare: (sql: string) => ({ all: (params: Record<string, string | number>) => db.prepare(sql).all(Object.fromEntries(Object.entries(params).map(([k, v]) => [`@${k}`, v]))) }) };
    const history = loadExtractedPinnedDeclarations(["src/lib/usage/usageHistory.ts"], ["getModelLatencyStats"], specifier => {
      if (specifier === "fixture:db") return { getDbInstance: () => { if (fail) throw new Error("fixture-private-storage-error"); return sqlite; } };
      if (specifier === "fixture:helpers") return { ...helpers, toNumber: numeric.toNumber };
      return unexpected(specifier);
    }, 'import { getDbInstance } from "fixture:db"; import { resolvePositiveOption, toStringOrNull, toNumber, createLatencyBucket, accumulateLatencySample, buildLatencyStatsEntry } from "fixture:helpers";');
    const get = route("model-latency-stats", { "@/lib/usageDb": history });
    const denied = await dispatch("model-latency-stats", get, "fixture-bad-secret");
    expect([401, 403]).toContain(denied.status);
    expect(JSON.stringify(await denied.json())).not.toContain("fixture-bad-secret");
    expect((await (await dispatch("model-latency-stats", get)).json()).entries).toEqual([]);
    for (const query of ["windowHours=0", "windowHours=721", "minSamples=1.5", "maxRows=50001", `provider=${"x".repeat(65)}`, `model=${"x".repeat(257)}`]) {
      expect((await dispatch(`model-latency-stats?${query}`, get)).status).toBe(400);
    }
    const insert = db.prepare("INSERT INTO usage_history(provider,model,success,latency_ms,ttft_ms,tokens_output,tokens_reasoning,timestamp,api_key_name) VALUES (?,?,?,?,?,?,?,?,?)");
    const now = Date.now();
    for (const [provider, model, success, latency, offset] of [["alpha", "m", 1, 1000, 0], ["alpha", "m", 0, 3000, 1000], ["fixture-sensitive-provider", "m", 1, 2000, 2000], ["alpha", "m", 1, 500, 90000000]] as const) {
      insert.run(provider, model, success, latency, 100, 18, 0, new Date(now - offset).toISOString(), "fixture-private-key");
    }
    const before = db.query("SELECT * FROM usage_history ORDER BY id").all();
    const response = await dispatch("model-latency-stats?provider=%20alpha%20&model=m&minSamples=2", get);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({ windowHours: 24, entries: [{ provider: "alpha", model: "m", totalRequests: 2, successfulRequests: 1, avgLatencyMs: 2000 }] });
    expect(JSON.stringify(body)).not.toContain("fixture-private-key");
    const capped = await (await dispatch("model-latency-stats?maxRows=1", get)).json();
    expect(capped.entries).toHaveLength(1);
    expect(capped.entries[0]).toMatchObject({ provider: "alpha", totalRequests: 1 });
    const all = await (await dispatch("model-latency-stats", get)).json();
    // A candidate numeric-only view demonstrates the tradeoff: no dynamic labels
    // or free text survive, but its anonymous groups cannot identify a model.
    const numericOnly = projectResponse(usageDescriptor(LATENCY_ID), all) as { entries: unknown[] };
    expect(numericOnly.entries).toHaveLength(2);
    expect(JSON.stringify(numericOnly)).not.toContain("fixture-sensitive-provider");
    expect(numericOnly.entries[0]).toMatchObject({ totalRequests: 2, successfulRequests: 1 });
    expect(db.query("SELECT * FROM usage_history ORDER BY id").all()).toEqual(before);
    fail = true;
    const failed = await dispatch("model-latency-stats", get);
    expect(failed.status).toBe(500);
    expect(JSON.stringify(await failed.json())).not.toContain("fixture-private-storage-error");
    qualifiedObservation = { before: { rows: before.length }, after: { rows: db.query("SELECT id FROM usage_history").all().length }, result: { status: response.status, body: numericOnly } };
  } finally { db.close(); }
});

test("call-log detail route delegates exact ID and leaves arbitrary detail unredacted", async () => {
  const selected = { id: "selected", requestSummary: { credential: "fixture-sensitive-detail" } };
  let calls = 0;
  const get = route("call-logs/[id]", { "@/lib/usageDb": { getCallLogById: async (id: string) => { calls++; return id === selected.id ? selected : null; } } });
  const invoke = (id: string, key?: string) => dispatch(`call-logs/${id}`, req => get(req, { params: Promise.resolve({ id }) }), key);
  expect([401, 403]).toContain((await invoke("selected", "fixture-bad-secret")).status);
  expect(calls).toBe(0);
  expect((await invoke("missing")).status).toBe(404);
  const found = await invoke("selected");
  expect(found.status).toBe(200);
  // Stubbed detail boundary deliberately models arbitrary stored detail; never publish it.
  expect(JSON.stringify(await found.json()).includes("fixture-sensitive-detail")).toBe(true);
});

test("route-explain uses pinned explanation on a direct call and propagates stored text", async () => {
  const selected = { id: "selected", timestamp: "2026-12-01T00:00:00.000Z", status: 500, provider: "alpha", model: "model", error: "fixture-sensitive-error", duration: 100, tokens: { in: 1, out: 2 } };
  const explain = loadPinnedModule("src/lib/usage/routeExplain.ts", specifier => {
    if (specifier === "./callLogs") return { getCallLogById: async (id: string) => id === selected.id ? selected : null, getCallLogs: async () => [selected] };
    if (specifier === "@/lib/db/combos") return { getComboByName: async () => null };
    if (specifier === "@/lib/usage/comboScoringInspector") return { buildComboScoringInspectorResponse: async () => { throw new Error("unexpected combo"); } };
    if (specifier === "@/lib/usage/resilienceExplain") return { inspectTargetResilience: async () => null };
    return unexpected(specifier);
  });
  const get = route("route-explain/[id]", { "@/lib/usage/routeExplain": explain });
  const invoke = (id: string, key?: string) => dispatch(`route-explain/${id}`, req => get(req, { params: Promise.resolve({ id }) }), key);
  expect([401, 403]).toContain((await invoke("selected", "fixture-bad-secret")).status);
  expect((await invoke("missing")).status).toBe(404);
  const body = await (await invoke("selected")).json();
  expect(body).toMatchObject({ requestId: "selected", routeType: "direct", providerSelected: "alpha", modelUsed: "model", latencyActual: 100 });
  expect(JSON.stringify(body).includes("fixture-sensitive-error")).toBe(true);
});
