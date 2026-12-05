// Direct, unmodified pinned handlers and native core. No HTTP ingress claim.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
const phase = process.argv[2];
if (!['cold', 'warm'].includes(phase) || process.cwd() !== '/work/app' || process.env.INGRESS_APPROVED_SANDBOX !== '1' || process.env.DATA_DIR !== '/work/stored-usage-direct') throw Error('invalid direct native fixture isolation');
const databasePresent = () => existsSync(path.join(process.env.DATA_DIR, 'storage.sqlite'));
const beforeImport = databasePresent();
if ((phase === 'cold' && beforeImport) || (phase === 'warm' && !beforeImport)) throw Error('unexpected direct native fixture phase');
// Both are the original routes, with their complete import graphs and real guards.
const byRun = await import('../../app/api/usage/by-run/route.ts');
const latency = await import('../../app/api/usage/model-latency-stats/route.ts');
const afterImport = databasePresent();
const core = await import('./core.ts');
await core.ensureDbInitialized();
const db = core.getDbInstance();
if (db.driver !== 'node:sqlite') throw Error('native direct database driver mismatch');
const marker = 'fixture-direct-private-value';
const headers = { 'x-omniroute-auth-kind': 'management_key', 'x-omniroute-auth-label': 'local-cli-token' };
const get = async (handler, url, status) => {
 const response = await handler(new Request(`http://fixture.invalid${url}`, { headers }));
 if (response.status !== status) throw Error('unexpected direct handler status');
 return await response.json();
};
const number = value => { if (typeof value !== 'number' || !Number.isFinite(value)) throw Error('invalid numeric projection'); return value; };
const projectRun = body => ({ rows: body.rows.map(row => ({ amountUsd: number(row.amountUsd) })) });
const projectLatency = body => ({ windowHours: number(body.windowHours), entries: body.entries.map(row => Object.fromEntries(['totalRequests', 'successfulRequests', 'successRate', 'avgLatencyMs', 'p50LatencyMs', 'p95LatencyMs'].map(key => [key, number(row[key])]))) });
try {
 const tables = ['call_logs', 'usage_history', 'request_cost_ledger'];
 const count = () => tables.map(table => number(db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n));
 if (phase === 'cold') {
  assert.deepEqual(count(), [0, 0, 0]);
  assert.deepEqual(projectRun(await get(byRun.GET, '/api/usage/by-run?run_id=run', 200)), { rows: [] });
  assert.deepEqual(projectLatency(await get(latency.GET, '/api/usage/model-latency-stats', 200)), { windowHours: 24, entries: [] });
  await get(byRun.GET, '/api/usage/by-run', 400);
  await get(latency.GET, '/api/usage/model-latency-stats?maxRows=50001', 400);
  const t = new Date().toISOString(), earlier = new Date(Date.parse(t) - 1000).toISOString();
  const call = db.prepare('INSERT INTO call_logs(id,timestamp,session_tag,correlation_id,request_type,provider,model) VALUES (?,?,?,?,?,?,?)');
  const cost = db.prepare('INSERT INTO request_cost_ledger(api_key_id,provider,model,amount_usd,timestamp,request_id) VALUES (?,?,?,?,?,?)');
  const history = db.prepare('INSERT INTO usage_history(provider,model,success,latency_ms,ttft_ms,tokens_output,timestamp) VALUES (?,?,?,?,?,?,?)');
  call.run('log',t,'run','req',null,marker,marker); call.run('wire',t,'run','wire','upstream_http_attempt',marker,marker); call.run('other',t,'run-other','other',null,marker,marker);
  cost.run(marker,marker,marker,1.25,t,'req'); cost.run(marker,marker,marker,9,t,'wire'); cost.run(marker,marker,marker,8,t,'other');
  history.run(marker,marker,1,1000,100,9,earlier); history.run(marker,marker,0,3000,100,9,t);
 }
 const before = count();
 const rawRun = await get(byRun.GET, '/api/usage/by-run?run_id=%20run%20', 200);
 const rawLatency = await get(latency.GET, '/api/usage/model-latency-stats?minSamples=2', 200);
 const limited = projectLatency(await get(latency.GET, '/api/usage/model-latency-stats?maxRows=1', 200));
 const run = projectRun(rawRun), stats = projectLatency(rawLatency);
 assert.deepEqual(run, { rows: [{ amountUsd: 1.25 }] });
 assert.equal(stats.entries.length, 1); assert.equal(stats.entries[0].totalRequests, 2);
 assert.equal(limited.entries.length, 1); assert.equal(limited.entries[0].avgLatencyMs, 3000);
 assert.ok(JSON.stringify(rawLatency).includes(marker));
 assert.ok(!JSON.stringify({ run, stats, limited }).includes(marker));
 assert.deepEqual(count(), before);
 await writeFile(`/work/stored-usage-direct-${phase}.json`, JSON.stringify({ phase, beforeImport, afterImport, driver: db.driver, countsUnchanged: true, run, stats, limited, projectedPrivateTextExcluded: true }) + '\n', { mode: 0o600, flag: 'wx' });
} finally { await core.closeDbInstance(); }
