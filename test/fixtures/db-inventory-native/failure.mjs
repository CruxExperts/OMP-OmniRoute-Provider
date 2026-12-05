// Counted storage faults with recovery; outputs contain no credential material.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');
const {projectDbInventory,DB_INVENTORY_IDENTITIES}=await import('/work/fixture/sqlite-read-projection.ts');
const specs=[['discovery-list','/api/discovery/results','discovery/results/route.ts'],['discovery-detail','/api/discovery/results/{id}','discovery/results/[id]/route.ts'],['registered-list','/api/v1/registered-keys','v1/registered-keys/route.ts'],['registered-detail','/api/v1/registered-keys/{id}','v1/registered-keys/[id]/route.ts'],['relay-list','/api/relay/tokens','relay/tokens/route.ts'],['relay-detail','/api/relay/tokens/{id}','relay/tokens/[id]/route.ts']];const routes={};for(const [name,,file] of specs)routes[name]=await import(`/work/app/src/app/api/${file}`);
const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
const headers={'x-omniroute-auth-kind':'management_key','x-omniroute-auth-label':'local-cli-token'};
const call=async(name,url,id)=>{try{const r=await routes[name].GET(new Request('http://fixture.invalid'+url,{headers}),{params:Promise.resolve({id})});return {status:r.status,body:await r.json(),threw:false};}catch{return {status:null,body:null,threw:true};}};
const snap=()=>createHash('sha256').update(JSON.stringify(['discovery_results','registered_keys','relay_tokens','relay_logs'].map(t=>db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all()))).digest('hex');
try{
 db.prepare('INSERT OR IGNORE INTO discovery_results (id,provider_id,method,endpoint,auth_type,models,feasibility,risk_level,status,notes) VALUES (?,?,?,?,?,?,?,?,?,?)').run(1,'fixture-provider-a','public_api','fixture-private-endpoint','api_key','["fixture-private-model"]',3,'low','pending','fixture-private-note');
 db.prepare('INSERT OR IGNORE INTO registered_keys (id,key,key_prefix,name,provider,account_id) VALUES (?,?,?,?,?,?)').run('fixture-key-a','fixture-private-hash','fixture-prefix','fixture-private-name','fixture-provider-a','fixture-account-a');
 db.prepare('INSERT OR IGNORE INTO relay_tokens (id,name,token_hash,token_prefix,created_at,updated_at) VALUES (?,?,?,?,?,?)').run('fixture-relay-a','fixture-private-name','fixture-private-hash','fixture-prefix',1700000000,1700000000);
 const cases={};for(const [name,url] of specs){const id=name==='discovery-detail'?'1':name==='registered-detail'?'fixture-key-a':'fixture-relay-a',target=url.replace('{id}',id),before=snap();globalThis.__sqliteReadFailCount=0;globalThis.__sqliteReadFail=true;let failed;try{failed=await call(name,target,id);}finally{delete globalThis.__sqliteReadFail;}
  const faultCalls=globalThis.__sqliteReadFailCount,unchanged=snap()===before,recovered=await call(name,target,id),operationId='GET '+url,[sha256,gitBlobSha]=DB_INVENTORY_IDENTITIES[operationId];assert.ok(faultCalls>0);assert.equal(recovered.status,200);assert.equal(snap(),before);if(['registered-detail','relay-list','relay-detail'].includes(name)){assert.equal(failed.threw,true);assert.equal(failed.status,null);}else{assert.equal(failed.threw,false);assert.equal(failed.status,500);}
  cases[name]={status:failed.status,threw:failed.threw,faultCalls,leaked:JSON.stringify(failed.body).includes('fixture-private-storage-fault'),recoveredStatus:recovered.status,projection:projectDbInventory({operationId,sha256,gitBlobSha},recovered.body),unchanged,recoveryUnchanged:true};
 }
 assert.ok(!JSON.stringify(cases).includes('fixture-private'));await writeFile('/work/sqlite-read-native-failure.json',JSON.stringify({status:'research-observed',qualification:false,driver:db.driver,cases})+'\n',{mode:0o600,flag:'wx'});
}finally{delete globalThis.__sqliteReadFail;delete globalThis.__sqliteReadFailCount;await core.closeDbInstance();}
