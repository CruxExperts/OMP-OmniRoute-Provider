// Pinned key-group handlers over disposable native SQLite; projected counts only.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2];assert.ok(['cold','warm'].includes(phase));assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');
const beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');
const {projectKeyGroupRead,KEY_GROUP_READ_IDENTITIES}=await import('/work/fixture/sqlite-read-projection.ts');
const specs=[['list','/api/keys/groups','groups/route.ts'],['detail','/api/keys/groups/{id}','groups/[id]/route.ts'],['members','/api/keys/groups/{id}/keys','groups/[id]/keys/route.ts'],['permissions','/api/keys/groups/{id}/permissions','groups/[id]/permissions/route.ts']];
const routes={};for(const [key,url,rel] of specs){const id='GET '+url,file=path.resolve('/work/app/src/app/api/keys',rel);assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'),KEY_GROUP_READ_IDENTITIES[id][0]);routes[key]=await import(file);}
const afterImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
const request=new Request('http://fixture.invalid/api/keys/groups'),context={params:Promise.resolve({id:'fixture-group'})};
const invoke=async(key,params=context)=>{try{const r=await routes[key].GET(request,params);return {status:r.status,body:await r.json(),threw:false};}catch(e){return {status:null,body:null,threw:true};}};
const snapshot=()=>createHash('sha256').update(JSON.stringify(['key_groups','group_model_permissions','key_group_members'].map(t=>db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all()).concat([db.prepare("SELECT * FROM api_keys WHERE id = 'fixture-key'").all()]))).digest('hex');
try {
 if(phase==='cold'){db.prepare("INSERT OR IGNORE INTO api_keys (id,name,key,created_at) VALUES (?,?,?,?)").run('fixture-key','fixture-private-key-name','fixture-private-token','2025-01-01');db.prepare("INSERT INTO key_groups (id,name,description,created_at,updated_at) VALUES (?,?,?,?,?)").run('fixture-group','fixture-private-name','fixture-private-description','2025-01-01','2025-01-01');db.prepare("INSERT INTO group_model_permissions (id,group_id,model_pattern,provider,access_type,created_at) VALUES (?,?,?,?,?,?)").run('fixture-permission','fixture-group','fixture-private-pattern',null,'allow','2025-01-01');db.prepare("INSERT OR IGNORE INTO key_group_members (key_id,group_id,created_at) VALUES (?,?,?)").run('fixture-key','fixture-group','2025-01-01');}
 const before=snapshot(),cases={};for(const [key,url] of specs){const got=await invoke(key);assert.equal(got.status,200);const id='GET '+url,[sha256,gitBlobSha]=KEY_GROUP_READ_IDENTITIES[id];const projection=projectKeyGroupRead({operationId:id,sha256,gitBlobSha},got.body);cases[key]={status:got.status,projection};if(key!=='list')assert.equal((await invoke(key,{params:Promise.resolve({id:'fixture-absent'})})).status,404);}
 assert.equal(snapshot(),before);assert.ok(!JSON.stringify(cases).includes('fixture-private'));await writeFile(`/work/sqlite-read-native-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,countsUnchanged:true})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance();}
