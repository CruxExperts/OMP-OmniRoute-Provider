import { test, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

// The private isolated producer output is supplied explicitly; it is not release eligibility.
const evidence=process.env.SQLITE_READ_WAVE_EVIDENCE;
test.skipIf(!evidence)('cold and warm native observations preserve route-specific outcomes without private values',()=>{
 const artifact=JSON.parse(readFileSync(evidence!,'utf8')) as {status:string;qualification:boolean;inputSha256:Record<string,string>;observations:Array<{phase:string;driver:string;countsUnchanged:boolean;cases:Record<string,Record<string,unknown>>}>};
 expect(artifact.status).toBe('research-observed');expect(artifact.qualification).toBe(false);
 const hash=(name:string)=>createHash('sha256').update(readFileSync(name)).digest('hex');
 expect(artifact.inputSha256['test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs']).toBe(hash('test/fixtures/sqlite-read-native/lifecycle.mjs'));
 expect(artifact.inputSha256['test/fixtures/pinned-ingress/sqlite-read-projection.ts']).toBe(hash('src/admin/source-sqlite-settings-usage-reads.ts'));
 expect(artifact.observations.map(row=>row.phase)).toEqual(['cold','warm']);
 for(const row of artifact.observations){
  expect(row.driver).toBe('node:sqlite');expect(row.countsUnchanged).toBe(true);
  expect(Object.keys(row.cases).sort()).toEqual(['database','dates','filters','pii','utilization','wakeups']);
  expect(row.cases.dates).toMatchObject({status:200,range:'all'});
  expect(row.cases.filters).toMatchObject({status:200,containsFixtureProvider:true});
  expect(row.cases.utilization).toMatchObject({status:200,invalidStatus:400,range:'24h',handlerAuth:'central-only'});
  expect(row.cases.wakeups).toMatchObject({status:200,tasks:0,runs:0});
  expect(row.cases.pii?.status).toBe(200);
  expect(row.cases.database).toMatchObject({status:200,denied:401,cacheObject:true,projection:{sectionCount:6}});
  expect(row.cases.dates?.projection).toMatchObject({rowCount:1,dateSpecified:false});
  expect(row.cases.filters?.projection).toMatchObject({providerCount:1});
  expect(row.cases.utilization?.projection).toMatchObject({timeRange:'24h',rowCount:row.phase==='cold'?1:0,providerCount:row.phase==='cold'?1:0});
  expect(row.cases.wakeups?.projection).toEqual({taskCount:0,runCount:0});
  expect(row.cases.pii?.projection).toMatchObject({availableTypeCount:23,customPatternCount:0});
  for(const marker of ['fixture-private','fixture-provider','fixture-model','fixture-key','fixture-connection'])expect(JSON.stringify(row.cases)).not.toContain(marker);
 }
});
