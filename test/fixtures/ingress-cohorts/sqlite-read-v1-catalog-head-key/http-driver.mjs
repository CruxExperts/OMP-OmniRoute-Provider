// Fresh isolated stock image; create and use one ephemeral synthetic runtime key.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {lstat,readFile,readdir,realpath} from 'node:fs/promises';
const image='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32',dataDir='/qualification/usage-data',base='http://127.0.0.1:20128';
const result={classification:'research-only-not-qualification',stage:'preflight',image,seedCounts:{synthetic_home:0},cases:{},limitations:['One synthetic key created inside disposable image; no key value is retained.','Only key_value and proxy_payload_traffic table contents are observed; asynchronous work may overlap.']};
let db;const check=(v,c)=>{if(!v)throw Error(c)};
async function fetchJson(url,options){const response=await fetch(base+url,{...options,redirect:'error',signal:AbortSignal.timeout(30000)});const raw=await response.text();check(raw.length<100000,'body_limit');let body;try{body=JSON.parse(raw)}catch{throw Error('invalid_json')}return {response,body};}
async function request(url,key){const response=await fetch(base+url,{method:'HEAD',headers:{authorization:['Bearer',key].join(' ')},redirect:'error',signal:AbortSignal.timeout(30000)});check(await response.text()==='','head_body');return {status:response.status,empty:true,contentType:response.headers.get('content-type')};}
try{
 check(process.env.PROBE_DISPOSABLE==='yes'&&process.env.DATA_DIR===dataDir&&process.env.PROBE_IMAGE_DIGEST===image&&process.env.REQUIRE_API_KEY==='true','boundary');check(process.getuid()===1000&&JSON.stringify((await readdir('/sys/class/net')).sort())==='["lo"]','isolation');
 const native=JSON.parse(await readFile('/qualification/usage/native.json','utf8'));check(native.status==='research-observed'&&native.qualification===false&&native.observations?.length===2,'native_input');
 const file=dataDir+'/storage.sqlite',info=await lstat(file);check(info.isFile()&&!info.isSymbolicLink()&&await realpath(file)===file,'database_path');db=new DatabaseSync(file);db.exec('PRAGMA busy_timeout=5000');
 result.stage='setup';const login=await fetchJson('/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:process.env.INITIAL_PASSWORD})});check(login.response.status===200,'login_failed');const cookie=(login.response.headers.getSetCookie?.()||[]).map(v=>v.split(';',1)[0]).join('; ');check(cookie.length>0,'session_missing');
 const created=await fetchJson('/api/keys',{method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({name:'fixture-only'})});check([200,201].includes(created.response.status)&&typeof created.body.key==='string'&&created.body.key.length>12,'key_setup');const key=created.body.key;
 const tables=['key_value','proxy_payload_traffic'],state=()=>Object.fromEntries(tables.map(t=>[t,createHash('sha256').update(JSON.stringify(db.prepare(`SELECT * FROM "${t}"`).all().map(r=>JSON.stringify(r)).sort())).digest('hex')]));
 result.stage='requests';for(const [name,url] of [['models_head','/api/v1/models'],['query_head','/api/v1/models/query'],['model_head','/api/v1/models/fixture-missing']]){const before=state(),response=await request(url,key),after=state();check(response.status===200,'head_status');result.cases[name]={...response,changedTables:tables.filter(t=>before[t]!==after[t])};}
 result.rowsUnchanged=Object.values(result.cases).every(row=>row.changedTables.length===0);result.stage='complete';
}catch(error){result.error=typeof error?.message==='string'&&/^[a-z_]+$/.test(error.message)?error.message:'operation_failed';process.exitCode=1}finally{if(db)db.close();console.log(JSON.stringify(result))}
