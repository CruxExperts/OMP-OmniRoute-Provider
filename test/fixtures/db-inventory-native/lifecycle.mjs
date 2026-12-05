// Pinned discovery and credential inventory reads against disposable SQLite.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2];assert.ok(['cold','warm'].includes(phase));assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');
const beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');
const {projectDbInventory,DB_INVENTORY_IDENTITIES}=await import('/work/fixture/sqlite-read-projection.ts');
const specs=[['discovery-list','/api/discovery/results','discovery/results/route.ts'],['discovery-detail','/api/discovery/results/{id}','discovery/results/[id]/route.ts'],['registered-list','/api/v1/registered-keys','v1/registered-keys/route.ts'],['registered-detail','/api/v1/registered-keys/{id}','v1/registered-keys/[id]/route.ts'],['relay-list','/api/relay/tokens','relay/tokens/route.ts'],['relay-detail','/api/relay/tokens/{id}','relay/tokens/[id]/route.ts']];
const routes={};for(const [name,url,rel] of specs){const id='GET '+url,file=path.resolve('/work/app/src/app/api',rel);assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'),DB_INVENTORY_IDENTITIES[id][0]);routes[name]=await import(file);}
const afterImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
const headers={'x-omniroute-auth-kind':'management_key','x-omniroute-auth-label':'local-cli-token'};
const call=async(name,url,id)=>{try{const r=await routes[name].GET(new Request('http://fixture.invalid'+url,{headers}),{params:Promise.resolve({id})});return {status:r.status,body:await r.json(),threw:false};}catch{return {status:null,body:null,threw:true};}};
const snap=()=>createHash('sha256').update(JSON.stringify(['discovery_results','registered_keys','relay_tokens','relay_logs'].map(t=>db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all()))).digest('hex');
try{
 if(phase==='cold'){
  for(const [id,provider] of [[1,'fixture-provider-a'],[2,'fixture-provider-b']])db.prepare('INSERT INTO discovery_results (id,provider_id,method,endpoint,auth_type,models,feasibility,risk_level,status,notes) VALUES (?,?,?,?,?,?,?,?,?,?)').run(id,provider,'public_api','fixture-private-endpoint-'+id,'api_key','["fixture-private-model"]',3,'low','pending','fixture-private-note');
  for(const [id,provider,account] of [['fixture-key-a','fixture-provider-a','fixture-account-a'],['fixture-key-b','fixture-provider-b','fixture-account-b']])db.prepare('INSERT INTO registered_keys (id,key,key_prefix,name,provider,account_id,idempotency_key) VALUES (?,?,?,?,?,?,?)').run(id,'fixture-private-hash-'+id,'fixture-prefix','fixture-private-name',provider,account,'fixture-private-idem-'+id);
  for(const id of ['fixture-relay-a','fixture-relay-b'])db.prepare('INSERT INTO relay_tokens (id,name,token_hash,token_prefix,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(id,'fixture-private-name','fixture-private-hash-'+id,'fixture-prefix',1700000000,1700000000);
 }
 const before=snap(),cases={};for(const [name,url] of specs){const detail=name.endsWith('detail'),id=name==='discovery-detail'?'1':name==='registered-detail'?'fixture-key-a':'fixture-relay-a',target=url.replace('{id}',id),got=await call(name,target,id);assert.equal(got.status,200);const operationId='GET '+url,[sha256,gitBlobSha]=DB_INVENTORY_IDENTITIES[operationId],projection=projectDbInventory({operationId,sha256,gitBlobSha},got.body);let missingStatus=null,invalidStatus=null,filterCount=null,otherFilterCount=null,hashPresent=null;
  if(detail){const missing=await call(name,url.replace('{id}','99999'),'99999');missingStatus=missing.status;assert.equal(missingStatus,404);}
  if(name==='discovery-detail'){invalidStatus=(await call(name,url.replace('{id}','invalid'),'invalid')).status;assert.equal(invalidStatus,400);}
  if(name==='discovery-list'){filterCount=projectDbInventory({operationId,sha256,gitBlobSha},(await call(name,url+'?providerId=fixture-provider-a')).body).resultCount;assert.equal(filterCount,1);}
  if(name==='registered-list'){filterCount=projectDbInventory({operationId,sha256,gitBlobSha},(await call(name,url+'?provider=fixture-provider-a')).body).keyCount;otherFilterCount=projectDbInventory({operationId,sha256,gitBlobSha},(await call(name,url+'?provider=fixture-provider-a&accountId=fixture-account-b')).body).keyCount;assert.equal(filterCount,1);assert.equal(otherFilterCount,0);hashPresent=got.body.keys.some(x=>typeof x.key==='string'&&x.key.startsWith('fixture-private-hash-'));assert.equal(hashPresent,true);}
  if(name==='registered-detail'){hashPresent=typeof got.body.key.key==='string'&&got.body.key.key.startsWith('fixture-private-hash-');assert.equal(hashPresent,true);}
  if(name==='relay-list'){hashPresent=got.body.some(x=>Object.hasOwn(x,'tokenHash'));assert.equal(hashPresent,false);}
  if(name==='relay-detail'){hashPresent=typeof got.body.tokenHash==='string'&&got.body.tokenHash.startsWith('fixture-private-hash-');assert.equal(hashPresent,true);}
  cases[name]={status:got.status,projection,missingStatus,invalidStatus,filterCount,otherFilterCount,hashPresent};
 }
 assert.equal(snap(),before);assert.ok(!JSON.stringify(cases).includes('fixture-private'));await writeFile(`/work/sqlite-read-native-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,countsUnchanged:true})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance();}
