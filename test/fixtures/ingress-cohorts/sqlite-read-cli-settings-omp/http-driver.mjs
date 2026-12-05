// Synthetic OMP home against the pinned stock image. No host CLI is mounted or run.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {existsSync} from 'node:fs';
import {chmod,lstat,mkdir,readFile,readdir,realpath,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const base='http://127.0.0.1:20128',dataDir='/qualification/usage-data';
const image='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32';
const nativeSha='153fc900c3b9bf73e6690db490e1a7ff66f56890522d3805bc94bbad48cd9854';
const agent='/tmp/.omp/agent', config=join(agent,'models.yml'), marker=join(agent,'agent.db');
let stage='preflight',db;
const result={classification:'research-only-not-qualification',stage,image,seedCounts:{synthetic_home:0},cases:{},limitations:['Stock detection uses the agent.db fallback; the source test separately exercises real which against an inert PATH entry.','Configuration and file faults use a disposable home; no host CLI or personal configuration is mounted.']};
const check=(v,code)=>{if(!v)throw Error(code)},step=v=>{stage=v;result.stage=v};
const databaseState=()=>createHash('sha256').update(JSON.stringify(db.prepare('SELECT namespace,key,value FROM key_value ORDER BY namespace,key').all())).digest('hex');
const homeState=async()=>{const values=[];for(const p of [marker,config]){if(!existsSync(p)){values.push(null);continue;}const st=await lstat(p);values.push({size:st.size,mode:st.mode&0o777,sha256:createHash('sha256').update(await readFile(p)).digest('hex')});}return JSON.stringify(values)};
async function request(headers={}){const r=await fetch(base+'/api/cli-tools/omp-settings',{headers,redirect:'error',signal:AbortSignal.timeout(30000)});let b=await r.text();check(b.length<=1000000,'response_limit');try{return {status:r.status,body:JSON.parse(b)}}catch{throw Error('invalid_json')}}
function project(v){check(v&&typeof v==='object'&&!Array.isArray(v)&&typeof v.installed==='boolean','invalid_response');check(!v.installed||typeof v.hasOmniRoute==='boolean','invalid_config');return {installed:v.installed,runnable:null,configured:v.installed&&v.hasOmniRoute===true?true:null};}
try{
 check(process.env.PROBE_DISPOSABLE==='yes'&&process.env.DATA_DIR===dataDir&&process.env.PROBE_IMAGE_DIGEST===image&&process.env.HOME==='/tmp','boundary');
 check(process.getuid()===1000&&JSON.stringify((await readdir('/sys/class/net')).sort())==='["lo"]','isolation');
 const native=await readFile('/qualification/usage/native.json');check(createHash('sha256').update(native).digest('hex')===nativeSha,'source_identity');
 const file=join(dataDir,'storage.sqlite'),info=await lstat(file);check(info.isFile()&&!info.isSymbolicLink()&&await realpath(file)===file,'database_path');db=new DatabaseSync(file);
 check(!existsSync('/tmp/.omp'),'home_not_empty');const initial=databaseState();
 step('denial');const anonymous=await request(),invalid=await request({authorization:['Bearer','fixture-invalid'].join(' ')});check(anonymous.status===401&&invalid.status===403&&databaseState()===initial&&!existsSync('/tmp/.omp'),'denial_mismatch');
 step('login');const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:process.env.INITIAL_PASSWORD}),redirect:'error',signal:AbortSignal.timeout(15000)});check(login.status===200,'login_failed');const cookie=(login.headers.getSetCookie?.()||[]).map(v=>v.split(';',1)[0]).join('; ');check(cookie.length>0,'session_missing');
 async function measured(){const before=databaseState(),homeBefore=await homeState(),response=await request({cookie});check(before===databaseState()&&homeBefore===await homeState(),'read_mutated_state');return response;}
 step('absent');let r=await measured();check(r.status===200&&!project(r.body).installed,'absent_mismatch');
 await mkdir(agent,{recursive:true,mode:0o700});await writeFile(marker,'',{mode:0o600});
 step('fallback');r=await measured();check(r.status===200&&project(r.body).installed&&project(r.body).configured===null,'fallback_mismatch');
 await writeFile(config,JSON.stringify({providers:{omniroute:{baseUrl:'http://fixture.invalid',apiKey:'fixture-private-token'}}}),{mode:0o600});
 step('seeded');r=await measured();check(r.status===200&&project(r.body).configured===true,'seed_mismatch');
 await writeFile(config,'{invalid',{mode:0o600});step('malformed');r=await measured();check(r.status===200&&project(r.body).configured===null,'malformed_mismatch');
 await chmod(config,0);step('file_fault');const before=databaseState(),fault=await request({cookie});check(fault.status===500&&databaseState()===before,'fault_mismatch');check(!JSON.stringify(fault.body).includes('fixture-private'),'fault_leak');await chmod(config,0o600);
 step('recovery');const recovered=await measured();check(recovered.status===200&&project(recovered.body).installed&&project(recovered.body).configured===null,'recovery_mismatch');
 result.cases.omp={anonymousStatus:anonymous.status,invalidStatus:invalid.status,absent:true,agentDbFallback:true,seeded:true,malformedMasked:true,readFailureStatus:fault.status,recoveredStatus:recovered.status,recoveredMasked:true,readsUnchanged:true};result.rowsUnchanged=true;step('complete');
}catch(e){result.error=typeof e?.message==='string'&&/^[a-z_]+$/.test(e.message)?e.message:'operation_failed';result.stage=stage;process.exitCode=1}finally{if(db)db.close();console.log(JSON.stringify(result))}
