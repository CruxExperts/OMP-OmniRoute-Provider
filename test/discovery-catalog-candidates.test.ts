import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { operationContractTemplate } from '../scripts/generate-contracts.ts';
import { stageDiscoveryNative } from '../scripts/discovery-native-stage.ts';
import type { OperationSourceContract } from '../src/admin/eligibility.ts';
import { getOperation } from '../src/admin/registry.ts';
import { discoveryCatalogContract } from '../src/admin/source-discovery-catalog-contracts.ts';
import { DISCOVERY_CATALOG_IDENTITIES, projectDiscoveryCatalog } from '../src/admin/source-discovery-catalog.ts';
import { fixtureRegistry } from './fixtures/admin-qualification.fixture.ts';

const sha = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');
const nativeSha = 'f2e6f8ed658f5d346cce48c10f17dae69699df8bf83243ff35f076f5ad82b8bb';
const httpSha = 'ce8f1501bb599bf063e6c4161c6c3c9a94ee5a86ed661f7e39bd72b9fc545ec0';
const controllerSha = 'e811334d6e14fea2f695b2e712902e5210dfa435cd6eb5b16fe5b59b9f2e4f12';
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

test('candidate contracts restrict requests and retain lifecycle confirmation', () => {
  for (const id of ['GET /api/pricing/models', 'GET /api/provider-models']) {
    const operation = getOperation(id)!;
    const identity = DISCOVERY_CATALOG_IDENTITIES[id]!;
    expect([operation.source.sha256, operation.source.gitBlobSha]).toEqual([...identity]);
    const descriptor = candidate(id), adapter = fixtureRegistry([descriptor]).require(id);
    expect(adapter.risk).toBe('lifecycle');
    expect(descriptor.confirmation.required).toBe(true);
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
});

test('native and stock HTTP evidence binds the supported projections and denial effects', () => {
  const native = read('discovery-native', nativeSha);
  const http = read('discovery-http-result', httpSha);
  const controller = read('discovery-http-controller', controllerSha);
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
  }
});

test('candidate projection drops metadata and rejects substituted source identity', () => {
  const id = 'GET /api/provider-models', [sha256, gitBlobSha] = DISCOVERY_CATALOG_IDENTITIES[id]!;
  const response = { models: [{ id: 'fixture-model', name: 'fixture-private-name', apiKey: 'fixture-private-key' }] };
  expect(projectDiscoveryCatalog({ operationId: id, sha256, gitBlobSha }, response)).toEqual({ models: [{ id: 'fixture-model' }] });
  expect(() => projectDiscoveryCatalog({ operationId: id, sha256: '0'.repeat(64), gitBlobSha }, response)).toThrow();
});
