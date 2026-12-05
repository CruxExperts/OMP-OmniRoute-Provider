import { afterAll, expect, spyOn, test } from "bun:test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from "../scripts/generate-contracts.ts";
import { createHash } from "node:crypto";
import { readPinnedSource } from "./fixtures/pinned-handler.fixture.ts";
import { canonicalizeJson, projectResponse } from "../src/admin/registry.ts";
import { createLocalSettingsReadsFixture, SETTINGS_READ_PATHS } from "./fixtures/local-settings-reads.fixture.ts";
import { localSettingsReadContract, localSettingsReadDescriptor } from "./fixtures/local-settings-read-contract.fixture.ts";

const read = async (response: Response) => await response.json() as Record<string, unknown>;
const observations = new Map<string, { before: unknown; after: unknown; result: { status: number; body: unknown } }>();
let effectCasesPassed = false;
afterAll(async () => {
  if (!effectCasesPassed || observations.size !== 5) return;
  const testId = "test/admin-local-settings-reads-source.test.ts", caseSha256 = testCaseSourceHash(testId);
  for (const [name, observation] of observations) {
    const id = `GET /api/settings/${name}`, contract = localSettingsReadContract(name as Parameters<typeof localSettingsReadContract>[0]);
    const binding = operationEvidenceBinding(id, contract), artifact = outcomeArtifactPath(id);
    await mkdir(resolve(artifact, ".."), { recursive: true, mode: 0o700 });
    await writeFile(resolve(artifact), `${canonicalizeJson({ operationId: id, testId, caseSha256, binding, observation })}\n`, { mode: 0o600 });
    testOutcomeHash(id, testId, caseSha256, binding, contract, artifact);
  }
});

test("source settings reads reject missing or invalid credentials before returning data", async () => {
  const fixture = createLocalSettingsReadsFixture();
  try {
    for (const name of SETTINGS_READ_PATHS) {
      expect((await fixture.handle(name)).status).toBe(401);
      expect([401, 403]).toContain((await fixture.handle(name, "invalid")).status);
    }
    expect(fixture.fileReads()).toBe(0);
  } finally { fixture.close(); }
});

test("auto-disable reads source defaults, persisted settings and bounded errors", async () => {
  const fixture = createLocalSettingsReadsFixture(), log = spyOn(console, "error").mockImplementation(() => {});
  try {
    const descriptor = localSettingsReadDescriptor("auto-disable-accounts");
    const first = await fixture.handle("auto-disable-accounts", "oma_fixture-read");
    expect(first.status).toBe(200);
    expect(projectResponse(descriptor, await read(first))).toEqual({ enabled: false, threshold: 3, scope: "all" });
    const insert = fixture.db.prepare("INSERT OR REPLACE INTO key_value (namespace, key, value) VALUES ('settings', ?, ?)");
    insert.run("autoDisableBannedAccounts", "true"); insert.run("autoDisableBannedThreshold", "8"); insert.run("autoDisableBannedScope", JSON.stringify("subscription"));
    const stored = await fixture.handle("auto-disable-accounts", "oma_fixture-read");
    expect(projectResponse(descriptor, await read(stored))).toEqual({ enabled: true, threshold: 8, scope: "subscription" });
    insert.run("autoDisableBannedScope", JSON.stringify("unknown"));
    expect((await read(await fixture.handle("auto-disable-accounts", "oma_fixture-read"))).scope).toBe("all");
    fixture.setStorageFailure(true);
    const failure = await fixture.handle("auto-disable-accounts", "oma_fixture-read");
    expect(failure.status).toBe(500);
    expect(await read(failure)).toEqual({ error: "Failed to read auto-disable accounts config" });
  } finally { log.mockRestore(); fixture.close(); }
});

test("combo defaults filter legacy fields and safely project source-backed numeric settings", async () => {
  const fixture = createLocalSettingsReadsFixture(), log = spyOn(console, "log").mockImplementation(() => {});
  try {
    const descriptor = localSettingsReadDescriptor("combo-defaults");
    const initial = await read(await fixture.handle("combo-defaults", "oma_fixture-read"));
    expect((initial.comboDefaults as Record<string, unknown>).strategy).toBe("priority");
    const insert = fixture.db.prepare("INSERT OR REPLACE INTO key_value (namespace, key, value) VALUES ('settings', ?, ?)");
    insert.run("comboDefaults", JSON.stringify({ maxRetries: 4, timeoutMs: 10, handoffModel: "fixture-model", apiKey: "fixture-token" }));
    insert.run("providerOverrides", JSON.stringify({ sample: { maxRetries: 2, healthCheckTimeoutMs: 2, private: "fixture-value" } }));
    const value = await read(await fixture.handle("combo-defaults", "oma_fixture-read"));
    expect(value.comboDefaults).toEqual({ maxRetries: 4, handoffModel: "fixture-model", apiKey: "fixture-token" });
    expect(value.providerOverrides).toEqual({ sample: { maxRetries: 2, private: "fixture-value" } });
    expect(projectResponse(descriptor, value)).toEqual({ comboDefaults: { maxRetries: 4 } });
    fixture.setStorageFailure(true);
    const failure = await fixture.handle("combo-defaults", "oma_fixture-read");
    expect(failure.status).toBe(500);
    expect(await read(failure)).toEqual({ error: "Failed to fetch combo defaults" });
  } finally { log.mockRestore(); fixture.close(); }
});

test("thinking and system prompt getters initialize globals and redact prompt content", async () => {
  const fixture = createLocalSettingsReadsFixture();
  try {
    const globalStore = globalThis as typeof globalThis & Record<string, unknown>;
    expect(Object.hasOwn(globalStore, "__omniroute_thinkingBudget_config__")).toBe(false);
    const thinking = await read(await fixture.handle("thinking-budget", "oma_fixture-read"));
    expect(thinking).toEqual({ mode: "passthrough", customBudget: 10240, effortLevel: "medium" });
    expect(Object.hasOwn(globalStore, "__omniroute_thinkingBudget_config__")).toBe(true);
    (fixture.thinking.setThinkingBudgetConfig as (value: unknown) => void)({ mode: "custom", customBudget: 500, effortLevel: "low" });
    expect(projectResponse(localSettingsReadDescriptor("thinking-budget"), await read(await fixture.handle("thinking-budget", "oma_fixture-read")))).toEqual({ mode: "custom", customBudget: 500, effortLevel: "low" });
    expect(Object.hasOwn(globalStore, "__omniroute_systemPrompt_config__")).toBe(false);
    expect(await read(await fixture.handle("system-prompt", "oma_fixture-read"))).toEqual({ enabled: false, prefixPrompt: "", suffixPrompt: "" });
    expect(Object.hasOwn(globalStore, "__omniroute_systemPrompt_config__")).toBe(true);
    (fixture.system.setSystemPromptConfig as (value: unknown) => void)({ enabled: true, prefixPrompt: "fixture-prefix", suffixPrompt: "fixture-suffix" });
    const raw = await read(await fixture.handle("system-prompt", "oma_fixture-read"));
    expect(raw.prefixPrompt).toBe("fixture-prefix");
    expect(projectResponse(localSettingsReadDescriptor("system-prompt"), raw)).toEqual({ enabled: true });
  } finally { fixture.close(); }
});

test("payload rules prefer runtime or settings and fall back to a cached file", async () => {
  expect(createHash("sha256").update(readPinnedSource("open-sse/services/payloadRules.ts")).digest("hex")).toBe("978a7cc9b43cc2382a10511f749c4af3d2ca991daf519ae8b711bab6f73901f6");
  const fixture = createLocalSettingsReadsFixture();
  try {
    const rule = { default: [{ models: [{ name: "fixture-model" }], params: { apiKey: "fixture-value" } }] };
    fixture.setDbRules(rule);
    const db = await read(await fixture.handle("payload-rules", "oma_fixture-read"));
    expect((db.default as unknown[]).length).toBe(1);
    expect(fixture.fileReads()).toBe(0);
    expect(projectResponse(localSettingsReadDescriptor("payload-rules"), db)).toEqual({ defaultCount: 1, overrideCount: 0, filterCount: 0, defaultRawCount: 0 });
    (fixture.payload.setPayloadRulesConfig as (value: unknown) => void)({ filter: [{ models: [{ name: "runtime-model" }], params: ["fixture.path"] }] });
    const runtime = await read(await fixture.handle("payload-rules", "oma_fixture-read"));
    expect((runtime.filter as unknown[]).length).toBe(1);
    expect((runtime.default as unknown[]).length).toBe(0);
    (fixture.payload.clearPayloadRulesConfigOverride as () => void)();
    fixture.setDbRules(null); fixture.setFileRules(rule);
    const file = await read(await fixture.handle("payload-rules", "oma_fixture-read"));
    expect((file.default as unknown[]).length).toBe(1);
    expect(fixture.fileReads()).toBe(1);
    await fixture.handle("payload-rules", "oma_fixture-read");
    expect(fixture.fileReads()).toBe(1);
  } finally { fixture.close(); }
});

test("five source reads retain bounded projections and expose their warm effects", async () => {
  for (const name of ["auto-disable-accounts", "combo-defaults", "thinking-budget", "system-prompt", "payload-rules"] as const) {
    const fixture = createLocalSettingsReadsFixture();
    try {
      const state = () => ({ settingsRows: Number((fixture.db.query("SELECT count(*) AS n FROM key_value WHERE namespace = 'settings'").get() as { n: number }).n),
        systemInitialized: Object.hasOwn(globalThis, "__omniroute_systemPrompt_config__"), fileReads: fixture.fileReads(),
        ...(name === "thinking-budget" ? { thinkingInitialized: Object.hasOwn(globalThis, "__omniroute_thinkingBudget_config__") } : {}) });
      const before = state(), response = await fixture.handle(name, "oma_fixture-read");
      expect(response.status).toBe(200);
      const body = projectResponse(localSettingsReadDescriptor(name), await read(response));
      const after = state();
      expect(after.settingsRows).toBe(before.settingsRows);
      if (name === "system-prompt") expect(after.systemInitialized).toBe(true);
      if (name === "thinking-budget") { expect(before.thinkingInitialized).toBe(false); expect(after.thinkingInitialized).toBe(true); }
      if (name === "payload-rules") expect(after.fileReads).toBe(1);
      observations.set(name, { before, after, result: { status: response.status, body } });
    } finally { fixture.close(); }
  }
  effectCasesPassed = true;
});
