// Pinned handlers with a staged getDbInstance fault; all output is bounded.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');
process.env.JWT_SECRET='fixture-only-private-jwt-secret';
const routes={models:await import('../../app/api/v1/models/route.ts'),query:await import('../../app/api/v1/models/query/route.ts'),model:await import('../../app/api/v1/models/[...model]/route.ts')};
const {aiHordeImageCatalog}=await import('../../../open-sse/services/aihordeImageCatalog.ts');aiHordeImageCatalog.clear();aiHordeImageCatalog.setFetch(async()=>Response.json([]));
const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),now=Math.floor(Date.now()/1000),token=`${enc({alg:'HS256'})}.${enc({authenticated:true,iat:now,exp:now+3600,jti:'fixture-session'})}`;
const headers={cookie:`auth_token=${token}.${createHmac('sha256',process.env.JWT_SECRET).update(token).digest('base64url')}`,'x-omniroute-auth-kind':'management_key','x-omniroute-auth-label':'local-cli-token'};
const specs=[['models','models','GET','/api/v1/models'],['query_get','query','GET','/api/v1/models/query'],['query_post','query','POST','/api/v1/models/query'],['model_get','model','GET','/api/v1/models/fixture-missing']];
const invoke=async(name,route,method,url)=>{try{const response=await routes[route][method](new Request('http://fixture.invalid'+url,{method,headers,...(method==='POST'?{body:JSON.stringify({kind:'embedding',limit:2})}:{})}),...(route==='model'?[{params:Promise.resolve({model:['fixture-missing']})}]:[]));const body=await response.text();return {status:response.status,threw:false,leaked:body.includes('fixture-private-')};}catch(error){return {status:null,threw:true,leaked:String(error).includes('fixture-private-')};}};
try{const cases={};for(const [name,route,method,url] of specs){globalThis.__sqliteReadFailCount=0;globalThis.__sqliteReadFail=true;let observed;try{observed=await invoke(name,route,method,url)}finally{delete globalThis.__sqliteReadFail}const faultCalls=globalThis.__sqliteReadFailCount,recovered=await invoke(name,route,method,url);cases[name]={...observed,faultCalls,recoveredStatus:recovered.status,recoveredThrew:recovered.threw};}
 await writeFile('/work/sqlite-read-native-failure.json',JSON.stringify({status:'research-observed',qualification:false,driver:db.driver,cases})+'\n',{mode:0o600,flag:'wx'});}finally{delete globalThis.__sqliteReadFail;delete globalThis.__sqliteReadFailCount;await core.closeDbInstance()}
