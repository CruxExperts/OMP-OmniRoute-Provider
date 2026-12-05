// Actual pinned route modules and SQLite storage. No services are started.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2];assert.ok(['cold','warm'].includes(phase));assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');
const beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');
const tools=['9router','bifrost','cliproxy','dario','llmlingua','mux','openwa','singbox'], kinds=[['auto-start','auto_start'],['auto-restart-adopted','auto_restart_adopted']],routes={};
for(const name of tools)for(const [route] of kinds)routes[`${name}/${route}`]=await import(`../../app/api/services/${name}/${route}/route.ts`);
const afterImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite')),core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');const store=await import('./versionManager.ts');
const request=(body)=>new Request('http://fixture.invalid/',{method:'POST',headers:{'content-type':'application/json'},body});
try{
 const cases={};let whitelistRejected=false;try{await store.updateServiceField('9router','not_a_service_field',true);}catch{whitelistRejected=true;}assert.equal(whitelistRejected,true);
 for(const name of tools)for(const [route,column] of kinds){
  const id=`POST /api/services/${name}/${route}`,handler=routes[`${name}/${route}`].POST;
  db.prepare('DELETE FROM version_manager WHERE tool = ?').run(name);
  const missing=await handler(request('{"enabled":true}'));assert.equal(missing.status,204);assert.equal(db.prepare('SELECT count(*) n FROM version_manager WHERE tool = ?').get(name).n,0);
  await store.upsertVersionManagerTool({tool:name,autoStart:false});db.prepare(`UPDATE version_manager SET ${column} = 0 WHERE tool = ?`).run(name);
  const before=db.prepare(`SELECT ${column} n FROM version_manager WHERE tool = ?`).get(name).n;
  const invalid=await handler(request('{"enabled":"yes"}')),malformed=await handler(request('{'));
  const invalidAfter=db.prepare(`SELECT ${column} n FROM version_manager WHERE tool = ?`).get(name).n;
  const on=await handler(request('{"enabled":true}')),onValue=db.prepare(`SELECT ${column} n FROM version_manager WHERE tool = ?`).get(name).n;
  const off=await handler(request('{"enabled":false}')),offValue=db.prepare(`SELECT ${column} n FROM version_manager WHERE tool = ?`).get(name).n;
  assert.deepEqual([before,invalid.status,malformed.status,invalidAfter,on.status,onValue,off.status,offValue],[0,400,400,0,204,1,204,0]);
  let fault;db.exec('ALTER TABLE version_manager RENAME TO fixture_fault_version_manager');try{fault=await handler(request('{"enabled":true}'));}finally{db.exec('ALTER TABLE fixture_fault_version_manager RENAME TO version_manager');}
  const recovery=await handler(request('{"enabled":true}')),recovered=db.prepare(`SELECT ${column} n FROM version_manager WHERE tool = ?`).get(name).n;
  assert.deepEqual([fault.status,recovery.status,recovered],[500,204,1]);
  cases[id]={missingStatus:missing.status,missingRows:0,before,invalidStatus:invalid.status,malformedStatus:malformed.status,invalidAfter,onStatus:on.status,onValue,offStatus:off.status,offValue,faultStatus:fault.status,recoveryStatus:recovery.status,recovered,whitelistRejected};
 }
 await writeFile(`/work/sqlite-read-native-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,countsUnchanged:false})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance();}
