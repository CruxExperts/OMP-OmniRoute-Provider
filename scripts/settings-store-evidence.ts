/** Validate separately captured settings-store witnesses without promoting records. */
import { createHash } from "node:crypto";
import { copyFileSync, lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { canonicalizeJson } from "../src/admin/registry.ts";
import { settingsStoreIdentity } from "../src/admin/source-settings-store-contracts.ts";
import { stageSqliteReadNative } from "./sqlite-read-native-replay.ts";
import { validateSettingsStoreImage, validateSettingsStoreNative } from "./settings-store-replay.ts";
import { stageSettingsStoreFault, validateSettingsStoreFault } from "./settings-store-fault-replay.ts";

export const SETTINGS_STORE_NATIVE_SHA256 = "b68311876a2c6eab8e68296dc133d1ba3fbf622168cc1ca5527072ccbe63ae3a";
export const SETTINGS_STORE_FAULT_SHA256 = "6f8a053a33d8cd1a59103b6a249acfc12f59b56c8606751e49400b402bb19f04";
export const SETTINGS_STORE_INGRESS_SHA256 = "1bc7b56f3da1e0bd809a10c554a6e87929f6652ec68dab3823c2139c7b14ca1e";
const controllerSha = "cce88fbd5633f78ab5e866d832ce56de3e4da7331b2d242f6f58dbe44ca950a2";
const resultSha = "b484e9787b3589018981aac9943015dc10a5e0b4e13a6fb7299821d945aad083";
const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const same = (left: unknown, right: unknown) => canonicalizeJson(left) === canonicalizeJson(right);
function required(value: unknown, message: string): asserts value {
  if (!value) throw Error(`Settings-store evidence: ${message}`);
}
function object(value: unknown): Record<string, unknown> {
  required(value && typeof value === "object" && !Array.isArray(value), "invalid object");
  return value as Record<string, unknown>;
}
function file(root: string, name: string): Buffer {
  required(!isAbsolute(name) && !name.includes("\\") && name.split("/").every(part => part && part !== "." && part !== ".."), "invalid path");
  const path = resolve(root, name);
  const local = relative(root, path);
  const info = lstatSync(path);
  required(local !== ".." && !local.startsWith(`..${sep}`) && !isAbsolute(local) && info.isFile()
    && !info.isSymbolicLink() && realpathSync(path) === path && info.size < 32_000_000, "invalid file");
  return readFileSync(path);
}
const reference = (prefix: string, digest: string) => ({ artifact: `provenance/qualification/${prefix}-${digest}.json`, sha256: digest });

export function validateSettingsStoreReferences(effect: unknown, ingress: unknown, id: string, binding: unknown, directPath: string, root: string): void {
  const identity = settingsStoreIdentity(id);
  const actual = object(binding);
  required(identity && actual.handlerSha256 === identity[0] && actual.handlerGitBlobSha === identity[1]
    && actual.sideEffect === "lifecycle" && actual.databaseInitializationRequired === true
    && same(actual.sourceDerivation, { record: "provenance/derivations/omniroute-3.8.54-startup/manifest.json", sha256: "f2b898a24644ee6f08fb08d06a1246bba31aeaa85577af233aa4097fe1d39f07" })
    && actual.effectiveTreeSha256 === "1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4", "operation binding");
  const nativeRef = reference("settings-store-native", SETTINGS_STORE_NATIVE_SHA256);
  const ingressRef = reference("ingress", SETTINGS_STORE_INGRESS_SHA256);
  required(same(effect, nativeRef) && same(ingress, ingressRef), "reference identity");
  const readRef = (ref: { artifact: string; sha256: string }): Buffer => {
    const bytes = file(root, ref.artifact);
    required(hash(bytes) === ref.sha256, "reference digest");
    return bytes;
  };
  const envelope = object(JSON.parse(readRef(ingressRef).toString()));
  required(same(envelope, { schemaVersion: 1, classification: "research-only-not-qualification", profile: "settings-store",
    controller: reference("settings-store-controller", controllerSha), result: reference("settings-store-http", resultSha),
    fault: reference("settings-store-failure", SETTINGS_STORE_FAULT_SHA256) }), "envelope");
  const nativeBytes = readRef(nativeRef);
  const fault = JSON.parse(readRef(reference("settings-store-failure", SETTINGS_STORE_FAULT_SHA256)).toString());
  const controller = JSON.parse(readRef(reference("settings-store-controller", controllerSha)).toString());
  const resultBytes = readRef(reference("settings-store-http", resultSha));
  const parent = mkdtempSync(resolve(tmpdir(), "settings-store-evidence-"));
  try {
    const native = stageSqliteReadNative(root, parent, "native");
    copyFileSync(resolve(root, "test/fixtures/settings-store-native/lifecycle.mjs"), resolve(native.stage, "test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs"));
    copyFileSync(resolve(root, "src/admin/source-settings-store-reads.ts"), resolve(native.stage, "test/fixtures/pinned-ingress/sqlite-read-projection.ts"));
    validateSettingsStoreNative(JSON.parse(nativeBytes.toString()), native.stage, root);
    const failure = stageSettingsStoreFault(root, parent);
    validateSettingsStoreFault(fault, failure.stage);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
  validateSettingsStoreImage(root, controller, resultBytes, nativeBytes);
  const name = id.slice("GET /api/settings/".length);
  const image = object(object(JSON.parse(resultBytes.toString()).cases)[name]);
  const projected = object(image.projection);
  const expected = name === "qdrant" ? { enabled: projected.enabled, configured: projected.hasApiKey } : projected;
  const direct = object(JSON.parse(file(root, directPath).toString()));
  const observation = object(direct.observation);
  const outcome = object(observation.result);
  required(direct.operationId === id && outcome.status === 200 && same(outcome.body, expected), "direct and image projection mismatch");
}
