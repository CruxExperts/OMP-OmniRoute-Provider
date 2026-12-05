import { expect, test } from "bun:test";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { operationContractTemplate, qualificationEffectEvidence } from "../scripts/generate-contracts.ts";
import { createAdminExecutor } from "../src/admin/executor.ts";
import { isVerifiedEligibility } from "../src/admin/eligibility.ts";
import { getOperation, OperationRegistry, operationSourceContract, type OperationDescriptor } from "../src/admin/registry.ts";
import { storedUsageContract } from "../src/admin/source-stored-usage.ts";
import { fixtureRegistry } from "./fixtures/admin-qualification.fixture.ts";
import { managementConfigContract } from "./fixtures/management-config-contract.fixture.ts";

const managementNames = ["task-routing", "background-degradation", "cli-versions", "ip-filter", "tier-config"] as const;
const cases = [
  ...managementNames.map(name => ({ id: `GET /api/settings/${name}`, contract: () => managementConfigContract(name), effect: "643b61733ce7fd2ff7fe2deed3290ecbf1b2abfa241c2e4be895baea5255e368" })),
  ...["GET /api/usage/by-run", "GET /api/usage/model-latency-stats"].map(id => ({ id, contract: () => storedUsageContract(id, operationContractTemplate(id) as ReturnType<typeof managementConfigContract>), effect: "aa428696df29db6d911bd51836f9418f1d230fd34cca4c83e9e7f9a36b586456" })),
];
function candidate(id: string, contract: ReturnType<typeof managementConfigContract>, effect: string) {
  const source = getOperation(id); if (!source) throw new Error(`Missing pinned operation ${id}`);
  const prospective: OperationDescriptor = { ...source, ...contract, databaseInitializationRequired: true, coverage: { status: "invokable", adapterId: "typed.fixture.effect", reason: null } };
  const fixture = fixtureRegistry([prospective]), generated = fixture.getOperation(id)!;
  const record = { ...fixture.getEligibility(id), effectSha256: effect };
  const qualification = { ...generated.qualification!, ...qualificationEffectEvidence(id, { effectEvidence: { sha256: effect } }) };
  return { record, descriptor: { ...generated, qualification } as OperationDescriptor };
}

test("generated effect references pass actual runtime eligibility and reject missing or mismatched proof", () => {
  for (const { id, contract, effect } of cases) {
    const { record, descriptor } = candidate(id, contract(), effect), qualification = descriptor.qualification!;
    expect(qualification.effectSha256).toBe(effect);
    const verified = new OperationRegistry([descriptor], { records: [record] });
    expect(verified.getEligibility(id).status).toBe("verified");
    expect(isVerifiedEligibility(record, { source: descriptor.source, qualification, binding: qualification.binding })).toBe(true);
    const { effectSha256: _unused, ...missingRecord } = record;
    expect(new OperationRegistry([descriptor], { records: [missingRecord] }).getEligibility(id).status).toBe("unavailable");
    const { effectSha256: _missing, ...missingQualification } = qualification;
    expect(new OperationRegistry([{ ...descriptor, qualification: missingQualification }], { records: [record] }).getEligibility(id).status).toBe("unavailable");
    expect(new OperationRegistry([{ ...descriptor, qualification: { ...qualification, effectSha256: "1".repeat(64) } }], { records: [record] }).getEligibility(id).status).toBe("unavailable");
    expect(() => qualificationEffectEvidence(id, {})).toThrow();
  }
});

test("confirmed management and stored-usage consumers dispatch and return closed projections", async () => {
  for (const { id, input, response, expected } of [
    { id: "GET /api/settings/task-routing", input: {}, response: { enabled: true, detectionEnabled: true, taskModelMap: { coding: "fixture-private-model" }, defaultTaskPatterns: { coding: ["fixture-private-pattern"] } }, expected: { enabled: true, detectionEnabled: true, taskModelCount: 1 } },
    { id: "GET /api/usage/by-run", input: { query: { run_id: "fixture-run" } }, response: { runId: "fixture-run", rows: [{ amountUsd: 1.25, model: "fixture-private-model" }] }, expected: { rows: [{ amountUsd: 1.25 }] } },
    { id: "GET /api/usage/model-latency-stats", input: {}, response: { windowHours: 24, entries: [{ provider: "fixture-private-provider", model: "fixture-private-model", totalRequests: 1, successfulRequests: 1, successRate: 1, avgLatencyMs: 10, p50LatencyMs: 10, p95LatencyMs: 10 }] }, expected: { windowHours: 24, entries: [{ totalRequests: 1, successfulRequests: 1, successRate: 1, avgLatencyMs: 10, p50LatencyMs: 10, p95LatencyMs: 10 }] } },
  ]) {
    const found = cases.find(item => item.id === id)!; const { record, descriptor } = candidate(id, found.contract(), found.effect);
    const registry = new OperationRegistry([descriptor], { records: [record] });
    let calls = 0; const executor = createAdminExecutor({ registry, dispatch: async () => { calls++; return { kind: "response", status: 200, body: response }; } });
    executor.bindCredential({ profileId: "omniroute", endpoint: "http://127.0.0.1:20128", apiKey: "fixture-key" });
    try {
      await expect(executor.read(id, input)).rejects.toMatchObject({ code: "confirmation-required" });
      const plan = await executor.plan(id, input), result = await executor.apply(plan.planId, { confirmed: true });
      expect(result.output).toEqual(expected);
      expect(JSON.stringify(result)).not.toContain("fixture-private");
      expect(calls).toBe(1);
    } finally { executor.shutdown(); }
  }
});

test("missing or mismatched effect evidence blocks real consumers before dispatch", async () => {
  for (const id of ["GET /api/settings/task-routing", "GET /api/usage/by-run", "GET /api/usage/model-latency-stats"]) {
    const found = cases.find(item => item.id === id)!; const { record, descriptor } = candidate(id, found.contract(), found.effect);
    const { effectSha256: _omitted, ...missing } = record;
    for (const [d, r] of [[descriptor, missing], [{ ...descriptor, qualification: { ...descriptor.qualification!, effectSha256: "1".repeat(64) } }, record]] as const) {
      let calls = 0; const registry = new OperationRegistry([d], { records: [r] });
      const executor = createAdminExecutor({ registry, dispatch: async () => { calls++; throw new Error("unexpected dispatch"); } });
      executor.bindCredential({ profileId: "omniroute", endpoint: "http://127.0.0.1:20128", apiKey: "fixture-key" });
      try {
        const input = id.endsWith("/by-run") ? { query: { run_id: "fixture-run" } } : {};
        await expect(executor.plan(id, input)).rejects.toMatchObject({ code: "operation-unavailable" });
        expect(calls).toBe(0);
      } finally { executor.shutdown(); }
    }
  }
});


test("real eligibility document parsing and consumers require each prospective effect receipt", async () => {
  const release = JSON.parse(await Bun.file("contracts/release-eligibility.json").text());
  for (const id of ["GET /api/settings/task-routing", "GET /api/usage/by-run", "GET /api/usage/model-latency-stats"]) {
    const found = cases.find(item => item.id === id)!; const { record, descriptor } = candidate(id, found.contract(), found.effect);
    const qualification = descriptor.qualification!;
    const { handlerSha256: _handler, handlerGitBlobSha: _blob, sideEffectSha256: _side, ...binding } = qualification.binding;
    const ingress = "2".repeat(64), lifecycle = "3".repeat(64), outcome = "4".repeat(64);
    const effectPrefix = id.includes("/settings/") ? "management-read-native" : "stored-usage-direct-native";
    const entry = { ...record, binding, contract: operationSourceContract(descriptor), ingressEvidence: { artifact: `provenance/qualification/ingress-${ingress}.json`, sha256: ingress }, lifecycleEvidence: { artifact: `provenance/qualification/core-lifecycle-${lifecycle}.json`, sha256: lifecycle }, effectEvidence: { artifact: `provenance/qualification/${effectPrefix}-${found.effect}.json`, sha256: found.effect }, test: { ...qualification.test, observedOutcome: `provenance/qualification/${outcome}.json` } };
    // The on-disk document has evidence objects; compact hash fields are derived by the real parser.
    delete (entry as {ingressSha256?: string}).ingressSha256; delete (entry as {lifecycleSha256?: string}).lifecycleSha256; delete (entry as {effectSha256?: string}).effectSha256;
    const acceptedQualification = { ...qualification, ingressSha256: ingress, lifecycleSha256: lifecycle };
    for (const variant of ["valid", "missing", "wrong-digest", "wrong-domain"] as const) {
      const dir = await mkdtemp(join(tmpdir(), "qualification-effect-"));
      try {
        await mkdir(join(dir, "src/admin"), { recursive: true }); await mkdir(join(dir, "contracts")); await mkdir(join(dir, "provenance"));
        for (const file of ["eligibility.ts", "preflight-operations.ts", "preflight-operations.json", "source-settings-read.ts", "source-management-config.ts", "source-stored-usage.ts", "source-compression-config.ts", "authorization-policy.ts"]) await copyFile(join(process.cwd(), "src/admin", file), join(dir, "src/admin", file));
        const row = structuredClone(entry);
        if (variant === "missing") delete (row as { effectEvidence?: unknown }).effectEvidence;
        if (variant === "wrong-digest") row.effectEvidence.sha256 = "1".repeat(64);
        if (variant === "wrong-domain") row.effectEvidence.artifact = `provenance/qualification/csrf-lifecycle-${found.effect}.json`;
        await writeFile(join(dir, "contracts/release-eligibility.json"), JSON.stringify({ ...release, operations: [row] }));
        await writeFile(join(dir, "provenance/upstreams.json"), JSON.stringify({ upstreams: [{ id: "omniroute", qualification_source: { kind: "signed-derivation", ...binding.sourceDerivation } }] }));
        const reader = await import(pathToFileURL(join(dir, "src/admin/eligibility.ts")).href);
        const parsed = reader.eligibilityFor(id, reader.createEligibilityIndex());
        if (variant === "valid") {
          expect(parsed.status).toBe("verified");
          expect(reader.isVerifiedEligibility(parsed, { source: descriptor.source, qualification: acceptedQualification, binding: acceptedQualification.binding })).toBe(true);
          const actual = new OperationRegistry([{ ...descriptor, qualification: acceptedQualification }], { records: [parsed] });
          expect(actual.getEligibility(id).status).toBe("verified");
        } else {
          expect(parsed.status === "unavailable" || !reader.isVerifiedEligibility(parsed, { source: descriptor.source, qualification: acceptedQualification, binding: acceptedQualification.binding })).toBe(true);
        }
      } finally { await rm(dir, { recursive: true, force: true }); }
    }
  }
});
