// Pinned handlers, synthetic values and genuine isolated SQLite; no external effects.
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {createHmac} from 'node:crypto';
import {existsSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2];assert.ok(['cold','warm'].includes(phase));assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');const beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');process.env.JWT_SECRET='fixture-only-private-jwt-secret';
const routes={};for(const c of CASES)if(!routes[c.route])routes[c.route]=await import(`../../app/api/settings/${c.route}/route.ts`);
const afterImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite')),core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');const store=await import('./settings.ts');await store.updateSettings({requireLogin:true,setupComplete:true,password:''});
const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url'),now=Math.floor(Date.now()/1000),unsigned=`${enc({alg:'HS256'})}.${enc({authenticated:true,iat:now,exp:now+3600,jti:'fixture-session'})}`,cookie=`auth_token=${unsigned}.${createHmac('sha256',process.env.JWT_SECRET).update(unsigned).digest('base64url')}`,headers={cookie,'x-omniroute-auth-kind':'management_key','x-omniroute-auth-label':'local-cli-token','content-type':'application/json'};
const read=(key)=>{const row=db.prepare("SELECT value FROM key_value WHERE namespace='settings' AND key=?").get(key);if(!row)return undefined;try{return JSON.parse(row.value)}catch{return undefined}};
const value=(key)=>{const [top,...rest]=key.split('.');let x=read(top);if(typeof x==='string'&&rest.length)try{x=JSON.parse(x)}catch{}for(const part of rest)x=x?.[part];return x};
const call=(c,body)=>routes[c.route][c.method](new Request(`http://fixture.invalid/api/settings/${c.route}`,{method:c.method,headers,...(c.method==='GET'?{}:{body})}));
const oldRule={models:[{name:'fixture-model'}],params:{fixture:true}},oldFilter={models:[{name:'fixture-model'}],params:['fixture']};
const seed={"payload-rules":{default:[oldRule],override:[oldRule],filter:[oldFilter],defaultRaw:[oldRule]},"system-prompt":{enabled:false,prefixPrompt:'fixture-private-old',suffixPrompt:'fixture-private-preserved'}};
const clear={"payload-rules":{default:[],override:[],filter:[],defaultRaw:[]},"system-prompt":{enabled:false,prefixPrompt:'',suffixPrompt:''}};
const rootKey={"payload-rules":'payloadRules',"system-prompt":'systemPrompt'};
try{const cases={};for(const c of CASES){
 const keys=Object.keys(c.keys);if(c.method!=='GET'){for(const key of new Set(keys.map(k=>k.split('.')[0])))db.prepare("DELETE FROM key_value WHERE namespace='settings' AND key=?").run(key);}
 const initial=seed[c.route];if(initial)db.prepare("INSERT OR REPLACE INTO key_value(namespace,key,value) VALUES ('settings',?,?)").run(rootKey[c.route],JSON.stringify(initial));const seeded=initial?isDeepStrictEqual(read(rootKey[c.route]),initial):null;assert.ok(!initial||seeded);
 const before=keys.map(k=>value(k)),invalid=c.method==='GET'?null:await call(c,'{'),afterInvalid=keys.map(k=>value(k));assert.deepEqual(afterInvalid,before);if(invalid)assert.equal(invalid.status,400);
 const ok=await call(c,JSON.stringify(c.body));assert.equal(ok.status,200);const persisted=keys.every(k=>JSON.stringify(value(k))===JSON.stringify(c.keys[k]));assert.equal(persisted,true);
 let seededEdit=null,clearApplied=null;if(initial){seededEdit=isDeepStrictEqual(read(rootKey[c.route]),c.body);assert.equal(seededEdit,true);const cleared=await call(c,JSON.stringify(clear[c.route]));clearApplied=cleared.status===200&&isDeepStrictEqual(read(rootKey[c.route]),clear[c.route]);assert.equal(clearApplied,true);assert.equal((await call(c,JSON.stringify(c.body))).status,200);}
 let faultStatus=null,recoveryStatus=null;if(c.method!=='GET'){db.exec('PRAGMA query_only=ON');try{faultStatus=(await call(c,JSON.stringify(c.body))).status}finally{db.exec('PRAGMA query_only=OFF')}assert.equal(faultStatus,500);recoveryStatus=(await call(c,JSON.stringify(c.body))).status;assert.equal(recoveryStatus,200);}
 let hydrated=null;if(c.method==='GET'){
  const service=await import('../../../open-sse/services/modelDeprecation.ts');
  await store.updateSettings({modelAliases:{'fixture-hydrated':'fixture-target'}});
  service.setCustomAliases({});
  const hydratedResponse=await call(c);const hydratedBody=await hydratedResponse.json();
  hydrated=hydratedResponse.status===200&&hydratedBody.custom?.['fixture-hydrated']==='fixture-target';
  assert.equal(hydrated,true);
 }
 cases[c.id]={hydrated,seeded,seededEdit,clearApplied,invalidStatus:invalid?.status??null,invalidUnchanged:true,successStatus:ok.status,persisted,faultStatus,recoveryStatus};
 }
 await writeFile(`/work/sqlite-read-native-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,countsUnchanged:false})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance()}
