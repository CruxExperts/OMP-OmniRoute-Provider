// Synthetic getDbInstance failure in a disposable native source process.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
if(process.cwd()!=='/work/app'||process.env.INGRESS_APPROVED_SANDBOX!=='1'||process.env.DATA_DIR!=='/work/usage-models-direct')throw Error('invalid isolation');
const local=await import('../../app/api/usage/local-summary/route.ts');
const history=await import('../../app/api/settings/banked-reset-auto/history/route.ts');
const inbox=await import('../../app/api/models/new/route.ts');
const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
const headers={'x-omniroute-auth-kind':'management_key','x-omniroute-auth-label':'local-cli-token'};
const handlers=[[local.GET,'/api/usage/local-summary?connectionId=fixture-chatgpt'],[history.GET,'/api/settings/banked-reset-auto/history'],[inbox.GET,'/api/models/new']];
const count=()=>['provider_connections','usage_history','seen_models','audit_log'].map(t=>db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n);
const before=count();globalThis.__usageFixtureFailOpen=true;
globalThis.__usageFixtureFailCount=0;let failures=[];try {for(const [handler,path] of handlers){const prior=globalThis.__usageFixtureFailCount;const response=await handler(new Request(`http://fixture.invalid${path}`,{headers}));const body=await response.json();failures.push({status:response.status,faultCalls:globalThis.__usageFixtureFailCount-prior,emptyHistory:path.includes('/history')&&Array.isArray(body.entries)&&body.entries.length===0&&JSON.stringify(body.counts24h)===JSON.stringify({success:0,failed:0,dryRun:0})});}}finally{delete globalThis.__usageFixtureFailOpen}
const recovered=[];for(const [handler,path] of handlers){const response=await handler(new Request(`http://fixture.invalid${path}`,{headers}));recovered.push(response.status)}
const after=count();const result={status:'research-observed',qualification:false,boundary:'Original handlers and compliance module with one synthetic getDbInstance failure seam; no HTTP or auth claim.',failures,recovered,countsUnchanged:JSON.stringify(before)===JSON.stringify(after),driver:db.driver};
await writeFile('/work/usage-models-failure.json',JSON.stringify(result)+'\n',{mode:0o600,flag:'wx'});
try{assert.deepEqual(failures.map(x=>x.status),[500,200,500]);assert.equal(failures[1].emptyHistory,true);assert.ok(failures.every(x=>x.faultCalls>0));assert.deepEqual(recovered,[200,200,200]);assert.equal(result.countsUnchanged,true)}finally{await core.closeDbInstance()}
