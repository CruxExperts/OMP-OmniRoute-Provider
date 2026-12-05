// Original pinned handlers and real SQLite core, inside the existing isolated worker.
// Private evidence only: forwarded management headers do not prove HTTP authorization.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2];
if(!['cold','warm'].includes(phase)||process.cwd()!=='/work/app'||process.env.INGRESS_APPROVED_SANDBOX!=='1'||process.env.DATA_DIR!=='/work/sqlite-read-native')throw Error('invalid sqlite read isolation');
const beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');
process.env.JWT_SECRET='fixture-only-private-jwt-secret';
const {projectSqliteRead,SQLITE_READ_IDENTITIES}=await import('/work/fixture/sqlite-read-projection.ts');
const project=(id,body)=>{const identity=SQLITE_READ_IDENTITIES[id];assert.ok(identity);return projectSqliteRead({operationId:id,sha256:identity[0],gitBlobSha:identity[1]},body);};
const routes={
 dates:await import('../../app/api/usage/requests-by-provider-date/route.ts'),
 filters:await import('../../app/api/usage/call-logs/filters/route.ts'),
 utilization:await import('../../app/api/usage/utilization/route.ts'),
 wakeups:await import('../../app/api/settings/codex-wakeups/route.ts'),
 pii:await import('../../app/api/settings/pii/route.ts'),
 database:await import('../../app/api/settings/database/route.ts'),
};
const afterImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));
const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
const settings=await import('./settings.ts');await settings.updateSettings({requireLogin:true,setupComplete:true,password:''});
const auth={'x-omniroute-auth-kind':'management_key','x-omniroute-auth-label':'local-cli-token'};
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),now=Math.floor(Date.now()/1000),token=`${enc({alg:'HS256'})}.${enc({authenticated:true,iat:now,exp:now+3600,jti:'fixture-session'})}`;
const session={cookie:`auth_token=${token}.${createHmac('sha256',process.env.JWT_SECRET).update(token).digest('base64url')}`};
const call=async(name,url,headers=auth)=>{const response=await routes[name].GET(new Request('http://fixture.invalid'+url,{headers}));return {status:response.status,body:await response.json()};};
try {
 if(phase==='cold'){
  const timestamp=new Date().toISOString();
  db.prepare('INSERT INTO usage_history(provider,model,success,latency_ms,tokens_output,timestamp) VALUES (?,?,?,?,?,?)').run('fixture-provider','fixture-model',1,1000,9,timestamp);
  db.prepare('INSERT INTO quota_snapshots(provider,connection_id,window_key,remaining_percentage,is_exhausted,created_at) VALUES (?,?,?,?,?,?)').run('fixture-provider','fixture-connection','fixture-window',75,0,timestamp);
  db.prepare('INSERT INTO call_logs (id,timestamp,method,path,status,model,requested_model,provider,account,api_key_id,api_key_name,detail_state) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run('fixture-log',timestamp,'POST','/v1/chat/completions',200,'fixture-model','fixture-model','fixture-provider','fixture-private-account','fixture-key','fixture-private-name','none');
 }
 const tableCounts=()=>['call_logs','usage_history','quota_snapshots'].map(t=>Number(db.prepare(`SELECT count(*) AS n FROM ${t}`).get().n));
 const before=tableCounts(), changes=Number(db.prepare('SELECT total_changes() AS n').get().n), cases={};
 const dates=await call('dates','/api/usage/requests-by-provider-date?range=all');assert.equal(dates.status,200);assert.ok(Array.isArray(dates.body.rows));assert.equal(dates.body.range,'all');cases.dates={status:dates.status,range:dates.body.range,rows:dates.body.rows.length,projection:project('GET /api/usage/requests-by-provider-date',dates.body)};
 assert.equal((await call('dates','/api/usage/requests-by-provider-date',{})).status,401);
 const filters=await call('filters','/api/usage/call-logs/filters');assert.equal(filters.status,200);assert.ok(Array.isArray(filters.body.providers));assert.ok(filters.body.providers.includes('fixture-provider'));cases.filters={status:filters.status,providerCount:filters.body.providers.length,containsFixtureProvider:true,projection:project('GET /api/usage/call-logs/filters',filters.body)};
 assert.equal((await call('filters','/api/usage/call-logs/filters',{})).status,401);
 const invalid=await call('utilization','/api/usage/utilization?range=bad');assert.equal(invalid.status,400);
 const utilization=await call('utilization','/api/usage/utilization?range=24h');assert.equal(utilization.status,200);assert.equal(utilization.body.timeRange,'24h');assert.ok(Array.isArray(utilization.body.data));cases.utilization={status:utilization.status,invalidStatus:invalid.status,range:utilization.body.timeRange,points:utilization.body.data.length,handlerAuth:'central-only',projection:project('GET /api/usage/utilization',utilization.body)};
 const wakeups=await call('wakeups','/api/settings/codex-wakeups');assert.equal(wakeups.status,200);assert.deepEqual(wakeups.body.tasks,[]);assert.deepEqual(wakeups.body.runs,[]);assert.equal((await call('wakeups','/api/settings/codex-wakeups',{})).status,401);cases.wakeups={status:wakeups.status,tasks:0,runs:0,projection:project('GET /api/settings/codex-wakeups',wakeups.body)};
 const pii=await call('pii','/api/settings/pii');assert.equal(pii.status,200);assert.ok(Array.isArray(pii.body.availableTypes));assert.ok(Array.isArray(pii.body.customPatterns));assert.equal((await call('pii','/api/settings/pii',{})).status,401);cases.pii={status:pii.status,types:pii.body.availableTypes.length,customPatterns:pii.body.customPatterns.length,projection:project('GET /api/settings/pii',pii.body)};
 const denied=await call('database','/api/settings/database',{});assert.equal(denied.status,401);
 const database=await call('database','/api/settings/database',session);assert.equal(database.status,200);assert.equal(typeof database.body.cache,'object');cases.database={status:database.status,denied:denied.status,cacheObject:true,projection:project('GET /api/settings/database',database.body)};
 assert.deepEqual(tableCounts(),before);assert.equal(Number(db.prepare('SELECT total_changes() AS n').get().n),changes);assert.ok(!JSON.stringify(cases).includes('fixture-private'));
 await writeFile(`/work/sqlite-read-native-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,countsUnchanged:true})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance();}
