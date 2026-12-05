// Original v1 route modules and native SQLite in the pinned isolated fixture.
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {existsSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2];assert.ok(['cold','warm'].includes(phase));assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');
const beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');process.env.JWT_SECRET='fixture-only-private-jwt-secret';
const routes={models:await import('../../app/api/v1/models/route.ts'),query:await import('../../app/api/v1/models/query/route.ts'),model:await import('../../app/api/v1/models/[...model]/route.ts'),embedding:await import('../../app/api/v1/embeddings/route.ts'),multimodal:await import('../../app/api/v1/multimodal-embeddings/route.ts'),image:await import('../../app/api/v1/images/generations/route.ts'),music:await import('../../app/api/v1/music/generations/route.ts'),video:await import('../../app/api/v1/videos/generations/route.ts')};
const afterImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
const settings=await import('./settings.ts');await settings.updateSettings({requireLogin:true,setupComplete:true,password:''});const models=await import('./models.ts');
const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url'),now=Math.floor(Date.now()/1000),unsigned=`${enc({alg:'HS256'})}.${enc({authenticated:true,iat:now,exp:now+3600,jti:'fixture-session'})}`;
const cookie=`auth_token=${unsigned}.${createHmac('sha256',process.env.JWT_SECRET).update(unsigned).digest('base64url')}`;const headers={cookie,'x-omniroute-auth-kind':'management_key','x-omniroute-auth-label':'local-cli-token'};
try{
 const keys=await import('./apiKeys.ts'),providers=await import('./providers.ts');
 const registry=await import('../../../open-sse/config/embeddingRegistry.ts');
 const {aiHordeImageCatalog}=await import('../../../open-sse/services/aihordeImageCatalog.ts');
 let refreshAttempts=0;aiHordeImageCatalog.clear();aiHordeImageCatalog.setFetch(async(input,init)=>{assert.equal(input,'https://aihorde.net/api/v2/status/models?type=image');assert.equal(init?.method,'GET');refreshAttempts++;return Response.json([]);});
 const wanted=registry.getAllEmbeddingModels().find(row=>row.id==='openai/text-embedding-3-small');assert.ok(wanted);
 await settings.updateSettings({requireLogin:true,setupComplete:true,requireAuthForModels:true,hideAutoCombos:true});
 if(phase==='cold')await providers.createProviderConnection({provider:'openai',authType:'apikey',name:'fixture-only',apiKey:'fixture-provider-value',isActive:true});
 const key=await keys.createApiKey('fixture-only','fixture-machine',[],{modelAccessMode:'restricted',allowedModels:[wanted.id]});
 headers.authorization=`Bearer ${key.key}`;
 const tableNames=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r=>r.name);assert.ok(tableNames.every(n=>/^[a-zA-Z0-9_]+$/.test(n)));
 const snapshot=()=>Object.fromEntries(tableNames.map(n=>[n,db.prepare(`SELECT * FROM "${n}"`).all().map(r=>JSON.stringify(r)).sort()]));const initial=snapshot(),cases={};
 async function run(key,method,url,route,extra={}){
  const before=snapshot(),change=Number(db.prepare('SELECT total_changes() n').get().n);
  const response=await routes[route][method](new Request('http://fixture.invalid'+url,{method,headers,...(method==='POST'?{body:JSON.stringify({kind:'embedding',limit:2})}:{})}),...(route==='model'?[{params:Promise.resolve({model:['openai','text-embedding-3-small']})}]:[]));
  const raw=await response.text();let value;if(method!=='HEAD'){try{value=JSON.parse(raw)}catch{throw Error('invalid_json')}}else assert.equal(raw,'');
  const after=snapshot(),changedTables=tableNames.filter(t=>JSON.stringify(before[t])!==JSON.stringify(after[t]));
  cases[key]={status:response.status,empty:method==='HEAD',changes:Number(db.prepare('SELECT total_changes() n').get().n)-change,changedTables,...(value?.object==='list'&&Array.isArray(value.data)?{modelCount:value.data.length}:{}),...extra};
  return {status:response.status,value};
 }
 const list=await run('models_get','GET','/api/v1/models','models');assert.equal(list.status,200);assert.ok(Array.isArray(list.value.data));
 await run('models_head','HEAD','/api/v1/models','models');await run('query_get','GET','/api/v1/models/query','query');await run('query_head','HEAD','/api/v1/models/query','query');await run('query_post','POST','/api/v1/models/query','query');
 await run('model_get','GET','/api/v1/models/openai/text-embedding-3-small','model');await run('model_head','HEAD','/api/v1/models/openai/text-embedding-3-small','model');
 for(const [name,url] of [['embedding','embeddings'],['multimodal','multimodal-embeddings'],['image','images/generations'],['music','music/generations'],['video','videos/generations']])await run(name,'GET','/api/v1/'+url,name);
 assert.ok(refreshAttempts>=1);const final=snapshot(),countsUnchanged=tableNames.every(t=>initial[t].length===final[t].length);
 await writeFile(`/work/sqlite-read-native-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,countsUnchanged})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance()}
