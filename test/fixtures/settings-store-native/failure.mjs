// Original settings handlers on disposable native SQLite; the existing core seam injects a counted fault.
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

assert.equal(process.cwd(), '/work/app');
assert.equal(process.env.INGRESS_APPROVED_SANDBOX, '1');
assert.equal(process.env.DATA_DIR, '/work/sqlite-read-native');
process.env.JWT_SECRET = 'fixture-only-private-jwt-secret';
const { projectSettingsStore, SETTINGS_STORE_IDENTITIES } = await import('/work/fixture/sqlite-read-projection.ts');
const names = ['memory', 'qdrant', 'quota-store'];
const routes = {};
for (const name of names) routes[name] = await import(`../../app/api/settings/${name}/route.ts`);
const core = await import('./core.ts');
await core.ensureDbInitialized();
const db = core.getDbInstance();
assert.equal(db.driver, 'node:sqlite');
const settings = await import('./settings.ts');
await settings.updateSettings({ requireLogin: true, setupComplete: true, password: '', memoryEnabled: true, qdrantEnabled: true, qdrantHost: 'fixture-private-host', qdrantApiKey: 'fixture-private-api-key', quotaStore: { driver: 'redis', redisUrl: 'redis://fixture-private-credential@fixture-host' } });
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const token = `${encode({alg:'HS256'})}.${encode({authenticated:true,iat:now,exp:now+3600,jti:'fixture-session'})}`;
const session = {cookie:`auth_token=${token}.${createHmac('sha256', process.env.JWT_SECRET).update(token).digest('base64url')}`};
const auth = {'x-omniroute-auth-kind':'management_key','x-omniroute-auth-label':'local-cli-token'};
const snapshot = () => createHash('sha256').update(JSON.stringify(db.prepare('SELECT namespace,key,value FROM key_value ORDER BY namespace,key').all())).digest('hex');
const invoke = async (name, headers) => {
  try {
    const response = await routes[name].GET(new Request(`http://fixture.invalid/api/settings/${name}`, {headers}));
    return {status:response.status, body:await response.json(), threw:false};
  } catch (error) {
    return {status:null, body:null, threw:true, leaked:String(error).includes('fixture-private-storage-fault')};
  }
};
const cases = {};
try {
  for (const name of names) {
    const headers = name === 'quota-store' ? auth : session;
    const warm = await invoke(name, headers);
    assert.equal(warm.status, 200);
    const before = snapshot();
    globalThis.__sqliteReadFailCount = 0;
    globalThis.__sqliteReadFail = true;
    let failed;
    try { failed = await invoke(name, headers); } finally { delete globalThis.__sqliteReadFail; }
    const faultCalls = globalThis.__sqliteReadFailCount;
    const leaked = Boolean(failed.leaked) || JSON.stringify(failed.body).includes('fixture-private-storage-fault');
    const unchanged = snapshot() === before;
    const recovered = await invoke(name, headers);
    const recoveryUnchanged = snapshot() === before;
    const id = `GET /api/settings/${name}`;
    const identity = SETTINGS_STORE_IDENTITIES[id];
    const projection = recovered.status === 200 ? projectSettingsStore({operationId:id,sha256:identity[0],gitBlobSha:identity[1]}, recovered.body) : null;
    cases[name] = {status:failed.status, threw:failed.threw, faultCalls, leaked, recoveredStatus:recovered.status, projection, unchanged, recoveryUnchanged};
  }
  await writeFile('/work/sqlite-read-native-failure.json', JSON.stringify({status:'research-observed',qualification:false,driver:db.driver,cases})+'\n', {mode:0o600,flag:'wx'});
} finally {
  delete globalThis.__sqliteReadFail;
  delete globalThis.__sqliteReadFailCount;
  await core.closeDbInstance();
}
