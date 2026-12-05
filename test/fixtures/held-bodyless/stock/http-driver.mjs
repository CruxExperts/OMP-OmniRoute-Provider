// Runs only in the existing disposable stock-image owner. No response bodies or keys leave it.
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
const image='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32';
const data='/qualification/usage-data', base='http://127.0.0.1:20128';
const result={classification:'research-only-not-qualification',stage:'preflight',image,seedCounts:{synthetic_home:0},cases:{},limitations:['One fresh image, required API key and synthetic session/key; no open-auth configuration.','Only key_value and proxy_payload_traffic are compared; asynchronous work may overlap.','Table rename is a single synthetic storage fault, not a complete failure or lifecycle test.']};
let db;const check=(v,c)=>{if(!v)throw Error(c)};
async function request(path,method,headers={}) {
 const response=await fetch(base+path,{method,headers,redirect:'error',signal:AbortSignal.timeout(30000)});
 const text=await response.text();check(text.length<=100000,'body_limit');
 return {status:response.status,empty:text.length===0,contentType:response.headers.get('content-type'),allow:response.headers.get('allow'),allowMethods:response.headers.get('access-control-allow-methods'),allowHeaders:response.headers.get('access-control-allow-headers'),allowOrigin:response.headers.get('access-control-allow-origin'),routeClass:response.headers.get('x-omniroute-route-class'),retryAfter:response.headers.get('retry-after')};
}
async function json(path,options) {const response=await fetch(base+path,{...options,redirect:'error',signal:AbortSignal.timeout(30000)});const body=await response.json();return {response,body};}
try {
 check(process.env.PROBE_DISPOSABLE==='yes'&&process.env.DATA_DIR===data&&process.env.PROBE_IMAGE_DIGEST===image&&process.env.REQUIRE_API_KEY==='true','boundary');
 check(process.getuid()===1000&&JSON.stringify((await readdir('/sys/class/net')).sort())==='["lo"]','isolation');
 const native=JSON.parse(await readFile('/qualification/usage/native.json','utf8'));check(native.status==='research-observed'&&native.qualification===false,'native_input');
 const file=data+'/storage.sqlite',info=await lstat(file);check(info.isFile()&&!info.isSymbolicLink()&&await realpath(file)===file,'database_path');db=new DatabaseSync(file);db.exec('PRAGMA busy_timeout=5000');
 result.stage='setup';const login=await json('/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:process.env.INITIAL_PASSWORD})});check(login.response.status===200,'login_failed');
 const cookie=(login.response.headers.getSetCookie?.()||[]).map(v=>v.split(';',1)[0]).join('; ');check(cookie.length>0,'session_missing');
 const settings=await json('/api/settings',{method:'PATCH',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({requireAuthForModels:true})});check(settings.response.ok,'settings_failed');
 db.prepare("INSERT INTO key_value(namespace,key,value) VALUES ('settings','requireAuthForModels','true') ON CONFLICT(namespace,key) DO UPDATE SET value=excluded.value").run();
 const created=await json('/api/keys',{method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({name:'fixture-only'})});check(created.response.ok&&typeof created.body.key==='string','key_setup');const key=created.body.key;
 const tables=['key_value','proxy_payload_traffic'],state=()=>Object.fromEntries(tables.map(t=>[t,createHash('sha256').update(JSON.stringify(db.prepare(`SELECT * FROM "${t}"`).all().map(r=>JSON.stringify(r)).sort())).digest('hex')]));
 const routes=[['health_head','/api/v1/models/health','HEAD'],['a2a_options','/a2a','OPTIONS']];
 result.stage='requests';for(const [name,path,method] of routes) {
  const before=state(),cases={};for(const [variant,headers] of [['anonymous',{}],['invalid',{authorization:'Bearer fixture-invalid'}],['valid',{authorization:`Bearer ${key}`}],['origin',{origin:'https://fixture.invalid','access-control-request-method':'POST','access-control-request-headers':'authorization, x-test'}]])cases[variant]=await request(path,method,headers);
  const after=state();result.cases[name]={cases,changedTables:tables.filter(t=>before[t]!==after[t])};
 }
 result.stage='storage_fault';let renamed=false;try{db.exec('ALTER TABLE key_value RENAME TO fixture_fault_key_value');renamed=true;for(const [name,path,method] of routes)result.cases[name].fault=await request(path,method,{authorization:`Bearer ${key}`});}finally{if(renamed)db.exec('ALTER TABLE fixture_fault_key_value RENAME TO key_value');}
 for(const [name,path,method] of routes)result.cases[name].recovered=await request(path,method,{authorization:`Bearer ${key}`});
 result.rowsUnchanged=Object.values(result.cases).every(row=>row.changedTables.length===0);result.stage='complete';
} catch(error){result.error=typeof error?.message==='string'&&/^[a-z_]+$/.test(error.message)?error.message:'operation_failed';process.exitCode=1;} finally{if(db)db.close();console.log(JSON.stringify(result));}
