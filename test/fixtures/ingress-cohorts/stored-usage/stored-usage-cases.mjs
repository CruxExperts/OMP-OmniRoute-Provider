// Research-only extension: owner supplies a fresh migrated SQLite database and
// the actual bounded Next HTTP request function. It never persists raw bodies.
import assert from 'node:assert/strict';

const marker = 'fixture-private-stored-usage';
const number = value => {
  assert.equal(typeof value, 'number');
  assert.ok(Number.isFinite(value));
  return value;
};
export function projectRun(body) {
  assert.ok(body && Array.isArray(body.rows));
  return { rows: body.rows.map(row => ({ amountUsd: number(row.amountUsd) })) };
}
export function projectLatency(body) {
  assert.ok(body && Array.isArray(body.entries));
  return {
    windowHours: number(body.windowHours),
    entries: body.entries.map(row => ({
      totalRequests: number(row.totalRequests), successfulRequests: number(row.successfulRequests),
      successRate: number(row.successRate), avgLatencyMs: number(row.avgLatencyMs),
      p50LatencyMs: number(row.p50LatencyMs), p95LatencyMs: number(row.p95LatencyMs),
    })),
  };
}

// Must be called after native core has initialized/migrated this exclusive
// database, and after the hosted backend is bound to that exact database.
// request(path, method, headers) is the existing ingress driver's bounded fetch.
export async function observeStoredUsage({ db, request, headers }) {
  assert.ok(db && typeof db.prepare === 'function' && typeof request === 'function');
  for (const table of ['call_logs', 'usage_history', 'request_cost_ledger']) {
    assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n, 0, 'requires empty owned database');
  }
  const get = async (path, expected, auth = headers) => {
    const result = await request(path, 'GET', auth);
    assert.equal(result.status, expected);
    assert.equal(result.routeClass, 'MANAGEMENT');
    assert.match(result.contentType ?? '', /^application\/json(?:;|$)/i);
    return result;
  };
  const runPath = '/api/usage/by-run';
  const latencyPath = '/api/usage/model-latency-stats';
  const denied = await get(`${runPath}?run_id=fixture-run`, 401, {});
  const deniedLatency = await get(latencyPath, 401, {});
  assert.ok(!denied.text.includes(marker) && !deniedLatency.text.includes(marker));
  const emptyRun = projectRun((await get(`${runPath}?run_id=fixture-run`, 200)).body);
  const emptyLatency = projectLatency((await get(latencyPath, 200)).body);
  assert.deepEqual(emptyRun, { rows: [] });
  assert.deepEqual(emptyLatency, { windowHours: 24, entries: [] });
  await get(runPath, 400);
  await get(`${runPath}?run_id=${'x'.repeat(257)}`, 400);
  await get(`${latencyPath}?maxRows=50001`, 400);
  await get(`${latencyPath}?minSamples=0`, 400);

  const timestamp = new Date().toISOString();
  const call = db.prepare('INSERT INTO call_logs(id, timestamp, session_tag, correlation_id, request_type, provider, model) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const cost = db.prepare('INSERT INTO request_cost_ledger(api_key_id, provider, model, amount_usd, timestamp, request_id) VALUES (?, ?, ?, ?, ?, ?)');
  const history = db.prepare('INSERT INTO usage_history(provider, model, success, latency_ms, ttft_ms, tokens_output, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)');
  call.run('fixture-log', timestamp, 'fixture-run', 'fixture-request', null, marker, marker);
  call.run('fixture-wire', timestamp, 'fixture-run', 'fixture-wire', 'upstream_http_attempt', marker, marker);
  call.run('fixture-other', timestamp, 'fixture-run-other', 'fixture-other', null, marker, marker);
  cost.run(marker, marker, marker, 1.25, timestamp, 'fixture-request');
  cost.run(marker, marker, marker, 9, timestamp, 'fixture-wire');
  cost.run(marker, marker, marker, 8, timestamp, 'fixture-other');
  history.run(marker, marker, 1, 1000, 100, 9, new Date(Date.parse(timestamp) - 1000).toISOString());
  history.run(marker, marker, 0, 3000, 100, 9, timestamp);
  const before = ['call_logs', 'usage_history', 'request_cost_ledger'].map(table => db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n);
  const runResponse = await get(`${runPath}?run_id=%20fixture-run%20`, 200);
  const latencyResponse = await get(`${latencyPath}?provider=${marker}&model=${marker}&minSamples=2`, 200);
  assert.ok(runResponse.text.includes(marker) && latencyResponse.text.includes(marker), 'expected synthetic private fields in raw responses');
  const run = projectRun(runResponse.body);
  const latency = projectLatency(latencyResponse.body);
  assert.deepEqual(run, { rows: [{ amountUsd: 1.25 }] });
  assert.deepEqual(latency, { windowHours: 24, entries: [{ totalRequests: 2, successfulRequests: 1, successRate: 0.5, avgLatencyMs: 2000, p50LatencyMs: 3000, p95LatencyMs: 3000 }] });
  const limited = projectLatency((await get(`${latencyPath}?provider=${marker}&model=${marker}&maxRows=1`, 200)).body);
  assert.equal(limited.entries.length, 1);
  assert.deepEqual(limited, { windowHours: 24, entries: [{ totalRequests: 1, successfulRequests: 0, successRate: 0, avgLatencyMs: 3000, p50LatencyMs: 3000, p95LatencyMs: 3000 }] });
  assert.ok(!JSON.stringify({ run, latency, limited }).includes(marker));
  assert.deepEqual(['call_logs', 'usage_history', 'request_cost_ledger'].map(table => db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n), before);
  return { denied: { byRun: denied.status, latency: deniedLatency.status }, invalid: { run: 400, latency: 400 },
    mediaType: 'application/json', emptyRun, emptyLatency, run, latency, limited,
    rawPrivateTextObserved: true, projectedPrivateTextExcluded: true, rowCountsUnchanged: true };
}
