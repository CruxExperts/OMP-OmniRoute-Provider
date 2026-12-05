/** Verify the two discovery candidates against their source-bound independent evidence. */
import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, sep } from 'node:path';
import { discoveryCatalogIdentity } from '../src/admin/source-discovery-catalog-contracts.ts';
import { canonicalizeJson } from '../src/admin/registry.ts';
import { stageDiscoveryNative } from './discovery-native-stage.ts';
import { validateDiscoveryNative } from './discovery-native-replay.ts';
import { stageDiscoveryFault } from './discovery-fault-stage.ts';
import { validateDiscoveryFault } from './discovery-fault-replay.ts';

export const DISCOVERY_NATIVE_SHA256 = '49f80bb92e923a415630998501c653e03f750f13747e841b0d6c9c6b1c721f52';
export const DISCOVERY_FAULT_SHA256 = '0437164163fd2e31a3fee779c56438d7d07f1a441695457d491bf37450bc6319';
export const DISCOVERY_INGRESS_SHA256 = 'c7462ab8a4f2c25fa3a10f6109518c977f9ce571e22e3a1ba7e31f3495ab76e1';
export const DISCOVERY_HTTP_SHA256 = '63ad3458e11e0261b665cf92fc8b6e2e3ca5d8875ee43411efcef225da977957';
export const DISCOVERY_CONTROLLER_SHA256 = 'd866aa838a8cf51e4e919a8ad64864b7b21ebd41942ffca9e62a4a568bfcf141';
const archive = '263fc515823b2e99e7694e4ae5294ce4c284da774ce8471061744cff7fffbca0';
const tree = '1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4';
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
function requireEvidence(value: unknown, message: string): asserts value { if (!value) throw Error(`Discovery evidence: ${message}`); }
function object(value: unknown): Record<string, any> { requireEvidence(value && typeof value === 'object' && !Array.isArray(value), 'invalid object'); return value as Record<string, any>; }
function read(root: string, path: string, limit = 2_000_000): Buffer {
  const absolute = resolve(root, path), info = lstatSync(absolute);
  requireEvidence(absolute.startsWith(`${root}${sep}`) && info.isFile() && !info.isSymbolicLink() && realpathSync(absolute) === absolute && info.size <= limit, 'invalid evidence file');
  return readFileSync(absolute);
}
const ref = (prefix: string, sha256: string) => ({ artifact: `provenance/qualification/${prefix}-${sha256}.json`, sha256 });
const same = (a: unknown, b: unknown) => canonicalizeJson(a) === canonicalizeJson(b);

/** Both operation-specific references and all linked producer inputs must match. */
export function validateDiscoveryReferences(effectValue: unknown, ingressValue: unknown, operationId: string, bindingValue: unknown, root = resolve(import.meta.dir, '..')): void {
  const base = realpathSync(root), identity = discoveryCatalogIdentity(operationId), binding = object(bindingValue), derived = object(binding.sourceDerivation);
  requireEvidence(identity && binding.handlerSha256 === identity[0] && binding.handlerGitBlobSha === identity[1] && binding.sideEffect === 'lifecycle'
    && binding.databaseInitializationRequired === true && derived.record === 'provenance/derivations/omniroute-3.8.54-startup/manifest.json'
    && derived.sha256 === 'f2b898a24644ee6f08fb08d06a1246bba31aeaa85577af233aa4097fe1d39f07' && binding.effectiveTreeSha256 === tree, 'operation binding mismatch');
  const effect = ref('discovery-native', DISCOVERY_NATIVE_SHA256), ingress = ref('ingress', DISCOVERY_INGRESS_SHA256);
  requireEvidence(same(effectValue, effect) && same(ingressValue, ingress), 'reference mismatch');
  const readRef = (reference: { artifact: string; sha256: string }) => {
    const bytes = read(base, reference.artifact);
    requireEvidence(hash(bytes) === reference.sha256, 'evidence digest mismatch');
    return object(JSON.parse(bytes.toString('utf8')));
  };
  const envelope = readRef(ingress), native = readRef(effect);
  const faultRef = ref('discovery-fault', DISCOVERY_FAULT_SHA256), controllerRef = ref('discovery-http-controller', DISCOVERY_CONTROLLER_SHA256), resultRef = ref('discovery-http-result', DISCOVERY_HTTP_SHA256);
  requireEvidence(same(envelope, { schemaVersion: 1, classification: 'research-only-not-qualification', profile: 'discovery-models', controller: controllerRef, result: resultRef, fault: faultRef }), 'ingress envelope mismatch');
  const fault = readRef(faultRef), controller = readRef(controllerRef), result = readRef(resultRef);
  const parent = mkdtempSync(resolve(tmpdir(), 'discovery-evidence-'));
  try {
    const nativeStage = stageDiscoveryNative(base, parent), faultStage = stageDiscoveryFault(base, parent);
    validateDiscoveryNative(native, nativeStage.stage);
    validateDiscoveryFault(fault, faultStage.stage);
  } finally { rmSync(parent, { recursive: true, force: true }); }
  requireEvidence(native.sourceIdentity.sourceArchiveSha256 === archive && native.sourceIdentity.effectiveTreeSha256 === tree, 'source identity mismatch');
  const driver = hash(read(base, 'test/fixtures/ingress-cohorts/sqlite-read-discovery/http-driver.mjs'));
  requireEvidence(hash(read(base, 'scripts/official-image-ingress.py')) === 'ef60b41d82cdd36b16330351efeddb595b9c6fb1a2edf0f4ed14a9e564c4d118'
    && hash(read(base, 'scripts/discovery-http-stage.py')) === '8baf4e9eefee696cf4478a79353848b1b818128bdb8b0032760b633d64a85ad7', 'image owner inputs changed');
  const group = { driverSha256: driver, nativeSha256: DISCOVERY_NATIVE_SHA256, sourceArchiveSha256: archive, effectiveTreeSha256: tree, seedCounts: { custom_models: 1 }, caseKeys: ['alias', 'catalog', 'pricing', 'provider'] };
  requireEvidence(controller.schemaVersion === 1 && controller.backend === 'rootless-podman' && controller.profile === 'sqlite-read' && controller.group === 'discovery'
    && controller.manifest === 'sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32' && controller.config === 'sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'
    && controller.platform === 'linux/amd64' && controller.readonlyBind === true && controller.readonlyRoot === true && controller.uid === 1000 && controller.network === 'none'
    && controller.memoryBytes === 4294967296 && controller.cpuQuota === 200000 && controller.isolatedNamespaceChecksPassed === true && controller.removed === true && controller.freshData === true && controller.completed === true
    && controller.producerSha256 === 'bc1723897e303ba4af517b9d1fa4638804374844ab52befa569098f89ba504c8' && controller.driverSha256 === driver && controller.nativeCapsuleSha256 === DISCOVERY_NATIVE_SHA256
    && controller.resultSha256 === DISCOVERY_HTTP_SHA256 && controller.groupSha256 === hash(Buffer.from(canonicalizeJson(group))), 'image controller mismatch');
  const name = operationId === 'GET /api/pricing/models' ? 'pricing' : 'provider';
  const row = object(object(result.cases)[name]);
  requireEvidence(result.classification === 'research-only-not-qualification' && result.stage === 'complete' && result.rowsUnchanged === false
    && row.anonymousStatus === 401 && Array.isArray(row.anonymousChangedTables) && row.status === 200 && row.nativeColdMatched === true && row.nativeWarmMatched === true
    && row.rawContainedSyntheticPrivateValue === true && row.modelProjectionExcludedSyntheticPrivateValue === true, 'HTTP observation mismatch');
  requireEvidence(same(row.fault, { status: 500, sourceHandlerErrorMatched: true, syntheticDetailExcluded: true, sampledStorageRestored: true, recoveredStatus: 200, recoveredProjectionMatched: true }), 'HTTP fault or recovery mismatch');
  for (const phase of native.observations) {
    const item = object(object(phase.cases)[name]);
    requireEvidence(item.status === 200 && item.changes === 0 && Array.isArray(item.changedTables) && item.changedTables.length === 0
      && hash(Buffer.from(JSON.stringify(item.projection))) === row.projectionSha256, 'native projection mismatch');
  }
}
