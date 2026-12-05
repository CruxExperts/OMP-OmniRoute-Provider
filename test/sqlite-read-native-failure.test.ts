import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const evidence=process.env.SQLITE_READ_FAILURE_EVIDENCE;
test.skipIf(!evidence)('controlled native storage faults classify each route and preserve its sampled data',()=>{
 const result=JSON.parse(readFileSync(evidence!,'utf8')) as {status:string;qualification:boolean;driver:string;sourceIdentity:{coreOriginalSha256:string;coreExecutedSha256:string};inputSha256:Record<string,string>;cases:Record<string,{status:number|null;threw:boolean;faultCalls:number;leaked:boolean;errorKind:string;recoveredStatus:number;tables:string[];unchanged:boolean;recoveryUnchanged:boolean}>};
 expect(result.status).toBe('research-observed');expect(result.qualification).toBe(false);expect(result.driver).toBe('node:sqlite');
 expect(result.sourceIdentity).toEqual({coreOriginalSha256:'f4954e5cd92c411f376f0a120aedea6c4b34b327cda321ef83bd4f2677387c6e',coreExecutedSha256:'ea15d25f00368779143e4404408a5b6e271c7db3529c2f5507c25d98e24c9ae5'});
 expect(result.inputSha256['test/fixtures/pinned-ingress/sqlite-read-native-failure.mjs']).toBe(createHash('sha256').update(readFileSync('test/fixtures/sqlite-read-native/failure.mjs')).digest('hex'));
 expect(Object.keys(result.cases).sort()).toEqual(['database','dates','filters','pii','utilization','wakeups']);
 const tables:Record<string,string[]>={dates:['usage_history','daily_usage_summary','hourly_usage_summary','key_value'],filters:['call_logs','api_keys','key_value'],utilization:['quota_snapshots','provider_connections'],wakeups:['codex_wakeup_tasks','codex_wakeup_runs','key_value'],pii:['key_value'],database:['key_value']};
 for(const [name,row] of Object.entries(result.cases)){
  expect(row.status).toBe(500);expect(row.threw).toBe(false);expect(row.faultCalls).toBeGreaterThan(0);
  expect(row.leaked).toBe(name==='dates');expect(row.errorKind).toBe(name==='dates'?'leaked-marker':'source-error');expect(row.recoveredStatus).toBe(200);
  expect(row.tables).toEqual(tables[name]!);expect(row.unchanged).toBe(true);expect(row.recoveryUnchanged).toBe(true);
 }
});

const privateLog=process.env.SQLITE_READ_FAILURE_LOG;
test.skipIf(!privateLog)('authentication guard records its fail-closed settings fallback in the private log',()=>{
 const log=readFileSync(privateLog!,'utf8');
 expect(log).toContain('[API_AUTH_GUARD] isAuthRequired failed, defaulting to true:');
});
