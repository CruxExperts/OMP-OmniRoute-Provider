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
export const COMBO_PROJECTION_NATIVE='53f12f2b47c6f4e0e5c00c5567b4b1ead1563a56b5abc8703d9b56d79097027c';
export const COMBO_PROJECTION_HTTP='81f5e4797396ce966c8fbfbdb54883b5bc461cec0bd9984d34ee586dc5e102e1';
export const COMBO_PROJECTION_CONTROLLER='c45cfeb013f6bf5205e1aa11c6a04653f95a68b23df46f6b057afa18e80e99c5';
export function validateComboProjectionResearch(root:string):void{
 const load=(lane:string,digest:string)=>{const bytes=readFileSync(resolve(root,`provenance/qualification/combo-projection-${lane}-${digest}.json`));need(hash(bytes)===digest);return bytes;};
 const nbytes=load('native',COMBO_PROJECTION_NATIVE),result=load('http',COMBO_PROJECTION_HTTP),cbytes=load('controller',COMBO_PROJECTION_CONTROLLER),native=JSON.parse(nbytes.toString()),controller=JSON.parse(cbytes.toString());
 const previous=readFileSync(resolve(root,'provenance/qualification/combo-projection-refresh-7f2716715ac2bc8ea9722552ead73410522b6cbb9cc004706e51679ad6627527.json'));need(hash(previous)==='7f2716715ac2bc8ea9722552ead73410522b6cbb9cc004706e51679ad6627527');
 const prior=readFileSync(resolve(root,'test/fixtures/combo-projection/source-inputs.json'));need(hash(prior)==='396fcf60a1643fd23c8cf8fe35d66ad34ebaf0d71c77f9ecfba37445749e5270');const manifestBytes=readFileSync(resolve(root,'provenance/qualification/combo-projection-refresh-c0c18df026a48435666f8cd6f5c07c132258a2c8309ec095a8b7f4276f272522.json'));need(hash(manifestBytes)==='c0c18df026a48435666f8cd6f5c07c132258a2c8309ec095a8b7f4276f272522');const manifest=obj(JSON.parse(manifestBytes.toString()));need(manifest.schemaVersion===1&&manifest.classification==='fresh-projection-capture'&&manifest.priorManifestSha256===hash(prior)&&manifest.priorCaptureSha256===hash(previous)&&manifest.builder==='bun 1.4.2+744846f84'&&manifest.sourceRevision==='045f6ad194c691d1b5bce90817775e99776a8c9c'&&manifest.nativeSha256===COMBO_PROJECTION_NATIVE&&manifest.httpSha256===COMBO_PROJECTION_HTTP&&manifest.controllerSha256===COMBO_PROJECTION_CONTROLLER&&manifest.bundleSha256==='0bd8d04bfe02de1c462442bd4cb7356dfe9d30bced1d802071fd83217a91c602'&&manifest.descriptorSha256===hash(JSON.stringify(projectionDescriptor()))&&manifest.nativeFixtureSha256==='3f650b044b33a6760cc1ab76b0a97e27f7e564a82679410e22bbae140241d1e7'&&manifest.driverSha256==='2b33934e8f8609305d0a4f7cce5aebba04071087640190bd5bde158b0c4cb261');
 const inputs=obj(manifest.inputs),graph=obj(manifest.graph);withProjectionHarness(root,p=>{need(same(inputs,p.inputs)&&same(graph,p.graph)&&p.bundleSha256===manifest.bundleSha256&&p.descriptorSha256===manifest.descriptorSha256&&p.nativeSha256===manifest.nativeFixtureSha256&&p.driverSha256===manifest.driverSha256);});for(const [path,digest] of Object.entries(inputs)){need(!path.startsWith('/')&&!path.includes('\\')&&path.split('/').every(v=>v&&v!=='.'&&v!=='..')&&typeof digest==='string'&&hash(readFileSync(resolve(root,path)))===digest);}
 const oldBytes=readFileSync(resolve(root,'provenance/qualification/combo-projection-native-7f87a84623d1ea9f16a15c9c2e8fd31f120d4d9fe3056771f89a55293e813d5c.json'));need(hash(oldBytes)==='7f87a84623d1ea9f16a15c9c2e8fd31f120d4d9fe3056771f89a55293e813d5c');const old=JSON.parse(oldBytes.toString());need(same(old.observations.map((r:any)=>r.cases),native.observations.map((r:any)=>r.cases)));
 validateComboProjectionNative(native,root,manifest.nativeFixtureSha256);const group={driverSha256:manifest.driverSha256,nativeSha256:COMBO_PROJECTION_NATIVE,sourceArchiveSha256:'263fc515823b2e99e7694e4ae5294ce4c284da774ce8471061744cff7fffbca0',effectiveTreeSha256:'1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4',seedCounts:{synthetic_combos:2},caseKeys:['export']};validateComboProjectionStock(controller,result,native,COMBO_PROJECTION_NATIVE,manifest.driverSha256,hash(canonicalizeJson(group)));
}
