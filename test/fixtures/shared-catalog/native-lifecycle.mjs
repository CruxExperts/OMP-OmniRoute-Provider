// Original v1 route modules and native SQLite in the pinned isolated fixture.
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {existsSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2];assert.ok(['cold','warm'].includes(phase));assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');
const beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');process.env.JWT_SECRET='fixture-only-private-jwt-secret';
const routes={models:await import('../../app/api/v1/models/route.ts'),query:await import('../../app/api/v1/models/query/route.ts'),model:await import('../../app/api/v1/models/[...model]/route.ts'),embedding:await import('../../app/api/v1/embeddings/route.ts'),multimodal:await import('../../app/api/v1/multimodal-embeddings/route.ts'),image:await import('../../app/api/v1/images/generations/route.ts'),music:await import('../../app/api/v1/music/generations/route.ts'),video:await import('../../app/api/v1/videos/generations/route.ts'),vscode:await import('../../app/api/v1/vscode/[token]/v1/models/route.ts')};
const additional={root:'../../app/api/v1/route.ts',combos:'../../app/api/v1/combos/route.ts',management:'../../app/api/models/catalog/route.ts',provider:'../../app/api/v1/providers/[provider]/models/route.ts',comboSlug:'../../app/api/v1/vscode/combos/[token]/[[...slug]]/route.ts'};
for(const [name,file] of Object.entries(additional))routes[name]=await import(file);
for(const [label,base] of [['normal','../../app/api/v1/vscode/[token]'],['raw','../../app/api/v1/vscode/raw/[token]']])for(const [name,suffix] of [['root','route.ts'],['models','models/route.ts'],['alias','v1/models/route.ts'],['combos','combos/route.ts'],['tags','api/tags/route.ts'],['version','api/version/route.ts'],['show','api/show/route.ts']])routes[label+'_'+name]=await import(base+'/'+suffix);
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

 const key=await keys.createApiKey('fixture-only','fixture-machine');
 headers.authorization=`Bearer ${key.key}`;
 if(phase==='cold'){const collection=await import('../../app/api/combos/route.ts');const response=await collection.POST(new Request('http://fixture.invalid/api/combos',{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({name:'fixture-combo',models:['fixture/chat']})}));assert.equal(response.status,201);}
 const seedCounts=Object.fromEntries(['provider_connections','combos','api_keys'].map(name=>[name,Number(db.prepare(`SELECT count(*) n FROM "${name}"`).get().n)]));assert.equal(seedCounts.provider_connections,0);assert.equal(seedCounts.combos,1);assert.equal(seedCounts.api_keys,phase==='cold'?1:2);
 const tableNames=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r=>r.name);assert.ok(tableNames.every(n=>/^[a-zA-Z0-9_]+$/.test(n)));
 const snapshot=()=>Object.fromEntries(tableNames.map(n=>[n,db.prepare(`SELECT * FROM "${n}"`).all().map(r=>JSON.stringify(r)).sort()]));const initial=snapshot(),cases={};
 async function run(caseName,method,url,route,extra={}){
  const before=snapshot(),change=Number(db.prepare('SELECT total_changes() n').get().n);
  const response=await routes[route][method](new Request('http://fixture.invalid'+url,{method,headers,...(method==='POST'?{body:JSON.stringify(route==='query'?{kind:'embedding',limit:2}:{name:'fixture-missing'})}:{})}),...(route==='model'?[{params:Promise.resolve({model:['openai','text-embedding-3-small']})}]:route==='provider'?[{params:Promise.resolve({provider:'openai'})}]:route==='comboSlug'?[{params:Promise.resolve({token:key.key,slug:['api','show']})}]:route==='vscode'||route.startsWith('normal_')||route.startsWith('raw_')?[{params:Promise.resolve({token:key.key})}]:[]));
  const raw=await response.text();let value;if(method!=='HEAD'){try{value=JSON.parse(raw)}catch{throw Error('invalid_json')}}else assert.equal(raw,'');
  const after=snapshot(),changedTables=tableNames.filter(t=>JSON.stringify(before[t])!==JSON.stringify(after[t]));
  cases[caseName]={status:response.status,empty:method==='HEAD',...(['normal_models','normal_alias','raw_models','raw_alias'].includes(caseName)?{contentType:response.headers.get('content-type')?.split(';')[0]||null,normalUrlPresent:Array.isArray(value?.data)&&value.data.some(row=>typeof row?.url==='string'),rawCredentialInPayload:JSON.stringify(value).includes(key.key)}:{}),changes:Number(db.prepare('SELECT total_changes() n').get().n)-change,changedTables,...(value?.object==='list'&&Array.isArray(value.data)?{modelCount:value.data.length}:Array.isArray(value?.models)?{modelCount:value.models.length}:value?.catalog&&typeof value.catalog==='object'?{modelCount:Object.values(value.catalog).reduce((n,row)=>n+(Array.isArray(row?.models)?row.models.length:0),0)}:{}),...(route==='models'?{seedCounts}:{}),...extra};
  return {status:response.status,value};
 }
 const list=await run('models_get','GET','/api/v1/models','models');assert.equal(list.status,200);assert.ok(Array.isArray(list.value.data));
 await run('models_head','HEAD','/api/v1/models','models');await run('query_get','GET','/api/v1/models/query','query');await run('query_head','HEAD','/api/v1/models/query','query');await run('query_post','POST','/api/v1/models/query','query');
 await run('model_get','GET','/api/v1/models/openai/text-embedding-3-small','model');await run('model_head','HEAD','/api/v1/models/openai/text-embedding-3-small','model');
 for(const [name,url] of [['embedding','embeddings'],['multimodal','multimodal-embeddings'],['image','images/generations'],['music','music/generations'],['video','videos/generations']])await run(name,'GET','/api/v1/'+url,name);
 await run('root_get','GET','/api/v1','root');await run('combos_get','GET','/api/v1/combos','combos');await run('management_get','GET','/api/models/catalog','management');await run('provider_get','GET','/api/v1/providers/openai/models','provider');
 for(const [label,base] of [['normal','/api/v1/vscode/fixed-placeholder'],['raw','/api/v1/vscode/raw/fixed-placeholder']])for(const [name,suffix] of [['root',''],['models','/models'],['alias','/v1/models'],['combos','/combos'],['tags','/api/tags'],['version','/api/version'],['show','/api/show']])await run(label+'_'+name,name==='show'?'POST':'GET',base+suffix,label+'_'+name);
 await run('combo_slug_get','GET','/api/v1/vscode/combos/fixed-placeholder/api/show','comboSlug');await run('combo_slug_post','POST','/api/v1/vscode/combos/fixed-placeholder/api/show','comboSlug');
 assert.ok(refreshAttempts>=1);const final=snapshot(),countsUnchanged=tableNames.every(t=>initial[t].length===final[t].length);
 await writeFile(`/work/sqlite-read-native-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,countsUnchanged})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance()}
