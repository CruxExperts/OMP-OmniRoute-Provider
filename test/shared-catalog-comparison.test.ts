import { expect, test } from 'bun:test';
import { V1_CATALOG_IDENTITIES } from '../src/admin/source-v1-catalog-reads.ts';
import { compareSharedCatalog, SHARED_CATALOG_OPERATIONS } from './fixtures/shared-catalog/comparison.ts';
import type { Capture, Observation } from './fixtures/shared-catalog/comparison.ts';
const seedSha256 = 'a'.repeat(64);
const observation: Observation = { status: 200, projection: { count: 2 }, changedTables: [] };
const capture = (): Capture => ({ seedSha256, cases: Object.fromEntries(SHARED_CATALOG_OPERATIONS.map(id => [id, observation])) });

test('the grouped inventory contains exactly the requested metadata operations', () => {
 expect(SHARED_CATALOG_OPERATIONS).toHaveLength(32);
 expect(new Set(SHARED_CATALOG_OPERATIONS).size).toBe(32);
 for (const id of Object.keys(V1_CATALOG_IDENTITIES)) expect(SHARED_CATALOG_OPERATIONS).toContain(id);
 expect(SHARED_CATALOG_OPERATIONS.filter(id => id.startsWith('GET /api/v1/vscode'))).toHaveLength(13);
 expect(SHARED_CATALOG_OPERATIONS.filter(id => id.startsWith('POST /api/v1/vscode'))).toHaveLength(3);
});

test('comparison preserves missing and mismatched results, including management catalog', () => {
 const native = capture(), stock = capture();
 const cases: Record<string, Observation> = { ...stock.cases, 'GET /api/models/catalog': { ...observation, status: 401 } };
 delete cases['GET /api/v1'];
 const rows = compareSharedCatalog(native, { ...stock, cases });
 expect(rows.find(row => row.operation === 'GET /api/models/catalog')?.result).toBe('mismatch');
 expect(rows.find(row => row.operation === 'GET /api/v1')?.result).toBe('missing');
 expect(rows.every(row => row.held)).toBe(true);
});

test('different seeds, raw fields, and unknown operations fail closed', () => {
 const native = capture();
 expect(() => compareSharedCatalog(native, { ...capture(), seedSha256: 'b'.repeat(64) })).toThrow('different synthetic seeds');
 expect(() => compareSharedCatalog(native, { ...capture(), cases: { 'GET /api/v1': { ...observation, projection: { url: 'secret' } } } } as unknown as Capture)).toThrow('unexpected observation field');
 expect(() => compareSharedCatalog(native, { ...capture(), cases: { 'POST /api/v1/chat/completions': observation } })).toThrow('unexpected operation');
});
