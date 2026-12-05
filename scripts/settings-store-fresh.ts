/** Require fresh native, fault and official-image observations for the complete cohort. */
import { readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { canonicalizeJson } from "../src/admin/registry.ts";
import { settingsStoreIdentity } from "../src/admin/source-settings-store-contracts.ts";
import { operationEvidenceBinding } from "./generate-contracts.ts";
import { SETTINGS_STORE_FAULT_SHA256, SETTINGS_STORE_NATIVE_SHA256, validateSettingsStoreReferences } from "./settings-store-evidence.ts";
import { replaySettingsStoreFault } from "./settings-store-fault-replay.ts";
import { replaySettingsStoreImage, replaySettingsStoreNative } from "./settings-store-replay.ts";

function object(value: unknown): Record<string, any> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Invalid settings-store qualification");
  return value as Record<string, any>;
}
export function verifyFreshSettingsStore(entries: readonly unknown[], root: string): number {
  const selected = entries.map(object).filter(entry => typeof entry.operationId === "string" && settingsStoreIdentity(entry.operationId));
  if (!selected.length) return 0;
  if (selected.length !== 3 || new Set(selected.map(entry => entry.operationId)).size !== 3 || selected.some(entry => entry.status !== "verified")) {
    throw Error("Incomplete settings-store qualification group");
  }
  const base = realpathSync(root);
  if (base !== root) throw Error("Invalid settings-store source root");
  for (const entry of selected) {
    const binding = operationEvidenceBinding(entry.operationId, entry.contract);
    validateSettingsStoreReferences(entry.effectEvidence, entry.ingressEvidence, entry.operationId, binding, entry.test.observedOutcome, base);
  }
  const nativePath = `provenance/qualification/settings-store-native-${SETTINGS_STORE_NATIVE_SHA256}.json`;
  const faultPath = `provenance/qualification/settings-store-failure-${SETTINGS_STORE_FAULT_SHA256}.json`;
  const retainedNative = JSON.parse(readFileSync(resolve(base, nativePath), "utf8"));
  const retainedFault = JSON.parse(readFileSync(resolve(base, faultPath), "utf8"));
  if (canonicalizeJson(replaySettingsStoreNative(base)) !== canonicalizeJson(retainedNative)) throw Error("Settings-store native evidence changed");
  if (canonicalizeJson(replaySettingsStoreFault(base)) !== canonicalizeJson(retainedFault)) throw Error("Settings-store fault evidence changed");
  const image = replaySettingsStoreImage(base, nativePath);
  const resultPath = "provenance/qualification/settings-store-http-b484e9787b3589018981aac9943015dc10a5e0b4e13a6fb7299821d945aad083.json";
  const retainedResult = JSON.parse(readFileSync(resolve(base, resultPath), "utf8"));
  if (canonicalizeJson(JSON.parse(image.resultBytes.toString())) !== canonicalizeJson(retainedResult)) throw Error("Settings-store image evidence changed");
  return selected.length;
}
