// Disposable image; only synthetic SQLite rows, no service execution or egress.
import { DatabaseSync } from 'node:sqlite';
import { lstat, readFile, readdir, realpath, mkdir, writeFile, chmod } from 'node:fs/promises';
const image='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32',data='/qualification/usage-data',base='http://127.0.0.1:20128';
const names=['bifrost','cliproxy','dario','llmlingua','mux','openwa','singbox'];
const result={classification:'research-only-not-qualification',stage:'preflight',image,seedCounts:{synthetic_home:0},cases:{},limitations:['Synthetic SQLite rows, offline version lookups and one table-rename fault in a disposable image.','Background services disabled; positive external lookups, live services and concurrent activity not tested.']};
let db;const check=(v,c)=>{if(!v)throw Error(c)};
const project=x=>({state:x.state,health:x.health,autoStart:x.autoStart,autoRestartAdopted:x.autoRestartAdopted,adopted:x.adopted,updateAvailable:x.updateAvailable});
async function request(name,headers={}){const response=await fetch(`${base}/api/services/${name}/status`,{headers,redirect:'error',signal:AbortSignal.timeout(45000)});const text=await response.text();check(text.length<100000,'body_limit');let body;try{body=JSON.parse(text)}catch{}return {status:response.status,view:response.ok?project(body):null,leaked:text.includes('fixture_fault_version_manager')||text.includes('no such table')};}
try{
 check(process.env.PROBE_DISPOSABLE==='yes'&&process.env.DATA_DIR===data&&process.env.PROBE_IMAGE_DIGEST===image&&process.env.REQUIRE_API_KEY==='true','boundary');check(process.getuid()===1000&&JSON.stringify((await readdir('/sys/class/net')).sort())==='["lo"]','isolation');
 await mkdir('/tmp/service-status-bin',{recursive:true});await writeFile('/tmp/service-status-bin/npm','#!/bin/sh\nexit 1\n',{mode:0o700});await chmod('/tmp/service-status-bin/npm',0o700);
 const native=JSON.parse(await readFile('/qualification/usage/native.json','utf8'));check(native.status==='research-observed'&&native.qualification===false&&native.observations?.length===2,'native_input');
 const file=data+'/storage.sqlite',info=await lstat(file);check(info.isFile()&&!info.isSymbolicLink()&&await realpath(file)===file,'database_path');db=new DatabaseSync(file);db.exec('PRAGMA busy_timeout=5000');
 const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:process.env.INITIAL_PASSWORD}),redirect:'error',signal:AbortSignal.timeout(30000)});check(login.status===200,'login_failed');const cookie=(login.headers.getSetCookie?.()||[]).map(v=>v.split(';',1)[0]).join('; ');check(cookie.length>0,'session_missing');
 result.stage='requests';for(const name of names){
  db.prepare('DELETE FROM version_manager WHERE tool=?').run(name);const auth={cookie};const missing=await request(name,auth),missingRows=db.prepare('SELECT count(*) n FROM version_manager WHERE tool=?').get(name).n;
  db.prepare("INSERT INTO version_manager (tool,status,auto_start,auto_restart_adopted) VALUES (?,'stopped',1,1)").run(name);
  const anonymous=await request(name),invalid=await request(name,{authorization:'Bearer fixture-invalid'}),seeded=await request(name,auth);
  let fault;db.exec('ALTER TABLE version_manager RENAME TO fixture_fault_version_manager');try{fault=await request(name,auth)}finally{db.exec('ALTER TABLE fixture_fault_version_manager RENAME TO version_manager')}
  const recovery=await request(name,auth);result.cases[name]={missingStatus:missing.status,missing:missing.view,missingRows,anonymousStatus:anonymous.status,invalidCredentialStatus:invalid.status,seededStatus:seeded.status,seeded:seeded.view,faultStatus:fault.status,faultLeaked:fault.leaked,recoveryStatus:recovery.status,recovered:recovery.view};
 }
 result.rowsUnchanged=false;result.stage='complete';
}catch(error){result.error=typeof error?.message==='string'&&/^[a-z_]+$/.test(error.message)?error.message:'operation_failed';process.exitCode=1}finally{if(db)db.close();console.log(JSON.stringify(result))}
