// Pinned usage reporting routes on an isolated SQLite core; no raw rows retained.
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {existsSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2];assert.ok(['cold','warm'].includes(phase));assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');
process.env.JWT_SECRET='fixture-only-private-jwt-secret';process.env.OMNIROUTE_ANALYTICS_CACHE_TTL_MS='0';const beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');
const routes={history:await import('../../app/api/usage/history/route.ts'),analytics:await import('../../app/api/usage/analytics/route.ts')},afterImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');const settings=await import('./settings.ts');await settings.updateSettings({requireLogin:true,setupComplete:true,password:''});
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),now=Math.floor(Date.now()/1000),token=`${enc({alg:'HS256'})}.${enc({authenticated:true,iat:now,exp:now+3600,jti:'fixture-session'})}`,session={cookie:`auth_token=${token}.${createHmac('sha256',process.env.JWT_SECRET).update(token).digest('base64url')}`};
const project=(name,body)=>name==='history'?{totalRequests:body.totalRequests,promptTokens:body.totalPromptTokens,completionTokens:body.totalCompletionTokens,estimated:body.estimated,unknownEvidence:body.unknownEvidence}: {totalRequests:body.summary?.totalRequests,promptTokens:body.summary?.promptTokens,completionTokens:body.summary?.completionTokens,estimated:body.summary?.estimated,unknownEvidence:body.summary?.unknownEvidence};
const call=async(name,headers=session)=>{const response=await routes[name].GET(new Request('http://fixture.invalid/api/usage/'+name,{headers})),body=await response.json();return {status:response.status,projection:response.status===200?project(name,body):null,leaked:JSON.stringify(body).includes('fixture_fault_usage_history')||JSON.stringify(body).includes('no such table')};};
try{
 if(phase==='cold')db.prepare('INSERT INTO usage_history(provider,model,success,latency_ms,tokens_input,tokens_output,timestamp) VALUES (?,?,?,?,?,?,?)').run('fixture-provider','fixture-model',1,1000,10,9,new Date().toISOString());
 const count=()=>Number(db.prepare('SELECT COUNT(*) n FROM usage_history').get().n),before=count(),cases={};for(const name of ['history','analytics']){const first=await call(name),warm=await call(name),denied=await call(name,{});assert.equal(first.status,200);assert.equal(warm.status,200);assert.equal(denied.status,401);assert.deepEqual(first.projection,warm.projection);cases[name]={first,warm,deniedStatus:denied.status};}
 let renamed=false;try{db.exec('ALTER TABLE usage_history RENAME TO fixture_fault_usage_history');renamed=true;for(const name of ['history','analytics'])cases[name].fault=await call(name);}finally{if(renamed)db.exec('ALTER TABLE fixture_fault_usage_history RENAME TO usage_history');}
 for(const name of ['history','analytics'])cases[name].recovery=await call(name);assert.equal(count(),before);
 await writeFile(`/work/sqlite-read-native-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,countsUnchanged:true})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance();}
