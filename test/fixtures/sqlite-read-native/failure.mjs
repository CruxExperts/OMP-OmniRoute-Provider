// Original handlers and real disposable SQLite; the core getDbInstance seam fails only on request.
import assert from 'node:assert/strict';
import { createHash,createHmac } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
if(process.cwd()!=='/work/app'||process.env.INGRESS_APPROVED_SANDBOX!=='1'||process.env.DATA_DIR!=='/work/sqlite-read-native')throw Error('invalid sqlite read failure isolation');
process.env.JWT_SECRET='fixture-only-private-jwt-secret';
const routes={
 dates:await import('../../app/api/usage/requests-by-provider-date/route.ts'),
 filters:await import('../../app/api/usage/call-logs/filters/route.ts'),
 utilization:await import('../../app/api/usage/utilization/route.ts'),
 wakeups:await import('../../app/api/settings/codex-wakeups/route.ts'),
 pii:await import('../../app/api/settings/pii/route.ts'),
 database:await import('../../app/api/settings/database/route.ts'),
};
const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
const settings=await import('./settings.ts');await settings.updateSettings({requireLogin:true,setupComplete:true,password:''});
const auth={'x-omniroute-auth-kind':'management_key','x-omniroute-auth-label':'local-cli-token'};
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),now=Math.floor(Date.now()/1000),token=`${enc({alg:'HS256'})}.${enc({authenticated:true,iat:now,exp:now+3600,jti:'fixture-session'})}`;
const session={cookie:`auth_token=${token}.${createHmac('sha256',process.env.JWT_SECRET).update(token).digest('base64url')}`};
const specs=[
 ['dates','/api/usage/requests-by-provider-date?range=all',auth,['usage_history','daily_usage_summary','hourly_usage_summary','key_value']],
 ['filters','/api/usage/call-logs/filters',auth,['call_logs','api_keys','key_value']],
 ['utilization','/api/usage/utilization?range=24h',auth,['quota_snapshots','provider_connections']],
 ['wakeups','/api/settings/codex-wakeups',auth,['codex_wakeup_tasks','codex_wakeup_runs','key_value']],
 ['pii','/api/settings/pii',auth,['key_value']],
 ['database','/api/settings/database',session,['key_value']],
];
const signature=tables=>createHash('sha256').update(JSON.stringify(tables.map(t=>[t,db.prepare(`SELECT * FROM ${t}`).all().map(row=>JSON.stringify(row)).sort()]))).digest('hex');
const invoke=async(name,url,headers)=>{try{const response=await routes[name].GET(new Request('http://fixture.invalid'+url,{headers}));return {status:response.status,body:await response.json(),threw:false};}catch(error){return {status:null,body:null,threw:true,leaked:String(error).includes('fixture-private-storage-fault')};}};
const messages={filters:'Failed to fetch call log filter options',utilization:'Failed to fetch utilization data',wakeups:'Failed to load wakeup tasks',pii:'Failed to read PII settings',database:'Failed to load database settings'};
const cases={};
try{
 for(const [name,url,headers,tables] of specs){
  const before=signature(tables);globalThis.__sqliteReadFailCount=0;globalThis.__sqliteReadFail=true;
  let observed;try{observed=await invoke(name,url,headers)}finally{delete globalThis.__sqliteReadFail}
  const calls=globalThis.__sqliteReadFailCount,leaked=Boolean(observed.leaked)||JSON.stringify(observed.body).includes('fixture-private-storage-fault');
  const unchanged=signature(tables)===before;const responseText=JSON.stringify(observed.body);const errorKind=leaked?'leaked-marker':observed.threw?'exception':messages[name]&&responseText.includes(messages[name])?'source-error':'other';const recovered=await invoke(name,url,headers);const recoveryUnchanged=signature(tables)===before;
  cases[name]={status:observed.status,threw:observed.threw,faultCalls:calls,leaked,errorKind,recoveredStatus:recovered.status,tables,unchanged,recoveryUnchanged};
 }
 await writeFile('/work/sqlite-read-native-failure.json',JSON.stringify({status:'research-observed',qualification:false,driver:db.driver,cases})+'\n',{mode:0o600,flag:'wx'});
}finally{delete globalThis.__sqliteReadFail;delete globalThis.__sqliteReadFailCount;await core.closeDbInstance();}
