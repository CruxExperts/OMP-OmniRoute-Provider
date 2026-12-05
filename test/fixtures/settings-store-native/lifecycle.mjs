// Original handlers and native SQLite, invoked in independent cold and warm processes.
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2];
assert.ok(['cold','warm'].includes(phase));
assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');
const beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');
process.env.JWT_SECRET='fixture-only-private-jwt-secret';
const {projectSettingsStore,SETTINGS_STORE_IDENTITIES}=await import('/work/fixture/sqlite-read-projection.ts');
const names=['memory','qdrant','quota-store'],routes={};
for(const name of names){const source=path.resolve(`/work/app/src/app/api/settings/${name}/route.ts`);const id=`GET /api/settings/${name}`;assert.equal(createHash('sha256').update(readFileSync(source)).digest('hex'),SETTINGS_STORE_IDENTITIES[id][0]);routes[name]=await import(`../../app/api/settings/${name}/route.ts`);}
const afterImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));
const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
const settings=await import('./settings.ts');await settings.updateSettings({requireLogin:true,setupComplete:true,password:'',memoryEnabled:true,qdrantEnabled:true,qdrantHost:'fixture-private-host',qdrantApiKey:'fixture-private-api-key',quotaStore:{driver:'redis',redisUrl:'redis://fixture-private-credential@fixture-host'}});
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),now=Math.floor(Date.now()/1000),token=`${enc({alg:'HS256'})}.${enc({authenticated:true,iat:now,exp:now+3600,jti:'fixture-session'})}`;
const session={cookie:`auth_token=${token}.${createHmac('sha256',process.env.JWT_SECRET).update(token).digest('base64url')}`};
const auth={'x-omniroute-auth-kind':'management_key','x-omniroute-auth-label':'local-cli-token'};
const call=async(name,headers)=>{const response=await routes[name].GET(new Request('http://fixture.invalid/api/settings/'+name,{headers}));return {status:response.status,body:await response.json()};};
try{
 const snapshot=()=>JSON.stringify(db.prepare('SELECT namespace,key,value FROM key_value ORDER BY namespace,key').all());
 const cases={};
 for(const name of names){
  const before=snapshot(),denied=await call(name,{});assert.equal(denied.status,401);assert.equal(snapshot(),before);
  const result=await call(name,name==='quota-store'?auth:session);assert.equal(result.status,200);assert.equal(snapshot(),before);
  const id=`GET /api/settings/${name}`,identity=SETTINGS_STORE_IDENTITIES[id];
  const projection=projectSettingsStore({operationId:id,sha256:identity[0],gitBlobSha:identity[1]},result.body);
  if(name==='memory')assert.deepEqual(projection,{enabled:true});
  if(name==='qdrant')assert.deepEqual(projection,{enabled:true,hasApiKey:true});
  if(name==='quota-store')assert.deepEqual(projection,{redisUrlConfigured:true});
  assert.ok(!JSON.stringify(projection).includes('fixture-private'));cases[name]={status:result.status,denied:denied.status,projection,rowsUnchanged:true};
 }
 await writeFile(`/work/sqlite-read-native-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,countsUnchanged:true})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance();}
