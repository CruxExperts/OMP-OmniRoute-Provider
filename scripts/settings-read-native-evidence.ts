import { usageModelsIdentity } from "../src/admin/source-usage-models.ts";
import { compressionConfigIdentity } from "../src/admin/source-compression-config.ts";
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


const COMPRESSION_FIXTURES: Record<string, readonly [string, string]> = {
  "test/fixtures/pinned-ingress/compression-config-lifecycle.mjs": ["test/fixtures/compression-config-native/lifecycle.mjs", "62996930c24da9838c2d664c8e2462f86a94dc7fd8d098dfa6d1560e8226c162"],
  "test/fixtures/pinned-ingress/compression-config-http-init.mjs": ["test/fixtures/compression-config-http/native-init.mjs", "2218deb89ab045ae66f9cf05407d4ee3c7fcd7d36cf937b7cccb4b6f0d625f6e"],
  "test/fixtures/pinned-ingress/compression-config-http-pilot.mjs": ["test/fixtures/compression-config-http/pilot.mjs", "6199673f984e3e830457ae8661c2184674d9353d02850d2efc2f4efc572724f9"],
  "test/fixtures/pinned-ingress/compression-config-http-ultra.ts": ["test/fixtures/compression-config-http/ultra-boundary.ts", "01def2a7b9c029a94b39dfbc4bd26df8b801822d593dd2b60f9dabe1f61de95c"],
};
function validateCompressionInputs(receipt: Record<string, unknown>, root: string, http: boolean): void {
  const sidecar = JSON.parse(file(root, "test/pinned-ingress.test.ts.inputs.json").toString()) as { files: unknown };
  requireEvidence(Array.isArray(sidecar.files) && sidecar.files.every(item => typeof item === "string"), "compression input declaration");
  const staged = Object.keys(COMPRESSION_FIXTURES).slice(0, http ? 4 : 1);
  const names = ["test/pinned-ingress.test.ts", "test/pinned-ingress.test.ts.inputs.json", ...sidecar.files as string[], ...staged];
  const inputs = receipt.inputSha256 as Record<string, unknown>;
  requireEvidence(inputs && typeof inputs === "object" && !Array.isArray(inputs) && new Set(names).size === names.length && same(Object.keys(inputs).sort(), names.sort()), "compression input closure");
  const expectedScript = http ? "b990eedae8181eefca8074a704a368f9b9ed7e0ad57ec0873ad10be2cfcd0a70" : "10234126e64fdfb70042ce62e02e09a49bbbc8b6fcb431dad18e5a5d28bcc976";
  const expectedSidecar = http ? "6f76d9036e3f83934e203e7ec930a0226d3f6667b331a73c2e3e2eec1e9b69a7" : "049988d89c05921e83cc0ef5f0ea15d297de7ae7e2601110e429beaf5fc34933";
  const owner = http ? "test/fixtures/compression-config-http/owner.patch" : "test/fixtures/compression-config-native/owner.patch";
  const ownerHash = http ? "81a2b129602d6b425c545ac3dc118677d37b73a0310fe1985eebac9877957c8d" : "6f7cc128f5e075e68da1358c1088ca0cf6a6edb2f4ed447ac2052744682d915c";
  requireEvidence(hash(file(root, owner)) === ownerHash && hash(file(root, "scripts/pinned-ingress.py")) === "903a27bceb8cc358cae5ccc764b1888f96c6aa17f7e1facfce80c7a883a24c63", "compression owner identity");
  const patchedSidecar = `${JSON.stringify({ schemaVersion: 1, files: [...sidecar.files as string[], ...staged] }, null, 2)}\n`;
  requireEvidence(hash(patchedSidecar) === expectedSidecar, "compression patched declaration");
  for (const name of names) {
    const fixture = COMPRESSION_FIXTURES[name];
    const expected = name === "scripts/pinned-ingress.py" ? expectedScript : name === "test/pinned-ingress.test.ts.inputs.json" ? expectedSidecar : fixture ? fixture[1] : hash(file(root, name));
    if (fixture) requireEvidence(hash(file(root, fixture[0])) === fixture[1], "compression fixture drift");
    requireEvidence(inputs[name] === expected, `compression input mismatch: ${name}`);
  }
}
function compressionBinding(binding: OperationEvidenceBinding, operationId: string): readonly [string, string] {
  const identity = compressionConfigIdentity(operationId);
  requireEvidence(identity && binding.sideEffect === "lifecycle" && binding.databaseInitializationRequired === true && same(identity, [binding.handlerSha256, binding.handlerGitBlobSha]), "unreviewed compression handler");
  return identity;
}

const COMPRESSION_NATIVE_PHASES = [{"phase":"cold","priorDb":false,"denied":[401,401,401],"tableBeforeGet":false,"tableCreatedOrPresent":true,"projectedPrivateTextExcluded":true,"projection":{"settings":{"enabled":false,"defaultMode":"off","autoTriggerMode":"lite","autoTriggerTokens":0,"cacheMinutes":5,"preserveSystemPrompt":true,"preserveSystemPromptMode":"always","ultraEngine":"heuristic","ultraSlmPrewarm":false,"aggressive":{"maxTokensPerMessage":2048}},"mcp":{"enabled":true,"maxTextChars":50000},"telemetry":{"totalRuns":0,"totalTokensSaved":0,"runsWithStyles":0,"bypassCount":0,"totalOutputTokens":0}}},{"phase":"warm","priorDb":true,"denied":[401,401,401],"tableBeforeGet":true,"tableCreatedOrPresent":true,"projectedPrivateTextExcluded":true,"projection":{"settings":{"enabled":true,"defaultMode":"ultra","autoTriggerMode":"standard","autoTriggerTokens":512,"cacheMinutes":15,"preserveSystemPrompt":false,"preserveSystemPromptMode":"never","ultraEngine":"slm","ultraSlmPrewarm":false,"aggressive":{"maxTokensPerMessage":5000}},"mcp":{"enabled":false,"maxTextChars":700},"telemetry":{"totalRuns":1,"totalTokensSaved":60,"runsWithStyles":1,"bypassCount":1,"totalOutputTokens":5}}}];
const COMPRESSION_HTTP_OBSERVATION = {"prewarmBoundaryObserved":true,"roles":{"key-manage":200,"key-admin":200,"key-unscoped":403,"oma-read":401,"oma-write":401,"oma-admin":401},"comboDefaultPresent":true,"unsupportedOperations":0,"matched":true,"denied":[401,401,401],"invalid":[403,403,403],"defaults":[{"enabled":false,"defaultMode":"off","autoTriggerMode":"lite","autoTriggerTokens":0,"cacheMinutes":5,"preserveSystemPrompt":true,"preserveSystemPromptMode":"always","ultraEngine":"heuristic","ultraSlmPrewarm":false,"aggressive":{"maxTokensPerMessage":2048}},{"enabled":true,"maxTextChars":50000},{"totalRuns":0,"totalTokensSaved":0,"runsWithStyles":0,"bypassCount":0,"totalOutputTokens":0}],"populated":[{"enabled":true,"defaultMode":"ultra","autoTriggerMode":"standard","autoTriggerTokens":512,"cacheMinutes":15,"preserveSystemPrompt":false,"preserveSystemPromptMode":"never","ultraEngine":"slm","ultraSlmPrewarm":true,"aggressive":{"maxTokensPerMessage":5000}},{"enabled":false,"maxTextChars":700},{"totalRuns":1,"totalTokensSaved":60,"runsWithStyles":1,"bypassCount":1,"totalOutputTokens":5}],"malformedMcpDefaults":true,"warmCacheObserved":true,"tableBefore":false,"tableAfter":true,"failure":[500,500,200],"telemetryFailureEqualsEmpty":true,"projectedPrivateTextExcluded":true};

/** Validate real native cold/warm effects and exact source/input closure. */
export function validateCompressionConfigNativeEvidence(value: unknown, binding: OperationEvidenceBinding, operationId: string, root: string): void {
  const identity = compressionBinding(binding, operationId);
  requireEvidence(value && typeof value === "object" && !Array.isArray(value), "invalid compression native receipt");
  const receipt = value as Record<string, unknown>;
  requireEvidence(same(Object.keys(receipt).sort(), ["classification", "inputSha256", "phases", "source"]) && receipt.classification === "research-only-not-qualification", "compression native identity");
  validateCompressionInputs(receipt, root, false);
  requireEvidence(hash(canonicalizeJson(receipt.source)) === "bcfdae6aa866b9c69efb565622ac28445bed7d272c073946e25fc4a56f022566", "compression native source identity");
  const source = receipt.source as Record<string, unknown>, files = source.sourceFilesSha256 as Record<string, unknown>;
  requireEvidence(source.effectiveTreeSha256 === binding.effectiveTreeSha256 && files[`src/app${operationId.slice(4)}/route.ts`] === identity[0] && same(receipt.phases, COMPRESSION_NATIVE_PHASES), "compression native observation");
}
/** Validate the bounded Next HTTP fixture, including its explicit non-executing SLM boundary. */
export function validateCompressionConfigHttpEvidence(value: unknown, binding: OperationEvidenceBinding, operationId: string, root: string): void {
  const identity = compressionBinding(binding, operationId);
  requireEvidence(value && typeof value === "object" && !Array.isArray(value), "invalid compression HTTP receipt");
  const receipt = value as Record<string, unknown>;
  requireEvidence(same(Object.keys(receipt).sort(), ["archiveSha256", "buildScope", "classification", "effectiveTreeSha256", "inputSha256", "limitations", "native", "nodeSha256", "observation", "sourceDerivation", "sourceFilesSha256"]) && receipt.classification === "research-only-not-qualification", "compression HTTP identity");
  validateCompressionInputs(receipt, root, true);
  const files = receipt.sourceFilesSha256 as Record<string, unknown>;
  requireEvidence(receipt.archiveSha256 === "263fc515823b2e99e7694e4ae5294ce4c284da774ce8471061744cff7fffbca0" && receipt.nodeSha256 === "62d66443847de1f527f74afe715900b12884ace52136dc9cd8e91e61acc2f527" && same(receipt.sourceDerivation, binding.sourceDerivation) && receipt.effectiveTreeSha256 === binding.effectiveTreeSha256 && files[`src/app${operationId.slice(4)}/route.ts`] === identity[0], "compression HTTP source binding");
  requireEvidence(hash(canonicalizeJson(files)) === "899d309d1a6ac5d38596271321163e9c487f7dcdc90112f5c0f4d553a3f4fd69" && hash(canonicalizeJson(receipt.buildScope)) === "ac191246786cce0c1352925c537d2800b2a4d93225f2e85f8ed6b0498b64ceba" && same(receipt.observation, COMPRESSION_HTTP_OBSERVATION), "compression HTTP observation");
  const native = receipt.native as Record<string, unknown>;
  requireEvidence(same(native, { driver: "node:sqlite", migrationCount: 240, migrationSha256: "57d3e75d83e97ed2a49b8dff78f1692507284df692df904dd42c230fcc18888c", empty: true }), "compression HTTP native initialization");
  requireEvidence(same(receipt.limitations, ["Fixture storage boundary and synthetic backend failure; SLM prewarm is an observable non-executing boundary; unrelated routes and instrumentation are excluded. Not production lifecycle or operation qualification."]), "compression HTTP limitations");
}

// Research inputs only: these validators do not grant operation eligibility.
function usageModelsInputs(receipt: Record<string, unknown>, root: string): void {
  const sidecar = JSON.parse(file(root, "test/pinned-ingress.test.ts.inputs.json").toString()) as { files: unknown };
  requireEvidence(Array.isArray(sidecar.files) && sidecar.files.every(item => typeof item === "string"), "usage models input declaration");
  const fixture = "test/fixtures/pinned-ingress/usage-models-direct-lifecycle.mjs", fixtureHash = "df8bcd247c986b394c48eb2571a2f0b312eabe911bdb5ba4811911c0c3c49b1f";
  const names = ["test/pinned-ingress.test.ts", "test/pinned-ingress.test.ts.inputs.json", ...sidecar.files as string[], fixture], inputs = receipt.inputSha256 as Record<string, unknown>;
  requireEvidence(inputs && typeof inputs === "object" && !Array.isArray(inputs) && new Set(names).size === names.length && same(Object.keys(inputs).sort(), [...names].sort()), "usage models input closure");
  requireEvidence(hash(file(root, "test/fixtures/usage-models-native/owner.patch")) === "8f386a3f6a27e644d8f8621dee41a8f5d4346cb571114f174445e72e1cd37bdf" && hash(file(root, "test/fixtures/usage-models-native/lifecycle.mjs")) === fixtureHash && hash(file(root, "scripts/pinned-ingress.py")) === "903a27bceb8cc358cae5ccc764b1888f96c6aa17f7e1facfce80c7a883a24c63", "usage models owner identity");
  const sidecarHash = "a569d0112aac8efef10c1a6751ff97d9c2310bee683ae72fb12fc09bf162074b";
  requireEvidence(hash(`${JSON.stringify({ schemaVersion: 1, files: [...sidecar.files as string[], fixture] }, null, 2)}\n`) === sidecarHash, "usage models staged declaration");
  for (const name of names) {
    const expected = name === "scripts/pinned-ingress.py" ? "ea5cba42a0a6f832dc3bd1dbcf5b78914a663a5a09515a895927d5dd7c3a8091" : name === "test/pinned-ingress.test.ts.inputs.json" ? sidecarHash : name === fixture ? fixtureHash : hash(file(root, name));
    requireEvidence(inputs[name] === expected, `usage models input mismatch: ${name}`);
  }
}
function usageModelsBinding(binding: OperationEvidenceBinding, id: string): readonly [string, string] {
  const identity = usageModelsIdentity(id);
  requireEvidence(identity && binding.sideEffect === "lifecycle" && binding.databaseInitializationRequired === true && same(identity, [binding.handlerSha256, binding.handlerGitBlobSha]), "unreviewed usage models operation");
  return identity;
}
const usageProjection = { usage: { requests: 1, tokens: 12, activeDays: 1 }, history: { entryStatus: "unknown", counts24h: { success: 0, failed: 0, dryRun: 0 } }, inbox: { totalUnseen: 1, returnedModels: 1 } };
export function validateUsageModelsNativeEvidence(value: unknown, binding: OperationEvidenceBinding, id: string, root: string): void {
  const identity = usageModelsBinding(binding, id);
  requireEvidence(value && typeof value === "object" && !Array.isArray(value), "invalid usage models native receipt");
  const receipt = value as Record<string, unknown>;
  requireEvidence(same(Object.keys(receipt).sort(), ["boundary", "inputSha256", "observations", "qualification", "sourceIdentity", "status"]) && receipt.status === "research-observed" && receipt.qualification === false && receipt.boundary === "Original handlers, forwarded synthetic trusted identity and real native core; not an HTTP or authentication test.", "usage models native identity");
  usageModelsInputs(receipt, root);
  requireEvidence(hash(canonicalizeJson(receipt.sourceIdentity)) === "8d033e56fb9ab4ad04aeec2fc24d422918b41f6fd09e41900676d9ae1bf2e5bf", "usage models native source identity");
  const source = receipt.sourceIdentity as Record<string, unknown>, files = source.sourceFilesSha256 as Record<string, unknown>;
  requireEvidence(same(source.sourceDerivation, binding.sourceDerivation) && source.effectiveTreeSha256 === binding.effectiveTreeSha256 && files[`src/app${id.slice(4)}/route.ts`] === identity[0], "usage models native source binding");
  const observations = ["cold", "warm"].map((phase, index) => ({ phase, beforeImport: Boolean(index), afterImport: true, driver: "node:sqlite", countsUnchanged: true, projection: usageProjection, projectedPrivateTextExcluded: true }));
  requireEvidence(same(receipt.observations, observations), "usage models native observations");
}
/** Original native handlers with one counted, synthetic getDbInstance failure seam. */
export function validateUsageModelsFailureEvidence(value: unknown, binding: OperationEvidenceBinding, operationId: string, root: string): void {
  usageModelsBinding(binding, operationId);
  requireEvidence(binding.effectiveTreeSha256 === "1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4" && same(binding.sourceDerivation, { record: "provenance/derivations/omniroute-3.8.54-startup/manifest.json", sha256: "f2b898a24644ee6f08fb08d06a1246bba31aeaa85577af233aa4097fe1d39f07" }), "usage failure derivation");
  requireEvidence(value && typeof value === "object" && !Array.isArray(value), "invalid usage failure receipt");
  const receipt = value as Record<string, unknown>;
  requireEvidence(same(Object.keys(receipt).sort(), ["boundary", "countsUnchanged", "driver", "failures", "inputSha256", "qualification", "recovered", "sourceIdentity", "status"]) && receipt.status === "research-observed" && receipt.qualification === false && receipt.boundary === "Original handlers and compliance module with one synthetic getDbInstance failure seam; no HTTP or auth claim." && receipt.driver === "node:sqlite" && receipt.countsUnchanged === true && same(receipt.recovered, [200,200,200]) && same(receipt.failures, [{status:500,faultCalls:2,emptyHistory:false},{status:200,faultCalls:3,emptyHistory:true},{status:500,faultCalls:2,emptyHistory:false}]), "usage failure observations");
  requireEvidence(same(receipt.sourceIdentity, { coreOriginalSha256:"f4954e5cd92c411f376f0a120aedea6c4b34b327cda321ef83bd4f2677387c6e", coreExecutedSha256:"dd24423d03694a75175785d00b45effba26c5feb3f35eb5c479c84ee0a9331fb", complianceSha256:"6657baf5c2afa303ba8fe187cff2587ced934ba5e4c17a4826f746a5fec3696b" }), "usage failure source identity");
  const nativeFixture = "test/fixtures/pinned-ingress/usage-models-direct-lifecycle.mjs", faultFixture = "test/fixtures/pinned-ingress/usage-models-failure.mjs";
  const sidecar = JSON.parse(file(root, "test/pinned-ingress.test.ts.inputs.json").toString()) as { files: unknown };
  requireEvidence(Array.isArray(sidecar.files) && sidecar.files.every(item => typeof item === "string"), "usage failure declaration");
  const names = ["test/pinned-ingress.test.ts", "test/pinned-ingress.test.ts.inputs.json", ...sidecar.files as string[], nativeFixture, faultFixture], inputs=receipt.inputSha256 as Record<string,unknown>;
  requireEvidence(inputs && typeof inputs === "object" && !Array.isArray(inputs) && new Set(names).size === names.length && same(Object.keys(inputs).sort(), [...names].sort()), "usage failure input closure");
  requireEvidence(hash(file(root,"scripts/pinned-ingress.py")) === "903a27bceb8cc358cae5ccc764b1888f96c6aa17f7e1facfce80c7a883a24c63" && hash(file(root,"test/fixtures/usage-models-native/owner.patch")) === "8f386a3f6a27e644d8f8621dee41a8f5d4346cb571114f174445e72e1cd37bdf" && hash(file(root,"test/fixtures/usage-models-native/lifecycle.mjs")) === "df8bcd247c986b394c48eb2571a2f0b312eabe911bdb5ba4811911c0c3c49b1f" && hash(file(root,"test/fixtures/usage-models-failure/owner.patch")) === "84b094a7b0129ddd7761259ca80aff8ae384d57a8c780a2234c3b6e480c2a618" && hash(file(root,"test/fixtures/usage-models-failure/failure.mjs")) === "550b264306d8ed4c7198b4ca064fcc39ca426e18f3b35be769d009c94474d276", "usage failure fixture identity");
  const declarationHash="454ce2c2892b18cda760557d3babaa31d642e74d290dfed0c9fdab2bb2884e78";
  requireEvidence(hash(`${JSON.stringify({schemaVersion:1,files:[...sidecar.files as string[],nativeFixture,faultFixture]},null,2)}\n`)===declarationHash, "usage failure staged declaration");
  for (const name of names) {
    const expected=name==="scripts/pinned-ingress.py"?"5eb0c4704b191e803d2e3f456289d50c4a681a4105a86ba7906ab55aa96cb99a":name==="test/pinned-ingress.test.ts.inputs.json"?declarationHash:name===nativeFixture?"df8bcd247c986b394c48eb2571a2f0b312eabe911bdb5ba4811911c0c3c49b1f":name===faultFixture?"550b264306d8ed4c7198b4ca064fcc39ca426e18f3b35be769d009c94474d276":hash(file(root,name));
    requireEvidence(inputs[name]===expected,`usage failure input mismatch: ${name}`);
  }
}
