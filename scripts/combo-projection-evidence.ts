/** Source-bound proof that the production projector saw actual seeded bodies. */
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {projectionDescriptor,projectionHarness} from './combo-projection-stage.ts';
import {validateComboExportNative,validateComboExportStock} from './combo-export-evidence.ts';
const hash=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex'),need=(v:unknown)=>{if(!v)throw Error('Invalid combo projection observation')};
const same=(a:unknown,b:unknown)=>canonicalizeJson(a)===canonicalizeJson(b),obj=(x:unknown):Record<string,any>=>{need(x&&typeof x==='object'&&!Array.isArray(x));return x as Record<string,any>};
export function validateComboProjectionNative(value:unknown,root:string,fixtureSha:string):void{
 const n=obj(value),inputs=obj(n.inputSha256);need(inputs['test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs']===fixtureSha);
 const normalized=structuredClone(n);normalized.inputSha256['test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs']=hash(readFileSync(resolve(root,'test/fixtures/combo-export-native/lifecycle.mjs')));validateComboExportNative(normalized,root);
 for(const r of n.observations){const x=obj(obj(r.cases).export);for(const mode of ['normal','filtered'])need(same(obj(x[mode]).projection,{versionMatched:true,comboCount:1,modelCount:mode==='normal'?2:1,freePresent:true,paidPresent:mode==='normal',privateDataAbsent:true}));}
}
export function validateComboProjectionStock(controllerValue:unknown,resultBytes:Uint8Array,nativeValue:unknown,nativeSha:string,driverSha:string,groupSha:string):void{
 const c=obj(controllerValue),r=obj(JSON.parse(Buffer.from(resultBytes).toString())),n=obj(nativeValue);need(c.group==='combo-projection'&&c.resultSha256===hash(resultBytes));validateComboExportStock({...c,group:'combo-export'},r,nativeSha,driverSha,groupSha);
 for(const mode of ['normal','filtered'])need(same(r.cases.export[mode].projection,n.observations[0].cases.export[mode].projection));
}
export function withProjectionHarness<T>(root:string,fn:(projection:ReturnType<typeof projectionHarness>)=>T):T{const parent=mkdtempSync(resolve(realpathSync(tmpdir()),'combo-projection-proof-'));try{return fn(projectionHarness(root,parent));}finally{rmSync(parent,{recursive:true,force:true});}}
export const COMBO_PROJECTION_NATIVE='7f87a84623d1ea9f16a15c9c2e8fd31f120d4d9fe3056771f89a55293e813d5c';
export const COMBO_PROJECTION_HTTP='81f5e4797396ce966c8fbfbdb54883b5bc461cec0bd9984d34ee586dc5e102e1';
export const COMBO_PROJECTION_CONTROLLER='94e37c676828751b3e7bcb9174afbf923150098b1370045b2f6c401869bdbf12';
export function validateComboProjectionResearch(root:string):void{
 const load=(lane:string,digest:string)=>{const bytes=readFileSync(resolve(root,`provenance/qualification/combo-projection-${lane}-${digest}.json`));need(hash(bytes)===digest);return bytes;};
 const nbytes=load('native',COMBO_PROJECTION_NATIVE),result=load('http',COMBO_PROJECTION_HTTP),cbytes=load('controller',COMBO_PROJECTION_CONTROLLER),native=JSON.parse(nbytes.toString()),controller=JSON.parse(cbytes.toString());
 const previous=readFileSync(resolve(root,'provenance/qualification/combo-projection-refresh-07e4b007ae1ed6dcd5323b093b16da99c5ea9da040aaa90b80e09065726656b5.json'));need(hash(previous)==='07e4b007ae1ed6dcd5323b093b16da99c5ea9da040aaa90b80e09065726656b5');
 const prior=readFileSync(resolve(root,'test/fixtures/combo-projection/source-inputs.json'));need(hash(prior)==='396fcf60a1643fd23c8cf8fe35d66ad34ebaf0d71c77f9ecfba37445749e5270');const manifestBytes=readFileSync(resolve(root,'provenance/qualification/combo-projection-refresh-7f2716715ac2bc8ea9722552ead73410522b6cbb9cc004706e51679ad6627527.json'));need(hash(manifestBytes)==='7f2716715ac2bc8ea9722552ead73410522b6cbb9cc004706e51679ad6627527');const manifest=obj(JSON.parse(manifestBytes.toString()));need(manifest.schemaVersion===1&&manifest.classification==='fresh-projection-capture'&&manifest.priorManifestSha256===hash(prior)&&manifest.priorCaptureSha256===hash(previous)&&manifest.builder==='bun 1.4.2+744846f84'&&manifest.sourceRevision==='b9c9ef822b71950beec85e63df773f60b96307f0'&&manifest.nativeSha256===COMBO_PROJECTION_NATIVE&&manifest.httpSha256===COMBO_PROJECTION_HTTP&&manifest.controllerSha256===COMBO_PROJECTION_CONTROLLER&&manifest.bundleSha256==='a10e82b11766142b8bb9c02fa6dcef2ed054308f1870fcfe4d58220fe0b4d926'&&manifest.descriptorSha256===hash(JSON.stringify(projectionDescriptor()))&&manifest.nativeFixtureSha256==='e682e9d5d9f21ca75224c861e87abca1c11fa867f52a3af2e9f03b1e0c1dd011'&&manifest.driverSha256==='283d107b5ccd6e0ed64c5a83872170255f049b4ab975c897b0afd63ac99c8f0a');
 const inputs=obj(manifest.inputs),graph=obj(manifest.graph);withProjectionHarness(root,p=>{need(same(inputs,p.inputs)&&same(graph,p.graph)&&p.bundleSha256===manifest.bundleSha256&&p.descriptorSha256===manifest.descriptorSha256&&p.nativeSha256===manifest.nativeFixtureSha256&&p.driverSha256===manifest.driverSha256);});for(const [path,digest] of Object.entries(inputs)){need(!path.startsWith('/')&&!path.includes('\\')&&path.split('/').every(v=>v&&v!=='.'&&v!=='..')&&typeof digest==='string'&&hash(readFileSync(resolve(root,path)))===digest);}
 const oldBytes=readFileSync(resolve(root,'provenance/qualification/combo-projection-native-99ef2d634e8346e0ef227be578d02376ede4ddd7b9490c8f41c8d1ca289f435a.json'));need(hash(oldBytes)==='99ef2d634e8346e0ef227be578d02376ede4ddd7b9490c8f41c8d1ca289f435a');const old=JSON.parse(oldBytes.toString());need(same(old.observations.map((r:any)=>r.cases),native.observations.map((r:any)=>r.cases)));
 validateComboProjectionNative(native,root,manifest.nativeFixtureSha256);const group={driverSha256:manifest.driverSha256,nativeSha256:COMBO_PROJECTION_NATIVE,sourceArchiveSha256:'263fc515823b2e99e7694e4ae5294ce4c284da774ce8471061744cff7fffbca0',effectiveTreeSha256:'1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4',seedCounts:{synthetic_combos:2},caseKeys:['export']};validateComboProjectionStock(controller,result,native,COMBO_PROJECTION_NATIVE,manifest.driverSha256,hash(canonicalizeJson(group)));
}
