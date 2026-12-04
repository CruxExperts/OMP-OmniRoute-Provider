import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { settingsReadIdentity } from "../src/admin/source-settings-read.ts";
import type { OperationEvidenceBinding } from "../src/admin/eligibility.ts";
import { canonicalizeJson } from "../src/admin/registry.ts";

const hash = (data: Uint8Array | string) => createHash("sha256").update(data).digest("hex");
const same = (left: unknown, right: unknown) => canonicalizeJson(left) === canonicalizeJson(right);
function requireEvidence(value: unknown, message: string): asserts value { if (!value) throw new Error(`settings native evidence: ${message}`); }
function file(root: string, name: string): Buffer {
  requireEvidence(!isAbsolute(name) && !name.includes("\\") && name.split("/").every(part => part && part !== "." && part !== ".."), "unsafe input path");
  const path = resolve(root, name), rel = relative(root, path), stat = lstatSync(path);
  requireEvidence(rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel) && stat.isFile() && !stat.isSymbolicLink() && realpathSync(path) === path && stat.size <= 32 * 1024 * 1024, "invalid input");
  return readFileSync(path);
}
const nativeScript = "a442cc9e574f00e08729df851486691bc24b90fc8e6ac18ecac36fe5fb0f6a87";
const nativeSidecar = "82b0a0cb856fb9fdc6a335e5c018cfe5743b1951d577669056ddf7422cbbefa2";
const fixtureHash = "562c14b85d254c1980351571e048b79a0e4db0e4eaca7db5520a0cd1219ae016";
const ownerPatchHash = "8d22ed8808cd19c01c7be54abdad1c9f1b61cf2b477444c4c539c75debc2eef5";
const sourceIdentityHash = "8d033e56fb9ab4ad04aeec2fc24d422918b41f6fd09e41900676d9ae1bf2e5bf";
const names = ["auto-disable-accounts", "combo-defaults", "thinking-budget", "system-prompt", "payload-rules"] as const;
const projections: Record<string, unknown> = {
  "auto-disable-accounts": { enabled: false, threshold: 3, scope: "all" },
  "combo-defaults": { comboDefaults: { maxRetries: 1, retryDelayMs: 2000, fallbackDelayMs: 0, handoffThreshold: 0.85, maxMessagesForSummary: 30, maxComboDepth: 3, trackMetrics: true, reasoningTokenBufferEnabled: true, zeroLatencyOptimizationsEnabled: false } },
  "thinking-budget": { mode: "passthrough", customBudget: 10240, effortLevel: "medium" },
  "system-prompt": { enabled: false },
  "payload-rules": { default: 0, override: 0, filter: 0, defaultRaw: 0 },
};

/** Verify source, sandbox inputs, native result and exact route binding independently of the producer. */
export function validateSettingsReadNativeEvidence(value: unknown, binding: OperationEvidenceBinding, operationId: string, root: string): void {
  const identity = settingsReadIdentity(operationId);
  requireEvidence(identity && binding.sideEffect === "lifecycle" && binding.databaseInitializationRequired === true
    && same(identity, [binding.handlerSha256, binding.handlerGitBlobSha]), "unreviewed operation");
  requireEvidence(value && typeof value === "object" && !Array.isArray(value), "invalid receipt");
  const receipt = value as Record<string, unknown>;
  requireEvidence(same(Object.keys(receipt).sort(), ["boundary", "inputSha256", "observations", "qualification", "sourceIdentity", "status"])
    && receipt.status === "research-observed" && receipt.qualification === false
    && receipt.boundary === "Separate disposable native SQLite and process globals per handler; absent Request invokes the upstream trusted in-process path. No HTTP or authentication qualification.", "receipt identity");
  const sidecar = JSON.parse(file(root, "test/pinned-ingress.test.ts.inputs.json").toString()) as { files: unknown };
  requireEvidence(Array.isArray(sidecar.files) && sidecar.files.every(item => typeof item === "string"), "input declaration");
  const nativeFixture = "test/fixtures/pinned-ingress/settings-read-lifecycle.mjs";
  const inputs = receipt.inputSha256 as Record<string, unknown>;
  const declared = ["test/pinned-ingress.test.ts", "test/pinned-ingress.test.ts.inputs.json", ...sidecar.files as string[], nativeFixture];
  requireEvidence(inputs && typeof inputs === "object" && !Array.isArray(inputs) && new Set(declared).size === declared.length
    && same(Object.keys(inputs).sort(), [...declared].sort()), "input closure");
  requireEvidence(hash(file(root, "test/fixtures/settings-read-native/lifecycle.mjs")) === fixtureHash
    && hash(file(root, "test/fixtures/settings-read-native/owner.patch")) === ownerPatchHash, "fixture identity");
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
    const beforeImport = { databasePresent: phase === "warm", thinkingInitialized: false, systemInitialized: false };
    const afterImport = { databasePresent: true, thinkingInitialized: false, systemInitialized: false };
    const afterGet = { databasePresent: true, thinkingInitialized: name === "thinking-budget", systemInitialized: name === "system-prompt" };
    expected.push({ name, phase, beforeImport, afterImport, afterGet, status: 200, projection: projections[name] });
  }
  requireEvidence(same(receipt.observations, expected), "native observations mismatch");
}
