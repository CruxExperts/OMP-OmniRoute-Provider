// Five pinned specialty GETs with synthetic models and controlled refresh failures.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {createHmac} from 'node:crypto';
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
 if(phase==='cold'){const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),now=Math.floor(Date.now()/1000),token=`${enc({alg:'HS256'})}.${enc({authenticated:true,iat:now,exp:now+3600,jti:'fixture-session'})}`,cookie=`auth_token=${token}.${createHmac('sha256',process.env.JWT_SECRET).update(token).digest('base64url')}`,collection=await import('../../app/api/combos/route.ts'),response=await collection.POST(new Request('http://fixture.invalid/api/combos',{method:'POST',headers:{cookie,'x-omniroute-auth-kind':'management_key','x-omniroute-auth-label':'local-cli-token','content-type':'application/json'},body:JSON.stringify({name:'query',models:[ids[0]]})}));assert.equal(response.status,201);}
 const key=await keys.createApiKey('fixture-only','fixture-machine',[],{modelAccessMode:'restricted',allowedModels:ids});const auth={authorization:`Bearer ${key.key}`};
 const tables=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r=>r.name);assert.ok(tables.every(t=>/^[a-zA-Z0-9_]+$/.test(t)));
 const snapshot=()=>Object.fromEntries(tables.map(t=>[t,db.prepare(`SELECT * FROM "${t}"`).all().map(r=>JSON.stringify(r)).sort()])),initial=snapshot(),cases={};
 for(const [name,headers] of [['runtime',{authorization:`Bearer ${key.key}`}],['invalid',{authorization:'Bearer fixture-invalid'}],['anonymous',{}]]){
  const before=snapshot(),response=await routes.query.GET(new Request('http://fixture.invalid/api/v1/models/query',{headers})),body=await response.json(),after=snapshot();cases[name]={status:response.status,found:body.object==='model'&&body.id==='query',changedTables:tables.filter(t=>JSON.stringify(before[t])!==JSON.stringify(after[t]))};
 }
 const final=snapshot(),countsUnchanged=tables.every(t=>initial[t].length===final[t].length);await writeFile(`/work/sqlite-read-native-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,countsUnchanged})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance();}
