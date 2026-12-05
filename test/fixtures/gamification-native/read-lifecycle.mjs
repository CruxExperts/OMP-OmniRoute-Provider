// Direct pinned handlers on disposable native SQLite; no central HTTP claim.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2],dir='/work/gamification-data';
if(!['cold','warm'].includes(phase)||process.cwd()!=='/work/app'||process.env.INGRESS_APPROVED_SANDBOX!=='1'||process.env.DATA_DIR!==dir)throw Error('invalid gamification isolation');
const beforeImport=existsSync(path.join(dir,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');
const {gamificationReadIdentity,projectGamificationRead}=await import('/work/fixture/gamification-projection.ts');
const names=['anomalies','badges','badges/earned','level','leaderboard'];
const routes={};for(const name of names)routes[name]=await import(`../../app/api/gamification/${name}/route.ts`);
const afterImport=existsSync(path.join(dir,'storage.sqlite'));
const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
const settings=await import('./settings.ts');await settings.updateSettings({requireLogin:true,setupComplete:true,password:''});
const headers={'x-omniroute-auth-kind':'management_key','x-omniroute-auth-label':'local-cli-token'};
const tables=['leaderboard','user_levels','badge_definitions','user_badges','xp_audit_log','key_value'];
const snapshot=()=>Object.fromEntries(tables.map(t=>[t,createHash('sha256').update(JSON.stringify(db.prepare(`SELECT * FROM ${t}`).all().map(row=>JSON.stringify(row)).sort())).digest('hex')]));
const call=async(name,auth=true,query='')=>{const r=await routes[name].GET(new Request(`http://fixture.invalid/api/gamification/${name}${query}`,{headers:auth?headers:{}}));return {status:r.status,body:await r.json()};};
try{
 if(phase==='cold'){
  db.prepare('INSERT INTO leaderboard(api_key_id,scope,score) VALUES (?,?,?)').run('fixture-private-key','global',7);
  db.prepare('INSERT INTO user_levels(api_key_id,total_xp,current_level) VALUES (?,?,?)').run('fixture-private-key',42,1);
 }
 const cases={};for(const name of names){
  const beforeDeny=snapshot(),denied=await call(name,false);assert.equal(denied.status,401);assert.deepEqual(snapshot(),beforeDeny);
  const before=snapshot(),definitionsBefore=Number(db.prepare('SELECT COUNT(*) AS n FROM badge_definitions').get().n),response=await call(name);assert.equal(response.status,200);
  const after=snapshot(),definitionsAfter=Number(db.prepare('SELECT COUNT(*) AS n FROM badge_definitions').get().n),changed=tables.filter(t=>before[t]!==after[t]);
  if(name==='badges'&&phase==='cold'){assert.equal(definitionsBefore,0);assert.equal(definitionsAfter,23);assert.deepEqual(changed,['badge_definitions']);}else assert.deepEqual(changed,[]);
  const operationId=`GET /api/gamification/${name}`,identity=gamificationReadIdentity(operationId);assert.ok(identity);
  const projection=projectGamificationRead({operationId,sha256:identity[0],gitBlobSha:identity[1]},response.body);
  assert.ok(!JSON.stringify(projection).includes('fixture-private'));
  cases[name]={status:response.status,denied:denied.status,changedTables:changed,definitionsBefore,definitionsAfter,projection};
 }
 const invalid=await call('leaderboard',true,'?limit=0');assert.equal(invalid.status,400);
 await writeFile(`/work/gamification-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,invalidLimitStatus:invalid.status})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance();}
