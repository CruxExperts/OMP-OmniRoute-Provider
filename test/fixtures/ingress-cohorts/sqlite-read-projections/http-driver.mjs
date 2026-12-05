// Disposable, offline official-image observation. Never retain response bodies or credentials.
import { DatabaseSync } from 'node:sqlite';
import { readdir, lstat, realpath, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const base = 'http://127.0.0.1:20128';
const dataDir = '/qualification/usage-data';
const image = 'sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32';
const paths = [
  '/api/settings/database', '/api/settings/codex-wakeups', '/api/settings/pii',
  '/api/usage/call-logs/filters', '/api/usage/requests-by-provider-date?range=all',
  '/api/usage/utilization?range=24h',
];
const nativeSha256 = '1a42ed417bebfce6d7050a9eb4f5a65ebe2ccfea0e83450919c4bc45cf38a07a';
const result = { classification: 'research-only-not-qualification', stage: 'preflight', image, cases: {}, limitations: ['Backend storage failures were not induced over HTTP; the 400 range validation is the tested HTTP error.', 'Only disposable synthetic records and a session credential were used.', 'Native route and central authorization are distinct observations.', 'Warm utilization is not compared because native warm startup removed the seeded quota row.', 'In-memory caches and state outside the listed SQLite tables are not covered.'] };
let stage = 'preflight', db;
const check = (ok, code) => { if (!ok) throw Error(code); };
const step = value => { stage = result.stage = value; };
async function request(path, headers = {}) {
  const response = await fetch(base + path, { headers, signal: AbortSignal.timeout(15000), redirect: 'error' });
  const reader = response.body?.getReader(), chunks = []; let size = 0;
  if (reader) for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > 1_000_000) { await reader.cancel(); throw Error('response_limit'); } chunks.push(value); }
  let body; try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw Error('response_not_json'); }
  return { status: response.status, body, headers: response.headers };
}
const len = value => { check(Array.isArray(value), 'invalid_collection'); return value.length; };
const project = (index, body) => {
  check(body && typeof body === 'object' && !Array.isArray(body), 'invalid_object');
  switch (index) {
    case 0: { const keys = ['logs', 'backup', 'cache', 'retention', 'aggregation', 'optimization']; check(keys.every(k => body[k] && typeof body[k] === 'object' && !Array.isArray(body[k])), 'invalid_database_settings'); return { sectionCount: keys.length }; }
    case 1: return { taskCount: len(body.tasks), runCount: len(body.runs) };
    case 2: check(typeof body.requestMaskingEnabled === 'boolean' && typeof body.responseSanitizationEnabled === 'boolean', 'invalid_pii_flags'); return { requestMaskingEnabled: body.requestMaskingEnabled, responseSanitizationEnabled: body.responseSanitizationEnabled, availableTypeCount: len(body.availableTypes), enabledTypeCount: body.enabledTypes === null ? null : len(body.enabledTypes), customPatternCount: len(body.customPatterns) };
    case 3: return { providerCount: len(body.providers), modelCount: len(body.models), accountCount: len(body.accounts), apiKeyCount: len(body.apiKeys), configuredKeyCount: len(body.configuredKeys) };
    case 4: check(typeof body.range === 'string' && (body.date === null || typeof body.date === 'string'), 'invalid_usage_window'); return { rowCount: len(body.rows), dateSpecified: body.date !== null };
    case 5: check(['1h','24h','7d','30d'].includes(body.timeRange) && Number.isFinite(body.bucketSizeMinutes) && body.bucketSizeMinutes > 0, 'invalid_utilization_window'); return { timeRange: body.timeRange, bucketSizeMinutes: body.bucketSizeMinutes, providerCount: len(body.providers), rowCount: len(body.data) };
  }
};
try {
  check(process.env.PROBE_DISPOSABLE === 'yes' && process.env.DATA_DIR === dataDir && process.env.PROBE_IMAGE_DIGEST === image, 'disposable_boundary');
  check(typeof process.getuid === 'function' && process.getuid() === 1000 && JSON.stringify((await readdir('/sys/class/net')).sort()) === '["lo"]', 'network_isolation');
  const nativeBytes = await readFile('/qualification/usage/native.json');
  check(createHash('sha256').update(nativeBytes).digest('hex') === nativeSha256, 'native_capsule_mismatch');
  const native = JSON.parse(nativeBytes);
  check(native.status === 'research-observed' && native.qualification === false && native.observations?.length === 2 && native.observations[0]?.phase === 'cold' && native.observations[1]?.phase === 'warm', 'native_capsule_invalid');
  const caseNames = ['database', 'wakeups', 'pii', 'filters', 'dates', 'utilization'];
  const file = join(dataDir, 'storage.sqlite'), info = await lstat(file);
  check(info.isFile() && !info.isSymbolicLink() && await realpath(file) === file, 'database_path_invalid');
  db = new DatabaseSync(file); db.exec('PRAGMA busy_timeout=5000');
  const tables = ['usage_history', 'quota_snapshots', 'call_logs'];
  const snapshot = () => Object.fromEntries(tables.map(table => [table, Number(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n)]));
  const fresh = snapshot(); check(Object.values(fresh).every(n => n === 0), 'database_not_fresh');
  const routeTables = [
    ['key_value','_omniroute_migrations'], ['codex_wakeup_tasks','codex_wakeup_runs'], ['key_value'],
    ['call_logs','api_keys','provider_connections'], ['usage_history','daily_usage_summary','key_value'],
    ['quota_snapshots','provider_connections'],
  ];
  // Compare full table contents in memory: count-only checks miss in-place UPDATEs.
  const state = index => JSON.stringify(routeTables[index].map(table => [table, db.prepare(`SELECT * FROM ${table}`).all().map(row => JSON.stringify(row)).sort()]));
  const observed = async (index, path, headers, label) => {
    const before = state(index), response = await request(path, headers), after = state(index);
    check(before === after, 'route_state_changed');
    (result.cases[index].stateChecks ??= {})[label] = true;
    return response;
  };
  step('denials');
  for (const [index,path] of paths.entries()) {
    result.cases[index] = {};
    const anonymous = await observed(index, path, {}, 'anonymous'), invalid = await observed(index, path, { authorization: 'Bearer invalid-fixture-token' }, 'invalid');
    check(anonymous.status === 401 && [401,403].includes(invalid.status), 'denial_status');
    Object.assign(result.cases[index], { anonymousStatus: anonymous.status, invalidStatus: invalid.status });
  }
  step('login');
  const login = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: process.env.INITIAL_PASSWORD }), signal: AbortSignal.timeout(15000), redirect: 'error' });
  check(login.status === 200, 'login_failed');
  const cookie = (login.headers.getSetCookie?.() || []).map(value => value.split(';',1)[0]).join('; '); check(cookie.length > 0, 'session_missing');
  const session = { cookie };
  step('empty');
  for (const [index,path] of paths.entries()) { if (index === 3) continue; const response = await observed(index, path, session, 'empty'); check(response.status === 200, 'empty_status'); result.cases[index].empty = project(index, response.body); }
  step('seed');
  const now = new Date().toISOString(); db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('INSERT INTO usage_history(provider,model,success,latency_ms,tokens_output,timestamp) VALUES (?,?,?,?,?,?)').run('fixture-provider','fixture-model',1,1000,9,now);
    db.prepare('INSERT INTO quota_snapshots(provider,connection_id,window_key,remaining_percentage,is_exhausted,created_at) VALUES (?,?,?,?,?,?)').run('fixture-provider','fixture-connection','fixture-window',75,0,now);
    db.prepare('INSERT INTO call_logs (id,timestamp,method,path,status,model,requested_model,provider,account,api_key_id,api_key_name,detail_state) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run('fixture-log',now,'POST','/v1/chat/completions',200,'fixture-model','fixture-model','fixture-provider','fixture-private-account','fixture-key','fixture-private-name','none');
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
  const before = snapshot(); check(Object.values(before).every(n => n === 1), 'seed_count_mismatch');
  step('seeded');
  let filtersAt = 0;
  for (const [index,path] of paths.entries()) {
    const response = await observed(index, path, session, 'seeded'); check(response.status === 200, 'seeded_status');
    const projected = project(index, response.body), name = caseNames[index];
    check(JSON.stringify(projected) === JSON.stringify(native.observations[0].cases[name].projection), 'native_cold_projection_mismatch');
    const warmComparable = index !== 5;
    if (warmComparable) check(JSON.stringify(projected) === JSON.stringify(native.observations[1].cases[name].projection), 'native_warm_projection_mismatch');
    Object.assign(result.cases[index], { seededStatus: response.status, seeded: projected, nativeColdMatched: true, nativeWarmMatched: warmComparable ? true : null });
    if (index === 3) {
      check(JSON.stringify(response.body).includes('fixture-private') && !JSON.stringify(projected).includes('fixture-private'), 'model_projection_not_redacted');
      result.cases[index].rawContainedSyntheticPrivateValues = true;
      result.cases[index].modelProjectionExcludedSyntheticPrivateValues = true;
      filtersAt = Date.now();
    }
  }
  step('cache');
  const filtersBeforeUpdate = state(3);
  check(db.prepare("UPDATE call_logs SET provider = 'fixture-after-cache' WHERE id = 'fixture-log'").run().changes === 1, 'cache_update_failed');
  check(state(3) !== filtersBeforeUpdate, 'cache_update_unobserved');
  const cached = await observed(3, paths[3], session, 'cachedAfterUpdate');
  check(Date.now() - filtersAt < 60000 && cached.status === 200 && JSON.stringify(project(3, cached.body)) === JSON.stringify(result.cases[3].seeded), 'cache_boundary_mismatch');
  check(JSON.stringify(cached.body).includes('fixture-provider') && !JSON.stringify(cached.body).includes('fixture-after-cache'), 'cache_not_retained');
  check(db.prepare("UPDATE call_logs SET provider = 'fixture-provider' WHERE id = 'fixture-log'").run().changes === 1 && state(3) === filtersBeforeUpdate, 'cache_restore_failed');
  result.cases[3].cache = { seededBeforeFirstRead: true, updateObservedInDatabase: true, cachedResponseBeforeExpiry: true, syntheticUpdateRestored: true };
  const invalidRange = await observed(5, '/api/usage/utilization?range=invalid', session, 'invalidRange');
  check(invalidRange.status === 400, 'range_not_rejected'); result.invalidRangeStatus = invalidRange.status;
  const after = snapshot(); check(JSON.stringify(before) === JSON.stringify(after), 'fixture_rows_changed');
  check(!JSON.stringify(result).includes('fixture-private'), 'private_value_exposed');
  result.seedCounts = before; result.rowsUnchanged = true; step('complete');
} catch (error) {
  result.error = typeof error?.message === 'string' && /^[a-z_]+$/.test(error.message) ? error.message : 'operation_failed'; result.stage = stage; process.exitCode = 1;
} finally { if (db) db.close(); console.log(JSON.stringify(result)); }
