import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { operationContractTemplate, operationEvidenceBinding, validateHealthIngressEvidence } from "../scripts/generate-contracts.ts";
import type { OperationSourceContract } from "../src/admin/eligibility.ts";
import { settingsStoreContract } from "../src/admin/source-settings-store-contracts.ts";
import { SETTINGS_STORE_IDENTITIES } from "../src/admin/source-settings-store-reads.ts";
import { SETTINGS_STORE_INGRESS_SHA256, SETTINGS_STORE_NATIVE_SHA256, validateSettingsStoreReferences } from "../scripts/settings-store-evidence.ts";
import { verifyFreshSettingsStore } from "../scripts/settings-store-fresh.ts";

for (const id of Object.keys(SETTINGS_STORE_IDENTITIES)) {
  test(`${id} binds native, fault, image and direct results`, () => {
    const root = process.cwd();
    const contract = settingsStoreContract(id, operationContractTemplate(id) as unknown as OperationSourceContract);
    const binding = operationEvidenceBinding(id, contract);
    const effect = { artifact: `provenance/qualification/settings-store-native-${SETTINGS_STORE_NATIVE_SHA256}.json`, sha256: SETTINGS_STORE_NATIVE_SHA256 };
    const ingress = { artifact: `provenance/qualification/ingress-${SETTINGS_STORE_INGRESS_SHA256}.json`, sha256: SETTINGS_STORE_INGRESS_SHA256 };
    const result = JSON.parse(readFileSync("provenance/qualification/settings-store-http-b484e9787b3589018981aac9943015dc10a5e0b4e13a6fb7299821d945aad083.json", "utf8"));
    const name = id.slice("GET /api/settings/".length);
    const projection = result.cases[name].projection;
    const body = name === "qdrant" ? { enabled: projection.enabled, configured: projection.hasApiKey } : projection;
    const stateDirectory = resolve(root, ".agents/state");
    mkdirSync(stateDirectory, { recursive: true, mode: 0o700 });
    const directory = mkdtempSync(resolve(stateDirectory, "settings-evidence-test-"));
    const path = resolve(directory, "outcome.json");
    const local = relative(root, path);
    try {
      writeFileSync(path, JSON.stringify({ operationId:id, observation:{result:{status:200,body}} }));
      expect(() => validateSettingsStoreReferences(effect, ingress, id, binding, local, root)).not.toThrow();
      expect(() => validateHealthIngressEvidence(ingress, binding, id, [], { contract, directOutcomePath:local, nativeReference:effect })).not.toThrow();
      expect(() => validateSettingsStoreReferences({ ...effect, sha256:"0".repeat(64) }, ingress, id, binding, local, root)).toThrow("reference identity");
      expect(() => validateSettingsStoreReferences(effect, { ...ingress, sha256:"0".repeat(64) }, id, binding, local, root)).toThrow("reference identity");
      writeFileSync(path, JSON.stringify({ operationId:id, observation:{result:{status:200,body:{forged:true}}} }));
      expect(() => validateSettingsStoreReferences(effect, ingress, id, binding, local, root)).toThrow("direct and image projection mismatch");
    } finally { rmSync(directory, { recursive:true, force:true }); }
  });
}

test("fresh settings replay rejects incomplete cohorts before dispatch", () => {
  expect(verifyFreshSettingsStore([], process.cwd())).toBe(0);
  expect(() => verifyFreshSettingsStore([{ operationId:"GET /api/settings/memory", status:"verified" }], process.cwd())).toThrow("Incomplete settings-store qualification group");
});

test("settings candidate builder rejects paths outside private task state", async () => {
  const { buildSettingsStoreCandidate } = await import("../scripts/build-settings-store-candidate.ts");
  expect(() => buildSettingsStoreCandidate("/tmp/settings-store-candidate-not-owned")).toThrow("private task directory");
});
