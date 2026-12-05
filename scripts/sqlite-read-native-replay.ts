/** Replay source-bound SQLite read research in two disposable isolated lanes. */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { SQLITE_READ_IDENTITIES } from '../src/admin/source-sqlite-settings-usage-reads.ts';

type Obj = Record<string, unknown>;
const hash = (data: Uint8Array): string => createHash('sha256').update(data).digest('hex');
function requireReplay(value: unknown, message: string): asserts value { if (!value) throw new Error(`SQLite native replay: ${message}`); }
function object(value: unknown): Obj { requireReplay(value && typeof value === 'object' && !Array.isArray(value), 'invalid object'); return value as Obj; }
function safeFile(root: string, name: string, limit = 32_000_000): string {
 requireReplay(!isAbsolute(name) && !name.includes('\\') && name.split('/').every(part => part && part !== '.' && part !== '..'), 'invalid input path');
 const target = resolve(root, name), rel = relative(root, target), info = lstatSync(target);
 requireReplay(rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel) && info.isFile() && !info.isSymbolicLink() && realpathSync(target) === target && info.size <= limit, 'invalid input file');
 return target;
}
const expected = {
 native: {script:'4f9c01f7d9d930dac9c80c16d4a28595ed6c1f9ba478dc26ffe062a4199afd6f', declaration:'1e986a01eae1bb5a7c68fff2a5d6144a06e29bf298d3109f0face537cdc29b08'},
 failure: {script:'b6d0628eb437f85b5c10650f8e01f2fba1b56c62e4266e5bd6809dba0bb08308', declaration:'5730b72053621d0247f07c466d20a614ffae7895294d79c4ce68a0052aadc9f2'},
} as const;
const names = ['database','dates','filters','pii','utilization','wakeups'] as const;
const tableNames: Readonly<Record<string, readonly string[]>> = {
 dates:['usage_history','daily_usage_summary','hourly_usage_summary','key_value'], filters:['call_logs','api_keys','key_value'],
 utilization:['quota_snapshots','provider_connections'], wakeups:['codex_wakeup_tasks','codex_wakeup_runs','key_value'], pii:['key_value'], database:['key_value'],
};
function same(a: unknown,b: unknown): boolean { return JSON.stringify(a) === JSON.stringify(b); }

/** Validate staged identity and the bounded, non-secret observations before returning them. */
export function validateSqliteReadNativeReceipt(receipt: unknown, stage: string, lane: keyof typeof expected): void {
 const data=object(receipt), inputs=object(data.inputSha256), source=object(data.sourceIdentity);
 requireReplay(data.status==='research-observed' && data.qualification===false, 'invalid receipt identity');
 const declaration=object(JSON.parse(readFileSync(safeFile(stage,'test/pinned-ingress.test.ts.inputs.json'),'utf8')));
 requireReplay(declaration.schemaVersion===1 && Array.isArray(declaration.files) && declaration.files.every(item=>typeof item==='string'), 'invalid staged declaration');
 const paths=['test/pinned-ingress.test.ts','test/pinned-ingress.test.ts.inputs.json',...(declaration.files as string[])];
 requireReplay(new Set(paths).size===paths.length && same(Object.keys(inputs).sort(),[...paths].sort()), 'receipt input closure mismatch');
 for (const name of paths) requireReplay(inputs[name]===hash(readFileSync(safeFile(stage,name))), 'receipt input identity mismatch');
 if(lane==='failure') {
  requireReplay(data.driver==='node:sqlite' && source.coreOriginalSha256==='f4954e5cd92c411f376f0a120aedea6c4b34b327cda321ef83bd4f2677387c6e' && source.coreExecutedSha256==='ea15d25f00368779143e4404408a5b6e271c7db3529c2f5507c25d98e24c9ae5','fault source identity');
  const cases=object(data.cases);requireReplay(same(Object.keys(cases).sort(),names),'fault cases');
  for(const name of names){const row=object(cases[name]);requireReplay(row.status===500&&row.threw===false&&typeof row.faultCalls==='number'&&Number.isSafeInteger(row.faultCalls)&&row.faultCalls>0&&row.leaked===(name==='dates')&&row.errorKind===(name==='dates'?'leaked-marker':'source-error')&&row.recoveredStatus===200&&row.unchanged===true&&row.recoveryUnchanged===true&&same(row.tables,tableNames[name]),'fault observation mismatch');}
  return;
 }
 const files=object(source.sourceFilesSha256);
 for(const [id,identity] of Object.entries(SQLITE_READ_IDENTITIES)) requireReplay(files[`src/app${id.slice(4)}/route.ts`]===identity[0], 'route source identity mismatch');
 requireReplay(Array.isArray(data.observations)&&data.observations.length===2,'native phases missing');
 for(const [index,value] of data.observations.entries()){
  const row=object(value), cases=object(row.cases);requireReplay(row.phase===(index?'warm':'cold')&&row.beforeImport===Boolean(index)&&row.afterImport===true&&row.driver==='node:sqlite'&&row.countsUnchanged===true&&same(Object.keys(cases).sort(),names),'native observation mismatch');
  for(const name of names)requireReplay(object(cases[name]).status===200,'native route failed');
  const dates=object(cases.dates),filters=object(cases.filters),util=object(cases.utilization),wakeups=object(cases.wakeups),pii=object(cases.pii),database=object(cases.database);
  requireReplay(dates.range==='all'&&dates.rows===1&&filters.providerCount===1&&filters.containsFixtureProvider===true&&util.invalidStatus===400&&util.range==='24h'&&util.points===(index?0:1)&&util.handlerAuth==='central-only'&&wakeups.tasks===0&&wakeups.runs===0&&pii.types===23&&pii.customPatterns===0&&database.denied===401&&database.cacheObject===true,'native case mismatch');
  requireReplay(same(object(dates.projection),{rowCount:1,dateSpecified:false})&&same(object(filters.projection),{providerCount:1,modelCount:1,accountCount:1,apiKeyCount:1,configuredKeyCount:0})&&same(object(util.projection),{timeRange:'24h',bucketSizeMinutes:10,providerCount:index?0:1,rowCount:index?0:1})&&same(object(wakeups.projection),{taskCount:0,runCount:0})&&same(object(pii.projection),{requestMaskingEnabled:false,responseSanitizationEnabled:false,availableTypeCount:23,enabledTypeCount:null,customPatternCount:0})&&same(object(database.projection),{sectionCount:6}),'native projection mismatch');
 }
}

/** Prepare a fresh lane from the repository declaration; never mutate the source tree. */
export function stageSqliteReadNative(root: string, parent: string, lane: keyof typeof expected): {stage: string; output: string} {
 requireReplay(lane==='native'||lane==='failure','invalid lane');
 const stage=resolve(parent,lane),output=resolve(parent,`${lane}-runs`);mkdirSync(stage,{mode:0o700});mkdirSync(output,{mode:0o700});
 const declaration=object(JSON.parse(readFileSync(safeFile(root,'test/pinned-ingress.test.ts.inputs.json'),'utf8')));
 requireReplay(declaration.schemaVersion===1&&Array.isArray(declaration.files)&&declaration.files.every(x=>typeof x==='string'),'invalid input declaration');
 const paths=['test/pinned-ingress.test.ts','test/pinned-ingress.test.ts.inputs.json',...(declaration.files as string[])];requireReplay(new Set(paths).size===paths.length,'duplicate staged input');
 for(const name of paths){const target=resolve(stage,name);const source=safeFile(root,name);mkdirSync(resolve(target,'..'),{recursive:true,mode:0o700});copyFileSync(source,target);}
 const target=resolve(stage,'test/fixtures/pinned-ingress');
 for(const [source,name] of [['test/fixtures/sqlite-read-native/lifecycle.mjs','sqlite-read-native-lifecycle.mjs'],['src/admin/source-sqlite-settings-usage-reads.ts','sqlite-read-projection.ts'],...(lane==='failure'?[['test/fixtures/sqlite-read-native/failure.mjs','sqlite-read-native-failure.mjs']]:[])]) copyFileSync(safeFile(root,source!),resolve(target,name!));
 for(const patch of ['test/fixtures/sqlite-read-native/owner.patch',...(lane==='failure'?['test/fixtures/sqlite-read-native/failure.patch']:[])]) execFileSync('patch',['--batch','--forward','-p1','-i',safeFile(root,patch)],{cwd:stage,stdio:'ignore',timeout:120_000});
 requireReplay(hash(readFileSync(safeFile(stage,'scripts/pinned-ingress.py')))===expected[lane].script&&hash(readFileSync(safeFile(stage,'test/pinned-ingress.test.ts.inputs.json')))===expected[lane].declaration,'staged owner identity mismatch');
 return {stage,output};
}

/** Fresh native and fault observations; on any failure the private workspace is retained. */
export function replaySqliteReadNative(root: string): {native: unknown; failure: unknown} {
 const resolved=realpathSync(root);requireReplay(isAbsolute(root)&&resolved===root,'invalid repository root');
 const env=['PINNED_INGRESS_NODE','PINNED_INGRESS_ARCHIVE','PINNED_INGRESS_DEPENDENCIES','PINNED_INGRESS_BWRAP'].map(name=>{const value=process.env[name];requireReplay(value&&isAbsolute(value),`requires absolute ${name}`);return value;});
 const parent=mkdtempSync(resolve(realpathSync(tmpdir()),'sqlite-read-native-replay-'));
 try{
  const receipts:Partial<Record<keyof typeof expected,unknown>>={};
  for(const lane of ['native','failure'] as const){
   const {stage,output}=stageSqliteReadNative(resolved,parent,lane);
   const text=execFileSync('python3',[safeFile(stage,'scripts/pinned-ingress.py'),'--real-core','--node',env[0]!, '--source-archive',env[1]!, '--dependency-dir',env[2]!, '--bwrap',env[3]!, '--output-dir',output],{cwd:stage,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900_000,maxBuffer:1024*1024});
   const result=object(JSON.parse(text));const run=result.output;
   requireReplay(result.exitCode===0&&result.researchOnly===true&&result.scenario==='actual-core-cold-warm'&&typeof run==='string'&&/^ingress-run-[a-f0-9]{12}$/.test(relative(output,run))&&realpathSync(run)===run,'invalid producer result');
   const path=lane==='native'?'export/sqlite-read-native.json':'export/sqlite-read-native-failure.json';
   const receipt:unknown=JSON.parse(readFileSync(safeFile(run,path,2_000_000),'utf8'));validateSqliteReadNativeReceipt(receipt,stage,lane);
   if(lane==='failure')requireReplay(readFileSync(safeFile(run,'sqlite-read-native-failure.private',2_000_000),'utf8').includes('[API_AUTH_GUARD] isAuthRequired failed, defaulting to true:'),'auth fallback missing');
   receipts[lane]=receipt;
  }
  rmSync(parent,{recursive:true,force:true});
  return {native:receipts.native,failure:receipts.failure};
 }catch {
  const failure=new Error('SQLite native replay failed; its private workspace was retained');
  Object.defineProperty(failure,'workspace',{value:parent,enumerable:false});throw failure;
 }
}
