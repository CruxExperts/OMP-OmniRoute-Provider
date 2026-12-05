import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { managementConfigIdentity } from "../src/admin/source-management-config.ts";
import type { OperationEvidenceBinding } from "../src/admin/eligibility.ts";
import { canonicalizeJson } from "../src/admin/registry.ts";

const hash = (data: Uint8Array | string) => createHash("sha256").update(data).digest("hex");
const same = (left: unknown, right: unknown) => canonicalizeJson(left) === canonicalizeJson(right);
function requireEvidence(value: unknown, message: string): asserts value { if (!value) throw new Error(`management native evidence: ${message}`); }
function file(root: string, name: string): Buffer {
  requireEvidence(!isAbsolute(name) && !name.includes("\\") && name.split("/").every(part => part && part !== "." && part !== ".."), "unsafe input path");
  const path = resolve(root, name), rel = relative(root, path), stat = lstatSync(path);
  requireEvidence(rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel) && stat.isFile() && !stat.isSymbolicLink() && realpathSync(path) === path && stat.size <= 32 * 1024 * 1024, "invalid input");
  return readFileSync(path);
}
const nativeScript = "6974dffda583f382cd6f5284c39011301f65f5ecf76d568c17ecd231d2a58dea";
const nativeSidecar = "e3c67a919750bbfd7e8e9d1c63b4504bcd554db578959982cf49069c48dc2164";
const fixtureHash = "b3caeb78b77f61c7437ed9392fd572bc39c73ccf6386fd18a81af6b7a9dccaa5";
const ownerPatchHash = "799ac20aa4b17470eb2020fba0f0d048dd414007995ff8aec41cbe667de668aa";
const sourceIdentityHash = "8d033e56fb9ab4ad04aeec2fc24d422918b41f6fd09e41900676d9ae1bf2e5bf";
const names = ["task-routing", "background-degradation", "cli-versions", "ip-filter", "tier-config"] as const;
const projections: Record<string, unknown> = {
  "task-routing": { enabled: false, detectionEnabled: true, taskModelCount: 7 },
  "background-degradation": { enabled: false, mappingCount: 11, patternCount: 19 },
  "cli-versions": { sources: ["default", "default"] },
  "ip-filter": { enabled: false, mode: "blacklist", blacklistCount: 0, whitelistCount: 0, tempBanCount: 0 },
  "tier-config": { providerOverrideCount: 0, modelOverrideCount: 0, freeProviderCount: 16 },
};

/** Verify source, sandbox inputs, native result and exact route binding independently of the producer. */
export function validateManagementReadNativeEvidence(value: unknown, binding: OperationEvidenceBinding, operationId: string, root: string): void {
  const identity = managementConfigIdentity(operationId);
  requireEvidence(identity && binding.sideEffect === "lifecycle" && binding.databaseInitializationRequired === true
    && same(identity, [binding.handlerSha256, binding.handlerGitBlobSha]), "unreviewed operation");
  requireEvidence(value && typeof value === "object" && !Array.isArray(value), "invalid receipt");
  const receipt = value as Record<string, unknown>;
  requireEvidence(same(Object.keys(receipt).sort(), ["boundary", "inputSha256", "observations", "qualification", "sourceIdentity", "status"])
    && receipt.status === "research-observed" && receipt.qualification === false
    && receipt.boundary === "Separate disposable native SQLite and process globals per management handler; absent Request invokes the upstream trusted in-process path. No HTTP or authentication qualification.", "receipt identity");
  const sidecar = JSON.parse(file(root, "test/pinned-ingress.test.ts.inputs.json").toString()) as { files: unknown };
  requireEvidence(Array.isArray(sidecar.files) && sidecar.files.every(item => typeof item === "string"), "input declaration");
  const nativeFixture = "test/fixtures/pinned-ingress/management-read-lifecycle.mjs";
  const inputs = receipt.inputSha256 as Record<string, unknown>;
  const declared = ["test/pinned-ingress.test.ts", "test/pinned-ingress.test.ts.inputs.json", ...sidecar.files as string[], nativeFixture];
  requireEvidence(inputs && typeof inputs === "object" && !Array.isArray(inputs) && new Set(declared).size === declared.length
    && same(Object.keys(inputs).sort(), [...declared].sort()), "input closure");
  requireEvidence(hash(file(root, "test/fixtures/management-config-native/lifecycle.mjs")) === fixtureHash
    && hash(file(root, "test/fixtures/management-config-native/owner.patch")) === ownerPatchHash, "fixture identity");
  const patchedSidecar = `${JSON.stringify({ schemaVersion: 1, files: [...sidecar.files as string[], nativeFixture] }, null, 2)}\n`;
  requireEvidence(hash(patchedSidecar) === nativeSidecar, "patched declaration identity");
  for (const name of declared) {
    const expected = name === "scripts/pinned-ingress.py" ? nativeScript : name === "test/pinned-ingress.test.ts.inputs.json" ? nativeSidecar : name === nativeFixture ? fixtureHash : hash(file(root, name));
    requireEvidence(inputs[name] === expected, `input mismatch: ${name}`);
  }
  requireEvidence(hash(file(root, "scripts/pinned-ingress.py")) === "903a27bceb8cc358cae5ccc764b1888f96c6aa17f7e1facfce80c7a883a24c63", "base owner identity");
  requireEvidence(hash(canonicalizeJson(receipt.sourceIdentity)) === sourceIdentityHash, "source identity mismatch");
  const source = receipt.sourceIdentity as Record<string, unknown>;
  requireEvidence(same(source.sourceDerivation, binding.sourceDerivation) && source.effectiveTreeSha256 === binding.effectiveTreeSha256, "derivation mismatch");
  const sourceFiles = source.sourceFilesSha256 as Record<string, unknown>;
  const route = `src/app/api/settings/${operationId.slice("GET /api/settings/".length)}/route.ts`;
  requireEvidence(sourceFiles && typeof sourceFiles === "object" && sourceFiles[route] === identity[0], "native route source mismatch");
  const expected: unknown[] = [];
  for (const name of names) for (const phase of ["cold", "warm"] as const) {
    const beforeImport = { databasePresent: phase === "warm", taskInitialized: false, backgroundInitialized: false };
    const afterImport = { databasePresent: true, taskInitialized: false, backgroundInitialized: false };
    const afterGet = { databasePresent: true, taskInitialized: name === "task-routing", backgroundInitialized: name === "background-degradation" };
    expected.push({ name, phase, beforeImport, afterImport, afterGet, status: 200, projection: projections[name] });
  }
  requireEvidence(same(receipt.observations, expected), "native observations mismatch");
}
