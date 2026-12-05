// Pinned source handlers and real SQLite, inside the approved offline core fixture.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2];assert.ok(['cold','warm'].includes(phase));assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');
const names=['9router','bifrost','cliproxy','dario','llmlingua','mux','openwa','singbox'],beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');
const routes={};for(const name of names)routes[name]=await import(`../../app/api/services/${name}/status/route.ts`);
const afterImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite')),core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');const store=await import('./versionManager.ts');
const view=x=>({state:x.state,health:x.health,autoStart:x.autoStart,autoRestartAdopted:x.autoRestartAdopted,adopted:x.adopted});
const missingExpected={state:'unknown',health:'unknown',autoStart:false,autoRestartAdopted:false,adopted:false};
try{const cases={};for(const name of names){
 db.prepare('DELETE FROM version_manager WHERE tool=?').run(name);
 const missing=await routes[name].GET(),missingBody=await missing.json();assert.equal(missing.status,200);assert.deepEqual(view(missingBody),missingExpected);
 const absentRows=db.prepare('SELECT count(*) n FROM version_manager WHERE tool=?').get(name).n;assert.equal(absentRows,0);
 await store.upsertVersionManagerTool({tool:name,status:'stopped',autoStart:true});db.prepare('UPDATE version_manager SET auto_restart_adopted=1 WHERE tool=?').run(name);
 const seeded=await routes[name].GET(),seededBody=await seeded.json();assert.equal(seeded.status,200);assert.deepEqual(view(seededBody),{state:'stopped',health:'unknown',autoStart:true,autoRestartAdopted:true,adopted:false});
 const keyStored=Boolean(db.prepare('SELECT api_key FROM version_manager WHERE tool=?').get(name).api_key);assert.equal(keyStored,name==='9router');
 let fault;db.exec('ALTER TABLE version_manager RENAME TO fixture_fault_version_manager');try{fault=await routes[name].GET();}finally{db.exec('ALTER TABLE fixture_fault_version_manager RENAME TO version_manager');}
 assert.equal(fault.status,500);const recovered=await routes[name].GET(),recoveredBody=await recovered.json();assert.equal(recovered.status,200);assert.deepEqual(view(recoveredBody),view(seededBody));
 cases[`GET /api/services/${name}/status`]={missingStatus:missing.status,missing:view(missingBody),absentRows,seededStatus:seeded.status,seeded:view(seededBody),keyStored,faultStatus:fault.status,recoveryStatus:recovered.status,recovered:view(recoveredBody)};
 }
 await writeFile(`/work/sqlite-read-native-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,countsUnchanged:false})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance();}
