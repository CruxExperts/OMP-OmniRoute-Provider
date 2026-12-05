// Private hosted pilot: original Next routes, native core and fake session, no key creation.
import assert from 'node:assert/strict';
import {createHmac,randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import {openSync,closeSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
if(process.cwd()!=='/work/app'||process.env.INGRESS_APPROVED_SANDBOX!=='1'||process.env.DATA_DIR!=='/work/key-template-hosted')throw Error('invalid hosted isolation');
const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
const settings=await import('./settings.ts'),defaults=await import('../../shared/types/keyTemplates.ts');await settings.updateSettings({requireLogin:true,setupComplete:true,password:''});
// Apply the same lazy schema additions used by the upstream API-key store.
  const { ensureApiKeyFallbackColumns } = await import('./apiKeyColumnFallbacks.ts');
  ensureApiKeyFallbackColumns(db);
  const now=new Date().toISOString();db.prepare('INSERT INTO api_keys(id,name,key,created_at,revoked_at,is_active) VALUES (?,?,?,?,?,?)').run('fixture-key-id','fixture-name','fixture-key-value',now,now,0);await core.closeDbInstance();
const secret=randomBytes(32).toString('hex'),issued=Math.floor(Date.now()/1000),enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url');const jwt=`${enc({alg:'HS256'})}.${enc({authenticated:true,iat:issued,exp:issued+3600,jti:'fixture-session'})}`;const cookie=`auth_token=${jwt}.${createHmac('sha256',secret).update(jwt).digest('base64url')}`;
const childLog=openSync('/work/key-template-next.private','wx',0o600),child=spawn('/runtime/node',['/work/app/node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','43186'],{cwd:'/work/app',env:{...process.env,JWT_SECRET:secret,INITIAL_PASSWORD:'fixture-only-password'},stdio:['ignore',childLog,childLog]});
async function call(method,url,body,authorized=true){const r=await fetch(`http://127.0.0.1:43186${url}`,{method,headers:{...(authorized?{cookie}:{}),...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'error',signal:AbortSignal.timeout(15000)});const reader=r.body?.getReader(),chunks=[];let length=0;if(reader)for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>262144){await reader.cancel();throw Error('response limit');}chunks.push(value);}const text=Buffer.concat(chunks).toString('utf8');assert.ok(!text.includes('fixture-key-value'));return {status:r.status,cache:r.headers.get('cache-control'),body:JSON.parse(text)};}
try {
 let ready=false;for(let i=0;i<150;i++){if(child.exitCode!==null)throw Error('server exited');try{await call('GET','/api/key-templates',undefined,false);ready=true;break;}catch{await delay(100);}}if(!ready)throw Error('server start timeout');
 assert.equal((await call('GET','/api/key-templates',undefined,false)).status,401);const list=await call('GET','/api/key-templates');assert.equal(list.status,200);assert.equal(list.cache,'no-store');assert.deepEqual(list.body,{templates:[],unreadable:[]});
 const snap=await call('GET','/api/keys/fixture-key-id/template-policy');assert.equal(snap.status,200);const warnings=snap.body.warnings.map(x=>x.code).sort();assert.ok(warnings.includes('KEY_REVOKED')&&warnings.includes('KEY_DISABLED'));
 const blocked=await call('POST','/api/key-templates',{name:'fixture-template',fromKeyId:'fixture-key-id'});assert.equal(blocked.status,409);assert.equal(blocked.body.code,'ACKNOWLEDGEMENT_REQUIRED');
 const acknowledge=snap.body.warnings.filter(x=>x.requiresAcknowledgement).map(x=>x.code),created=await call('POST','/api/key-templates',{name:'fixture-template',fromKeyId:'fixture-key-id',acknowledge});assert.equal(created.status,201);const id=created.body.template.id;assert.equal(created.body.template.revision,1);
 const get=await call('GET',`/api/key-templates/${id}`);assert.equal(get.status,200);const updated=await call('PATCH',`/api/key-templates/${id}`,{revision:1,name:'fixture-updated'});assert.equal(updated.status,200);assert.equal(updated.body.template.revision,2);
 const stale=await call('PATCH',`/api/key-templates/${id}`,{revision:1,name:'fixture-stale'});assert.equal(stale.status,409);assert.equal(stale.body.code,'REVISION_CONFLICT');
 const other=await call('POST','/api/key-templates',{name:'fixture-delete',policy:defaults.createDefaultKeyTemplatePolicy()});assert.equal(other.status,201);const deleted=await call('DELETE',`/api/key-templates/${other.body.template.id}`);assert.equal(deleted.status,200);
 const result=await call('GET','/api/key-templates');assert.equal(result.body.templates.length,1);assert.equal(result.body.templates[0].revision,2);
 const observation={anonymous:401,list:200,preview:200,warningCodes:warnings,ackRequired:409,created:201,item:200,updated:200,revision:2,conflict:409,deleted:200,remaining:1,noStore:true,secretExcluded:true,backupCompletion:'unknown',unreplayed:true};await writeFile('/work/key-template-hosted.json',JSON.stringify(observation)+'\n',{mode:0o600,flag:'wx'});
}finally{if(child.exitCode===null&&child.signalCode===null){const exited=new Promise(resolve=>child.once('exit',resolve));child.kill('SIGTERM');if(!await Promise.race([exited.then(()=>true),delay(2000).then(()=>false)])){child.kill('SIGKILL');await exited;}}closeSync(childLog);}
