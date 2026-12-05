import {afterAll,expect,test} from 'bun:test';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createPinnedGamificationFixture} from './fixtures/pinned-gamification.fixture.ts';
import {gamificationReadContract, type GamificationRead} from './fixtures/gamification-read-contract.fixture.ts';
import {operationEvidenceBinding,outcomeArtifactPath,testCaseSourceHash,testOutcomeHash} from '../scripts/generate-contracts.ts';
import {canonicalizeJson,projectResponse} from '../src/admin/registry.ts';
import {gamificationReadDescriptor} from './fixtures/gamification-read-contract.fixture.ts';
const names=['anomalies','badges','badges/earned','level','leaderboard'] as const;
const observed=new Map<string,unknown>();
afterAll(async()=>{if(observed.size!==names.length)return;const testId='test/gamification-read-direct.test.ts',caseSha256=testCaseSourceHash(testId);for(const name of names){const id=`GET /api/gamification/${name}`,contract=gamificationReadContract(name),binding=operationEvidenceBinding(id,contract),path=outcomeArtifactPath(id);await mkdir(resolve(path,'..'),{recursive:true,mode:0o700});await writeFile(resolve(path),`${canonicalizeJson({operationId:id,testId,caseSha256,binding,observation:observed.get(id)})}\n`,{mode:0o600});testOutcomeHash(id,testId,caseSha256,binding,contract,path);}});
test('pinned handlers expose distinct safe reads and badge seeding',async()=>{
 const f=createPinnedGamificationFixture();
 try{
  f.db.prepare('INSERT INTO leaderboard(api_key_id,scope,score) VALUES (?,?,?)').run('fixture-private-key','global',7);
  f.db.prepare('INSERT INTO user_levels(api_key_id,total_xp,current_level) VALUES (?,?,?)').run('fixture-private-key',42,1);
  const count=(table:string)=>Number((f.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as {n:number}).n);
  const tables=['leaderboard','user_levels','badge_definitions','user_badges','xp_audit_log'];
  const snapshot=()=>Object.fromEntries(tables.map(t=>[t,count(t)]));
  for(const name of names){
   const id=`GET /api/gamification/${name}`,path=`/api/gamification/${name}`,beforeDeny=snapshot();
   expect((await f.request('GET',path)).status).toBe(401);expect(snapshot()).toEqual(beforeDeny);
   const before=snapshot(),result=await f.request('GET',path,{token:'fixture-manage'}),after=snapshot();expect(result.status).toBe(200);
   const projection=projectResponse(gamificationReadDescriptor(name as GamificationRead),result.data);expect(JSON.stringify(projection)).not.toContain('fixture-private');
   const changed=tables.filter(t=>before[t]!==after[t]);expect(changed).toEqual(name==='badges'?['badge_definitions']:[]);
   observed.set(id,{before:{tables:before,anonymousStatus:401},after:{tables:after,changedTables:changed},result:{status:result.status,body:projection}});
  }
  expect((await f.request('GET','/api/gamification/leaderboard?limit=0',{token:'fixture-manage'})).status).toBe(400);
 }finally{f.close();}
});
