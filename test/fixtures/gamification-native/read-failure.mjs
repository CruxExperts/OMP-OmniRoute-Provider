// Scoped synthetic storage fault; unchanged source handlers in a disposable process.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
if(process.cwd()!=='/work/app'||process.env.INGRESS_APPROVED_SANDBOX!=='1'||process.env.DATA_DIR!=='/work/gamification-data')throw Error('invalid gamification fault isolation');
const {gamificationReadIdentity,projectGamificationRead}=await import('/work/fixture/gamification-projection.ts');
const names=['anomalies','badges','badges/earned','level','leaderboard'],routes={};for(const name of names)routes[name]=await import(`../../app/api/gamification/${name}/route.ts`);
const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
const settings=await import('./settings.ts');await settings.updateSettings({requireLogin:true,setupComplete:true,password:''});
const headers={'x-omniroute-auth-kind':'management_key','x-omniroute-auth-label':'local-cli-token'};
const tables=['leaderboard','user_levels','badge_definitions','user_badges','xp_audit_log','key_value'];
const snapshot=()=>Object.fromEntries(tables.map(t=>[t,createHash('sha256').update(JSON.stringify(db.prepare(`SELECT * FROM ${t}`).all().map(row=>JSON.stringify(row)).sort())).digest('hex')]));
const call=async name=>{try{const r=await routes[name].GET(new Request(`http://fixture.invalid/api/gamification/${name}`,{headers}));return {status:r.status,body:await r.json(),threw:false};}catch(e){return {status:null,body:null,threw:true,leaked:String(e).includes('fixture-private-storage-fault')};}};
try{
 const cases={};for(const name of names){const before=snapshot();globalThis.__gameReadFailCount=0;globalThis.__gameReadFail=true;let fault;try{fault=await call(name)}finally{delete globalThis.__gameReadFail}
  const faultCalls=globalThis.__gameReadFailCount,after=snapshot(),recovered=await call(name),afterRecovery=snapshot(),operationId=`GET /api/gamification/${name}`,identity=gamificationReadIdentity(operationId);assert.ok(identity);assert.equal(recovered.status,200);
  const projection=projectGamificationRead({operationId,sha256:identity[0],gitBlobSha:identity[1]},recovered.body);
  cases[name]={status:fault.status,threw:fault.threw,leaked:Boolean(fault.leaked)||JSON.stringify(fault.body).includes('fixture-private-storage-fault'),faultCalls,recoveredStatus:recovered.status,projection,unchanged:JSON.stringify(before)===JSON.stringify(after),recoveryUnchanged:JSON.stringify(before)===JSON.stringify(afterRecovery)};
 }
 assert.ok(!JSON.stringify(cases).includes('fixture-private'));
 await writeFile('/work/gamification-read-failure.json',JSON.stringify({status:'research-observed',qualification:false,driver:db.driver,cases})+'\n',{mode:0o600,flag:'wx'});
}finally{delete globalThis.__gameReadFail;delete globalThis.__gameReadFailCount;await core.closeDbInstance();}
