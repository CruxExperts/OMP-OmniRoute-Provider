// Pinned handlers with a disposable SQLite failure seam; no raw payload is emitted.
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');
process.env.JWT_SECRET='fixture-only-private-jwt-secret';
const routes={};
for(const [label,base] of [['normal','../../app/api/v1/vscode/[token]'],['raw','../../app/api/v1/vscode/raw/[token]']])for(const [name,suffix] of [['root','route.ts'],['tags','api/tags/route.ts'],['combos','combos/route.ts']])routes[label+'_'+name]=await import(base+'/'+suffix);
routes.combo_slug=await import('../../app/api/v1/vscode/combos/[token]/[[...slug]]/route.ts');
const {aiHordeImageCatalog}=await import('../../../open-sse/services/aihordeImageCatalog.ts');aiHordeImageCatalog.clear();aiHordeImageCatalog.setFetch(async()=>Response.json([]));
const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),now=Math.floor(Date.now()/1000),token=`${enc({alg:'HS256'})}.${enc({authenticated:true,iat:now,exp:now+3600,jti:'fixture-session'})}`;
const headers={cookie:`auth_token=${token}.${createHmac('sha256',process.env.JWT_SECRET).update(token).digest('base64url')}`,'x-omniroute-auth-kind':'management_key','x-omniroute-auth-label':'local-cli-token'};
const specs=[['normal_root','/api/v1/vscode/fixed-placeholder'],['normal_tags','/api/v1/vscode/fixed-placeholder/api/tags'],['normal_combos','/api/v1/vscode/fixed-placeholder/combos'],['raw_root','/api/v1/vscode/raw/fixed-placeholder'],['raw_tags','/api/v1/vscode/raw/fixed-placeholder/api/tags'],['raw_combos','/api/v1/vscode/raw/fixed-placeholder/combos'],['combo_slug','/api/v1/vscode/combos/fixed-placeholder/api/show']];
const invoke=async(name,url)=>{try{const params={token:'fixed-placeholder',...(name==='combo_slug'?{slug:['api','show']}:{})};const response=await routes[name].GET(new Request('http://fixture.invalid'+url,{headers}),{params:Promise.resolve(params)});const body=await response.text();return {status:response.status,threw:false,leaked:body.includes('fixture-private-')};}catch(error){return {status:null,threw:true,leaked:String(error).includes('fixture-private-')};}};
try{const cases={};for(const [name,url] of specs){globalThis.__sqliteReadFailCount=0;globalThis.__sqliteReadFail=true;let observed;try{observed=await invoke(name,url)}finally{delete globalThis.__sqliteReadFail}const faultCalls=globalThis.__sqliteReadFailCount,recovered=await invoke(name,url);cases[name]={...observed,faultCalls,recoveredStatus:recovered.status,recoveredThrew:recovered.threw};}await writeFile('/work/sqlite-read-native-failure.json',JSON.stringify({status:'research-observed',qualification:false,driver:db.driver,cases})+'\n',{mode:0o600,flag:'wx'});}finally{delete globalThis.__sqliteReadFail;delete globalThis.__sqliteReadFailCount;await core.closeDbInstance()}
