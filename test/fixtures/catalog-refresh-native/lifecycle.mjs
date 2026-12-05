// Five pinned specialty GETs with synthetic models and controlled refresh failures.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
const phase=process.argv[2];assert.ok(['cold','warm'].includes(phase));assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');
const beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');process.env.JWT_SECRET='fixture-only-private-jwt-secret';
const routes={models:await import('../../app/api/v1/models/route.ts'),query:await import('../../app/api/v1/models/query/route.ts'),model:await import('../../app/api/v1/models/[...model]/route.ts')};
const afterImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
const settings=await import('./settings.ts'),keys=await import('./apiKeys.ts'),providers=await import('./providers.ts'),models=await import('./models.ts');
const {aiHordeImageCatalog}=await import('../../../open-sse/services/aihordeImageCatalog.ts');const catalog=await import('../../app/api/v1/models/catalog.ts');
const names=['fixture-embedding','fixture-image','fixture-music','fixture-video'],types=['embeddings','images','music','videos'],ids=names.map(n=>`openai/${n}`);
let fail=false,attempts=0;aiHordeImageCatalog.clear();aiHordeImageCatalog.setFetch(async(input,init)=>{assert.equal(input,'https://aihorde.net/api/v2/status/models?type=image');assert.equal(init?.method,'GET');attempts++;if(fail)throw Error('fixture-private-refresh-fault');return Response.json([]);});
try{
 await settings.updateSettings({requireLogin:true,setupComplete:true,requireAuthForModels:true,hideAutoCombos:true});
 if(phase==='cold'){await providers.createProviderConnection({provider:'openai',authType:'apikey',name:'fixture-only',apiKey:'fixture-provider-value',isActive:true});for(let i=0;i<names.length;i++)await models.addCustomModel('openai',names[i],names[i],'manual','chat-completions',[types[i]]);}
 if(phase==='cold')await providers.createProviderConnection({provider:'aihorde',authType:'apikey',name:'fixture-refresh',apiKey:'fixture-provider-value',isActive:true});
 const key=await keys.createApiKey('fixture-only','fixture-machine',[],{modelAccessMode:'restricted',allowedModels:ids});const auth={authorization:`Bearer ${key.key}`};
 const tables=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r=>r.name);assert.ok(tables.every(t=>/^[a-zA-Z0-9_]+$/.test(t)));
 const snapshot=()=>Object.fromEntries(tables.map(t=>[t,db.prepare(`SELECT * FROM "${t}"`).all().map(r=>JSON.stringify(r)).sort()])),initial=snapshot(),cases={};
 const specs=[['models_get','models','GET','/api/v1/models'],['query_get','query','GET','/api/v1/models/query'],['query_post','query','POST','/api/v1/models/query'],['model_get','model','GET','/api/v1/models/openai/fixture-embedding'],['model_missing','model','GET','/api/v1/models/fixture-missing']];
 async function call(name,route,method,url){const before=snapshot(),count=Number(db.prepare('SELECT total_changes() n').get().n),options={method,headers:auth,...(method==='POST'?{body:JSON.stringify({kind:'embedding',limit:2})}:{})},params=route==='model'?{params:Promise.resolve({model:name==='model_missing'?['fixture-missing']:['openai','fixture-embedding']})}:undefined,response=await routes[route][method](new Request('http://fixture.invalid'+url,options),...(params?[params]:[])),body=await response.json(),after=snapshot();const projection=body.object==='list'?{modelCount:body.data.length,expectedPresent:body.data.some(x=>x.id===ids[0])}:body.object==='model'?{found:body.id===ids[0]}:{};return {status:response.status,projection,changes:Number(db.prepare('SELECT total_changes() n').get().n)-count,changedTables:tables.filter(t=>JSON.stringify(before[t])!==JSON.stringify(after[t]))};}
 for(const [name,route,method,url] of specs){const first=await call(name,route,method,url),warm=await call(name,route,method,url);assert.deepEqual({status:first.status,projection:first.projection},{status:warm.status,projection:warm.projection});
  fail=true;aiHordeImageCatalog.clear();catalog.__expireCatalogCacheForTest(60000);let start=attempts;const fault=await call(name,route,method,url),failureAttempts=attempts-start;
  fail=false;aiHordeImageCatalog.clear();catalog.__expireCatalogCacheForTest(60000);start=attempts;const recovery=await call(name,route,method,url),recoveryAttempts=attempts-start;
  assert.ok(failureAttempts>0);assert.ok(recoveryAttempts>0);assert.deepEqual({status:fault.status,projection:fault.projection},{status:first.status,projection:first.projection});assert.deepEqual({status:recovery.status,projection:recovery.projection},{status:first.status,projection:first.projection});cases[name]={first,warm,fault,failureAttempts,recovery,recoveryAttempts};}
 const final=snapshot(),countsUnchanged=tables.every(t=>initial[t].length===final[t].length);await writeFile(`/work/sqlite-read-native-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,countsUnchanged})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance();}
