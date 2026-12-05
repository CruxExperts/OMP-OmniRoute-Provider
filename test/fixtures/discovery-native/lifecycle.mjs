// Original route modules against the isolated pinned native SQLite core.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
const phase = process.argv[2];
assert.ok(['cold', 'warm'].includes(phase));
assert.equal(process.cwd(), '/work/app');
assert.equal(process.env.INGRESS_APPROVED_SANDBOX, '1');
assert.equal(process.env.DATA_DIR, '/work/sqlite-read-native');
const beforeImport = existsSync(path.join(process.env.DATA_DIR, 'storage.sqlite'));
assert.equal(beforeImport, phase === 'warm');
process.env.JWT_SECRET = 'fixture-only-private-jwt-secret';
const routes = {
  alias: await import('../../app/api/models/alias/route.ts'),
  catalog: await import('../../app/api/models/catalog/route.ts'),
  pricing: await import('../../app/api/pricing/models/route.ts'),
  provider: await import('../../app/api/provider-models/route.ts'),
};
const afterImport = existsSync(path.join(process.env.DATA_DIR, 'storage.sqlite'));
const core = await import('./core.ts');
await core.ensureDbInitialized();
const db = core.getDbInstance();
assert.equal(db.driver, 'node:sqlite');
const settings = await import('./settings.ts');
await settings.updateSettings({ requireLogin: true, setupComplete: true, password: '' });
const models = await import('./models.ts');
const { projectDiscoveryCatalog, DISCOVERY_CATALOG_IDENTITIES } = await import('/work/fixture/sqlite-read-projection.ts');
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const unsigned = `${encode({ alg: 'HS256' })}.${encode({ authenticated: true, iat: now, exp: now + 3600, jti: 'fixture-session' })}`;
const cookie = `auth_token=${unsigned}.${createHmac('sha256', process.env.JWT_SECRET).update(unsigned).digest('base64url')}`;
const auth = { 'x-omniroute-auth-kind': 'management_key', 'x-omniroute-auth-label': 'local-cli-token', cookie };
const calls = [
  ['alias', 'GET /api/models/alias', '/api/models/alias'],
  ['catalog', 'GET /api/models/catalog', '/api/models/catalog'],
  ['pricing', 'GET /api/pricing/models', '/api/pricing/models'],
  ['provider', 'GET /api/provider-models', '/api/provider-models?provider=fixture-provider'],
];
const call = async (route, url, headers = auth) => {
  const response = await routes[route].GET(new Request('http://fixture.invalid' + url, { headers }));
  return { status: response.status, body: await response.json() };
};
try {
  if (phase === 'cold') await models.addCustomModel('fixture-provider', 'fixture-model', 'fixture-private-label');
  const tableNames = db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(row => row.name);
  assert.ok(tableNames.every(name => /^[a-zA-Z0-9_]+$/.test(name)));
  const snapshot = () => Object.fromEntries(tableNames.map(name => [name, db.prepare(`SELECT * FROM "${name}"`).all().map(row => JSON.stringify(row)).sort()]));
  const initial = snapshot();
  const cases = {};
  for (const [name, id, url] of calls) {
    const changes = Number(db.prepare('SELECT total_changes() AS n').get().n);
    const before = snapshot();
    const result = await call(name, url);
    const delta = Number(db.prepare('SELECT total_changes() AS n').get().n) - changes;
    const after = snapshot();
    const changedTables = tableNames.filter(table => JSON.stringify(before[table]) !== JSON.stringify(after[table]));
    assert.equal(result.status, 200, `${name} status`);
    const identity = DISCOVERY_CATALOG_IDENTITIES[id];
    const projection = projectDiscoveryCatalog({ operationId: id, sha256: identity[0], gitBlobSha: identity[1] }, result.body);
    assert.ok(!JSON.stringify(projection).includes('fixture-private'));
    const denialBefore = snapshot();
    const denied = ['alias', 'provider'].includes(name) ? (await call(name, url, {})).status : null;
    const denialAfter = snapshot();
    const denialChangedTables = tableNames.filter(table => JSON.stringify(denialBefore[table]) !== JSON.stringify(denialAfter[table]));
    if (denied !== null) assert.equal(denied, 401);
    cases[name] = { status: result.status, denied, changes: delta, changedTables, denialChangedTables, projection };
  }
  const final = snapshot();
  const countsUnchanged = tableNames.every(table => initial[table].length === final[table].length);
  await writeFile(`/work/sqlite-read-native-${phase}.json`, JSON.stringify({ phase, beforeImport, afterImport, driver: db.driver, cases, countsUnchanged }) + '\n', { mode: 0o600, flag: 'wx' });
} finally { await core.closeDbInstance(); }
