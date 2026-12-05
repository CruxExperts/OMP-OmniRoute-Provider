import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createPinnedManagementAuthorization, loadExtractedPinnedDeclarations, readPinnedSource } from "./fixtures/pinned-handler.fixture.ts";
import { projectCompression, projectMcp, projectTelemetry } from "./fixtures/compression-config-projection.ts";
import { sourceGraph } from "./fixtures/local-metadata-graph.fixture.ts";
import { compressionSourceAuth } from "./fixtures/compression-source-auth.fixture.ts";

function fixture() {
  const db = new Database(":memory:");
  const ddl = readPinnedSource("src/lib/db/migrations/001_initial_schema.sql").match(/CREATE TABLE IF NOT EXISTS key_value \([\s\S]*?\n\);/);
  if (!ddl) throw Error("missing pinned key_value schema");
  db.exec(ddl[0]);
  let fail = false, reads = 0, prewarms = 0;
  const auth = createPinnedManagementAuthorization({ isDashboardSession: token => token === "fixture-session", verifyAccessToken: token => {
      const scope = /^oma_live_fixture_(read|write|admin)$/.exec(token)?.[1];
      return scope ? { id: "fixture", name: "fixture", scope } : null;
    },
    validateApiKey: key => ["fixture-manage", "fixture-admin", "fixture-unscoped"].includes(key), getApiKeyMetadata: key => ({ id: "fixture", scopes: key === "fixture-manage" ? ["manage"] : key === "fixture-admin" ? ["admin"] : [] }) });
  const isAuthenticated = compressionSourceAuth();
  const makeAdapter = () => ({ prepare(sql: string) { if (fail) throw Error("synthetic-storage-error"); reads++; return db.prepare(sql); }, exec(sql: string) { if (fail) throw Error("synthetic-storage-error"); return db.exec(sql); } });
  let adapter = makeAdapter();
  const lite = loadExtractedPinnedDeclarations(["open-sse/services/compression/lite.ts"], ["MIN_MAX_TOOL_LENGTH", "MAX_MAX_TOOL_LENGTH", "isUsableLiteMaxToolLength"], specifier => { throw Error(`unexpected lite import ${specifier}`); });
  const load = sourceGraph({
    "next/server": { NextResponse: { json: Response.json.bind(Response) } },
    "@/shared/utils/apiAuth": { isAuthenticated },
    "./core": { getDbInstance: () => adapter },
    "./backup": { backupDbFile: () => { throw Error("unexpected backup"); } },
    "./compressionCombos": { getDefaultCompressionCombo: () => null },
    "./readCache": { invalidateDbCache: () => {} },
    "@omniroute/open-sse/services/compression/lite.ts": lite,
    "@omniroute/open-sse/services/compression/ultra.ts": { maybePrewarmUltraSlmOnConfig: () => { prewarms++; } },
    "@/shared/validation/helpers": {}, "@/shared/validation/compressionConfigSchemas": {},
    "@omniroute/open-sse/utils/error": { sanitizeErrorMessage: () => "safe-error" },
  });
  const store = load("src/lib/db/compression.ts");
  const telemetry = load("src/lib/db/compressionRunTelemetry.ts");
  const handlers = ["route.ts", "mcp-accessibility/route.ts", "run-telemetry/route.ts"].map(name => load(`src/app/api/settings/compression/${name}`).GET as (r: Request) => Promise<Response>);
  const put = db.prepare("INSERT OR REPLACE INTO key_value(namespace, key, value) VALUES ('compression', ?, ?)");
  return { db, put, store, telemetry, auth, replaceHandle() { adapter = makeAdapter(); }, get reads() { return reads; }, get prewarms() { return prewarms; }, setFail(v: boolean) { fail = v; },
    async request(index: number, credential?: string) { const request = new Request(`http://fixture.invalid/api/settings/compression/${index === 0 ? "" : index === 1 ? "mcp-accessibility" : "run-telemetry"}`, { headers: credential ? { authorization: `Bearer ${credential}` } : {} }); return await auth.dispatch(request, { centralAuthRequired: true, handlerAuthRequired: true }, handlers[index]!); },
  };
}

test("pinned compression settings use actual route auth and cache with stored overrides", async () => {
  const f = fixture();
  try {
    expect((await f.request(0)).status).toBe(401);
    expect((await f.request(0, "fixture-unscoped")).status).toBe(403);
    const first = await f.request(0, "fixture-manage"); expect(first.status).toBe(200);
    const defaults = await first.json() as Record<string, any>; expect(projectCompression(defaults)).toEqual({ enabled: false, maxTokensPerMessage: 2048 });
    const readCount = f.reads; f.put.run("enabled", "true");
    const warm = await (await f.request(0, "fixture-manage")).json() as Record<string, unknown>;
    expect(warm.enabled).toBe(defaults.enabled); expect(f.reads).toBe(readCount);
    expect(f.prewarms).toBe(1);
    f.replaceHandle(); const changed = await (await f.request(0, "fixture-manage")).json() as Record<string, any>;
    expect(changed.enabled).toBe(true); expect(f.prewarms).toBe(1);
    f.put.run("aggressiveConfig", JSON.stringify({ maxTokensPerMessage: 4000 })); f.replaceHandle();
    expect(((await (await f.request(0, "fixture-manage")).json()) as any).aggressive.maxTokensPerMessage).toBe(4000);
    f.put.run("aggressive", JSON.stringify({ maxTokensPerMessage: 5000 })); f.replaceHandle();
    expect(((await (await f.request(0, "fixture-manage")).json()) as any).aggressive.maxTokensPerMessage).toBe(5000);
    f.put.run("aggressive", "{invalid"); f.replaceHandle();
    expect(((await (await f.request(0, "fixture-manage")).json()) as any).aggressive.maxTokensPerMessage).toBe(2048);
    expect(await compressionSourceAuth()(new Request("http://fixture.invalid/api/settings/compression", { headers: { authorization: "Bearer fixture-unscoped" } }))).toBe(false);
  } finally { f.db.close(); }
});

test("pinned MCP accessibility and run telemetry project bounded fields", async () => {
  const f = fixture();
  try {
    expect((await f.request(1)).status).toBe(401); expect((await f.request(2)).status).toBe(401);
    const defaults = await (await f.request(1, "fixture-manage")).json() as Record<string, unknown>;
    expect(projectMcp(defaults)).toEqual({ enabled: true, maxTextChars: 50000, collapseThreshold: 30, collapseKeepHead: 10, collapseKeepTail: 5, minLengthToProcess: 2000 });
    f.put.run("mcpAccessibility", JSON.stringify({ enabled: false, maxTextChars: 700, collapseThreshold: 7, private: "synthetic-private" }));
    expect(await (await f.request(1, "fixture-manage")).json()).toEqual({ ...defaults, enabled: false, maxTextChars: 700, collapseThreshold: 7 });
    f.put.run("mcpAccessibility", "{bad"); expect(await (await f.request(1, "fixture-manage")).json()).toEqual(defaults);
    expect(f.db.query("SELECT count(*) AS n FROM sqlite_master WHERE name='compression_run_telemetry'").get()).toEqual({ n: 0 });
    const empty = await (await f.request(2, "fixture-manage")).json() as Record<string, unknown>;
    expect(empty.totalRuns).toBe(0); expect(f.db.query("SELECT count(*) AS n FROM sqlite_master WHERE name='compression_run_telemetry'").get()).toEqual({ n: 1 });
    f.db.exec(`INSERT INTO compression_run_telemetry(timestamp, tokens_before, tokens_after, output_styles, output_style_bypass, output_tokens) VALUES (1, 100, 40, '[{"id":"synthetic-private"}]', 'synthetic-private', 5)`);
    const raw = await (await f.request(2, "fixture-manage")).json() as Record<string, any>;
    expect(raw.appliedStyleCounts["synthetic-private"]).toBe(1);
    const projection = projectTelemetry(raw);
    expect(projection).toEqual({ totalRuns: 1, totalTokensSaved: 60, runsWithStyles: 1, bypassCount: 1, totalOutputTokens: 5 });
    expect(JSON.stringify(projection)).not.toContain("synthetic-private");
    f.setFail(true); f.replaceHandle();
    expect((await f.request(0, "fixture-manage")).status).toBe(500);
    expect((await f.request(1, "fixture-manage")).status).toBe(500);
    const failed = await f.request(2, "fixture-manage"); expect(failed.status).toBe(200); expect(await failed.json()).toEqual(empty);
  } finally { f.db.close(); }
});


test("native owner stages the exact lifecycle bytes in its hashed input closure", () => {
  expect(readFileSync("test/fixtures/compression-config-native/owner.patch", "utf8"))
    .toContain("test/fixtures/pinned-ingress/compression-config-lifecycle.mjs");
});

test("all three routes reject missing, invalid and unscoped management credentials", async () => {
  const f = fixture();
  try {
    for (let i = 0; i < 3; i++) {
      expect((await f.request(i)).status).toBe(401);
      expect((await f.request(i, "fixture-invalid")).status).toBe(403);
      expect((await f.request(i, "fixture-unscoped")).status).toBe(403);
    }
  } finally { f.db.close(); }
});

test("hosted owner stages the exact private fixture bytes", () => {
  for (const [original, staged] of [
    ["native-init.mjs", "compression-config-http-init.mjs"],
    ["pilot.mjs", "compression-config-http-pilot.mjs"],
  ]) {
    expect(readFileSync(`test/fixtures/compression-config-http/${original}`, "utf8").length).toBeGreaterThan(0);
    expect(readFileSync("test/fixtures/compression-config-http/owner.patch", "utf8"))
      .toContain(`test/fixtures/pinned-ingress/${staged}`);
  }
});


test("compression authorization composes central scope with the source handler guard", async () => {
  const f = fixture();
  try {
    for (let i = 0; i < 3; i++) {
      for (const key of ["fixture-manage", "fixture-admin"]) expect((await f.request(i, key)).status).toBe(200);
      for (const scope of ["read", "write", "admin"]) expect((await f.request(i, `oma_live_fixture_${scope}`)).status).toBe(401);
    }
  } finally { f.db.close(); }
});

test("each compression handler records an independently projected source witness", async () => {
  const f = fixture();
  try {
    const names = ["GET /api/settings/compression", "GET /api/settings/compression/mcp-accessibility", "GET /api/settings/compression/run-telemetry"] as const;
    const { operationContractTemplate, operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } = await import("../scripts/generate-contracts.ts");
    const { compressionConfigContract, projectCompressionConfig, compressionConfigIdentity } = await import("../src/admin/source-compression-config.ts");
    const { canonicalizeJson } = await import("../src/admin/registry.ts");
    const { mkdir, writeFile } = await import("node:fs/promises");
    const id = "test/admin-compression-config-direct.test.ts", caseSha256 = testCaseSourceHash(id);
    for (const [index, operationId] of names.entries()) {
      expect((await f.request(index)).status).toBe(401);
      expect((await f.request(index, "fixture-unscoped")).status).toBe(403);
      expect((await f.request(index, "oma_live_fixture_read")).status).toBe(401);
      const read = async () => {
        const response = await f.request(index, "fixture-manage"); expect(response.status).toBe(200);
        const [sha256, gitBlobSha] = compressionConfigIdentity(operationId)!;
        return projectCompressionConfig({ operationId, sha256, gitBlobSha }, await response.json());
      };
      const before = await read();
      if (index === 0) f.put.run("enabled", "true");
      if (index === 1) f.put.run("mcpAccessibility", JSON.stringify({ enabled: false, maxTextChars: 700, private: "fixture-private" }));
      if (index === 2) f.db.exec(`INSERT INTO compression_run_telemetry(timestamp,tokens_before,tokens_after,output_styles,output_style_bypass,output_tokens) VALUES (1,100,40,'[{"id":"fixture-private"}]','fixture-private',5)`);
      f.replaceHandle();
      const after = await read();
      expect(JSON.stringify(after)).not.toContain("fixture-private");
      if (index === 0) expect(after.enabled).toBe(true);
      if (index === 1) expect(after).toMatchObject({ enabled: false, maxTextChars: 700 });
      if (index === 2) expect(after).toMatchObject({ totalRuns: 1, availability: "unknown" });
      const contract = compressionConfigContract(operationId, operationContractTemplate(operationId) as never);
      const binding = operationEvidenceBinding(operationId, contract), artifact = outcomeArtifactPath(operationId);
      await mkdir(resolve(artifact, ".."), { recursive: true, mode: 0o700 });
      await writeFile(resolve(artifact), `${canonicalizeJson({ operationId, testId: id, caseSha256, binding, observation: { before: index === 2 ? { runs: before.totalRuns } : { enabled: before.enabled }, after: index === 2 ? { runs: after.totalRuns } : { enabled: after.enabled }, result: { status: 200, body: after } } })}\n`, { mode: 0o600 });
      testOutcomeHash(operationId, id, caseSha256, binding, contract, artifact);
    }
  } finally { f.db.close(); }
});

test("pinned compression read exposes bounded defaults and stored policy settings", async () => {
  const f = fixture();
  try {
    const { compressionConfigIdentity, projectCompressionConfig } = await import("../src/admin/source-compression-config.ts");
    const operationId = "GET /api/settings/compression", [sha256, gitBlobSha] = compressionConfigIdentity(operationId)!;
    const read = async () => projectCompressionConfig({ operationId, sha256, gitBlobSha }, await (await f.request(0, "fixture-manage")).json());
    expect(await read()).toEqual({ enabled: false, defaultMode: "off", autoTriggerMode: "lite", autoTriggerTokens: 0, cacheMinutes: 5, preserveSystemPrompt: true, preserveSystemPromptMode: "always", ultraEngine: "heuristic", ultraSlmPrewarm: false, aggressive: { maxTokensPerMessage: 2048 } });
    for (const [key, value] of Object.entries({ enabled: true, defaultMode: "ultra", autoTriggerMode: "standard", autoTriggerTokens: 512, cacheMinutes: 15, preserveSystemPrompt: false, preserveSystemPromptMode: "never", ultraEngine: "slm", ultraSlmPrewarm: true, aggressive: { maxTokensPerMessage: 5000 }, activeComboId: "fixture-private-id", exclusions: ["fixture-private-pattern"] })) f.put.run(key, JSON.stringify(value));
    f.replaceHandle();
    const populated = await read();
    expect(populated).toEqual({ enabled: true, defaultMode: "ultra", autoTriggerMode: "standard", autoTriggerTokens: 512, cacheMinutes: 15, preserveSystemPrompt: false, preserveSystemPromptMode: "never", ultraEngine: "slm", ultraSlmPrewarm: true, aggressive: { maxTokensPerMessage: 5000 } });
    expect(JSON.stringify(populated)).not.toContain("fixture-private");
    for (const [key, value] of Object.entries({ defaultMode: "unknown", autoTriggerMode: "unknown", autoTriggerTokens: -5, cacheMinutes: 0, ultraEngine: "unknown", ultraSlmPrewarm: "yes", aggressive: { maxTokensPerMessage: 999999 } })) f.put.run(key, JSON.stringify(value));
    f.replaceHandle();
    expect(await read()).toMatchObject({ defaultMode: "off", autoTriggerMode: "lite", autoTriggerTokens: 0, cacheMinutes: 1, ultraEngine: "heuristic", ultraSlmPrewarm: false, aggressive: { maxTokensPerMessage: 32768 } });
  } finally { f.db.close(); }
});
