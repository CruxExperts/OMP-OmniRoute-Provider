import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { operationEvidenceBinding } from "../scripts/generate-contracts.ts";
import { validateManagementReadNativeEvidence } from "../scripts/management-read-native-evidence.ts";
import { selectManagementReadNative, verifyFreshManagementReadNative } from "../scripts/management-read-native-verify.ts";
import { operationRequiresIngressEvidence } from "../src/admin/eligibility.ts";
import { managementConfigContract } from "./fixtures/management-config-contract.fixture.ts";
const MANAGEMENT_CONFIG_READS = ["task-routing", "background-degradation", "cli-versions", "ip-filter", "tier-config"] as const;

const sha = "b5b4a1390285ca6ce9c2eb6b5c49d3eccd036d608d196835dd347ef61b11c169";
const native = JSON.parse(readFileSync(`provenance/qualification/management-read-native-${sha}.json`, "utf8"));
const entries = MANAGEMENT_CONFIG_READS.map(name => ({ operationId: `GET /api/settings/${name}`, status: "verified", contract: managementConfigContract(name), effectEvidence: { artifact: `provenance/qualification/management-read-native-${sha}.json`, sha256: sha } }));
test("five management reads bind one real cold/warm native receipt and one replay", () => {
  for (const entry of entries) {
    const binding = operationEvidenceBinding(entry.operationId, entry.contract);
    expect(binding.sideEffect).toBe("lifecycle");
    expect(binding.databaseInitializationRequired).toBe(true);
    expect(operationRequiresIngressEvidence(entry.operationId)).toBe(true);
    expect(() => validateManagementReadNativeEvidence(native, binding, entry.operationId, process.cwd())).not.toThrow();
  }
  expect(selectManagementReadNative(entries, process.cwd())?.entries).toHaveLength(5);
  expect(verifyFreshManagementReadNative([], process.cwd())).toBe(0);
  expect(() => selectManagementReadNative(entries.slice(1), process.cwd())).toThrow();
  expect(() => selectManagementReadNative([...entries, entries[0]], process.cwd())).toThrow();
});
test("management native evidence rejects altered source, effects, omissions and non-lifecycle bindings", () => {
  const entry = entries[0]!, binding = operationEvidenceBinding(entry.operationId, entry.contract);
  for (const mutate of [
    (v: any) => { v.observations[0].afterImport.databasePresent = false; },
    (v: any) => { v.observations[0].afterGet.taskInitialized = false; },
    (v: any) => { v.observations.pop(); },
    (v: any) => { v.inputSha256["scripts/pinned-ingress.py"] = "0".repeat(64); },
    (v: any) => { v.sourceIdentity.nodeSha256 = "0".repeat(64); },
  ]) { const altered = structuredClone(native); mutate(altered); expect(() => validateManagementReadNativeEvidence(altered, binding, entry.operationId, process.cwd())).toThrow(); }
  expect(() => validateManagementReadNativeEvidence(native, { ...binding, sideEffect: "read" }, entry.operationId, process.cwd())).toThrow();
  expect(() => validateManagementReadNativeEvidence(native, binding, "HEAD /api/settings/task-routing", process.cwd())).toThrow();
});
