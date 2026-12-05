// Pinned health HEAD with the real isolated SQLite core, in separate cold/warm processes.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2];assert.ok(['cold','warm'].includes(phase));assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');
const beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');
const route=await import('../../app/api/v1/models/health/route.ts');
const afterImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));
const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
try{
 const tables=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(row=>row.name);assert.ok(tables.every(name=>/^[a-zA-Z0-9_]+$/.test(name)));
 const snapshot=()=>Object.fromEntries(tables.map(name=>[name,db.prepare(`SELECT * FROM "${name}"`).all().map(row=>JSON.stringify(row)).sort()]));
 const before=snapshot(),changes=Number(db.prepare('SELECT total_changes() n').get().n),response=await route.HEAD(),body=await response.text(),after=snapshot();
 assert.equal(response.status,200);assert.equal(body,'');assert.equal(response.headers.get('content-type'),'application/json');
 const changedTables=tables.filter(name=>JSON.stringify(before[name])!==JSON.stringify(after[name]));
 const cases={health_head:{status:response.status,empty:body==='',contentType:response.headers.get('content-type'),changes:Number(db.prepare('SELECT total_changes() n').get().n)-changes,changedTables}};
 await writeFile(`/work/sqlite-read-native-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,countsUnchanged:tables.every(name=>before[name].length===after[name].length)})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance()}
