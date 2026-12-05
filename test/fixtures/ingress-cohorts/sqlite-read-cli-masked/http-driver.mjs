// Seven real handlers with disposable homes and non-networking synthetic --version doubles.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {existsSync} from 'node:fs';
import {chmod,lstat,mkdir,readFile,readdir,realpath,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
const base='http://127.0.0.1:20128',dataDir='/qualification/usage-data',image='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32';
const names=['claude','cline','droid','kilo','openclaw'];
const binaries={claude:'claude',cline:'cline',droid:'droid',kilo:'kilocode',openclaw:'openclaw'};
const paths={claude:'.claude/settings.json',cline:'.cline/data/globalState.json',droid:'.factory/settings.json',kilo:'.local/share/kilo/auth.json',openclaw:'.openclaw/openclaw.json'};
const seeds={claude:JSON.stringify({env:{ANTHROPIC_BASE_URL:'http://fixture-private',ANTHROPIC_API_KEY:'fixture-private-token'}}),cline:JSON.stringify({actModeApiProvider:'openai',openAiBaseUrl:'http://127.0.0.1:1234',apiKey:'fixture-private-token'}),droid:JSON.stringify({customModels:[{id:'custom:OmniRoute-0',apiKey:'fixture-private-token'}]}),kilo:JSON.stringify({omniroute:{baseUrl:'http://127.0.0.1:1234',apiKey:'fixture-private-token'}}),openclaw:JSON.stringify({models:{providers:{omniroute:{apiKey:'fixture-private-token'}}}})};
const result={classification:'research-only-not-qualification',stage:'preflight',image,seedCounts:{synthetic_home:0},cases:{},limitations:['Real installed CLI binaries are untested; non-networking synthetic version doubles are used.','Only settings database rows, synthetic executable and named config files are checked for change.']};let db;
const check=(v,c)=>{if(!v)throw Error(c)},step=x=>{result.stage=x},state=()=>createHash('sha256').update(JSON.stringify(db.prepare('SELECT namespace,key,value FROM key_value ORDER BY namespace,key').all())).digest('hex');
async function request(name,headers={}){const r=await fetch(base+'/api/cli-tools/'+name+'-settings',{headers,redirect:'error',signal:AbortSignal.timeout(30000)}),text=await r.text();check(text.length<1000000,'body_limit');try{return {status:r.status,body:JSON.parse(text)}}catch{throw Error('invalid_json')}}
const project=(name,body)=>clientProjection(body,projectionDescriptors[`GET /api/cli-tools/${name}-settings`]);
const same=(a,b)=>a?.installed===b?.installed&&a?.runnable===b?.runnable&&a?.configured===b?.configured;
const fileState=async path=>{if(!existsSync(path))return null;const x=await lstat(path);return {mode:x.mode&0o777,size:x.size,sha256:createHash('sha256').update(await readFile(path)).digest('hex')}};
try{
 check(process.env.PROBE_DISPOSABLE==='yes'&&process.env.DATA_DIR===dataDir&&process.env.PROBE_IMAGE_DIGEST===image&&process.env.HOME==='/tmp','boundary');check(process.getuid()===1000&&JSON.stringify((await readdir('/sys/class/net')).sort())==='["lo"]','isolation');
 const native=JSON.parse(await readFile('/qualification/usage/native.json','utf8'));check(native.classification==='research-only-not-qualification'&&Object.keys(native.cases).length===5,'native_input');
 const file=join(dataDir,'storage.sqlite'),info=await lstat(file);check(info.isFile()&&!info.isSymbolicLink()&&await realpath(file)===file,'database_path');db=new DatabaseSync(file);const initial=state();
 step('denial');for(const name of names){const a=await request(name),b=await request(name,{authorization:['Bearer','fixture-invalid'].join(' ')});check(a.status===401&&b.status===403&&state()===initial,'denial');}
 const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:process.env.INITIAL_PASSWORD}),redirect:'error',signal:AbortSignal.timeout(15000)});check(login.status===200,'login_failed');const cookie=(login.headers.getSetCookie?.()||[]).map(v=>v.split(';',1)[0]).join('; ');check(cookie.length>0,'session_missing');
 step('absent');for(const name of names){check(!existsSync(join('/tmp',paths[name])),'home_not_empty');const r=await request(name,{cookie}),view=project(name,r.body);check(r.status===200&&same(view,native.cases[`GET /api/cli-tools/${name}-settings`].absentCli),'absent_mismatch');}
 const bin='/tmp/cli-seven-bin';check(!existsSync(bin),'bin_not_empty');await mkdir(bin,{recursive:true,mode:0o700});const script='#!/bin/sh\nif [ "$#" -eq 1 ] && [ "$1" = "--version" ]; then printf "fixture 1.0\\n"; exit 0; fi\nexit 2\n';for(const name of names)await writeFile(join(bin,binaries[name]),script,{mode:0o755});
 for(const name of names){step(name.replaceAll('-','_'));const target=join('/tmp',paths[name]),binary=join(bin,binaries[name]),beforeDb=state(),beforeBinary=await fileState(binary);
  async function measured(){const before=await fileState(target),r=await request(name,{cookie}),after=await fileState(target);check(JSON.stringify(before)===JSON.stringify(after)&&JSON.stringify(beforeBinary)===JSON.stringify(await fileState(binary))&&beforeDb===state(),'read_mutation');return r;}
  let r=await measured();check(r.status===200,'empty_status');const empty=project(name,r.body),reference=native.cases[`GET /api/cli-tools/${name}-settings`];check(same(empty,reference.empty),'empty_mismatch');
  await mkdir(dirname(target),{recursive:true,mode:0o700});await writeFile(target,seeds[name],{mode:0o600});r=await measured();check(r.status===200,'seed_status');const seeded=project(name,r.body);check(same(seeded,reference.seeded)&&!JSON.stringify(seeded).includes('fixture-private'),'seed_mismatch');
  await writeFile(target,'{invalid',{mode:0o600});r=await measured();check(r.status===200,'malformed_mismatch');const malformed=project(name,r.body);check(same(malformed,reference.malformed),'malformed_projection');
  await writeFile(target,seeds[name],{mode:0o600});await chmod(target,0);const fault=await request(name,{cookie});check(fault.status===200&&same(project(name,fault.body),reference.failure)&&!JSON.stringify(project(name,fault.body)).includes('fixture-private')&&state()===beforeDb,'fault_mismatch');await chmod(target,0o600);r=await measured();check(r.status===200,'recovery_status');const recovery=project(name,r.body);check(same(recovery,seeded),'recovery_mismatch');
  result.cases[name]={anonymousStatus:401,invalidStatus:403,empty,seeded,malformedStatus:200,malformed,readFailureStatus:fault.status,failure:project(name,fault.body),recovery,readsUnchanged:true,nativeMatched:true};
 }
 result.rowsUnchanged=true;step('complete');
}catch(e){result.error=typeof e?.message==='string'&&/^[a-z_]+$/.test(e.message)?e.message:'operation_failed';process.exitCode=1}finally{if(db)db.close();console.log(JSON.stringify(result))}
