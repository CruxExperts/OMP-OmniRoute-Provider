// Original pinned read handlers against disposable real SQLite; no network or service.
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {existsSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2];assert.ok(['cold','warm'].includes(phase));assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');
const beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');process.env.JWT_SECRET='fixture-only-private-jwt-secret';
const routes={list:await import('../../app/api/context/combos/route.ts'),detail:await import('../../app/api/context/combos/[id]/route.ts'),assignments:await import('../../app/api/context/combos/[id]/assignments/route.ts')};
const afterImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite')),core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
const settings=await import('./settings.ts');await settings.updateSettings({requireLogin:true,setupComplete:true,password:''});const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url'),now=Math.floor(Date.now()/1000),unsigned=`${enc({alg:'HS256'})}.${enc({authenticated:true,iat:now,exp:now+3600,jti:'fixture-session'})}`,cookie=`auth_token=${unsigned}.${createHmac('sha256',process.env.JWT_SECRET).update(unsigned).digest('base64url')}`;const headers={cookie,'x-omniroute-auth-kind':'management_key','x-omniroute-auth-label':'local-cli-token'};
const invoke=async(kind,id='fixture-combo')=>routes[kind].GET(new Request('http://fixture.invalid/api/context/combos',{headers}),{params:Promise.resolve({id})});
try{
 db.exec('DROP TABLE IF EXISTS compression_combo_assignments; DROP TABLE IF EXISTS compression_combos');
 const list=await invoke('list'),listBody=await list.json();assert.equal(list.status,200);assert.equal(listBody.combos.length,1);assert.equal(listBody.combos[0].id,'default-caveman');
 const absentDetail=await invoke('detail'),absentAssignments=await invoke('assignments');assert.equal(absentDetail.status,404);assert.equal(absentAssignments.status,404);
 db.prepare("INSERT INTO compression_combos (id,name,pipeline,output_mode,is_default) VALUES ('fixture-combo','fixture-secret','[{\"engine\":\"lite\"}]',1,0)").run();
 db.prepare("INSERT INTO compression_combo_assignments (id,compression_combo_id,routing_combo_id) VALUES ('fixture-assignment','fixture-combo','fixture-routing')").run();
 const seededList=await invoke('list'),seededListBody=await seededList.json(),detail=await invoke('detail'),detailBody=await detail.json(),assignments=await invoke('assignments'),assignmentsBody=await assignments.json();
 assert.deepEqual([seededList.status,seededListBody.combos.length,detail.status,detailBody.id,detailBody.outputMode,detailBody.isDefault,detailBody.pipeline.length,assignments.status,assignmentsBody.assignments.length,assignmentsBody.assignments[0].routingComboId],[200,2,200,'fixture-combo',true,false,1,200,1,'fixture-routing']);
 let faults=0;db.exec('PRAGMA query_only=ON');try{for(const kind of ['list','detail','assignments'])try{await invoke(kind)}catch{faults++}}finally{db.exec('PRAGMA query_only=OFF')}assert.equal(faults,3);
 const recovery=[];for(const kind of ['list','detail','assignments'])recovery.push((await invoke(kind)).status);assert.deepEqual(recovery,[200,200,200]);
 const cases={list:{initialStatus:200,initialCount:1,seededStatus:200,seededCount:2,faultThrown:true,recoveryStatus:200},detail:{missingStatus:404,seededStatus:200,id:'fixture-combo',outputMode:true,isDefault:false,pipelineCount:1,faultThrown:true,recoveryStatus:200},assignments:{missingStatus:404,seededStatus:200,count:1,routingId:'fixture-routing',faultThrown:true,recoveryStatus:200}};
 await writeFile(`/work/sqlite-read-native-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,countsUnchanged:false})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance()}
