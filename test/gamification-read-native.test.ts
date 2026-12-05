import {expect,test} from 'bun:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {GAMIFICATION_READ_IDENTITIES} from '../src/admin/source-gamification-reads.ts';

const evidence=process.env.GAMIFICATION_READ_NATIVE_EVIDENCE;
test.skipIf(!evidence)('native cold and warm reads bind exact source, per-route effects and private projections',()=>{
 const receipt=JSON.parse(readFileSync(evidence!,'utf8')) as {status:string;qualification:boolean;inputSha256:Record<string,string>;sourceIdentity:{sourceFilesSha256:Record<string,string>};observations:Array<{phase:string;beforeImport:boolean;driver:string;cases:Record<string,{status:number;denied:number;changedTables:string[];definitionsBefore:number;definitionsAfter:number;projection:unknown}>;invalidLimitStatus:number}>};
 expect(receipt.status).toBe('research-observed');expect(receipt.qualification).toBe(false);
 const hash=(name:string)=>createHash('sha256').update(readFileSync(name)).digest('hex');
 expect(receipt.inputSha256['test/fixtures/pinned-ingress/gamification-read-lifecycle.mjs']).toBe(hash('test/fixtures/gamification-native/read-lifecycle.mjs'));
 expect(receipt.inputSha256['test/fixtures/pinned-ingress/gamification-projection.ts']).toBe(hash('src/admin/source-gamification-reads.ts'));
 for(const [id,[sha]] of Object.entries(GAMIFICATION_READ_IDENTITIES))expect(receipt.sourceIdentity.sourceFilesSha256[`src/app${id.slice(4)}/route.ts`]).toBe(sha);
 expect(receipt.observations.map(x=>x.phase)).toEqual(['cold','warm']);
 for(const [i,row] of receipt.observations.entries()){
  expect(row.beforeImport).toBe(Boolean(i));expect(row.driver).toBe('node:sqlite');expect(row.invalidLimitStatus).toBe(400);
  expect(Object.keys(row.cases).sort()).toEqual(['anomalies','badges','badges/earned','leaderboard','level']);
  for(const [name,item] of Object.entries(row.cases)){expect(item.status).toBe(200);expect(item.denied).toBe(401);expect(item.changedTables).toEqual(name==='badges'&&i===0?['badge_definitions']:[]);}
  expect(row.cases.badges).toMatchObject({definitionsBefore:i?23:0,definitionsAfter:23,projection:{count:23}});
  expect(row.cases.anomalies?.projection).toEqual({count:0});expect(row.cases['badges/earned']?.projection).toEqual({count:0});
  expect(row.cases.level?.projection).toEqual({totalXp:42,currentLevel:1,currentStreak:0,longestStreak:0});expect(row.cases.leaderboard?.projection).toEqual({count:1});
  expect(JSON.stringify(row)).not.toContain('fixture-private');
 }
});

const failure=process.env.GAMIFICATION_READ_FAILURE_EVIDENCE;
test.skipIf(!failure)('controlled native storage errors propagate without mutating sampled tables and then recover',()=>{
 const result=JSON.parse(readFileSync(failure!,'utf8')) as {status:string;qualification:boolean;driver:string;inputSha256:Record<string,string>;cases:Record<string,{status:number|null;threw:boolean;leaked:boolean;faultCalls:number;recoveredStatus:number;unchanged:boolean;recoveryUnchanged:boolean}>};
 expect(result.status).toBe('research-observed');expect(result.qualification).toBe(false);expect(result.driver).toBe('node:sqlite');
 expect(result.inputSha256['test/fixtures/pinned-ingress/gamification-read-failure.mjs']).toBe(createHash('sha256').update(readFileSync('test/fixtures/gamification-native/read-failure.mjs')).digest('hex'));
 expect(Object.keys(result.cases).sort()).toEqual(['anomalies','badges','badges/earned','leaderboard','level']);
 for(const row of Object.values(result.cases)){expect(row.status).toBeNull();expect(row.threw).toBe(true);expect(row.leaked).toBe(true);expect(row.faultCalls).toBeGreaterThan(0);expect(row.recoveredStatus).toBe(200);expect(row.unchanged).toBe(true);expect(row.recoveryUnchanged).toBe(true);}
 expect(JSON.stringify(result.cases)).not.toContain('fixture-private');
});
