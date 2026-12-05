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

/** Independently binds the original stored-usage handlers to a native core replay. */
export function validateStoredUsageDirectNativeEvidence(value: unknown, binding: OperationEvidenceBinding, operationId: string, root: string): void {
  const identities: Record<string, readonly [string, string]> = {
    'GET /api/usage/by-run': ['a07ea8704f1cf86aab5538a4c328d3d18aa3f8fb7e83f3e1c38cdd81c89b2dfd', 'e074e9caba16ce1787a1ba68750d0be28b3c4655'],
    'GET /api/usage/model-latency-stats': ['bbf5bae04dd85446038f1654a0735885ba5a9c81c45483b0c7adf69fa5d88228', 'bd096d94960e96b73596ace951f4c5282c0fc453'],
  };
  const identity = identities[operationId];
  requireEvidence(identity && binding.sideEffect === 'lifecycle' && binding.databaseInitializationRequired && same(identity, [binding.handlerSha256, binding.handlerGitBlobSha]), 'unreviewed stored usage handler');
  requireEvidence(value && typeof value === 'object' && !Array.isArray(value), 'invalid stored usage receipt');
  const receipt = value as Record<string, unknown>;
  requireEvidence(same(Object.keys(receipt).sort(), ['boundary', 'inputSha256', 'observations', 'qualification', 'sourceIdentity', 'status']) && receipt.status === 'research-observed' && receipt.qualification === false && receipt.boundary === 'Original handlers, forwarded synthetic trusted identity and real native core; not an HTTP or authentication test.', 'stored usage receipt identity');
  const fixture = 'test/fixtures/pinned-ingress/stored-usage-direct-lifecycle.mjs';
  const fixtureSha = '4298d71de61bd10f3c0e801e2e8b55250d1f147bd9cdcbda02016603093dd0b6';
  requireEvidence(hash(file(root, 'test/fixtures/stored-usage-direct-native/lifecycle.mjs')) === fixtureSha && hash(file(root, 'test/fixtures/stored-usage-direct-native/owner.patch')) === 'f340435d7897d3407936c3462c7a61d0202cb2e4579c48782d2bc52584b37f23', 'stored usage fixture identity');
  const declaration = JSON.parse(file(root, 'test/pinned-ingress.test.ts.inputs.json').toString()) as { files: unknown };
  requireEvidence(Array.isArray(declaration.files) && declaration.files.every(item => typeof item === 'string'), 'stored usage input declaration');
  const declared = ['test/pinned-ingress.test.ts', 'test/pinned-ingress.test.ts.inputs.json', ...declaration.files as string[], fixture];
  const inputs = receipt.inputSha256 as Record<string, unknown>;
  requireEvidence(inputs && typeof inputs === 'object' && !Array.isArray(inputs) && new Set(declared).size === declared.length && same(Object.keys(inputs).sort(), [...declared].sort()), 'stored usage input closure');
  for (const name of declared) {
    const expected = name === 'scripts/pinned-ingress.py' ? '3eb1cb2b4d77045f3376f2f36cd1c636330d622c8e5f1f71b9cf572fbcf4a4b0' : name === 'test/pinned-ingress.test.ts.inputs.json' ? '8840cfe3e09bcc445dc4bc4c87c37b65568351b9738299953dfa928ca37d1b2b' : name === fixture ? fixtureSha : hash(file(root, name));
    requireEvidence(inputs[name] === expected, 'stored usage input mismatch');
  }
  requireEvidence(hash(file(root, 'scripts/pinned-ingress.py')) === '903a27bceb8cc358cae5ccc764b1888f96c6aa17f7e1facfce80c7a883a24c63' && hash(canonicalizeJson(receipt.sourceIdentity)) === sourceIdentityHash, 'stored usage source identity');
  const source = receipt.sourceIdentity as Record<string, unknown>, files = source.sourceFilesSha256 as Record<string, unknown>;
  const route = operationId === 'GET /api/usage/by-run' ? 'src/app/api/usage/by-run/route.ts' : 'src/app/api/usage/model-latency-stats/route.ts';
  requireEvidence(same(source.sourceDerivation, binding.sourceDerivation) && source.effectiveTreeSha256 === binding.effectiveTreeSha256 && files[route] === identity[0], 'stored usage source binding');
  const rows = receipt.observations;
  requireEvidence(Array.isArray(rows) && rows.length === 2, 'stored usage observations missing');
  const stats = { windowHours: 24, entries: [{ totalRequests: 2, successfulRequests: 1, successRate: 0.5, avgLatencyMs: 2000, p50LatencyMs: 3000, p95LatencyMs: 3000 }] };
  const limited = { windowHours: 24, entries: [{ totalRequests: 1, successfulRequests: 0, successRate: 0, avgLatencyMs: 3000, p50LatencyMs: 3000, p95LatencyMs: 3000 }] };
  for (const [index, value] of rows.entries()) {
    requireEvidence(value && typeof value === 'object' && !Array.isArray(value), 'invalid stored usage observation');
    const row = value as Record<string, unknown>;
    requireEvidence(same(Object.keys(row).sort(), ['afterImport', 'beforeImport', 'countsUnchanged', 'driver', 'limited', 'phase', 'projectedPrivateTextExcluded', 'run', 'stats']) && row.phase === (index ? 'warm' : 'cold') && row.beforeImport === Boolean(index) && row.afterImport === true && row.driver === 'node:sqlite' && row.countsUnchanged === true && row.projectedPrivateTextExcluded === true && same(row.run, { rows: [{ amountUsd: 1.25 }] }) && same(row.stats, stats) && same(row.limited, limited), 'stored usage observation mismatch');
  }
}
