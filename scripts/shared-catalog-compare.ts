/** Compare bounded cold observations only; output is research, never qualification. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { compareSharedCatalog, SHARED_CATALOG_OPERATIONS } from '../test/fixtures/shared-catalog/comparison.ts';
import type { Capture, Observation } from '../test/fixtures/shared-catalog/comparison.ts';
const cases = ['models_get','models_head','query_get','query_head','query_post','model_get','model_head','embedding','multimodal','image','music','video','root_get','combos_get','management_get','provider_get','normal_root','normal_models','normal_alias','normal_combos','normal_tags','normal_version','raw_root','raw_models','raw_alias','raw_combos','raw_tags','raw_version','combo_slug_get','normal_show','raw_show','combo_slug_post'];
// The shared inventory groups GET routes before POST routes.
if (cases.length !== SHARED_CATALOG_OPERATIONS.length || process.argv.length !== 4) throw Error('usage: shared-catalog-compare.ts NATIVE_RECEIPT STOCK_RESULT');
function object(value: unknown): Record<string, unknown> { if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('invalid observation'); return value as Record<string, unknown>; }
const native = object(JSON.parse(readFileSync(process.argv[2]!, 'utf8'))), stock = object(JSON.parse(readFileSync(process.argv[3]!, 'utf8')));
if (native.status !== 'research-observed' || native.qualification !== false || stock.classification !== 'research-only-not-qualification' || stock.stage !== 'complete' || !Array.isArray(native.observations) || native.observations.length !== 2) throw Error('invalid observation identity');
const cold = object(native.observations[0]);
if (cold.phase !== 'cold' || cold.driver !== 'node:sqlite') throw Error('invalid cold observation');
const nativeCases = object(cold.cases), stockCases = object(stock.cases);
const expectedSeed = {provider_connections:0,combos:1,api_keys:1};
for (const seed of [object(object(nativeCases.models_get).seedCounts), object(stock.seedChecks)]) {
 if (JSON.stringify(Object.entries(seed).sort()) !== JSON.stringify(Object.entries(expectedSeed).sort())) throw Error('seed counts differ');
}
const seedSha256 = createHash('sha256').update(JSON.stringify(expectedSeed)).digest('hex');
function capture(rows: Record<string, unknown>): Capture {
 if (Object.keys(rows).length !== cases.length || cases.some(name => !Object.hasOwn(rows,name))) throw Error('missing group cases');
 const result: Record<string, Observation> = {};
 for (const [index, name] of cases.entries()) {
  const row=object(rows[name]), changed=row.changedTables;
  if (!Number.isInteger(row.status) || !Array.isArray(changed) || !changed.every(value => typeof value === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(value))) throw Error('invalid case');
  const projection: Observation['projection'] = {};
  if (row.modelCount !== undefined) { if (!Number.isSafeInteger(row.modelCount) || (row.modelCount as number) < 0) throw Error('invalid model count'); projection.count = row.modelCount as number; }
  if (typeof row.empty !== 'boolean') throw Error('invalid empty flag');
  projection.empty = row.empty;
  result[SHARED_CATALOG_OPERATIONS[index]!] = {status:row.status as number,projection,changedTables:changed.filter(value => value === 'key_value' || value === 'proxy_payload_traffic') as string[]};
 }
 return {seedSha256,cases:result};
}
const comparison=compareSharedCatalog(capture(nativeCases),capture(stockCases));
const unobservedNativeEffects = Object.fromEntries(cases.flatMap((name,index) => {
 const changed = object(nativeCases[name]).changedTables as string[];
 const other = changed.filter(table => table !== 'key_value' && table !== 'proxy_payload_traffic');
 return other.length ? [[SHARED_CATALOG_OPERATIONS[index]!,other]] : [];
}));
process.stdout.write(JSON.stringify({unobservedNativeEffects,classification:'research-only-not-qualification',limitations:['Seed count checks do not prove equivalent database state.','Only key_value and proxy_payload_traffic effects are comparable; asynchronous writes may overlap.'],comparison})+'\n');
