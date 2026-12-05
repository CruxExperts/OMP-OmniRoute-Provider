// Offline stock-image discovery observation. Retain only bounded summaries.
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';

const image = 'sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32';
const dataDir = '/qualification/usage-data';
const base = 'http://127.0.0.1:20128';
const routes = [
  ['alias', '/api/models/alias'],
  ['catalog', '/api/models/catalog'],
  ['pricing', '/api/pricing/models'],
  ['provider', '/api/provider-models?provider=fixture-provider'],
];
const result = { classification: 'research-only-not-qualification', stage: 'preflight', image, cases: {}, limitations: ['Synthetic local session only; no production credentials or network egress.', 'Native handler identity and stock-image HTTP are distinct observations.', 'HTTP faults use disposable table unavailability and a malformed synthetic row; the native fault separately injects getDbInstance failure.', 'State checks cover key_value, provider_nodes and proxy_payload_traffic only, not other tables or in-memory side effects.'] };
const check = (value, message) => { if (!value) throw Error(message); };
const object = value => { check(value && typeof value === 'object' && !Array.isArray(value), 'invalid_object'); return value; };
const id = value => { check(typeof value === 'string' && value.length > 0 && value.length <= 300 && !/^[\\/]|^[A-Za-z]:[\\/]|[\x00-\x1f\x7f]|\.\.|:\/\//.test(value) && !/(?:password|secret|api[_-]?key|token)[=:]/i.test(value) && !/(?:^|[/:\s])(?:sk-|oma_|gh[pousr]_|github_pat_|bearer\s|akia[0-9a-z]{16}|AIza[0-9A-Za-z_-]{30,}|eyJ[A-Za-z0-9_-]{10,}\.)/i.test(value), 'invalid_identifier'); return value; };
const modelIds = value => { check(Array.isArray(value) && value.length <= 1000, 'invalid_models'); return value.map(model => ({ id: id(object(model).id) })); };
function project(name, body) {
  const source = object(body);
  if (name === 'alias') {
    const entries = Object.entries(object(source.aliases));
    check(entries.length <= 1000, 'too_many_aliases');
    return { aliases: entries.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([alias, target]) => ({ alias: id(alias), target: id(target) })) };
  }
  if (name === 'provider') return { models: modelIds(source.models) };
  const entries = Object.entries(object(name === 'catalog' ? source.catalog : source));
  check(entries.length <= 500, 'too_many_providers');
  const providers = entries.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([provider, row]) => ({ provider: id(provider), models: modelIds(object(row).models) }));
  check(providers.reduce((sum, row) => sum + row.models.length, 0) <= 5000, 'too_many_models');
  return { providers };
}
async function request(path, headers = {}) {
  const response = await fetch(base + path, { headers, signal: AbortSignal.timeout(15000), redirect: 'error' });
  const reader = response.body?.getReader(), chunks = [];
  let size = 0;
  if (reader) for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 2000000) { await reader.cancel(); throw Error('response_limit'); }
    chunks.push(value);
  }
  return { status: response.status, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
}
let db;
try {
  check(process.env.PROBE_DISPOSABLE === 'yes' && process.env.DATA_DIR === dataDir && process.env.PROBE_IMAGE_DIGEST === image, 'disposable_boundary');
  check(process.getuid() === 1000 && JSON.stringify((await readdir('/sys/class/net')).sort()) === '["lo"]', 'network_isolation');
  const native = JSON.parse(await readFile('/qualification/usage/native.json', 'utf8'));
  check(native.status === 'research-observed' && native.qualification === false && native.observations?.length === 2, 'invalid_native');
  const file = `${dataDir}/storage.sqlite`, info = await lstat(file);
  check(info.isFile() && !info.isSymbolicLink() && await realpath(file) === file, 'database_path_invalid');
  db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout=5000');
  const tables = ['key_value', 'provider_nodes', 'proxy_payload_traffic'];
  const state = () => Object.fromEntries(tables.map(table => [table, JSON.stringify(db.prepare(`SELECT * FROM ${table}`).all().map(row => JSON.stringify(row)).sort())]));
  const changedTables = (before, after) => tables.filter(table => before[table] !== after[table]);
  const existing = db.prepare("SELECT COUNT(*) AS n FROM key_value WHERE namespace='customModels' AND key='fixture-provider'").get().n;
  check(existing === 0, 'fixture_not_fresh');
  const row = { id: 'fixture-model', name: 'fixture-private-label', source: 'manual', apiFormat: 'chat-completions', supportedEndpoints: ['chat'], endpointCapabilitySource: 'operator' };
  db.prepare("INSERT INTO key_value(namespace,key,value) VALUES ('customModels',?,?)").run('fixture-provider', JSON.stringify([row]));
  result.stage = 'denials';
  for (const [name, path] of routes) {
    const before = state(), response = await request(path);
    const anonymousChangedTables = changedTables(before, state());
    result.cases[name] = { anonymousStatus: response.status, anonymousSampledStateUnchanged: anonymousChangedTables.length === 0, anonymousChangedTables };
    check([200, 401, 403].includes(response.status), 'unexpected_anonymous_status');
  }
  result.stage = 'login';
  const login = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: process.env.INITIAL_PASSWORD }), signal: AbortSignal.timeout(15000), redirect: 'error' });
  check(login.status === 200, 'login_failed');
  const cookie = (login.headers.getSetCookie?.() || []).map(value => value.split(';', 1)[0]).join('; ');
  check(cookie.length > 0, 'session_missing');
  result.stage = 'seeded';
  for (const [name, path] of routes) {
    const before = state(), response = await request(path, { cookie }), after = state();
    check(response.status === 200, 'response_status');
    const projected = project(name, response.body), canonical = JSON.stringify(projected);
    check(!canonical.includes('fixture-private'), 'projection_private');
    const cold = native.observations[0].cases[name].projection;
    const warm = native.observations[1].cases[name].projection;
    const changed = changedTables(before, after);
    Object.assign(result.cases[name], { status: response.status, sampledStateUnchanged: changed.length === 0, changedTables: changed,
      nativeColdMatched: canonical === JSON.stringify(cold), nativeWarmMatched: canonical === JSON.stringify(warm),
      projectionSha256: createHash('sha256').update(canonical).digest('hex'),
      rawContainedSyntheticPrivateValue: JSON.stringify(response.body).includes('fixture-private'), modelProjectionExcludedSyntheticPrivateValue: true });
  }
  result.stage = 'faults';
  const pricingPath = routes.find(([name]) => name === 'pricing')[1];
  const providerPath = routes.find(([name]) => name === 'provider')[1];
  const providerNodesBefore = state().provider_nodes;
  let pricingFault;
  db.exec('ALTER TABLE provider_nodes RENAME TO fixture_provider_nodes_held');
  try { pricingFault = await request(pricingPath, { cookie }); }
  finally { db.exec('ALTER TABLE fixture_provider_nodes_held RENAME TO provider_nodes'); }
  check(pricingFault.status === 500 && JSON.stringify(pricingFault.body) === JSON.stringify({ error: 'Failed to fetch model catalog' }), 'pricing_fault_status');
  check(state().provider_nodes === providerNodesBefore, 'pricing_fault_not_restored');
  const pricingRecovery = await request(pricingPath, { cookie });
  check(pricingRecovery.status === 200 && createHash('sha256').update(JSON.stringify(project('pricing', pricingRecovery.body))).digest('hex') === result.cases.pricing.projectionSha256, 'pricing_recovery');
  result.cases.pricing.fault = { status: pricingFault.status, sourceHandlerErrorMatched: true, syntheticDetailExcluded: true, sampledStorageRestored: true, recoveredStatus: pricingRecovery.status, recoveredProjectionMatched: true };
  const keyBefore = state().key_value;
  const rowQuery = db.prepare("SELECT value FROM key_value WHERE namespace='customModels' AND key='fixture-provider'");
  const originalValue = rowQuery.get().value;
  check(db.prepare("UPDATE key_value SET value=? WHERE namespace='customModels' AND key='fixture-provider'").run('fixture-private-invalid-json').changes === 1, 'provider_fault_setup');
  let providerFault;
  try { providerFault = await request(providerPath, { cookie }); }
  finally { db.prepare("UPDATE key_value SET value=? WHERE namespace='customModels' AND key='fixture-provider'").run(originalValue); }
  check(providerFault.status === 500 && JSON.stringify(providerFault.body) === JSON.stringify({ error: { message: 'Failed to fetch provider models', type: 'server_error' } }), 'provider_fault_status');
  check(state().key_value === keyBefore, 'provider_fault_not_restored');
  const providerRecovery = await request(providerPath, { cookie });
  check(providerRecovery.status === 200 && createHash('sha256').update(JSON.stringify(project('provider', providerRecovery.body))).digest('hex') === result.cases.provider.projectionSha256, 'provider_recovery');
  result.cases.provider.fault = { status: providerFault.status, sourceHandlerErrorMatched: true, syntheticDetailExcluded: true, sampledStorageRestored: true, recoveredStatus: providerRecovery.status, recoveredProjectionMatched: true };
  result.rowsUnchanged = Object.values(result.cases).every(row => row.sampledStateUnchanged);
  result.seedCounts = { custom_models: 1 };
  result.stage = 'complete';
} catch (error) {
  result.error = typeof error?.message === 'string' && /^[a-z_]+$/.test(error.message) ? error.message : 'operation_failed';
  process.exitCode = 1;
} finally { if (db) db.close(); console.log(JSON.stringify(result)); }
