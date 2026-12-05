import { expect, test } from 'bun:test';
import { checkQualificationInputs, parseQualificationArgs, verifyQualificationRecords, type QualificationChecks } from '../scripts/verify-qualification.ts';
import { verifyFreshDiscovery } from '../scripts/discovery-fresh.ts';

const digest = 'a'.repeat(64);
const item = (id: string) => ({ operationId: id, status: 'verified', contract: {}, test: { id: `test/${id}.test.ts`, caseSha256: 'case', outcomeSha256: 'outcome', observedOutcome: `provenance/qualification/${digest}.json` } });
function checks(onFresh: (entries: readonly unknown[]) => void = () => {}): QualificationChecks {
  return {
    sourceHash: () => 'case', binding: () => ({} as ReturnType<QualificationChecks['binding']>),
    outcome: () => 'outcome', outcomePath: id => `.agents/state/${id}.json`,
    freshVerifiers: [(entries) => onFresh(entries)],
  };
}

test('argument parser accepts only explicit nonempty, unique operations', () => {
  expect(parseQualificationArgs([])).toBeUndefined();
  expect(parseQualificationArgs(['--operation', 'GET /one', '--operation', 'POST /two'])).toEqual(['GET /one', 'POST /two']);
  for (const args of [['--operation'], ['--operation', ''], ['--operation', ' GET /one'], ['--other', 'GET /one'], ['--operation=GET /one'], ['--operation', 'GET /one', '--operation', 'GET /one'], ['--operation', 'GET /one', '--unknown']]) {
    expect(() => parseQualificationArgs(args)).toThrow();
  }
});

test('full default retains its original result and runs every owning verifier', () => {
  const calls: string[] = [], data = [item('GET /one'), item('GET /two')];
  const dependencies = checks();
  dependencies.freshVerifiers = [entries => calls.push(`a:${entries.length}`), entries => calls.push(`b:${entries.length}`)];
  expect(verifyQualificationRecords(data, undefined, dependencies, '/fixture')).toEqual({ verifiedOperations: 2 });
  expect(calls).toEqual(['a:2', 'b:2']);
});

test('subset returns exact selected identities and checks only their direct evidence', () => {
  const seen: string[] = [], checked: string[] = [], dependencies = checks(entries => seen.push(...entries.map(value => (value as {operationId:string}).operationId)));
  dependencies.sourceHash = id => { checked.push(id); return 'case'; };
  const result = verifyQualificationRecords([item('GET /one'), item('GET /two')], ['GET /two'], dependencies, '/fixture');
  expect(result).toEqual({ mode: 'development-subset', operationIds: ['GET /two'], checkedOperations: 1 });
  expect(seen).toEqual(['GET /two']);
  expect(checked).toEqual(['test/GET /two.test.ts']);
});

test('unknown, duplicate, empty or stale selections fail before fresh verification', () => {
  let freshCalls = 0;
  const dependencies = checks(() => { freshCalls++; });
  for (const selected of [[], ['GET /absent'], ['GET /one', 'GET /one']]) {
    expect(() => verifyQualificationRecords([item('GET /one')], selected, dependencies, '/fixture')).toThrow();
  }
  expect(() => verifyQualificationRecords([item('GET /one'), item('GET /one')], ['GET /one'], dependencies, '/fixture')).toThrow('Ambiguous');
  const stale = item('GET /one'); stale.test.caseSha256 = 'old';
  expect(() => verifyQualificationRecords([stale], ['GET /one'], dependencies, '/fixture')).toThrow('source changed');
  const wrongReference = checks(() => { freshCalls++; });
  wrongReference.outcome = () => 'different';
  expect(() => verifyQualificationRecords([item('GET /one')], ['GET /one'], wrongReference, '/fixture')).toThrow('Reviewed outcome digest changed');
  const mismatch = checks(() => { freshCalls++; });
  mismatch.outcome = (_id, _test, _hash, _binding, _contract, path) => path.startsWith('provenance/') ? 'outcome' : 'different';
  expect(() => verifyQualificationRecords([item('GET /one')], ['GET /one'], mismatch, '/fixture')).toThrow('Fresh outcome differs');
  expect(freshCalls).toBe(0);
});

test('the real discovery owner rejects a partial family before replay', () => {
  const dependencies = checks();
  dependencies.freshVerifiers = [verifyFreshDiscovery];
  expect(() => verifyQualificationRecords([item('GET /api/pricing/models')], ['GET /api/pricing/models'], dependencies, process.cwd())).toThrow('incomplete candidate group');
  let received: string[] = [];
  dependencies.freshVerifiers = [entries => { received = entries.map(value => (value as {operationId:string}).operationId); }];
  const ids = ['GET /api/pricing/models', 'GET /api/provider-models'];
  expect(verifyQualificationRecords(ids.map(item), ids, dependencies, process.cwd())).toEqual({ mode: 'development-subset', operationIds: ids, checkedOperations: 2 });
  expect(received).toEqual(ids);
});

test('input preflight checks local evidence without starting backend replays', () => {
  const data = [item('GET /one')];
  const deps = checks(() => { throw new Error('unexpected backend replay'); });
  expect(checkQualificationInputs(data, undefined, deps)).toEqual({ mode: 'input-check', checkedOperations: 1 });
  deps.outcome = (_id, _test, _hash, _binding, _contract, path) => path.startsWith('provenance/') ? 'outcome' : 'stale';
  expect(() => checkQualificationInputs(data, ['GET /one'], deps)).toThrow('Fresh outcome differs');
});
