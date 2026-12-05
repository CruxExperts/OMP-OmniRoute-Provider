import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ingressCohortOwnsOperation, validateIngressCohortReceipt } from '../scripts/ingress-cohort-evidence.ts';
import type { OperationEvidenceBinding } from '../src/admin/eligibility.ts';

const root = process.cwd(), dir = 'test/fixtures/ingress-cohorts/';
const hash = (name: string) => createHash('sha256').update(readFileSync(resolve(root, name))).digest('hex');
const profile = JSON.parse(readFileSync(resolve(root, `${dir}stored-usage.json`), 'utf8'));
const files = ['stored-usage-cases.mjs', 'stored-usage-native-init.mjs', 'stored-usage-pilot.mjs'];
const extra = ['scripts/ingress-cohort.py', 'scripts/ingress-cohort-driver.mjs', 'scripts/ingress-cohort-bootstrap.mjs', `${dir}catalog.json`, `${dir}owner.patch`, `${dir}stored-usage.json`, ...['owner.patch', ...files].map(n => `${dir}stored-usage/${n}`)];
const declared: string[] = JSON.parse(readFileSync(resolve(root, 'test/pinned-ingress.test.ts.inputs.json'), 'utf8')).files;
const names = [...new Set(['test/pinned-ingress.test.ts', 'test/pinned-ingress.test.ts.inputs.json', ...declared, ...extra])];
const inputs = Object.fromEntries(names.map(n => [n, hash(n)]));
const outputInputs = Object.fromEntries(names.filter(n => !extra.includes(n)).map(n => [n, inputs[n]]));
Object.assign(outputInputs, {
 'scripts/pinned-ingress.py': '78ff13b8bb12809f14ba6b45ff6f3b7ecd626dc2326d15720d165caf42c97b4b',
 'scripts/pinned-ingress-driver.mjs': 'e3609949979f615355986cae5d8bfc9e97f24a72541b6d4ad659d823a58b3009',
 'test/fixtures/pinned-ingress/alias-map.json': 'da9e77021f6c781abec27728f1ae4d9a74a948534ed1cd6145cb447d6d80b924',
 'test/fixtures/pinned-ingress/backend/core.ts': '49cf9ba564a62fbe326451d30dc590946ba35c930a75f14e99b48d1458b53618',
 'test/pinned-ingress.test.ts.inputs.json': '99677fa111ca32bd00afaef5f643900eab83c8584f132fcb5a24f4165a870320',
 ...Object.fromEntries(files.map(n => [`test/fixtures/pinned-ingress/${n}`, inputs[`${dir}stored-usage/${n}`]])),
});
const sourceDerivation = { test: 'synthetic' }, effectiveTreeSha256 = 'a'.repeat(64);
const original = { schemaVersion: 1, classification: 'research-only-not-qualification', producer: 'ingress-cohort', profile: profile.id, inputs, export: { inputs: outputInputs, sourceIdentity: profile.sources, observation: { schemaVersion: 1, classification: 'research-only-not-qualification', profile: profile.id, lane: profile.lane, matcher: 'matched', native: profile.native, cases: profile.cases, sourceDerivation, effectiveTreeSha256, closure: profile.closure } } };

test('stored usage synthetic receipts bind both handlers and reject altered evidence', () => {
 for (const op of profile.operations) {
  const id = `${op.method} ${op.path}`, identity = profile.sources[op.source];
  const binding = { handlerSha256: identity[0], handlerGitBlobSha: identity[1], sideEffect: 'lifecycle', databaseInitializationRequired: true, sourceDerivation, effectiveTreeSha256 } as unknown as OperationEvidenceBinding;
  expect(ingressCohortOwnsOperation(root, id)).toBe(true);
  expect(() => validateIngressCohortReceipt(original, binding, id, root)).not.toThrow();
  for (const mutation of ['fixture', 'case', 'native', 'closure', 'private'] as const) {
   const value = structuredClone(original);
   if (mutation === 'fixture') value.export.inputs['test/fixtures/pinned-ingress/stored-usage-cases.mjs'] = '0'.repeat(64);
   if (mutation === 'case') value.export.observation.cases = [];
   if (mutation === 'native') value.export.observation.native = {};
   if (mutation === 'closure') value.export.observation.closure = {};
   if (mutation === 'private') Object.assign(value.export.observation, { privateText: 'synthetic-secret' });
   expect(() => validateIngressCohortReceipt(value, binding, id, root)).toThrow();
  }
 }
});

test('stored usage contracts are exact source-bound numeric summaries', async () => {
 const { operationEvidenceBinding } = await import('../scripts/generate-contracts.ts');
 const { usageContract, BY_RUN_ID, LATENCY_ID } = await import('./fixtures/stored-usage.fixture.ts');
 for (const id of [BY_RUN_ID, LATENCY_ID]) {
  const contract = usageContract(id), binding = operationEvidenceBinding(id, contract);
  expect(binding.sideEffect).toBe('lifecycle');
  expect(binding.databaseInitializationRequired).toBe(true);
  const changed = { ...structuredClone(contract), response: { ...contract.response, schema: { type: 'object', properties: { privateText: { type: 'string' } }, additionalProperties: false } } };
  expect(() => operationEvidenceBinding(id, changed)).toThrow('exact source-bound stored usage contract');
 }
});

test('retained final-seed hosted capture binds both operations', () => {
 const value = JSON.parse(readFileSync(resolve(root, 'provenance/qualification/ingress-333350f04df2d2fd59aff5cdd554d7e5df84841fde7820f836ce6c111b20065c.json'), 'utf8'));
 for (const op of profile.operations) {
  const identity = profile.sources[op.source];
  const binding = { handlerSha256: identity[0], handlerGitBlobSha: identity[1], sideEffect: 'lifecycle', databaseInitializationRequired: true, sourceDerivation: value.export.observation.sourceDerivation, effectiveTreeSha256: value.export.observation.effectiveTreeSha256 } as OperationEvidenceBinding;
  expect(() => validateIngressCohortReceipt(value, binding, `${op.method} ${op.path}`, root)).not.toThrow();
 }
});
