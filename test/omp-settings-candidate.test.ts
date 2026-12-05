import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { operationContractTemplate, operationEvidenceBinding, validateHealthIngressEvidence } from '../scripts/generate-contracts.ts';
import { CLI_SETTINGS_SOURCE_SHA256 } from '../scripts/cli-settings-evidence.ts';
import { CLI_OMP_CONTROLLER_SHA256, CLI_OMP_INGRESS_SHA256, CLI_OMP_RESULT_SHA256, validateCliOmpReferences } from '../scripts/cli-settings-omp-evidence.ts';
import { validateFreshCliOmpResult, verifyFreshCliOmp } from '../scripts/cli-settings-omp-fresh.ts';
import { operationRequiresEffectEvidence, operationRequiresIngressEvidence, type OperationSourceContract } from '../src/admin/eligibility.ts';
import { getOperation, OperationRegistry, projectResponse } from '../src/admin/registry.ts';
import { ompSettingsContract } from '../src/admin/source-omp-settings-contract.ts';
import { OMP_SETTINGS_ID, ompSettingsIdentity, projectOmpSettings } from '../src/admin/source-omp-settings.ts';
import { invokeJsonAdapter } from '../src/admin/adapters.ts';
import { createAdminExecutor } from '../src/admin/executor.ts';
import { dispatchResult } from '../src/admin/runtime.ts';
import { fixtureRegistry } from './fixtures/admin-qualification.fixture.ts';

const base = getOperation(OMP_SETTINGS_ID)!;
const contract = () => ompSettingsContract(OMP_SETTINGS_ID, operationContractTemplate(OMP_SETTINGS_ID) as unknown as OperationSourceContract);
const effect = { artifact: `provenance/qualification/cli-settings-source-${CLI_SETTINGS_SOURCE_SHA256}.json`, sha256: CLI_SETTINGS_SOURCE_SHA256 };
const ingress = { artifact: `provenance/qualification/ingress-${CLI_OMP_INGRESS_SHA256}.json`, sha256: CLI_OMP_INGRESS_SHA256 };

test('OMP response exposes detection without claiming the binary is runnable', () => {
  const [sha256, gitBlobSha] = ompSettingsIdentity(OMP_SETTINGS_ID)!;
  const identity = { operationId: OMP_SETTINGS_ID, sha256, gitBlobSha };
  expect(projectOmpSettings(identity, { installed: false })).toEqual({ detected: false, runnable: null, configured: null });
  expect(projectOmpSettings(identity, { installed: true, hasOmniRoute: false })).toEqual({ detected: true, runnable: null, configured: null });
  const raw = { installed: true, hasOmniRoute: true, config: { apiKey: 'fixture-private' }, path: '/private/path' };
  expect(projectResponse({ ...base, ...contract() }, raw)).toEqual({ detected: true, runnable: null, configured: true });
  expect(() => projectOmpSettings({ ...identity, sha256: '0'.repeat(64) }, raw)).toThrow();
  expect(() => projectOmpSettings(identity, { installed: true })).toThrow();
  expect(base.source).toMatchObject({ sha256, gitBlobSha });
  const withoutEvidence = new OperationRegistry([{ ...base, ...contract(), coverage: { status: 'invokable', adapterId: 'typed.fixture.omp', reason: null } }], { records: [] });
  expect(withoutEvidence.require(OMP_SETTINGS_ID).eligibility.status).toBe('unavailable');
  expect(contract().auth.sourcePolicy).toMatchObject({ localOnly: true, handlerGuard: 'requireManagementAuth', alternatives: [{ kind: 'dashboard-session' }] });
  expect(contract().confirmation.required).toBe(true);
  expect(contract().confirmation.reason).toContain('does not prove');
  expect(contract().retry.allowed).toBe(false);
});

test('source and HTTP recovery evidence are required and source-bound', () => {
  const candidate = contract(), binding = operationEvidenceBinding(OMP_SETTINGS_ID, candidate);
  expect(operationRequiresEffectEvidence(OMP_SETTINGS_ID)).toBe(true);
  expect(operationRequiresIngressEvidence(OMP_SETTINGS_ID)).toBe(true);
  expect(() => validateCliOmpReferences(effect, ingress, OMP_SETTINGS_ID, binding, process.cwd())).not.toThrow();
  expect(() => validateCliOmpReferences({ ...effect, sha256: '0'.repeat(64) }, ingress, OMP_SETTINGS_ID, binding, process.cwd())).toThrow();
  expect(() => validateCliOmpReferences(effect, ingress, OMP_SETTINGS_ID, { ...binding, handlerSha256: '0'.repeat(64) }, process.cwd())).toThrow();
  expect(() => validateCliOmpReferences(effect, ingress, 'GET /api/cli-tools/claude-settings', binding, process.cwd())).toThrow();
  const context = { contract: candidate, directOutcomePath: '.agents/state/unused.json', nativeReference: effect };
  expect(() => validateHealthIngressEvidence(ingress, binding, OMP_SETTINGS_ID, [], context)).not.toThrow();
  expect(() => validateHealthIngressEvidence(ingress, binding, OMP_SETTINGS_ID, ['418'], context)).toThrow();
});

test('fresh image result comparison rejects altered recovery or isolation', () => {
  const controller = JSON.parse(readFileSync(`provenance/qualification/cli-settings-omp-controller-${CLI_OMP_CONTROLLER_SHA256}.json`, 'utf8'));
  const result = JSON.parse(readFileSync(`provenance/qualification/cli-settings-omp-result-${CLI_OMP_RESULT_SHA256}.json`, 'utf8'));
  expect(result.cases.omp).toMatchObject({ readFailureStatus: 500, recoveredStatus: 200, recoveredMasked: true, readsUnchanged: true });
  expect(() => validateFreshCliOmpResult(controller, result, controller, result)).not.toThrow();
  expect(() => validateFreshCliOmpResult({ ...controller, network: 'host' }, result, controller, result)).toThrow();
  const changed = structuredClone(result); changed.cases.omp.recoveredStatus = 500;
  expect(() => validateFreshCliOmpResult(controller, changed, controller, result)).toThrow();
  expect(verifyFreshCliOmp([], process.cwd())).toBe(0);
});

test('ordinary OMP adapter suppresses a failed response and never retries', async () => {
  const registry = fixtureRegistry([{ ...base, ...contract(), coverage: { status: 'invokable', adapterId: 'typed.fixture.omp', reason: null } }]);
  let requests = 0;
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch() { requests++; return Response.json({ error: 'fixture-private-upstream' }, { status: 500 }); } });
  const endpoint = `http://127.0.0.1:${server.port}`;
  const executor = createAdminExecutor({ registry, dispatch: async (request, context) => {
    const adapter = registry.require(request.operationId);
    const response = await invokeJsonAdapter({ descriptor: { ...adapter.descriptor, adapterId: adapter.adapterId }, endpoint: context.auth.endpoint, resolvedPath: request.path, queryParameters: request.queryParameters, ...(context.auth.credential ? { credential: context.auth.credential } : {}) });
    return dispatchResult(response, adapter.risk);
  } });
  try {
    executor.setAdminBinding({ profileId: 'fixture', endpoint }, true);
    executor.bindCredential({ profileId: 'fixture', endpoint, cookie: 'auth_token=fixture' });
    const plan = await executor.plan(OMP_SETTINGS_ID, {});
    expect((await executor.apply(plan.planId, { confirmed: false })).status).toBe('denied');
    expect(requests).toBe(0);
    const result = await executor.apply(plan.planId, { confirmed: true });
    expect(result.status).toBe('unknown');
    expect(JSON.stringify(result)).not.toContain('fixture-private-upstream');
    await expect(executor.apply(plan.planId, { confirmed: true })).rejects.toMatchObject({ code: 'plan-already-applied' });
    expect(requests).toBe(1);
  } finally { executor.shutdown(); server.stop(true); }
});
