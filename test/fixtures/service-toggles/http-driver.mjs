// Disposable stock image: mutate only synthetic SQLite rows, never start a service.
import { DatabaseSync } from 'node:sqlite';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
const image='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32',data='/qualification/usage-data',base='http://127.0.0.1:20128';
const tools=['9router','bifrost','cliproxy','dario','llmlingua','mux','openwa','singbox'],kinds=[['auto-start','auto_start'],['auto-restart-adopted','auto_restart_adopted']];
const result={classification:'research-only-not-qualification',stage:'preflight',image,seedCounts:{synthetic_home:0},cases:{},limitations:['Synthetic rows and one table-rename fault in a disposable network-isolated image.','Background services are disabled; no service execution or external effects are tested.','Concurrent database activity and other failure modes are not excluded.']};
let db;const check=(v,c)=>{if(!v)throw Error(c)};
async function request(name,kind,body,headers={}){const response=await fetch(`${base}/api/services/${name}/${kind}`,{method:'POST',headers:{'content-type':'application/json',...headers},body,redirect:'error',signal:AbortSignal.timeout(30000)});const text=await response.text();check(text.length<100000,'body_limit');return {status:response.status,empty:text.length===0,leaked:text.includes('fixture_fault_version_manager')||text.includes('no such table')};}
try{
 check(process.env.PROBE_DISPOSABLE==='yes'&&process.env.DATA_DIR===data&&process.env.PROBE_IMAGE_DIGEST===image&&process.env.REQUIRE_API_KEY==='true','boundary');check(process.getuid()===1000&&JSON.stringify((await readdir('/sys/class/net')).sort())==='["lo"]','isolation');
 const native=JSON.parse(await readFile('/qualification/usage/native.json','utf8'));check(native.status==='research-observed'&&native.qualification===false&&native.observations?.length===2,'native_input');
 const file=data+'/storage.sqlite',info=await lstat(file);check(info.isFile()&&!info.isSymbolicLink()&&await realpath(file)===file,'database_path');db=new DatabaseSync(file);db.exec('PRAGMA busy_timeout=5000');
 const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:process.env.INITIAL_PASSWORD}),redirect:'error',signal:AbortSignal.timeout(30000)});check(login.status===200,'login_failed');const cookie=(login.headers.getSetCookie?.()||[]).map(v=>v.split(';',1)[0]).join('; ');check(cookie.length>0,'session_missing');
 result.stage='requests';for(const name of tools)for(const [kind,column] of kinds){
  const label=`${name}_${kind.replaceAll('-','_')}`,auth={cookie};db.prepare('DELETE FROM version_manager WHERE tool = ?').run(name);
  const missing=await request(name,kind,'{"enabled":true}',auth),missingRows=db.prepare('SELECT count(*) n FROM version_manager WHERE tool = ?').get(name).n;
  db.prepare('INSERT INTO version_manager (tool) VALUES (?)').run(name);db.prepare(`UPDATE version_manager SET ${column}=0 WHERE tool=?`).run(name);
  const read=()=>db.prepare(`SELECT ${column} n FROM version_manager WHERE tool=?`).get(name).n;
  const anonymous=await request(name,kind,'{"enabled":true}'),invalidCredential=await request(name,kind,'{"enabled":true}',{authorization:'Bearer fixture-invalid'}),deniedAfter=read();
  const invalid=await request(name,kind,'{"enabled":"yes"}',auth),malformed=await request(name,kind,'{',auth),invalidAfter=read();
  const on=await request(name,kind,'{"enabled":true}',auth),onValue=read(),off=await request(name,kind,'{"enabled":false}',auth),offValue=read();
  let fault;db.exec('ALTER TABLE version_manager RENAME TO fixture_fault_version_manager');try{fault=await request(name,kind,'{"enabled":true}',auth);}finally{db.exec('ALTER TABLE fixture_fault_version_manager RENAME TO version_manager');}
  const recovery=await request(name,kind,'{"enabled":true}',auth),recovered=read();
  result.cases[label]={missingStatus:missing.status,missingRows,anonymousStatus:anonymous.status,invalidCredentialStatus:invalidCredential.status,deniedAfter,invalidStatus:invalid.status,malformedStatus:malformed.status,invalidAfter,onStatus:on.status,onValue,offStatus:off.status,offValue,faultStatus:fault.status,faultLeaked:fault.leaked,recoveryStatus:recovery.status,recovered};
 }
 result.rowsUnchanged=false;result.stage='complete';
}catch(error){result.error=typeof error?.message==='string'&&/^[a-z_]+$/.test(error.message)?error.message:'operation_failed';process.exitCode=1;}finally{if(db)db.close();console.log(JSON.stringify(result));}
