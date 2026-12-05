// Actual pinned handler and SQLite core; bounded synthetic observations only.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2];assert.ok(['cold','warm'].includes(phase));assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');
const beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');
const route=await import('../../app/api/usage/cache-health/route.ts');const afterImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
try{
 if(phase==='cold')db.prepare('INSERT INTO call_logs (id,timestamp,method,path,status,model,requested_model,provider,detail_state,tokens_cache_read,tokens_cache_creation) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run('fixture-log',new Date().toISOString(),'POST','/v1/chat/completions',200,'fixture-model','fixture-model','fixture-provider','none',100,20);
 const count=()=>Number(db.prepare('SELECT COUNT(*) n FROM call_logs').get().n),before=count(),cases={};
 for(const [name,url] of [['default','/api/usage/cache-health'],['filter','/api/usage/cache-health?range=24h&model=fixture-model'],['absent','/api/usage/cache-health?range=24h&model=fixture-missing'],['invalid','/api/usage/cache-health?range=invalid']]){
  const response=await route.GET(new Request('http://fixture.invalid'+url)),body=await response.json();const projection=response.status===200?{timeRange:body.timeRange,totalCalls:body.totalCalls,cacheReadTotal:body.cacheReadTotal,cacheWriteTotal:body.cacheWriteTotal,warmCalls:body.warmCalls,coldCalls:body.coldCalls,rewriteCalls:body.rewriteCalls,uncachedCalls:body.uncachedCalls,verdict:body.verdict,truncated:body.truncated}:null;cases[name]={status:response.status,projection};
 }
 assert.equal(cases.default.status,200);assert.equal(cases.filter.status,200);assert.equal(cases.absent.status,200);assert.equal(cases.invalid.status,400);assert.equal(cases.filter.projection.totalCalls,1);assert.equal(cases.absent.projection.totalCalls,0);assert.equal(count(),before);
 await writeFile(`/work/sqlite-read-native-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,countsUnchanged:true})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance();}
