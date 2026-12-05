import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createAdminExecutor } from "../src/admin/executor.ts";
import { compressionConfigContract, compressionConfigIdentity, projectCompressionConfig } from "../src/admin/source-compression-config.ts";
import { operationEvidenceBinding, operationContractTemplate } from "../scripts/generate-contracts.ts";
import { validateCompressionConfigHttpEvidence, validateCompressionConfigNativeEvidence } from "../scripts/settings-read-native-evidence.ts";
import { getOperation, projectResponse, isSecretOutputField } from "../src/admin/registry.ts";
import { operationRequiresEffectEvidence, operationRequiresIngressEvidence } from "../src/admin/eligibility.ts";
import { fixtureRegistry } from "./fixtures/admin-qualification.fixture.ts";
const ids = ["GET /api/settings/compression", "GET /api/settings/compression/mcp-accessibility", "GET /api/settings/compression/run-telemetry"] as const;
const input = [{ enabled: false, defaultMode: "off", autoTriggerMode: "lite", autoTriggerTokens: 0, cacheMinutes: 5, preserveSystemPrompt: true, preserveSystemPromptMode: "always", ultraEngine: "heuristic", ultraSlmPrewarm: false, aggressive: { maxTokensPerMessage: 2048, secret: "private" } }, { enabled: true, maxTextChars: 1, collapseThreshold: 2, collapseKeepHead: 3, collapseKeepTail: 4, minLengthToProcess: 5, secret: "private" }, { totalRuns: 0, totalTokensSaved: 0, runsWithStyles: 0, bypassCount: 0, totalOutputTokens: 0, appliedStyleCounts: { private: 99 } }];
function contract(id: string) { return compressionConfigContract(id, operationContractTemplate(id) as never); }
test("source-bound contracts expose only reviewed fields and report ambiguous telemetry", () => {
  for (const [index, id] of ids.entries()) {
    const original = getOperation(id)!; const candidate = contract(id), source = compressionConfigIdentity(id)!;
    expect(candidate.confirmation.required).toBe(true); expect(candidate.retry.allowed).toBe(false);
    expect(candidate.auth.sourcePolicy).toMatchObject({ handlerGuard: "isAuthenticated", alternatives: [{ kind: "management-api-key", anyOf: ["manage", "admin"] }, { kind: "dashboard-session" }, { kind: "auth-disabled" }] });
    expect(operationRequiresEffectEvidence(id)).toBe(true); expect(operationRequiresIngressEvidence(id)).toBe(true);
    expect(() => operationEvidenceBinding(id, { ...candidate, retry: { allowed: true, maxAttempts: 2, statusCodes: [500] } })).toThrow();
    expect(() => operationEvidenceBinding(id, { ...candidate, sideEffect: "read" })).toThrow();
    const view = projectResponse({ ...original, ...candidate }, input[index]);
    expect(JSON.stringify(view)).not.toContain("private");
    if (index === 0) expect(view).toMatchObject({ aggressive: { maxTokensPerMessage: 2048 }, defaultMode: "off", autoTriggerMode: "lite", autoTriggerTokens: 0, cacheMinutes: 5, preserveSystemPrompt: true, preserveSystemPromptMode: "always", ultraEngine: "heuristic", ultraSlmPrewarm: false });
    if (index === 2) expect(view).toMatchObject({ availability: "unknown", totalRuns: 0, totalTokensSaved: 0, totalOutputTokens: 0 });
    expect(() => projectCompressionConfig({ operationId: id, sha256: "0".repeat(64), gitBlobSha: source[1] }, input[index])).toThrow();
    if (index === 0) {
      const identity = { operationId: id, sha256: source[0], gitBlobSha: source[1] };
      expect(isSecretOutputField("maxTokensPerMessage", 2048, ["aggressive"], [], identity)).toBe(false);
      expect(isSecretOutputField("maxTokensPerMessage", "fixture-private", ["aggressive"], [], identity)).toBe(true);
      expect(isSecretOutputField("maxTokensPerMessage", 2048, ["nested"], [], identity)).toBe(true);
      expect(isSecretOutputField("autoTriggerTokens", 1, [], [], identity)).toBe(false);
      expect(isSecretOutputField("maxTokensPerMessage", 2048, ["aggressive"], [], { ...identity, sha256: "0".repeat(64) })).toBe(true);
    }
  }
});
test("executor requires confirmation and never replays a lost result", async () => {
  for (const id of ids) {
    const original = getOperation(id)!; const candidate = contract(id);
    const registry = fixtureRegistry([{ ...original, ...candidate, coverage: { status: "invokable", adapterId: `typed.fixture.${id.replace(/[^a-z]+/g, ".")}`, reason: null } }]);
    let calls = 0; const executor = createAdminExecutor({ registry, now: () => 1000, dispatch: async () => { calls++; throw Object.assign(new Error("lost response"), { uncertain: true, code: "network-lost-response" }); }, readTarget: async () => { throw Error("unexpected preflight"); }, reconcile: async () => ({ status: "unknown" }) });
    try {
      executor.setAdminBinding({ profileId: "fixture", endpoint: "http://127.0.0.1:3190" }, true);
      executor.bindCredential({ profileId: "fixture", endpoint: "http://127.0.0.1:3190", apiKey: "oma_live_fixture_read" });
      await expect(executor.plan(id, {})).rejects.toMatchObject({ code: "operation-unavailable" });
      expect(calls).toBe(0);
      executor.bindCredential({ profileId: "fixture", endpoint: "http://127.0.0.1:3190", apiKey: "fixture-manage" });
      const plan = await executor.plan(id, {});
      expect((await executor.apply(plan.planId, { confirmed: false })).status).toBe("denied"); expect(calls).toBe(0);
      expect((await executor.apply(plan.planId, { confirmed: true })).status).toBe("unknown");
      await expect(executor.apply(plan.planId, { confirmed: true })).rejects.toMatchObject({ code: "plan-already-applied" }); expect(calls).toBe(1);
    } finally { executor.shutdown(); }
  }
});
test("captures fail closed when the qualification workflow input changes", () => {
  const native = JSON.parse(readFileSync("provenance/qualification/compression-config-native-d6ada3ecbff671c8f9c1504286972ba26ee1d4a94f634de6d67a1f72ea6e9af1.json", "utf8"));
  const http = JSON.parse(readFileSync("provenance/qualification/ingress-2a9fe1e1400c56d6b6795fd486c35599fe39f4ed59e8208ad7b92218fc4afd35.json", "utf8"));
  native.inputSha256[".github/workflows/qualification.yml"] = "0".repeat(64);
  http.inputSha256[".github/workflows/qualification.yml"] = "0".repeat(64);
  for (const id of ids) {
    const binding = operationEvidenceBinding(id, contract(id));
    expect(() => validateCompressionConfigNativeEvidence(native, binding, id, process.cwd())).toThrow("compression input mismatch: .github/workflows/qualification.yml");
    expect(() => validateCompressionConfigHttpEvidence(http, binding, id, process.cwd())).toThrow("compression input mismatch: .github/workflows/qualification.yml");
  }
});

test("evidence gates validate current inputs and reject changed observations or boundaries", () => {
  const native = JSON.parse(readFileSync("provenance/qualification/compression-config-native-d6ada3ecbff671c8f9c1504286972ba26ee1d4a94f634de6d67a1f72ea6e9af1.json", "utf8"));
  const http = JSON.parse(readFileSync("provenance/qualification/ingress-2a9fe1e1400c56d6b6795fd486c35599fe39f4ed59e8208ad7b92218fc4afd35.json", "utf8"));
  for (const id of ids) {
    const binding = operationEvidenceBinding(id, contract(id));
    expect(() => validateCompressionConfigNativeEvidence(native, binding, id, process.cwd())).not.toThrow();
    expect(() => validateCompressionConfigHttpEvidence(http, binding, id, process.cwd())).not.toThrow();
    const badNative = structuredClone(native); badNative.phases[0].tableCreatedOrPresent = false;
    const badHttp = structuredClone(http); badHttp.observation.roles["oma-read"] = 200;
    const badBoundary = structuredClone(http); badBoundary.buildScope.ultra_boundary_sha256 = "0".repeat(64);
    const badMigration = structuredClone(http); badMigration.native.migrationSha256 = "0".repeat(64);
    expect(() => validateCompressionConfigNativeEvidence(badNative, binding, id, process.cwd())).toThrow();
    expect(() => validateCompressionConfigHttpEvidence(badHttp, binding, id, process.cwd())).toThrow();
    expect(() => validateCompressionConfigHttpEvidence(badBoundary, binding, id, process.cwd())).toThrow();
    expect(() => validateCompressionConfigHttpEvidence(badMigration, binding, id, process.cwd())).toThrow();
  }
});

test("qualification requires the complete compression cohort", async () => {
  const { verifyFreshCompressionConfig } = await import("../scripts/settings-read-native-verify.ts");
  expect(verifyFreshCompressionConfig([], process.cwd())).toBe(0);
  expect(() => verifyFreshCompressionConfig([{ status: "verified", operationId: ids[0] }], process.cwd())).toThrow("Incomplete compression qualification");
});

test("compression relocation exemptions require exact fixture and owner bytes", async () => {
  const { cp, mkdir, mkdtemp, rm, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { dirname, join } = await import("node:path");
  const { capsulePayloads } = await import("../scripts/verify-package.ts");
  const { resolveQualificationSource } = await import("../scripts/route-source-store.ts");
  const root = await mkdtemp(join(tmpdir(), "compression-package-fixture-"));
  try {
    const source = join(process.cwd(), "provenance");
    await cp(source, join(root, "provenance"), { recursive: true, filter: path => path === source || path === join(source, "upstreams.json") || path.startsWith(join(source, "derivations")) });
    const names = ["test/fixtures/compression-config-native/lifecycle.mjs", "test/fixtures/compression-config-native/owner.patch", "test/fixtures/compression-config-http/native-init.mjs", "test/fixtures/compression-config-http/owner.patch", "test/fixtures/compression-config-http/pilot.mjs", "test/fixtures/compression-config-http/ultra-boundary.ts"];
    for (const name of names) { await mkdir(dirname(join(root, name)), { recursive: true }); await cp(join(process.cwd(), name), join(root, name)); }
    const capsule = dirname(resolveQualificationSource(root).derivation!.record);
    const files = ["provenance/upstreams.json", `${capsule}/manifest.json`, `${capsule}/manifest.json.asc`, `${capsule}/files/src/lib/db/core.ts`, `${capsule}/files/tests/unit/db-async-fresh-startup.test.ts`, `${capsule}/files/changelog.d/fixes/async-fresh-database-startup.md`, ...names];
    const allowed = await capsulePayloads(root, files);
    expect(allowed.has(names[0]!)).toBe(true); expect(allowed.has(names[2]!)).toBe(true);
    await writeFile(join(root, names[5]!), "altered");
    await expect(capsulePayloads(root, files)).rejects.toThrow("Invalid compression HTTP fixture");
    await expect(capsulePayloads(root, files.filter(name => name !== names[4]))).rejects.toThrow("Incomplete compression HTTP fixture");
  } finally { await rm(root, { recursive: true, force: true }); }
});


test("compression projection preserves only bounded source settings", () => {
  const id = ids[0], [sha256, gitBlobSha] = compressionConfigIdentity(id)!;
  const identity = { operationId: id, sha256, gitBlobSha }, original = input[0]!;
  const populated = { ...original, enabled: true, defaultMode: "ultra", autoTriggerMode: "standard", autoTriggerTokens: 512, cacheMinutes: 15, preserveSystemPrompt: false, preserveSystemPromptMode: "never", ultraEngine: "slm", ultraSlmPrewarm: true, aggressive: { maxTokensPerMessage: 5000, secret: "private" }, activeComboId: "private-id", exclusions: ["private-pattern"] };
  expect(projectCompressionConfig(identity, populated)).toEqual({ enabled: true, defaultMode: "ultra", autoTriggerMode: "standard", autoTriggerTokens: 512, cacheMinutes: 15, preserveSystemPrompt: false, preserveSystemPromptMode: "never", ultraEngine: "slm", ultraSlmPrewarm: true, aggressive: { maxTokensPerMessage: 5000 } });
  for (const change of [{ defaultMode: "private" }, { autoTriggerMode: "private" }, { autoTriggerTokens: -1 }, { autoTriggerTokens: 0.5 }, { cacheMinutes: 0 }, { preserveSystemPrompt: "true" }, { preserveSystemPromptMode: "private" }, { ultraEngine: "private" }, { ultraSlmPrewarm: 1 }, { aggressive: { maxTokensPerMessage: 255 } }, { aggressive: { maxTokensPerMessage: 32769 } }]) {
    expect(() => projectCompressionConfig(identity, { ...populated, ...change })).toThrow();
  }
});
