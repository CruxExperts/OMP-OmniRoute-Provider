import { afterAll, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { operationContractTemplate, operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash, validateHealthIngressEvidence } from '../scripts/generate-contracts.ts';
import { stageDiscoveryNative } from '../scripts/discovery-native-stage.ts';
import { DISCOVERY_INGRESS_SHA256, DISCOVERY_NATIVE_SHA256, validateDiscoveryReferences } from '../scripts/discovery-evidence.ts';
import { validateFreshDiscoveryHttp, validateFreshDiscoveryNative, verifyFreshDiscovery } from '../scripts/discovery-fresh.ts';
import { invokeJsonAdapter } from '../src/admin/adapters.ts';
import { createAdminExecutor } from '../src/admin/executor.ts';
import { dispatchResult } from '../src/admin/runtime.ts';
import { operationRequiresEffectEvidence, operationRequiresIngressEvidence, type OperationSourceContract } from '../src/admin/eligibility.ts';
import { canonicalizeJson, getOperation } from '../src/admin/registry.ts';
import { discoveryCatalogContract } from '../src/admin/source-discovery-catalog-contracts.ts';
import { DISCOVERY_CATALOG_IDENTITIES, projectDiscoveryCatalog } from '../src/admin/source-discovery-catalog.ts';
import { fixtureRegistry } from './fixtures/admin-qualification.fixture.ts';
import { createDiscoveryCatalogFixture } from './fixtures/discovery-catalog.fixture.ts';

const sha = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');
const nativeSha = 'f2e6f8ed658f5d346cce48c10f17dae69699df8bf83243ff35f076f5ad82b8bb';
const httpSha = '63ad3458e11e0261b665cf92fc8b6e2e3ca5d8875ee43411efcef225da977957';
const controllerSha = 'e5efd04afe4f678d7e402965eaf939d9f2ee2c0add920e152e94b6114be114ae';
const completed = new Set<string>();
const observations = new Map<string, unknown>();
const read = (name: string, digest: string) => {
  const bytes = readFileSync(`provenance/qualification/${name}-${digest}.json`);
  expect(sha(bytes)).toBe(digest);
  return JSON.parse(bytes.toString('utf8'));
};
const candidate = (id: string) => {
  const source = getOperation(id);
  if (!source) throw Error('missing discovery operation');
  const contract = discoveryCatalogContract(id, operationContractTemplate(id) as unknown as OperationSourceContract);
  return { ...source, ...contract, mediaType: { request: null, response: contract.response.mediaType }, coverage: { status: 'invokable' as const, adapterId: 'typed.fixture.discovery', reason: null } };
};
afterAll(async () => {
  if (completed.size !== 5 || observations.size !== 2) return;
  const testId = 'test/discovery-catalog-candidates.test.ts', caseSha256 = testCaseSourceHash(testId);
  for (const [id, observation] of observations) {
    const contract = discoveryCatalogContract(id, operationContractTemplate(id) as unknown as OperationSourceContract);
    const binding = operationEvidenceBinding(id, contract), path = outcomeArtifactPath(id);
    await mkdir(resolve(path, '..'), { recursive: true, mode: 0o700 });
    await writeFile(resolve(path), `${canonicalizeJson({ operationId: id, testId, caseSha256, binding, observation })}\n`, { mode: 0o600 });
    testOutcomeHash(id, testId, caseSha256, binding, contract, path);
  }
});

test('candidate contracts restrict requests and retain lifecycle confirmation', () => {
  for (const id of ['GET /api/pricing/models', 'GET /api/provider-models']) {
    const operation = getOperation(id)!;
    const identity = DISCOVERY_CATALOG_IDENTITIES[id]!;
    expect([operation.source.sha256, operation.source.gitBlobSha]).toEqual([...identity]);
    const descriptor = candidate(id), adapter = fixtureRegistry([descriptor]).require(id);
    expect(fixtureRegistry([]).getEligibility(id).status).toBe('unavailable');
    expect(operationRequiresEffectEvidence(id)).toBe(true);
    expect(operationRequiresIngressEvidence(id)).toBe(true);
    expect(adapter.risk).toBe('lifecycle');
    expect(descriptor.confirmation.required).toBe(true);
    if (id === 'GET /api/pricing/models') expect(descriptor.confirmation.reason).toContain('partial catalogue');
    expect(descriptor.retry.allowed).toBe(false);
    expect(descriptor.mutationSafety?.reconciliation.kind).toBe('unknown');
    expect(descriptor.auth.sourcePolicy.status === 'qualified' && descriptor.auth.sourcePolicy.alternatives).toEqual([{ kind: 'dashboard-session' }]);
    if (id.endsWith('/provider-models')) {
      expect(() => adapter.validate({ query: { provider: 'fixture-provider' } })).not.toThrow();
      expect(() => adapter.validate({})).toThrow();
      expect(() => adapter.validate({ query: { provider: '../private' } })).toThrow();
    } else {
      expect(() => adapter.validate({})).not.toThrow();
      expect(() => adapter.validate({ query: { provider: 'fixture-provider' } })).toThrow();
    }
  }
  expect(() => candidate('GET /api/models/catalog')).toThrow('unreviewed');
  expect(() => candidate('GET /api/models/alias')).toThrow('unreviewed');
  completed.add('contracts');
});

test('native and stock HTTP evidence binds the supported projections and denial effects', () => {
  const native = read('discovery-native', nativeSha);
  const http = read('discovery-http-result', httpSha);
  const controller = read('discovery-http-controller', controllerSha);
  const expected = { producer: 'bc1723897e303ba4af517b9d1fa4638804374844ab52befa569098f89ba504c8', driver: sha(readFileSync('test/fixtures/ingress-cohorts/sqlite-read-discovery/http-driver.mjs')), group: 'b910dc5d8f7f605559fb09299447d50000e218778c602c93c58e92b5891d3e3c', result: httpSha };
  expect(() => validateFreshDiscoveryNative(native, native)).not.toThrow();
  expect(() => validateFreshDiscoveryNative({ ...native, inputSha256: {} }, native)).toThrow();
  expect(() => validateFreshDiscoveryHttp(http, controller, native, expected)).not.toThrow();
  expect(() => validateFreshDiscoveryHttp(http, { ...controller, network: 'host' }, native, expected)).toThrow();
  const changed = structuredClone(http);
  changed.cases.provider.fault.recoveredStatus = 500;
  expect(() => validateFreshDiscoveryHttp(changed, controller, native, expected)).toThrow();
  expect(controller).toMatchObject({ backend: 'rootless-podman', network: 'none', readonlyRoot: true, readonlyBind: true, uid: 1000, cpuQuota: 200000, memoryBytes: 4294967296, isolatedNamespaceChecksPassed: true, removed: true, freshData: true, completed: true, nativeCapsuleSha256: nativeSha, resultSha256: httpSha });
  expect(controller.driverSha256).toBe(sha(readFileSync('test/fixtures/ingress-cohorts/sqlite-read-discovery/http-driver.mjs')));
  expect(native.status).toBe('research-observed');
  expect(native.qualification).toBe(false);
  const parent = mkdtempSync(resolve(tmpdir(), 'discovery-native-check-'));
  try {
    const { stage } = stageDiscoveryNative(process.cwd(), parent);
    const declaration = JSON.parse(readFileSync(resolve(stage, 'test/pinned-ingress.test.ts.inputs.json'), 'utf8'));
    const paths: string[] = ['test/pinned-ingress.test.ts', 'test/pinned-ingress.test.ts.inputs.json', ...declaration.files];
    expect(Object.keys(native.inputSha256).sort()).toEqual([...paths].sort());
    for (const path of paths) expect(native.inputSha256[path]).toBe(sha(readFileSync(resolve(stage, path))));
  } finally { rmSync(parent, { recursive: true, force: true }); }
  expect(native.inputSha256['test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs']).toBe(sha(readFileSync('test/fixtures/discovery-native/lifecycle.mjs')));
  expect(native.inputSha256['test/fixtures/pinned-ingress/sqlite-read-projection.ts']).toBe(sha(readFileSync('src/admin/source-discovery-catalog.ts')));
  const names: Record<string, string> = { alias: 'GET /api/models/alias', catalog: 'GET /api/models/catalog', pricing: 'GET /api/pricing/models', provider: 'GET /api/provider-models' };
  expect(http.rowsUnchanged).toBe(false);
  for (const [index, phase] of native.observations.entries()) {
    expect(phase.phase).toBe(index ? 'warm' : 'cold');
    expect(phase.driver).toBe('node:sqlite');
    for (const [name, id] of Object.entries(names)) {
      expect(native.sourceIdentity.sourceFilesSha256[`src/app${id.slice(4)}/route.ts`]).toBe(DISCOVERY_CATALOG_IDENTITIES[id]![0]);
      const row = phase.cases[name], image = http.cases[name];
      expect(row.status).toBe(200);
      expect(image.anonymousStatus).toBe(401);
      expect(Array.isArray(image.anonymousChangedTables)).toBe(true);
      if (name === 'catalog') expect(row.changedTables).toEqual(['proxy_payload_traffic']);
      else expect(row.changedTables).toEqual([]);
      expect(row.denialChangedTables).toEqual([]);
      if (name === 'alias') expect(image.nativeColdMatched).toBe(false);
      else {
        expect(image.nativeColdMatched).toBe(true);
        expect(image.nativeWarmMatched).toBe(true);
        expect(sha(JSON.stringify(row.projection))).toBe(image.projectionSha256);
      }
    }
  }
  expect(http.cases.pricing.anonymousChangedTables).toEqual(['proxy_payload_traffic']);
  expect(http.cases.provider.anonymousChangedTables).toEqual([]);
  expect(http.cases.catalog.changedTables).toEqual(['proxy_payload_traffic']);
  for (const name of ['pricing', 'provider']) {
    expect(http.cases[name].sampledStateUnchanged).toBe(true);
    expect(http.cases[name].rawContainedSyntheticPrivateValue).toBe(true);
    expect(http.cases[name].modelProjectionExcludedSyntheticPrivateValue).toBe(true);
    expect(http.cases[name].fault).toEqual({ status: 500, sourceHandlerErrorMatched: true, syntheticDetailExcluded: true, sampledStorageRestored: true, recoveredStatus: 200, recoveredProjectionMatched: true });
  }
  completed.add('observations');
});

test('candidate projection drops metadata and rejects substituted source identity', () => {
  const id = 'GET /api/provider-models', [sha256, gitBlobSha] = DISCOVERY_CATALOG_IDENTITIES[id]!;
  const response = { models: [{ id: 'fixture-model', name: 'fixture-private-name', apiKey: 'fixture-private-key' }] };
  expect(projectDiscoveryCatalog({ operationId: id, sha256, gitBlobSha }, response)).toEqual({ models: [{ id: 'fixture-model' }] });
  expect(() => projectDiscoveryCatalog({ operationId: id, sha256: '0'.repeat(64), gitBlobSha }, response)).toThrow();
  const provider = fixtureRegistry([candidate(id)]).require(id);
  expect(provider.project(response)).toEqual({ models: [{ id: 'fixture-model' }] });
  const priceId = 'GET /api/pricing/models';
  const pricing = fixtureRegistry([candidate(priceId)]).require(priceId);
  expect(pricing.project({ fixture: { models: [{ id: 'fixture-model', name: 'fixture-private-name', apiKey: 'fixture-private-key' }] } })).toEqual({ providers: [{ provider: 'fixture', models: [{ id: 'fixture-model' }] }] });
  const wrong = { ...candidate(id), source: { ...candidate(id).source, sha256: '0'.repeat(64) } };
  expect(() => fixtureRegistry([wrong]).require(id).project(response)).toThrow();
  completed.add('projections');
});

test('release evidence binds each candidate and rejects substituted inputs', async () => {
  const effect = { artifact: `provenance/qualification/discovery-native-${DISCOVERY_NATIVE_SHA256}.json`, sha256: DISCOVERY_NATIVE_SHA256 };
  const ingress = { artifact: `provenance/qualification/ingress-${DISCOVERY_INGRESS_SHA256}.json`, sha256: DISCOVERY_INGRESS_SHA256 };
  expect(verifyFreshDiscovery([], process.cwd())).toBe(0);
  expect(() => verifyFreshDiscovery([{ operationId: 'GET /api/pricing/models', status: 'verified' }], process.cwd())).toThrow('incomplete candidate group');
  for (const id of ['GET /api/pricing/models', 'GET /api/provider-models']) {
    const contract = discoveryCatalogContract(id, operationContractTemplate(id) as unknown as OperationSourceContract);
    const binding = operationEvidenceBinding(id, contract);
    expect(() => validateDiscoveryReferences(effect, ingress, id, binding)).not.toThrow();
    const context = { contract, directOutcomePath: outcomeArtifactPath(id), nativeReference: effect };
    expect(() => validateHealthIngressEvidence(ingress, binding, id, [], context)).not.toThrow();
    expect(() => validateHealthIngressEvidence(ingress, binding, id, ['418'], context)).toThrow();
    expect(() => validateDiscoveryReferences(effect, { ...ingress, sha256: '0'.repeat(64) }, id, binding)).toThrow();
    expect(() => validateDiscoveryReferences(effect, ingress, id, { ...binding, handlerSha256: '0'.repeat(64) })).toThrow();
  }
  expect(() => validateDiscoveryReferences(effect, ingress, 'GET /api/models/catalog', {})).toThrow();
  const fixture = createDiscoveryCatalogFixture();
  try {
    fixture.put('aliases', {});
    fixture.put('catalog', []);
    fixture.put('custom', { fixture: [{ id: 'model-a', name: 'fixture-private-name', apiKey: 'fixture-private-key' }] });
    fixture.put('synced', {});
    fixture.put('pricing', {});
    for (const id of ['GET /api/pricing/models', 'GET /api/provider-models']) {
      const before = fixture.snapshot();
      const response = await fixture.request(id.endsWith('/provider-models') ? '/api/provider-models?provider=fixture' : '/api/pricing/models');
      expect(response.status).toBe(200);
      const body = fixtureRegistry([candidate(id)]).require(id).project(response.body);
      const unchanged = fixture.snapshot() === before;
      expect(unchanged).toBe(true);
      observations.set(id, { before: { relevantStateObserved: true }, after: { relevantStateUnchanged: unchanged }, result: { status: response.status, body } });
    }
    fixture.put('synced', { fixture: [{ id: 'synced-only' }] });
    const complete = await fixture.request('/api/pricing/models');
    fixture.fault('synced', true);
    const partial = await fixture.request('/api/pricing/models');
    fixture.fault('synced', false);
    expect(complete.status).toBe(200);
    expect(partial.status).toBe(200);
    const adapter = fixtureRegistry([candidate('GET /api/pricing/models')]).require('GET /api/pricing/models');
    expect(JSON.stringify(adapter.project(complete.body))).toContain('synced-only');
    expect(JSON.stringify(adapter.project(partial.body))).not.toContain('synced-only');
  } finally { fixture.close(); }
  completed.add('evidence');
});

test('ordinary adapter and executor suppress upstream error details without retry', async () => {
  const ids = ['GET /api/provider-models', 'GET /api/pricing/models'];
  const registry = fixtureRegistry(ids.map(candidate));
  let requests = 0;
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch() { requests++; return Response.json({ error: 'fixture-private-upstream-error' }, { status: 500 }); } });
  const endpoint = `http://127.0.0.1:${server.port}`;
  const executor = createAdminExecutor({ registry, dispatch: async (request, context) => {
    const adapter = registry.require(request.operationId);
    const response = await invokeJsonAdapter({ descriptor: { ...adapter.descriptor, adapterId: adapter.adapterId }, endpoint: context.auth.endpoint, resolvedPath: request.path, queryParameters: request.queryParameters, ...(context.auth.credential ? { credential: context.auth.credential } : {}) });
    return dispatchResult(response, adapter.risk);
  } });
  try {
    executor.setAdminBinding({ profileId: 'fixture', endpoint }, true);
    executor.bindCredential({ profileId: 'fixture', endpoint, cookie: 'auth_token=fixture' });
    for (const [index, id] of ids.entries()) {
      const plan = await executor.plan(id, id.endsWith('/provider-models') ? { query: { provider: 'fixture-provider' } } : {});
      expect((await executor.apply(plan.planId, { confirmed: false })).status).toBe('denied');
      expect(requests).toBe(index);
      const result = await executor.apply(plan.planId, { confirmed: true });
      expect(result.status).toBe('unknown');
      expect(JSON.stringify(result)).not.toContain('fixture-private-upstream-error');
      await expect(executor.apply(plan.planId, { confirmed: true })).rejects.toMatchObject({ code: 'plan-already-applied' });
      expect(requests).toBe(index + 1);
    }
    completed.add('transport');
  } finally { executor.shutdown(); server.stop(true); }
});
