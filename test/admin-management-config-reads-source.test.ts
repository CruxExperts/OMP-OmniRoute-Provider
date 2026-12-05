import { afterAll, expect, spyOn, test } from "bun:test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from "../scripts/generate-contracts.ts";
import { canonicalizeJson } from "../src/admin/registry.ts";
import { managementConfigContract } from "./fixtures/management-config-contract.fixture.ts";
import { createManagementConfigReadsFixture, MANAGEMENT_CONFIG_READS } from "./fixtures/management-config-reads.fixture.ts";
import { projectManagementConfig } from "./fixtures/management-config-projection.fixture.ts";

const observations = new Map<string, { before: unknown; after: unknown; result: { status: number; body: unknown } }>();
let effectCasesPassed = false;
afterAll(async () => {
  if (!effectCasesPassed || observations.size !== 5) return;
  const testId = "test/admin-management-config-reads-source.test.ts", caseSha256 = testCaseSourceHash(testId);
  for (const [name, observation] of observations) {
    const id = `GET /api/settings/${name}`, contract = managementConfigContract(name as typeof MANAGEMENT_CONFIG_READS[number]);
    const binding = operationEvidenceBinding(id, contract), artifact = outcomeArtifactPath(id);
    await mkdir(resolve(artifact, ".."), { recursive: true, mode: 0o700 });
    await writeFile(resolve(artifact), `${canonicalizeJson({ operationId: id, testId, caseSha256, binding, observation })}\n`, { mode: 0o600 });
    testOutcomeHash(id, testId, caseSha256, binding, contract, artifact);
  }
});

const json = async (response: Response) => await response.json() as Record<string, unknown>;
const get = async (fixture: ReturnType<typeof createManagementConfigReadsFixture>, name: typeof MANAGEMENT_CONFIG_READS[number]) => {
  const response = await fixture.handle(name, "oma_fixture-read");
  expect(response.status).toBe(200);
  return json(response);
};

test("all five source handlers enforce real management authorization", async () => {
  const fixture = createManagementConfigReadsFixture();
  try {
    for (const name of MANAGEMENT_CONFIG_READS) {
      expect((await fixture.handle(name)).status).toBe(401);
      expect([401, 403]).toContain((await fixture.handle(name, "invalid" )).status);
    }
    expect(Object.hasOwn(globalThis, "__omniroute_taskRouting_config__")).toBe(false);
    expect(Object.hasOwn(globalThis, "__omniroute_backgroundDegradation_config__")).toBe(false);
  } finally { fixture.close(); }
});

test("task routing and degradation expose defaults and hydrated state without model names", async () => {
  const fixture = createManagementConfigReadsFixture();
  try {
    const task = await get(fixture, "task-routing"), background = await get(fixture, "background-degradation");
    expect(projectManagementConfig("task-routing", task)).toMatchObject({ enabled: false, detectionEnabled: true });
    expect(projectManagementConfig("background-degradation", background)).toMatchObject({ enabled: false });
    (fixture.task.hydrateTaskRoutingConfig as (value: unknown) => boolean)({ taskRouting: JSON.stringify({ enabled: true, taskModelMap: { coding: "fixture-model" } }) });
    (fixture.background.setBackgroundDegradationConfig as (value: unknown) => void)({ enabled: true, degradationMap: { "fixture-model": "fixture-other" }, detectionPatterns: ["fixture-pattern"] });
    const a = projectManagementConfig("task-routing", await get(fixture, "task-routing"));
    const b = projectManagementConfig("background-degradation", await get(fixture, "background-degradation"));
    expect(a).toMatchObject({ enabled: true, taskModelCount: 1 });
    expect(b).toMatchObject({ enabled: true, mappingCount: 1, patternCount: 1 });
    expect(JSON.stringify([a, b])).not.toContain("fixture-");
  } finally { fixture.close(); }
});

test("CLI source precedence is read from the actual version owners", async () => {
  const fixture = createManagementConfigReadsFixture();
  try {
    expect(projectManagementConfig("cli-versions", await get(fixture, "cli-versions"))).toEqual({ sources: ["default", "default"] });
    (fixture.versions.hydrateCliVersionOverrides as (value: unknown) => boolean)({ cliVersionOverrides: { claude: "fixture-version" } });
    const view = await get(fixture, "cli-versions");
    expect(projectManagementConfig("cli-versions", view)).toEqual({ sources: ["settings", "default"] });
    expect(JSON.stringify(projectManagementConfig("cli-versions", view))).not.toContain("fixture-version");
  } finally { fixture.close(); }
});

test("IP filter re-reads stored settings and tolerates database failure", async () => {
  const fixture = createManagementConfigReadsFixture();
  try {
    expect(projectManagementConfig("ip-filter", await get(fixture, "ip-filter"))).toEqual({ enabled: false, mode: "blacklist", blacklistCount: 0, whitelistCount: 0, tempBanCount: 0 });
    fixture.db.prepare("INSERT OR REPLACE INTO key_value (namespace, key, value) VALUES (?, ?, ?)").run("ipFilter", "config", JSON.stringify({ enabled: true, mode: "whitelist", whitelist: ["192.0.2.42"], blacklist: [] }));
    const stored = projectManagementConfig("ip-filter", await get(fixture, "ip-filter"));
    expect(stored).toMatchObject({ enabled: true, mode: "whitelist", whitelistCount: 1 });
    expect(JSON.stringify(stored)).not.toContain("192.0.2.42");
    fixture.setDbFailure(true);
    expect(projectManagementConfig("ip-filter", await get(fixture, "ip-filter"))).toEqual(stored);
  } finally { fixture.close(); }
});

test("tier configuration uses validated stored data, defaults on corruption and propagates DB errors", async () => {
  const fixture = createManagementConfigReadsFixture();
  try {
    const initial = projectManagementConfig("tier-config", await get(fixture, "tier-config"));
    expect(initial).toMatchObject({ providerOverrideCount: 0, modelOverrideCount: 0 });
    const sql = fixture.db.prepare("INSERT OR REPLACE INTO tier_config (key, value) VALUES ('tier_config', ?)");
    sql.run(JSON.stringify({ version: "1.0.0", defaults: { freeThreshold: 0, cheapThreshold: 1 }, providerOverrides: [{ provider: "fixture-provider", tier: "cheap" }], modelOverrides: [{ provider: "fixture-provider", modelPattern: "fixture-model", tier: "premium" }], freeProviders: [] }));
    const stored = projectManagementConfig("tier-config", await get(fixture, "tier-config"));
    expect(stored).toMatchObject({ providerOverrideCount: 1, modelOverrideCount: 1 });
    expect(JSON.stringify(stored)).not.toContain("fixture-");
    sql.run("invalid-json");
    expect(projectManagementConfig("tier-config", await get(fixture, "tier-config"))).toEqual(initial);
    fixture.setDbFailure(true);
    await expect(fixture.handle("tier-config", "oma_fixture-read")).rejects.toThrow("fixture database failure");
  } finally { fixture.close(); }
});

test("four caught source errors have bounded failure responses", async () => {
  const fixture = createManagementConfigReadsFixture(), log = spyOn(console, "error").mockImplementation(() => {});
  try {
    for (const name of ["task-routing", "background-degradation", "cli-versions", "ip-filter"] as const) {
      fixture.setGetterFailure(name);
      const response = await fixture.handle(name, "oma_fixture-read");
      expect(response.status).toBe(500);
      expect(JSON.stringify(await json(response))).not.toContain("fixture getter failure");
    }
  } finally { log.mockRestore(); fixture.close(); }
});

test("predicted hosted default response hashes match the actual source handlers", async () => {
  const fixture = createManagementConfigReadsFixture();
  try {
    const profile = JSON.parse(await Bun.file("test/fixtures/ingress-cohorts/management-config-reads.json").text()) as { cases: { path: string; credential: string; result: { bytes: number; bodySha256: string } }[] };
    for (const name of MANAGEMENT_CONFIG_READS) {
      const row = profile.cases.find(item => item.path === `/api/settings/${name}` && item.credential === "session");
      if (!row) throw new Error(`Missing predicted profile case: ${name}`);
      const bytes = Buffer.from(JSON.stringify(await get(fixture, name)));
      expect(bytes.length).toBe(row.result.bytes);
      expect(new Bun.CryptoHasher("sha256").update(bytes).digest("hex")).toBe(row.result.bodySha256);
    }
  } finally { fixture.close(); }
});


test("five management reads retain bounded projections and expose warm effects", async () => {
  for (const name of MANAGEMENT_CONFIG_READS) {
    const fixture = createManagementConfigReadsFixture();
    try {
      const state = () => ({ settingsRows: Number((fixture.db.query("SELECT count(*) AS n FROM key_value WHERE namespace = 'settings'").get() as {n:number}).n),
        taskInitialized: Object.hasOwn(globalThis, "__omniroute_taskRouting_config__"), backgroundInitialized: Object.hasOwn(globalThis, "__omniroute_backgroundDegradation_config__") });
      const before = state(), response = await fixture.handle(name, "oma_fixture-read");
      expect(response.status).toBe(200);
      const body = projectManagementConfig(name, await json(response)), after = state();
      expect(after.settingsRows).toBe(before.settingsRows);
      if (name === "task-routing") expect(after.taskInitialized).toBe(true);
      if (name === "background-degradation") expect(after.backgroundInitialized).toBe(true);
      observations.set(name, { before, after, result: { status: response.status, body } });
    } finally { fixture.close(); }
  }
  effectCasesPassed = true;
});
