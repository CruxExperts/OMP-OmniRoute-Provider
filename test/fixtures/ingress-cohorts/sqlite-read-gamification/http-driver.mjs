// Offline stock image research; only bounded counts and statuses leave the container.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {readdir,lstat,realpath,readFile} from 'node:fs/promises';
import {join} from 'node:path';
const base='http://127.0.0.1:20128',dataDir='/qualification/usage-data';
const image='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32';
const nativeSha256='9ab8a1f2f36e954ea99a64981e0eec775011de71e067eac6442afd371be2353d';
const names=['anomalies','badges','badges/earned','level','leaderboard'];
const keys=['anomalies','badges','earned','level','leaderboard'];
const tables=['leaderboard','user_levels','badge_definitions','user_badges','xp_audit_log','key_value'];
const result={classification:'research-only-not-qualification',stage:'preflight',image,cases:{},limitations:['Direct native and central HTTP authorization are separate observations.','The first authenticated badge read seeds the built-in definitions.','SQLite comparisons do not prove effects outside the listed tables.','Storage failure over HTTP was not induced.']};let stage='preflight',db;
const check=(v,code)=>{if(!v)throw Error(code)},step=v=>{stage=result.stage=v};
const state=()=>Object.fromEntries(tables.map(t=>[t,createHash('sha256').update(JSON.stringify(db.prepare(`SELECT * FROM ${t}`).all().map(row=>JSON.stringify(row)).sort())).digest('hex')]));
const changed=(a,b)=>tables.filter(t=>a[t]!==b[t]);
async function request(name,headers={},query=''){
 const r=await fetch(base+'/api/gamification/'+name+query,{headers,signal:AbortSignal.timeout(15000),redirect:'error'});
 const reader=r.body?.getReader(),chunks=[];let size=0;if(reader)for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1_000_000){await reader.cancel();throw Error('response_limit')}chunks.push(value)}
 let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw Error('invalid_json')};return {status:r.status,body};
}
const integer=x=>{check(Number.isSafeInteger(x)&&x>=0,'invalid_numeric');return x};
function project(name,v){check(v&&typeof v==='object'&&!Array.isArray(v),'invalid_response');
 if(name==='level'){check(v.level&&v.streak,'invalid_level');return {totalXp:integer(v.level.totalXp),currentLevel:integer(v.level.currentLevel),currentStreak:integer(v.streak.current),longestStreak:integer(v.streak.longest)}}
 const field=name==='anomalies'?'anomalies':name==='leaderboard'?'entries':'badges';check(Array.isArray(v[field]),'invalid_array');return {count:v[field].length};}
try{
 check(process.env.PROBE_DISPOSABLE==='yes'&&process.env.DATA_DIR===dataDir&&process.env.PROBE_IMAGE_DIGEST===image,'boundary');
 check(process.getuid()===1000&&JSON.stringify((await readdir('/sys/class/net')).sort())==='["lo"]','isolation');
 const nativeBytes=await readFile('/qualification/usage/native.json');check(createHash('sha256').update(nativeBytes).digest('hex')===nativeSha256,'native_identity');
 const native=JSON.parse(nativeBytes);check(native.status==='research-observed'&&native.qualification===false&&native.observations?.length===2,'native_invalid');
 const file=join(dataDir,'storage.sqlite'),info=await lstat(file);check(info.isFile()&&!info.isSymbolicLink()&&await realpath(file)===file,'database_path');db=new DatabaseSync(file);db.exec('PRAGMA busy_timeout=5000');
 const count=t=>Number(db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n);
 check(['leaderboard','user_levels','badge_definitions','user_badges'].every(t=>count(t)===0),'database_not_fresh');
 step('denials');for(const [i,name] of names.entries()){
  const before=state(),anonymous=await request(name),invalid=await request(name,{authorization:'Bearer invalid-fixture-token'}),after=state();
  check(anonymous.status===401&&[401,403].includes(invalid.status)&&changed(before,after).length===0,'denial_mismatch');
  result.cases[keys[i]]={anonymousStatus:anonymous.status,invalidStatus:invalid.status,denialUnchanged:true};
 }
 step('login');const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:process.env.INITIAL_PASSWORD}),signal:AbortSignal.timeout(15000),redirect:'error'});check(login.status===200,'login_failed');
 const cookie=(login.headers.getSetCookie?.()||[]).map(v=>v.split(';',1)[0]).join('; ');check(cookie.length>0,'session_missing');const session={cookie};
 step('seed');db.prepare('INSERT INTO leaderboard(api_key_id,scope,score) VALUES (?,?,?)').run('fixture-private-key','global',7);db.prepare('INSERT INTO user_levels(api_key_id,total_xp,current_level) VALUES (?,?,?)').run('fixture-private-key',42,1);
 const beforeBadge=state(),defsBefore=count('badge_definitions'),initial=await request('badges',session),afterBadge=state(),defsAfter=count('badge_definitions');
 check(initial.status===200&&defsBefore===0&&defsAfter===23&&JSON.stringify(changed(beforeBadge,afterBadge))==='["badge_definitions"]','badge_seed');
 result.badgeSeed={status:initial.status,before:defsBefore,after:defsAfter,changedTables:['badge_definitions']};
 result.seedCounts={leaderboard:count('leaderboard'),user_levels:count('user_levels'),badge_definitions:defsAfter,user_badges:count('user_badges')};
 step('reads');for(const [i,name] of names.entries()){
  const before=state(),response=await request(name,session),after=state();check(response.status===200&&changed(before,after).length===0,'read_effect');
  const projection=project(name,response.body);check(JSON.stringify(projection)===JSON.stringify(native.observations[0].cases[name].projection)&&JSON.stringify(projection)===JSON.stringify(native.observations[1].cases[name].projection),'native_mismatch');
  Object.assign(result.cases[keys[i]],{status:response.status,projection,readUnchanged:true,nativeColdMatched:true,nativeWarmMatched:true});
 }
 const before=state(),invalid=await request('leaderboard',session,'?limit=0'),after=state();check(invalid.status===400&&changed(before,after).length===0,'invalid_limit');result.invalidLimitStatus=invalid.status;
 check(!JSON.stringify(result).includes('fixture-private'),'private_output');result.rowsUnchanged=true;step('complete');
}catch(e){result.error=typeof e?.message==='string'&&/^[a-z_]+$/.test(e.message)?e.message:'operation_failed';result.stage=stage;process.exitCode=1}finally{if(db)db.close();console.log(JSON.stringify(result))}
