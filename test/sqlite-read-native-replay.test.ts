import { afterEach, expect, test } from 'bun:test';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { replaySqliteReadNative, stageSqliteReadNative, validateSqliteReadNativeReceipt } from '../scripts/sqlite-read-native-replay.ts';

const temps:string[]=[];
afterEach(()=>{for(const path of temps.splice(0))rmSync(path,{recursive:true,force:true});});
function parent(){const value=mkdtempSync(resolve(tmpdir(),'sqlite-wave-stage-test-'));temps.push(value);return value;}

test('native and fault lanes stage distinct exact input closures without touching the source',()=>{
 const dir=parent();const native=stageSqliteReadNative(process.cwd(),dir,'native'),failure=stageSqliteReadNative(process.cwd(),dir,'failure');
 const read=(path:string)=>JSON.parse(readFileSync(resolve(path,'test/pinned-ingress.test.ts.inputs.json'),'utf8')) as {files:string[]};
 const a=read(native.stage).files,b=read(failure.stage).files;
 expect(a).toContain('test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs');
 expect(a).toContain('test/fixtures/pinned-ingress/sqlite-read-projection.ts');
 expect(a).not.toContain('test/fixtures/pinned-ingress/sqlite-read-native-failure.mjs');
 expect(b).toContain('test/fixtures/pinned-ingress/sqlite-read-native-failure.mjs');
 expect(()=>stageSqliteReadNative(process.cwd(),dir,'native')).toThrow();
});

test('replay refuses missing approved absolute inputs before staging',()=>{
 const previous=process.env.PINNED_INGRESS_NODE;delete process.env.PINNED_INGRESS_NODE;
 try{expect(()=>replaySqliteReadNative(process.cwd())).toThrow('PINNED_INGRESS_NODE');}finally{if(previous!==undefined)process.env.PINNED_INGRESS_NODE=previous;}
});

const nativePath=process.env.SQLITE_READ_WAVE_EVIDENCE, failurePath=process.env.SQLITE_READ_FAILURE_EVIDENCE;
test.skipIf(!nativePath||!failurePath)('captured real native and fault receipts validate against their exact staged inputs',()=>{
 const dir=parent();
 for(const [lane,path] of [['native',nativePath!],['failure',failurePath!]] as const){
  const {stage}=stageSqliteReadNative(process.cwd(),dir,lane),data=JSON.parse(readFileSync(path,'utf8'));
  expect(()=>validateSqliteReadNativeReceipt(data,stage,lane)).not.toThrow();
  const changed=structuredClone(data);changed.inputSha256['test/pinned-ingress.test.ts']='0'.repeat(64);
  expect(()=>validateSqliteReadNativeReceipt(changed,stage,lane)).toThrow('input identity mismatch');
 }
});

test.skipIf(!nativePath||!failurePath)('orchestration runs both staged lanes sequentially and removes successful scratch',()=>{
 const dir=parent(),bin=resolve(dir,'bin');mkdirSync(bin);const python=resolve(bin,'python3');
 writeFileSync(python,`#!/bin/sh
set -eu
out=""
while [ "$#" -gt 0 ]; do if [ "$1" = --output-dir ]; then shift; out="$1"; fi; shift; done
run="$out/ingress-run-0123456789ab"
mkdir -p "$run/export"
case "$out" in */native-runs) cp "$SQLITE_READ_WAVE_EVIDENCE" "$run/export/sqlite-read-native.json" ;; */failure-runs) cp "$SQLITE_READ_FAILURE_EVIDENCE" "$run/export/sqlite-read-native-failure.json"; printf '%s\\n' '[API_AUTH_GUARD] isAuthRequired failed, defaulting to true:' > "$run/sqlite-read-native-failure.private" ;; *) exit 1 ;; esac
printf '{"output":"%s","exitCode":0,"researchOnly":true,"scenario":"actual-core-cold-warm"}\\n' "$run"
`);chmodSync(python,0o700);
 const keys=['PATH','TMPDIR','PINNED_INGRESS_NODE','PINNED_INGRESS_ARCHIVE','PINNED_INGRESS_DEPENDENCIES','PINNED_INGRESS_BWRAP'] as const,old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{process.env.PATH=`${bin}:${old.PATH}`;process.env.TMPDIR=dir;for(const key of keys.slice(2))process.env[key]='/fixture/approved';
  const output=replaySqliteReadNative(process.cwd());expect(output.native).toEqual(JSON.parse(readFileSync(nativePath!,'utf8')));expect(output.failure).toEqual(JSON.parse(readFileSync(failurePath!,'utf8')));
  expect(readdirSync(dir).filter(name=>name.startsWith('sqlite-read-native-replay-'))).toEqual([]);
 }finally{for(const key of keys){const value=old[key];if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});

test('failed dispatch remains private, sanitized, and is not replayed',()=>{
 const dir=parent(),bin=resolve(dir,'bin');mkdirSync(bin);const python=resolve(bin,'python3');writeFileSync(python,'#!/bin/sh\nprintf private-detail >&2\nexit 7\n');chmodSync(python,0o700);
 const keys=['PATH','TMPDIR','PINNED_INGRESS_NODE','PINNED_INGRESS_ARCHIVE','PINNED_INGRESS_DEPENDENCIES','PINNED_INGRESS_BWRAP'] as const,old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{process.env.PATH=`${bin}:${old.PATH}`;process.env.TMPDIR=dir;for(const key of keys.slice(2))process.env[key]='/fixture/approved';
  let failure:unknown;try{replaySqliteReadNative(process.cwd());}catch(error){failure=error;}
  expect(failure).toBeInstanceOf(Error);const result=failure as Error & {workspace:string};expect(result.message).toBe('SQLite native replay failed; its private workspace was retained');expect(result.message).not.toContain('private-detail');expect(existsSync(result.workspace)).toBe(true);expect(readdirSync(result.workspace).sort()).toEqual(['native','native-runs']);
 }finally{for(const key of keys){const value=old[key];if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});
