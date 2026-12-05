// Five pinned specialty GETs with synthetic models and controlled refresh failures.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
const phase=process.argv[2];assert.ok(['cold','warm'].includes(phase));assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');
const beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');process.env.JWT_SECRET='fixture-only-private-jwt-secret';
const routes={embedding:await import('../../app/api/v1/embeddings/route.ts'),multimodal:await import('../../app/api/v1/multimodal-embeddings/route.ts'),image:await import('../../app/api/v1/images/generations/route.ts'),music:await import('../../app/api/v1/music/generations/route.ts'),video:await import('../../app/api/v1/videos/generations/route.ts')};
const afterImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
const settings=await import('./settings.ts'),keys=await import('./apiKeys.ts'),providers=await import('./providers.ts'),models=await import('./models.ts');
const {aiHordeImageCatalog}=await import('../../../open-sse/services/aihordeImageCatalog.ts');const catalog=await import('../../app/api/v1/models/catalog.ts');
const names=['fixture-embedding','fixture-image','fixture-music','fixture-video'],types=['embeddings','images','music','videos'],ids=names.map(n=>`openai/${n}`);
let fail=false,attempts=0;aiHordeImageCatalog.clear();aiHordeImageCatalog.setFetch(async(input,init)=>{assert.equal(input,'https://aihorde.net/api/v2/status/models?type=image');assert.equal(init?.method,'GET');attempts++;if(fail)throw Error('fixture-private-refresh-fault');return Response.json([]);});
try{
 await settings.updateSettings({requireLogin:true,setupComplete:true,requireAuthForModels:true,hideAutoCombos:true});
 if(phase==='cold'){await providers.createProviderConnection({provider:'openai',authType:'apikey',name:'fixture-only',apiKey:'fixture-provider-value',isActive:true});for(let i=0;i<names.length;i++)await models.addCustomModel('openai',names[i],names[i],'manual','chat-completions',[types[i]]);}
 const key=await keys.createApiKey('fixture-only','fixture-machine',[],{modelAccessMode:'restricted',allowedModels:ids});const auth={authorization:`Bearer ${key.key}`};
 const tables=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r=>r.name);assert.ok(tables.every(t=>/^[a-zA-Z0-9_]+$/.test(t)));
 const snapshot=()=>Object.fromEntries(tables.map(t=>[t,db.prepare(`SELECT * FROM "${t}"`).all().map(r=>JSON.stringify(r)).sort()])),initial=snapshot(),cases={};
 const specs=[['embedding','embeddings',ids[0]],['multimodal','multimodal-embeddings',ids[0]],['image','images/generations',ids[1]],['music','music/generations',ids[2]],['video','videos/generations',ids[3]]];
 async function call(name,url){const before=snapshot(),count=Number(db.prepare('SELECT total_changes() n').get().n),response=await routes[name].GET(new Request('http://fixture.invalid/api/v1/'+url,{headers:auth})),body=await response.json(),after=snapshot();assert.equal(response.status,200);assert.equal(body.object,'list');assert.ok(Array.isArray(body.data));assert.ok(!JSON.stringify(body).includes('fixture-private-refresh-fault'));return {status:response.status,modelCount:body.data.length,expectedPresent:body.data.some(x=>x.id===specs.find(x=>x[0]===name)[2]),changes:Number(db.prepare('SELECT total_changes() n').get().n)-count,changedTables:tables.filter(t=>JSON.stringify(before[t])!==JSON.stringify(after[t]))};}
 for(const [name,url] of specs){fail=false;aiHordeImageCatalog.clear();catalog.__expireCatalogCacheForTest(60000);const before=await call(name,url);assert.equal(before.modelCount,1);assert.equal(before.expectedPresent,true);
  fail=true;aiHordeImageCatalog.clear();catalog.__expireCatalogCacheForTest(60000);const start=attempts;const fault=await call(name,url);const failureAttempts=attempts-start;assert.ok(failureAttempts>0);
  fail=false;aiHordeImageCatalog.clear();catalog.__expireCatalogCacheForTest(60000);const recovery=await call(name,url);assert.equal(recovery.modelCount,1);assert.equal(recovery.expectedPresent,true);cases[name]={before,fault,failureAttempts,recovery};}
 const final=snapshot(),countsUnchanged=tables.every(t=>initial[t].length===final[t].length);await writeFile(`/work/sqlite-read-native-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,countsUnchanged})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance();}
