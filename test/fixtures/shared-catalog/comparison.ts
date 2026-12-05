/** Research-only shared catalog case inventory and bounded comparison. */
import { V1_CATALOG_IDENTITIES } from '../../../src/admin/source-v1-catalog-reads.ts';

const vscodeBases = ['/api/v1/vscode/{token}', '/api/v1/vscode/raw/{token}'] as const;
const vscodeReads = ['', '/models', '/v1/models', '/combos', '/api/tags', '/api/version'] as const;
export const SHARED_CATALOG_OPERATIONS: readonly string[] = [
 ...Object.keys(V1_CATALOG_IDENTITIES),
 'GET /api/v1', 'GET /api/v1/combos', 'GET /api/models/catalog', 'GET /api/v1/providers/{provider}/models',
 ...vscodeBases.flatMap(base => vscodeReads.map(suffix => `GET ${base}${suffix}`)),
 'GET /api/v1/vscode/combos/{token}/{slug}',
 ...vscodeBases.map(base => `POST ${base}/api/show`),
 'POST /api/v1/vscode/combos/{token}/{slug}',
];

// Only closed primitive summaries are admitted: never retain a response or a URL.
export type Projection = { count?: number; found?: boolean; empty?: boolean; visible?: boolean; leaked?: boolean };
export type Observation = { status: number; projection: Projection; changedTables: readonly string[] };
export type Capture = { seedSha256: string; cases: Readonly<Record<string, Observation>> };
export type Comparison = { operation: string; result: 'match' | 'mismatch' | 'missing'; held: true };
const fields = ['count', 'found', 'empty', 'visible', 'leaked'] as const;
function validateObservation(item: Observation): void {
 if (!item || !Number.isInteger(item.status) || item.status < 100 || item.status > 599 || !item.projection || typeof item.projection !== 'object' || Array.isArray(item.projection)) throw Error('invalid observation');
 if (Object.keys(item).sort().join(',') !== 'changedTables,projection,status' || Object.keys(item.projection).some(key => !fields.includes(key as typeof fields[number]))) throw Error('unexpected observation field');
 for (const [key, value] of Object.entries(item.projection)) {
  if (key === 'count' ? !Number.isSafeInteger(value) || (value as number) < 0 : typeof value !== 'boolean') throw Error('invalid projection');
 }
 if (!Array.isArray(item.changedTables) || item.changedTables.some(name => typeof name !== 'string' || !/^[a-z][a-z0-9_]{0,63}$/.test(name)) || new Set(item.changedTables).size !== item.changedTables.length) throw Error('invalid changed tables');
}
/** Compare one scenario across both backends; a match remains research-only. */
export function compareSharedCatalog(native: Capture, stock: Capture): Comparison[] {
 for (const capture of [native, stock]) {
  if (!capture || !/^[a-f0-9]{64}$/.test(capture.seedSha256) || !capture.cases || typeof capture.cases !== 'object' || Array.isArray(capture.cases)) throw Error('invalid capture');
  for (const [operation, item] of Object.entries(capture.cases)) {
   if (!SHARED_CATALOG_OPERATIONS.includes(operation)) throw Error('unexpected operation');
   validateObservation(item);
  }
 }
 if (native.seedSha256 !== stock.seedSha256) throw Error('different synthetic seeds');
 return SHARED_CATALOG_OPERATIONS.map(operation => {
  const left = Object.hasOwn(native.cases, operation) ? native.cases[operation] : undefined;
  const right = Object.hasOwn(stock.cases, operation) ? stock.cases[operation] : undefined;
  if (!left || !right) return { operation, result: 'missing', held: true };
  const sameProjection = fields.every(field => left.projection[field] === right.projection[field]);
  const sameTables = JSON.stringify([...left.changedTables].sort()) === JSON.stringify([...right.changedTables].sort());
  return { operation, result: left.status === right.status && sameProjection && sameTables ? 'match' : 'mismatch', held: true };
 });
}
