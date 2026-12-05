import {afterAll,expect,test} from 'bun:test';
import {chmodSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {tmpdir} from 'node:os';
import {operationContractTemplate,operationEvidenceBinding,validateHealthIngressEvidence} from '../scripts/generate-contracts.ts';
import {KEY_TEMPLATE_NATIVE_SHA256,KEY_TEMPLATE_INGRESS_SHA256,validateKeyTemplateReferences} from '../scripts/key-template-evidence.ts';
import {replayKeyTemplateImage,replayKeyTemplateNative,stageKeyTemplateNative} from '../scripts/key-template-replay.ts';
import {keyTemplateImageProducer} from '../scripts/key-template-image-stage.ts';
import {keyTemplateReadContract,keyTemplateWriteContract,supportedKeyTemplateIdentity} from '../src/admin/source-key-templates.ts';
const root = process.cwd();
const stateDirectory = resolve(root, '.agents/state');
mkdirSync(stateDirectory, {recursive: true, mode: 0o700});
const dir = mkdtempSync(resolve(stateDirectory, 'key-template-test-'));
afterAll(()=>rmSync(dir,{recursive:true,force:true}));
const ids=['GET /api/key-templates','GET /api/key-templates/{id}','GET /api/keys/{id}/template-policy','POST /api/key-templates','PATCH /api/key-templates/{id}'];
const contract=(id:string)=>(id.startsWith('GET ')?keyTemplateReadContract:keyTemplateWriteContract)(id,operationContractTemplate(id) as never);
const effect={artifact:`provenance/qualification/key-template-native-${KEY_TEMPLATE_NATIVE_SHA256}.json`,sha256:KEY_TEMPLATE_NATIVE_SHA256},ingress={artifact:`provenance/qualification/ingress-${KEY_TEMPLATE_INGRESS_SHA256}.json`,sha256:KEY_TEMPLATE_INGRESS_SHA256};
const cases:Record<string,unknown>={
 'GET /api/key-templates':{before:{rows:1},after:{rows:1},result:{status:200,body:{templates:1,unreadable:0}}},
 'GET /api/key-templates/{id}':{before:{rows:1},after:{rows:1},result:{status:200,body:{revision:1,referenceIssues:0,modelAccessMode:'all'}}},
 'GET /api/keys/{id}/template-policy':{before:{keys:1},after:{keys:1},result:{status:200,body:{warningCodes:['KEY_DISABLED','KEY_REVOKED'],referenceIssueCodes:['CONNECTION_NOT_FOUND'],privateFieldsExcluded:true}}},
 'POST /api/key-templates':{before:{rows:0},after:{rows:1},result:{status:201,body:{revision:1,backupCompletion:'unknown'}}},
 'PATCH /api/key-templates/{id}':{before:{revision:1},after:{revision:2},result:{status:200,body:{revision:2,backupCompletion:'unknown'}}},
};
test('each supported route binds the refreshed native, stock image, and direct observation',()=>{
 for(const [i,id] of ids.entries()){const path=resolve(dir,`${i}.json`),binding=operationEvidenceBinding(id,contract(id));writeFileSync(path,JSON.stringify({operationId:id,observation:cases[id]}));const rel=relative(root,path);
  expect(()=>validateKeyTemplateReferences(effect,ingress,id,binding,rel,root)).not.toThrow();
  expect(()=>validateHealthIngressEvidence(ingress,binding,id,[id.startsWith('POST ')?'201':'200'],{contract:contract(id),directOutcomePath:rel,nativeReference:effect})).not.toThrow();
  expect(()=>validateKeyTemplateReferences({...effect,sha256:'0'.repeat(64)},ingress,id,binding,rel,root)).toThrow();
  writeFileSync(path,JSON.stringify({operationId:id,observation:{...cases[id] as object,after:{}}}));expect(()=>validateKeyTemplateReferences(effect,ingress,id,binding,rel,root)).toThrow();
 }
 expect(supportedKeyTemplateIdentity('DELETE /api/key-templates/{id}')).toBeUndefined();
});
test('fresh qualification rejects incomplete groups before any producer dispatch',async()=>{
 const {verifyFreshKeyTemplates}=await import('../scripts/key-template-fresh.ts');expect(verifyFreshKeyTemplates([],root)).toBe(0);expect(()=>verifyFreshKeyTemplates([{operationId:ids[0],status:'verified'}],root)).toThrow('Incomplete');
});
test('derived image producer rejects changed shared owner and driver',()=>{
 const fixture=resolve(dir,'producer-inputs');mkdirSync(resolve(fixture,'scripts'),{recursive:true});mkdirSync(resolve(fixture,'test/fixtures/official-image'),{recursive:true});
 const owner=readFileSync('scripts/official-image-ingress.py'),driver=readFileSync('test/fixtures/official-image/key-templates.mjs');
 const ownerPath=resolve(fixture,'scripts/official-image-ingress.py'),driverPath=resolve(fixture,'test/fixtures/official-image/key-templates.mjs');
 writeFileSync(ownerPath,owner);writeFileSync(driverPath,driver);expect(keyTemplateImageProducer(fixture)).toEqual(keyTemplateImageProducer(root));
 writeFileSync(ownerPath,Buffer.concat([owner,Buffer.from('\n')]));expect(()=>keyTemplateImageProducer(fixture)).toThrow();writeFileSync(ownerPath,owner);
 writeFileSync(driverPath,Buffer.concat([driver,Buffer.from('\n')]));expect(()=>keyTemplateImageProducer(fixture)).toThrow();
});
test('portable replay stages exact producer and validates captured results before cleanup',()=>{
 const {stage}=stageKeyTemplateNative(root,dir);expect(readFileSync(resolve(stage,'test/fixtures/pinned-ingress/key-template-native-lifecycle.mjs')).equals(readFileSync('test/fixtures/key-template-native/lifecycle.mjs'))).toBe(true);
 const bin=resolve(dir,'bin');mkdirSync(bin);const python=resolve(bin,'python3');writeFileSync(python,`#!/bin/sh
set -eu
out=""; mode=native
while [ "$#" -gt 0 ]; do if [ "$1" = --output-dir ]; then shift; out="$1"; fi; if [ "$1" = --profile ]; then mode=image; fi; shift; done
if [ "$mode" = image ]; then mkdir -p "$out"; cp "$FIXTURE_CTRL" "$out/controller.json"; cp "$FIXTURE_RESULT" "$out/result.json"; printf '{"profile":"key-templates","completed":true}\\n'; else run="$out/ingress-run-0123456789ab"; mkdir -p "$run/export"; cp "$FIXTURE_NATIVE" "$run/export/key-template-native.json"; printf '{"output":"%s","exitCode":0,"researchOnly":true,"scenario":"actual-core-cold-warm"}\\n' "$run"; fi
`);chmodSync(python,0o700);
 const keys=['PATH','TMPDIR','PINNED_INGRESS_NODE','PINNED_INGRESS_ARCHIVE','PINNED_INGRESS_DEPENDENCIES','PINNED_INGRESS_BWRAP','PINNED_INGRESS_PODMAN','FIXTURE_NATIVE','FIXTURE_CTRL','FIXTURE_RESULT'] as const,old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{process.env.PATH=`${bin}:${old.PATH}`;process.env.TMPDIR=dir;for(const key of keys.slice(2,7))process.env[key]='/fixture/approved';process.env.FIXTURE_NATIVE=resolve(effect.artifact);process.env.FIXTURE_CTRL=resolve('provenance/qualification/key-template-image-controller-ccef44c620667730b19aefc8a97022a8b319fc7235558bd52f05d74d08f080ec.json');process.env.FIXTURE_RESULT=resolve('provenance/qualification/key-template-image-result-cb379a01d4927b5fca2d973fcca86493e0e0c26ee6c8472f98ba9eb82ac46069.json');
  expect(replayKeyTemplateNative(root,operationEvidenceBinding(ids[0]!,contract(ids[0]!)),ids[0]!)).toEqual(JSON.parse(readFileSync(effect.artifact,'utf8')));const image=replayKeyTemplateImage(root);expect(image.resultBytes.equals(readFileSync(process.env.FIXTURE_RESULT))).toBe(true);expect(readdirSync(dir).filter(x=>x.startsWith('key-template-native-replay-')||x.startsWith('key-template-image-replay-'))).toEqual([]);
 }finally{for(const key of keys){const value=old[key];if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});
