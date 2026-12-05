import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { validateStoredUsageDirectNativeEvidence } from '../scripts/settings-read-native-evidence.ts';
import type { OperationEvidenceBinding } from '../src/admin/eligibility.ts';
import { storedUsageIdentity } from '../src/admin/source-stored-usage.ts';

const root = process.cwd();
const fileHash = (path: string) => createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex');
const nativeFixture = 'test/fixtures/pinned-ingress/stored-usage-direct-lifecycle.mjs';
const declared: string[] = JSON.parse(readFileSync(resolve(root, 'test/pinned-ingress.test.ts.inputs.json'), 'utf8')).files;
const names = ['test/pinned-ingress.test.ts', 'test/pinned-ingress.test.ts.inputs.json', ...declared, nativeFixture];
const inputs = Object.fromEntries(names.map(name => [name, name === 'scripts/pinned-ingress.py' ? '3eb1cb2b4d77045f3376f2f36cd1c636330d622c8e5f1f71b9cf572fbcf4a4b0' : name === 'test/pinned-ingress.test.ts.inputs.json' ? '8840cfe3e09bcc445dc4bc4c87c37b65568351b9738299953dfa928ca37d1b2b' : name === nativeFixture ? fileHash('test/fixtures/stored-usage-direct-native/lifecycle.mjs') : fileHash(name)]));
const nativeSource = readdirSync(resolve(root, 'provenance/qualification')).find(name => /^settings-read-native-[a-f0-9]{64}\.json$/.test(name));
if (!nativeSource) throw new Error('missing retained core source identity fixture');
const sourceIdentity = JSON.parse(readFileSync(resolve(root, 'provenance/qualification', nativeSource), 'utf8')).sourceIdentity;
const stats = { windowHours: 24, entries: [{ totalRequests: 2, successfulRequests: 1, successRate: 0.5, avgLatencyMs: 2000, p50LatencyMs: 3000, p95LatencyMs: 3000 }] };
const limited = { windowHours: 24, entries: [{ totalRequests: 1, successfulRequests: 0, successRate: 0, avgLatencyMs: 3000, p50LatencyMs: 3000, p95LatencyMs: 3000 }] };
const original = { status: 'research-observed', qualification: false, boundary: 'Original handlers, forwarded synthetic trusted identity and real native core; not an HTTP or authentication test.', inputSha256: inputs, sourceIdentity, observations: ['cold', 'warm'].map((phase, index) => ({ phase, beforeImport: Boolean(index), afterImport: true, driver: 'node:sqlite', countsUnchanged: true, run: { rows: [{ amountUsd: 1.25 }] }, stats, limited, projectedPrivateTextExcluded: true })) };

test('native direct verifier binds both source identities and rejects changed outputs or inputs', () => {
 for (const id of ['GET /api/usage/by-run', 'GET /api/usage/model-latency-stats']) {
  const identity = storedUsageIdentity(id)!;
  const binding = { handlerSha256: identity[0], handlerGitBlobSha: identity[1], sideEffect: 'lifecycle', databaseInitializationRequired: true, sourceDerivation: sourceIdentity.sourceDerivation, effectiveTreeSha256: sourceIdentity.effectiveTreeSha256 } as OperationEvidenceBinding;
  expect(() => validateStoredUsageDirectNativeEvidence(original, binding, id, root)).not.toThrow();
  for (const change of ['source', 'owner', 'fixture', 'phase', 'import', 'metric', 'private'] as const) {
   const x = structuredClone(original);
   if (change === 'source') x.sourceIdentity.effectiveTreeSha256 = '0'.repeat(64);
   if (change === 'owner') x.inputSha256['scripts/pinned-ingress.py'] = '0'.repeat(64);
   if (change === 'fixture') x.inputSha256[nativeFixture] = '0'.repeat(64);
   if (change === 'phase') x.observations[0]!.beforeImport = true;
   if (change === 'import') x.observations[0]!.afterImport = false;
   if (change === 'metric') x.observations[1]!.stats.entries[0]!.avgLatencyMs = 1;
   if (change === 'private') Object.assign(x.observations[0]!, { privateValue: 'synthetic' });
   expect(() => validateStoredUsageDirectNativeEvidence(x, binding, id, root)).toThrow();
  }
 }
});

test('retained raw native capture binds both exact source operations', () => {
 const receipt = JSON.parse(readFileSync(resolve(root, 'provenance/qualification/stored-usage-direct-native-57cad4731cc77a4ba15d45f82eb7e1375b4ac16948ff97eb3c8e8c6d29cc1475.json'), 'utf8'));
 for (const id of ['GET /api/usage/by-run', 'GET /api/usage/model-latency-stats']) {
  const identity = storedUsageIdentity(id)!;
  const binding = { handlerSha256: identity[0], handlerGitBlobSha: identity[1], sideEffect: 'lifecycle', databaseInitializationRequired: true, sourceDerivation: sourceIdentity.sourceDerivation, effectiveTreeSha256: sourceIdentity.effectiveTreeSha256 } as OperationEvidenceBinding;
  expect(() => validateStoredUsageDirectNativeEvidence(receipt, binding, id, root)).not.toThrow();
 }
});

test('relocated native fixture resolves both imports inside the source app', () => {
 const fixture = readFileSync(resolve(root, 'test/fixtures/stored-usage-direct-native/lifecycle.mjs'), 'utf8');
 const imports = [...fixture.matchAll(/await import\('([^']+)'\)/g)].map(match => match[1]!);
 const relocatedDirectory = '/work/app/src/lib/db';
 expect(imports).toContain('../../app/api/usage/by-run/route.ts');
 expect(imports).toContain('../../app/api/usage/model-latency-stats/route.ts');
 expect(resolve(relocatedDirectory, '../../app/api/usage/by-run/route.ts')).toBe('/work/app/src/app/api/usage/by-run/route.ts');
 expect(resolve(relocatedDirectory, '../../app/api/usage/model-latency-stats/route.ts')).toBe('/work/app/src/app/api/usage/model-latency-stats/route.ts');
 expect(resolve(relocatedDirectory, './core.ts')).toBe('/work/app/src/lib/db/core.ts');
});
