import {afterAll,expect,test} from 'bun:test';
import {copyFileSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {releaseContentRejected} from '../scripts/export-release.ts';
import {stageSqliteReadNative} from '../scripts/sqlite-read-native-replay.ts';
import {validateSettingsStoreNative,validateSettingsStoreImage} from '../scripts/settings-store-replay.ts';
const root=process.cwd(),dir=mkdtempSync(resolve(tmpdir(),'settings-store-test-'));
afterAll(()=>rmSync(dir,{recursive:true,force:true}));
const nativePath='provenance/qualification/settings-store-native-4942cdc506a19eabb12c4316ca4f39534d551954b2e4b4a3561fb8281cfd86b9.json';
const controllerPath='provenance/qualification/settings-store-controller-e41923f09485ac7b527014519236e2a2cf69a3c73d9ffd7ad8fce98764f1dfc7.json';
const resultPath='provenance/qualification/settings-store-http-b484e9787b3589018981aac9943015dc10a5e0b4e13a6fb7299821d945aad083.json';
const nativeBytes=readFileSync(nativePath),controller=JSON.parse(readFileSync(controllerPath,'utf8')),resultBytes=readFileSync(resultPath);
test('native receipt binds all staged inputs and per-route cold and warm effects',()=>{
 const {stage}=stageSqliteReadNative(root,dir,'native');copyFileSync('test/fixtures/settings-store-native/lifecycle.mjs',resolve(stage,'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'));copyFileSync('src/admin/source-settings-store-reads.ts',resolve(stage,'test/fixtures/pinned-ingress/sqlite-read-projection.ts'));
 const receipt=JSON.parse(nativeBytes.toString());expect(()=>validateSettingsStoreNative(receipt,stage,root)).not.toThrow();receipt.observations[1].cases.qdrant.rowsUnchanged=false;expect(()=>validateSettingsStoreNative(receipt,stage,root)).toThrow();
});
test('the exporter exception binds only the exact reviewed receipt',()=>{
 expect(releaseContentRejected(nativePath,nativeBytes)).toBe(false);expect(releaseContentRejected(nativePath.replace('settings-store','different'),nativeBytes)).toBe(true);expect(releaseContentRejected(nativePath,Buffer.concat([nativeBytes,Buffer.from(' ')]))).toBe(true);
});
test('image evidence binds isolation, source, independent route effects and native projections',()=>{
 expect(()=>validateSettingsStoreImage(root,controller,resultBytes,nativeBytes)).not.toThrow();const bad=JSON.parse(resultBytes.toString());bad.cases.memory.readUnchanged=false;const bytes=Buffer.from(JSON.stringify(bad));const altered={...controller,resultSha256:createHash('sha256').update(bytes).digest('hex')};expect(()=>validateSettingsStoreImage(root,altered,bytes,nativeBytes)).toThrow();
});

test('portable replay adapters validate retained outputs and clean successful scratch',()=>{
 const {chmodSync,mkdirSync,readdirSync,writeFileSync}=require('node:fs') as typeof import('node:fs');
 const {replaySettingsStoreNative,replaySettingsStoreImage}=require('../scripts/settings-store-replay.ts') as typeof import('../scripts/settings-store-replay.ts');
 const bin=resolve(dir,'bin');mkdirSync(bin);const python=resolve(bin,'python3');
 writeFileSync(python,`#!/bin/sh
set -eu
out=""; mode="native"
while [ "$#" -gt 0 ]; do if [ "$1" = --output-dir ]; then shift; out="$1"; fi; if [ "$1" = --profile ]; then mode=image; fi; shift; done
if [ "$mode" = image ]; then
 mkdir -p "$out"; cp "$FIXTURE_CONTROLLER" "$out/controller.json"; cp "$FIXTURE_RESULT" "$out/result.json"; printf '{"profile":"sqlite-read","completed":true}\\n'
else
 run="$out/ingress-run-0123456789ab"; mkdir -p "$run/export"; cp "$FIXTURE_NATIVE" "$run/export/sqlite-read-native.json"; printf '{"output":"%s","exitCode":0,"researchOnly":true,"scenario":"actual-core-cold-warm"}\\n' "$run"
fi
`);chmodSync(python,0o700);
 const keys=['PATH','TMPDIR','PINNED_INGRESS_NODE','PINNED_INGRESS_ARCHIVE','PINNED_INGRESS_DEPENDENCIES','PINNED_INGRESS_BWRAP','PINNED_INGRESS_PODMAN','FIXTURE_NATIVE','FIXTURE_CONTROLLER','FIXTURE_RESULT'] as const,old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{process.env.PATH=`${bin}:${old.PATH}`;process.env.TMPDIR=dir;for(const key of keys.slice(2,7))process.env[key]='/fixture/approved';process.env.FIXTURE_NATIVE=resolve(nativePath);process.env.FIXTURE_CONTROLLER=resolve(controllerPath);process.env.FIXTURE_RESULT=resolve(resultPath);
  expect(replaySettingsStoreNative(root)).toEqual(JSON.parse(nativeBytes.toString()));const image=replaySettingsStoreImage(root,nativePath);expect(image.controller).toEqual(controller);expect(image.resultBytes.equals(resultBytes)).toBe(true);expect(readdirSync(dir).filter(x=>x.startsWith('settings-store-replay-')||x.startsWith('settings-store-image-'))).toEqual([]);
 }finally{for(const key of keys){const value=old[key];if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});
