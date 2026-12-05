// Actual source handlers and native SQLite with a scoped getDbInstance fault seam.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
if (process.cwd() !== '/work/app' || process.env.INGRESS_APPROVED_SANDBOX !== '1' || process.env.DATA_DIR !== '/work/sqlite-read-native') throw Error('invalid failure isolation');
const routes = {
  pricing: await import('../../app/api/pricing/models/route.ts'),
  provider: await import('../../app/api/provider-models/route.ts'),
};
const core = await import('./core.ts');
await core.ensureDbInitialized();
const db = core.getDbInstance();
assert.equal(db.driver, 'node:sqlite');
const settings = await import('./settings.ts');
await settings.updateSettings({ requireLogin: true, setupComplete: true, password: '' });
const models = await import('./models.ts');
await models.addCustomModel('fixture-provider', 'fixture-model', 'fixture-private-label');
const { projectDiscoveryCatalog, DISCOVERY_CATALOG_IDENTITIES } = await import('/work/fixture/discovery-projection.ts');
const headers = { 'x-omniroute-auth-kind': 'management_key', 'x-omniroute-auth-label': 'local-cli-token' };
const paths = { pricing: '/api/pricing/models', provider: '/api/provider-models?provider=fixture-provider' };
const ids = { pricing: 'GET /api/pricing/models', provider: 'GET /api/provider-models' };
const tables = db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(row => row.name);
assert.ok(tables.every(name => /^[a-zA-Z0-9_]+$/.test(name)));
const snapshot = () => Object.fromEntries(tables.map(table => [table, createHash('sha256').update(JSON.stringify(db.prepare(`SELECT * FROM "${table}"`).all().map(row => JSON.stringify(row)).sort())).digest('hex')]));
const changed = (before, after) => tables.filter(table => before[table] !== after[table]);
const call = async name => {
  try {
    const response = await routes[name].GET(new Request('http://fixture.invalid' + paths[name], { headers }));
    return { status: response.status, body: await response.json(), threw: false };
  } catch (error) { return { status: null, body: null, threw: true, leaked: String(error).includes('fixture-private-storage-fault') }; }
};
const project = (name, body) => {
  const identity = DISCOVERY_CATALOG_IDENTITIES[ids[name]];
  return projectDiscoveryCatalog({ operationId: ids[name], sha256: identity[0], gitBlobSha: identity[1] }, body);
};
const cases = {};
try {
  for (const name of ['pricing', 'provider']) {
    const baseline = await call(name);
    assert.equal(baseline.status, 200);
    const baselineProjection = project(name, baseline.body);
    const before = snapshot();
    globalThis.__sqliteReadFailCount = 0;
    globalThis.__sqliteReadFail = true;
    let failed;
    try { failed = await call(name); } finally { delete globalThis.__sqliteReadFail; }
    const faultCalls = globalThis.__sqliteReadFailCount;
    const after = snapshot();
    const leaked = Boolean(failed.leaked) || JSON.stringify(failed.body).includes('fixture-private-storage-fault');
    const recovered = await call(name);
    const recovery = snapshot();
    assert.ok(faultCalls > 0);
    assert.equal(recovered.status, 200);
    const recoveredProjection = project(name, recovered.body);
    const faultProjection = failed.status === 200 ? project(name, failed.body) : null;
    cases[name] = { status: failed.status, threw: failed.threw, faultCalls, leaked,
      faultProjectionMatchesBaseline: faultProjection === null ? null : JSON.stringify(faultProjection) === JSON.stringify(baselineProjection),
      recoveredStatus: recovered.status, recoveredProjectionMatchesBaseline: JSON.stringify(recoveredProjection) === JSON.stringify(baselineProjection),
      faultChangedTables: changed(before, after), recoveryChangedTables: changed(after, recovery) };
  }
  await writeFile('/work/sqlite-read-native-failure.json', JSON.stringify({ status: 'research-observed', qualification: false, driver: db.driver, cases }) + '\n', { mode: 0o600, flag: 'wx' });
} finally { delete globalThis.__sqliteReadFail; delete globalThis.__sqliteReadFailCount; await core.closeDbInstance(); }
