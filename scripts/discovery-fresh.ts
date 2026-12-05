/** Fresh source, native fault and offline image observations for discovery candidates. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { discoveryCatalogIdentity } from '../src/admin/source-discovery-catalog-contracts.ts';
import { canonicalizeJson } from '../src/admin/registry.ts';
import { DISCOVERY_FAULT_SHA256, DISCOVERY_NATIVE_SHA256, validateDiscoveryReferences } from './discovery-evidence.ts';
import { replayDiscoveryNative } from './discovery-native-replay.ts';
import { replayDiscoveryFault } from './discovery-fault-replay.ts';
import { operationEvidenceBinding } from './generate-contracts.ts';

const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const same = (a: unknown, b: unknown) => canonicalizeJson(a) === canonicalizeJson(b);
function required(value: unknown, message: string): asserts value { if (!value) throw Error(`Discovery fresh replay: ${message}`); }
function object(value: unknown): Record<string, any> { required(value && typeof value === 'object' && !Array.isArray(value), 'invalid object'); return value as Record<string, any>; }

/** Compare only reviewed routes; unrelated catalogue timing can vary. */
export function validateFreshDiscoveryNative(value: unknown, reference: unknown): void {
  const native = object(value), retained = object(reference);
  required(same(native.inputSha256, retained.inputSha256), 'native source closure changed');
  for (let index = 0; index < 2; index++) for (const name of ['pricing', 'provider']) {
    required(same(native.observations[index].cases[name], retained.observations[index].cases[name]), `native ${name} observation changed`);
  }
}

export function validateFreshDiscoveryHttp(value: unknown, controllerValue: unknown, nativeValue: unknown, expected: { producer: string; driver: string; group: string; result: string }): void {
  const result = object(value), controller = object(controllerValue), native = object(nativeValue);
  required(result.classification === 'research-only-not-qualification' && result.stage === 'complete' && result.image === controller.manifest, 'invalid HTTP result');
  for (const name of ['pricing', 'provider']) {
    const row = object(result.cases[name]), reference = native.observations[0].cases[name];
    required(row.anonymousStatus === 401 && row.status === 200 && row.nativeColdMatched === true && row.nativeWarmMatched === true
      && row.projectionSha256 === hash(Buffer.from(JSON.stringify(reference.projection))) && row.rawContainedSyntheticPrivateValue === true && row.modelProjectionExcludedSyntheticPrivateValue === true, `HTTP ${name} observation changed`);
    required(same(row.fault, { status: 500, sourceHandlerErrorMatched: true, syntheticDetailExcluded: true, sampledStorageRestored: true, recoveredStatus: 200, recoveredProjectionMatched: true }), `HTTP ${name} fault or recovery changed`);
  }
  required(controller.schemaVersion === 1 && controller.backend === 'rootless-podman' && controller.profile === 'sqlite-read' && controller.group === 'discovery'
    && controller.manifest === 'sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32' && controller.config === 'sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'
    && controller.platform === 'linux/amd64' && controller.readonlyBind === true && controller.readonlyRoot === true && controller.uid === 1000 && controller.network === 'none'
    && controller.memoryBytes === 4294967296 && controller.cpuQuota === 200000 && controller.isolatedNamespaceChecksPassed === true && controller.removed === true && controller.freshData === true && controller.completed === true
    && controller.producerSha256 === expected.producer && controller.driverSha256 === expected.driver && controller.nativeCapsuleSha256 === DISCOVERY_NATIVE_SHA256
    && controller.groupSha256 === expected.group && controller.resultSha256 === expected.result, 'image controller mismatch');
}

export function verifyFreshDiscovery(entries: readonly unknown[], root: string): number {
  const selected = entries.map(object).filter(item => typeof item.operationId === 'string' && discoveryCatalogIdentity(item.operationId));
  if (!selected.length) return 0;
  required(selected.length === 2 && new Set(selected.map(item => item.operationId)).size === 2 && selected.every(item => item.status === 'verified'), 'incomplete candidate group');
  const base = realpathSync(root);
  required(base === root, 'invalid source root');
  for (const item of selected) validateDiscoveryReferences(item.effectEvidence, item.ingressEvidence, item.operationId, operationEvidenceBinding(item.operationId, item.contract), base);
  const retainedNative = object(JSON.parse(readFileSync(resolve(base, `provenance/qualification/discovery-native-${DISCOVERY_NATIVE_SHA256}.json`), 'utf8')));
  const retainedFault = JSON.parse(readFileSync(resolve(base, `provenance/qualification/discovery-fault-${DISCOVERY_FAULT_SHA256}.json`), 'utf8'));
  validateFreshDiscoveryNative(replayDiscoveryNative(base), retainedNative);
  required(same(replayDiscoveryFault(base), retainedFault), 'native fault observation changed');
  const parent = mkdtempSync(resolve(base, '.agents/state/discovery-catalog/image-replay-'));
  let stage = '', complete = false;
  try {
    const nativePath = resolve(base, `provenance/qualification/discovery-native-${DISCOVERY_NATIVE_SHA256}.json`);
    stage = execFileSync('python3', [resolve(base, 'scripts/discovery-http-stage.py'), nativePath], { cwd: base, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 120_000 }).trim();
    required(realpathSync(stage) === stage && stage.startsWith(`${resolve(base, '.agents/state/discovery-catalog')}${sep}`), 'invalid staged image owner');
    const output = resolve(parent, 'official-image');
    execFileSync('python3', [resolve(stage, 'scripts/official-image-ingress.py'), '--profile', 'sqlite-read', '--group', 'discovery', '--native-capsule', nativePath, '--output-dir', output], { cwd: stage, stdio: ['ignore', 'pipe', 'ignore'], timeout: 900_000, maxBuffer: 1024 * 1024 });
    const bytes = readFileSync(resolve(output, 'result.json'));
    const group = JSON.parse(readFileSync(resolve(stage, 'test/fixtures/official-image/sqlite-read-groups/discovery.json'), 'utf8'));
    validateFreshDiscoveryHttp(JSON.parse(bytes.toString('utf8')), JSON.parse(readFileSync(resolve(output, 'controller.json'), 'utf8')), retainedNative, {
      producer: hash(readFileSync(resolve(stage, 'scripts/official-image-ingress.py'))), driver: hash(readFileSync(resolve(base, 'test/fixtures/ingress-cohorts/sqlite-read-discovery/http-driver.mjs'))),
      group: hash(Buffer.from(canonicalizeJson(group))), result: hash(bytes),
    });
    complete = true;
    return selected.length;
  } catch {
    const error = new Error('Discovery image replay failed; private workspace retained');
    Object.defineProperties(error, { workspace: { value: parent, enumerable: false }, stage: { value: stage, enumerable: false } });
    throw error;
  } finally {
    if (complete) { rmSync(parent, { recursive: true, force: true }); if (stage) rmSync(stage, { recursive: true, force: true }); }
  }
}
