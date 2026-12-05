import { afterEach, expect, test } from 'bun:test';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { replayGamificationRead, replayGamificationReadImage, stageGamificationRead } from '../scripts/gamification-read-replay.ts';

const temps:string[]=[];
afterEach(()=>{for(const path of temps.splice(0))rmSync(path,{recursive:true,force:true});});
function parent(){const value=mkdtempSync(resolve(tmpdir(),'gamification-stage-test-'));temps.push(value);return value;}

test('native and fault lanes stage distinct exact input closures without touching the source',()=>{
 const dir=parent();const native=stageGamificationRead(process.cwd(),dir,'native'),failure=stageGamificationRead(process.cwd(),dir,'failure');
 const read=(path:string)=>JSON.parse(readFileSync(resolve(path,'test/pinned-ingress.test.ts.inputs.json'),'utf8')) as {files:string[]};
 const a=read(native.stage).files,b=read(failure.stage).files;
 expect(a).toContain('test/fixtures/pinned-ingress/gamification-read-lifecycle.mjs');
 expect(a).toContain('test/fixtures/pinned-ingress/gamification-projection.ts');
 expect(a).not.toContain('test/fixtures/pinned-ingress/gamification-read-failure.mjs');
 expect(b).toContain('test/fixtures/pinned-ingress/gamification-read-failure.mjs');
 expect(()=>stageGamificationRead(process.cwd(),dir,'native')).toThrow();
});

test('replay refuses missing approved absolute inputs before staging',()=>{
 const previous=process.env.PINNED_INGRESS_NODE;delete process.env.PINNED_INGRESS_NODE;
 try{expect(()=>replayGamificationRead(process.cwd())).toThrow('PINNED_INGRESS_NODE');}finally{if(previous!==undefined)process.env.PINNED_INGRESS_NODE=previous;}
});

const nativePath=process.env.GAMIFICATION_READ_NATIVE_EVIDENCE, failurePath=process.env.GAMIFICATION_READ_FAILURE_EVIDENCE;
test.skipIf(!nativePath||!failurePath)('captured real native and fault receipts validate against their exact staged inputs',()=>{
 const dir=parent();
 for(const [lane,path] of [['native',nativePath!],['failure',failurePath!]] as const){
  const {stage}=stageGamificationRead(process.cwd(),dir,lane),data=JSON.parse(readFileSync(path,'utf8'));
  expect(data.status).toBe('research-observed');expect(data.qualification).toBe(false);expect(stage).toBeTruthy();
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
case "$out" in */native-runs) cp "$GAMIFICATION_READ_NATIVE_EVIDENCE" "$run/export/gamification-read-native.json" ;; */failure-runs) cp "$GAMIFICATION_READ_FAILURE_EVIDENCE" "$run/export/gamification-read-failure.json" ;; *) exit 1 ;; esac
printf '{"output":"%s","exitCode":0,"researchOnly":true,"scenario":"actual-core-cold-warm"}\\n' "$run"
`);chmodSync(python,0o700);
 const keys=['PATH','TMPDIR','PINNED_INGRESS_NODE','PINNED_INGRESS_ARCHIVE','PINNED_INGRESS_DEPENDENCIES','PINNED_INGRESS_BWRAP'] as const,old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{process.env.PATH=`${bin}:${old.PATH}`;process.env.TMPDIR=dir;for(const key of keys.slice(2))process.env[key]='/fixture/approved';
  const output=replayGamificationRead(process.cwd());expect(output.native).toEqual(JSON.parse(readFileSync(nativePath!,'utf8')));expect(output.failure).toEqual(JSON.parse(readFileSync(failurePath!,'utf8')));
  expect(readdirSync(dir).filter(name=>name.startsWith('gamification-read-replay-'))).toEqual([]);
 }finally{for(const key of keys){const value=old[key];if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});

test('failed dispatch remains private, sanitized, and is not replayed',()=>{
 const dir=parent(),bin=resolve(dir,'bin');mkdirSync(bin);const python=resolve(bin,'python3');writeFileSync(python,'#!/bin/sh\nprintf private-detail >&2\nexit 7\n');chmodSync(python,0o700);
 const keys=['PATH','TMPDIR','PINNED_INGRESS_NODE','PINNED_INGRESS_ARCHIVE','PINNED_INGRESS_DEPENDENCIES','PINNED_INGRESS_BWRAP'] as const,old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{process.env.PATH=`${bin}:${old.PATH}`;process.env.TMPDIR=dir;for(const key of keys.slice(2))process.env[key]='/fixture/approved';
  let failure:unknown;try{replayGamificationRead(process.cwd());}catch(error){failure=error;}
  expect(failure).toBeInstanceOf(Error);const result=failure as Error & {workspace:string};expect(result.message).toBe('Gamification replay failed; its private workspace was retained');expect(result.message).not.toContain('private-detail');expect(existsSync(result.workspace)).toBe(true);expect(readdirSync(result.workspace).sort()).toEqual(['native','native-runs']);
 }finally{for(const key of keys){const value=old[key];if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});

test('image replay validates retained producer output and cleans its scratch',()=>{
 const dir=parent(),bin=resolve(dir,'bin');mkdirSync(bin);const python=resolve(bin,'python3');
 const controller=resolve(process.cwd(),'provenance/qualification/gamification-read-controller-a6da7a9f3a8649c97cae731147ed7170e09b8062ec0aec062d80176606db36bc.json');
 const result=resolve(process.cwd(),'provenance/qualification/gamification-read-http-753d6304e396b644f9cc93bc869e582281178ee32d6f0acd3377659c85b983af.json');
 writeFileSync(python,`#!/bin/sh
set -eu
out=""
while [ "$#" -gt 0 ]; do if [ "$1" = --output-dir ]; then shift; out="$1"; fi; shift; done
mkdir -p "$out"
cp "$GAMIFICATION_TEST_CONTROLLER" "$out/controller.json"
cp "$GAMIFICATION_TEST_RESULT" "$out/result.json"
printf '{"profile":"sqlite-read","completed":true}\\n'
`);chmodSync(python,0o700);
 const keys=['PATH','TMPDIR','PINNED_INGRESS_PODMAN','GAMIFICATION_TEST_CONTROLLER','GAMIFICATION_TEST_RESULT'] as const,old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{process.env.PATH=`${bin}:${old.PATH}`;process.env.TMPDIR=dir;process.env.PINNED_INGRESS_PODMAN='/fixture/approved';process.env.GAMIFICATION_TEST_CONTROLLER=controller;process.env.GAMIFICATION_TEST_RESULT=result;
  const output=replayGamificationReadImage(process.cwd(),'provenance/qualification/gamification-read-native-d8b9c3a4f9b0a627cb3c8b3d3010239e90429c78afb3e7905f91506f63289450.json');
  expect(output.controller).toEqual(JSON.parse(readFileSync(controller,'utf8')));expect(output.resultBytes.equals(readFileSync(result))).toBe(true);
  expect(readdirSync(dir).filter(name=>name.startsWith('gamification-image-replay-'))).toEqual([]);
 }finally{for(const key of keys){const value=old[key];if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});
