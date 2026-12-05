// Disposable official-gateway research only. No raw responses or credentials are retained.
import { createHash } from 'node:crypto';
import { readFile, readdir, lstat, realpath } from 'node:fs/promises';
import { join } from 'node:path';
const base='http://127.0.0.1:20128', dataDir='/qualification/usage-data';
const nativeSha='2c67ebec038c3debf484444b57c10ea4a94d01240b5d7111e1edac47db81aa22';
const image='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32';
const result={kind:'official-gateway-usage-models-probe',qualification:false,stage:'preflight',imageClaim:image,statuses:{},setup:[],checks:{},limitations:['OCI image identity is verified by the controller, not this process.','Audit storage failure can return an empty history and is not exercised here.','No controlled database-failure boundary or provider secret migration is claimed.']};
let stage='preflight',db;
const check=(ok,code)=>{if(!ok)throw Error(code)};
const step=s=>{stage=result.stage=s};
const paths=['/api/usage/local-summary?connectionId=fixture-chatgpt','/api/settings/banked-reset-auto/history','/api/models/new'];
async function request(method,path,body,headers={}){
 const response=await fetch(base+path,{method,headers:{...(body===undefined?{}:{'content-type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000),redirect:'error'});
 const reader=response.body?.getReader(),chunks=[];let size=0;if(reader)for(;;){let {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1_000_000){await reader.cancel();throw Error('response_limit')}chunks.push(value)}
 let payload;try{payload=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw Error('response_not_json')}
 return {status:response.status,data:payload,headers:response.headers};
}
function snapshot(){
 const tables=['provider_connections','usage_history','seen_models','audit_log','api_keys','cli_access_tokens'];const counts={};
 for(const table of tables)counts[table]=db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
 counts.bankedRows=db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'bankedReset.redeem'").get().n;
 counts.usedCliTokens=db.prepare('SELECT COUNT(*) AS n FROM cli_access_tokens WHERE last_used_at IS NOT NULL').get().n;
 return counts;
}
try {
 check(process.env.PROBE_DISPOSABLE==='yes'&&process.env.DATA_DIR===dataDir,'disposable_boundary');
 check(process.env.PROBE_IMAGE_DIGEST===image,'image_identity_required');
 check(typeof process.getuid==='function'&&process.getuid()!==0,'nonroot_required');
 check(JSON.stringify((await readdir('/sys/class/net')).sort())==='["lo"]','network_isolation_required');
 check(typeof process.env.INITIAL_PASSWORD==='string'&&process.env.INITIAL_PASSWORD.length>0,'private_password_required');
 const nativeBytes=await readFile('/qualification/usage/native.json');check(nativeBytes.length<2_000_000&&createHash('sha256').update(nativeBytes).digest('hex')===nativeSha,'native_receipt_mismatch');
 const native=JSON.parse(nativeBytes);check(native.status==='research-observed'&&native.qualification===false&&native.observations?.length===2,'native_receipt_invalid');
 const file=join(dataDir,'storage.sqlite'), stat=await lstat(file);check(stat.isFile()&&!stat.isSymbolicLink()&&await realpath(file)===file,'database_path_invalid');
 const sqlite=await import('node:sqlite');db=new sqlite.DatabaseSync(file);db.exec('PRAGMA busy_timeout=5000');
 let snap=snapshot();check(snap.provider_connections===0&&snap.usage_history===0&&snap.seen_models===0&&snap.bankedRows===0&&snap.api_keys===0&&snap.cli_access_tokens===0,'database_not_fresh');result.setup.push({stage:'fresh',counts:snap});
 step('anonymous');for(let i=0;i<paths.length;i++){let r=await request('GET',paths[i]);result.statuses[`anonymous${i}`]=r.status;check(r.status===401,'anonymous_not_denied')}
 step('login');let login=await request('POST','/api/auth/login',{password:process.env.INITIAL_PASSWORD});result.statuses.login=login.status;check(login.status===200,'login_failed');let cookies=login.headers.getSetCookie?.()||[];let cookie=cookies.map(x=>x.split(';',1)[0]).join('; ');check(cookie.length>0,'login_cookie_missing');const session={cookie};result.setup.push({stage:'login',counts:snapshot()});
 const roles={session,anonymous:{}};
 for(const [role,scopes] of [['unscoped',[]],['manage',['manage']],['admin',['admin']]]){
  step('create_'+role+'_key');let r=await request('POST','/api/keys',{name:'fixture-'+role,scopes},session);result.statuses['create_'+role+'_key']=r.status;check([200,201].includes(r.status)&&typeof r.data?.key==='string','key_create_failed');roles[role]={authorization:'Bearer '+r.data.key};result.setup.push({stage:'create_'+role+'_key',counts:snapshot()});
 }
 for(const scope of ['read','write','admin']){
  step('create_'+scope+'_token');let r=await request('POST','/api/cli/tokens',{name:'fixture-'+scope,scope},session);result.statuses['create_'+scope+'_token']=r.status;check([200,201].includes(r.status)&&typeof r.data?.token==='string','token_create_failed');roles['oma'+scope[0].toUpperCase()+scope.slice(1)]={authorization:'Bearer '+r.data.token};result.setup.push({stage:'create_'+scope+'_token',counts:snapshot()});
 }
 step('empty');for(const [index,path] of [[1,paths[1]],[2,paths[2]]]){let r=await request('GET',path,undefined,session);result.statuses['empty'+index]=r.status;check(r.status===200,'empty_read_failed');if(index===1)check(Array.isArray(r.data?.entries)&&r.data.entries.length===0&&JSON.stringify(r.data.counts24h)===JSON.stringify({success:0,failed:0,dryRun:0}),'history_not_empty');else check(r.data?.totalUnseen===0,'inbox_not_empty')}
 let missing=await request('GET',paths[0],undefined,session);result.statuses.emptyLocal=missing.status;check(missing.status===404,'missing_connection_not_404');
 step('seed');const now=new Date().toISOString();db.exec('BEGIN IMMEDIATE');try{
  db.prepare('INSERT INTO provider_connections (id,provider,created_at,updated_at) VALUES (?,?,?,?)').run('fixture-chatgpt','chatgpt',now,now);
  db.prepare('INSERT INTO usage_history (provider,connection_id,tokens_input,tokens_output,timestamp) VALUES (?,?,?,?,?)').run('chatgpt','fixture-chatgpt',7,5,now);
  db.prepare('INSERT INTO seen_models (provider,model_id,is_free,first_seen_at) VALUES (?,?,?,?)').run('fixture-provider','fixture-model',1,now);
  db.prepare('INSERT INTO audit_log (timestamp,action,actor,target,status,details) VALUES (?,?,?,?,?,?)').run(now,'bankedReset.redeem','system','fixture-private','unknown','{}');db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e}result.setup.push({stage:'seed',counts:snapshot()});
 step('roles');const roleNames=['unscoped','session','manage','admin','omaRead','omaWrite','omaAdmin'];const roleResults={};result.statuses.roles=roleResults;
 for(const role of roleNames){const statuses=[];roleResults[role]=statuses;for(const path of paths){const r=await request('GET',path,undefined,roles[role]);statuses.push(r.status);check(r.status===(role==='unscoped'?403:200),'role_status_unexpected')}}
 step('validation');const validation=[];for(const path of ['/api/usage/local-summary','/api/usage/local-summary?connectionId=missing','/api/settings/banked-reset-auto/history?limit=201']){let r=await request('GET',path,undefined,session);validation.push(r.status)}result.statuses.validation=validation;check(JSON.stringify(validation)==='[400,404,400]','validation_status_unexpected');
 step('projection');const before=snapshot(), local=await request('GET',paths[0],undefined,session), history=await request('GET',paths[1],undefined,session), inbox=await request('GET',paths[2],undefined,session),after=snapshot();
 check(local.status===200&&history.status===200&&inbox.status===200,'projection_request_failed');
 check(local.data?.source==='retained_local_history'&&Number.isFinite(Date.parse(local.data?.from))&&Number.isFinite(Date.parse(local.data?.to)),'usage_source_unexpected');
 const groups=inbox.data?.groups;check(Array.isArray(groups),'inbox_groups_invalid');const fixtureGroups=groups.filter(g=>g?.provider==='fixture-provider');check(fixtureGroups.length===1&&Array.isArray(fixtureGroups[0].models)&&fixtureGroups[0].models.some(m=>m?.modelId==='fixture-model'&&m?.isFree===true),'inbox_fixture_model_missing');
 const observed={usage:{requests:local.data?.requests,tokens:local.data?.tokens,activeDays:local.data?.activeDays},history:{entryStatus:history.data?.entries?.[0]?.status,counts24h:history.data?.counts24h},inbox:{totalUnseen:inbox.data?.totalUnseen,returnedModels:Array.isArray(inbox.data?.groups)?inbox.data.groups.reduce((n,g)=>n+(Array.isArray(g.models)?g.models.length:0),0):null}};
 for(const row of native.observations)check(JSON.stringify(row.projection)===JSON.stringify(observed),'native_http_projection_mismatch');
 for(const table of ['provider_connections','usage_history','seen_models','bankedRows'])check(before[table]===after[table],'read_changed_fixture_rows');
 result.checks={nativeHttpProjectionMatched:true,finalSessionReadRowCountsUnchanged:true,scopeStatusesObserved:true,syntheticModelListed:true,syntheticSeedOnly:true};result.observation=observed;result.setup.push({stage:'afterReads',counts:after});step('complete');
} catch(e){result.error=typeof e?.message==='string'&&/^[a-z_]+$/.test(e.message)?e.message:'operation_failed';result.stage=stage;process.exitCode=1}
finally{if(db)db.close();console.log(JSON.stringify(result))}
