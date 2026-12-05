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
export const COMBO_PROJECTION_NATIVE='99ef2d634e8346e0ef227be578d02376ede4ddd7b9490c8f41c8d1ca289f435a';
export const COMBO_PROJECTION_HTTP='81f5e4797396ce966c8fbfbdb54883b5bc461cec0bd9984d34ee586dc5e102e1';
export const COMBO_PROJECTION_CONTROLLER='481b71179e7cf4d3ac639e1442c480852c9ad28cc4beaa09962101a09044a203';
export function validateComboProjectionResearch(root:string):void{
 const load=(lane:string,digest:string)=>{const bytes=readFileSync(resolve(root,`provenance/qualification/combo-projection-${lane}-${digest}.json`));need(hash(bytes)===digest);return bytes;};
 const nbytes=load('native',COMBO_PROJECTION_NATIVE),result=load('http',COMBO_PROJECTION_HTTP),cbytes=load('controller',COMBO_PROJECTION_CONTROLLER),native=JSON.parse(nbytes.toString()),controller=JSON.parse(cbytes.toString());
 const previous=readFileSync(resolve(root,'provenance/qualification/combo-projection-refresh-9f3905cde376718299f9b70e182e98d036f8b09977e369411a3a60e421c0f534.json'));need(hash(previous)==='9f3905cde376718299f9b70e182e98d036f8b09977e369411a3a60e421c0f534');
 const prior=readFileSync(resolve(root,'test/fixtures/combo-projection/source-inputs.json'));need(hash(prior)==='396fcf60a1643fd23c8cf8fe35d66ad34ebaf0d71c77f9ecfba37445749e5270');const manifestBytes=readFileSync(resolve(root,'provenance/qualification/combo-projection-refresh-07e4b007ae1ed6dcd5323b093b16da99c5ea9da040aaa90b80e09065726656b5.json'));need(hash(manifestBytes)==='07e4b007ae1ed6dcd5323b093b16da99c5ea9da040aaa90b80e09065726656b5');const manifest=obj(JSON.parse(manifestBytes.toString()));need(manifest.schemaVersion===1&&manifest.classification==='fresh-projection-capture'&&manifest.priorManifestSha256===hash(prior)&&manifest.priorCaptureSha256===hash(previous)&&manifest.builder==='bun 1.4.2+744846f84'&&manifest.nativeSha256===COMBO_PROJECTION_NATIVE&&manifest.httpSha256===COMBO_PROJECTION_HTTP&&manifest.controllerSha256===COMBO_PROJECTION_CONTROLLER&&manifest.bundleSha256==='ec1e6f928d159fce77aa21c049583c2f5ba97503cf66049d7b103ea9414e1cbd'&&manifest.descriptorSha256===hash(JSON.stringify(projectionDescriptor()))&&manifest.nativeFixtureSha256==='2cd012a5e9e64c93f8caad0397698680d1795a20017cdb259eb476d85f779ea3'&&manifest.driverSha256==='c7cd0c799da7539018fadb23f9fb53944b6a8bf1b27dc1c7b677e9e3262632b8');
 const inputs=obj(manifest.inputs),graph=obj(manifest.graph);withProjectionHarness(root,p=>{need(same(inputs,p.inputs)&&same(graph,p.graph)&&p.bundleSha256===manifest.bundleSha256&&p.descriptorSha256===manifest.descriptorSha256&&p.nativeSha256===manifest.nativeFixtureSha256&&p.driverSha256===manifest.driverSha256);});for(const [path,digest] of Object.entries(inputs)){need(!path.startsWith('/')&&!path.includes('\\')&&path.split('/').every(v=>v&&v!=='.'&&v!=='..')&&typeof digest==='string'&&hash(readFileSync(resolve(root,path)))===digest);}
 const oldBytes=readFileSync(resolve(root,'provenance/qualification/combo-projection-native-4103f0b33b2f5503eb0031c82f2b83644e727b321067709db566b109a6be3eb9.json'));need(hash(oldBytes)==='4103f0b33b2f5503eb0031c82f2b83644e727b321067709db566b109a6be3eb9');const old=JSON.parse(oldBytes.toString());need(same(old.observations.map((r:any)=>r.cases),native.observations.map((r:any)=>r.cases)));
 validateComboProjectionNative(native,root,manifest.nativeFixtureSha256);const group={driverSha256:manifest.driverSha256,nativeSha256:COMBO_PROJECTION_NATIVE,sourceArchiveSha256:'263fc515823b2e99e7694e4ae5294ce4c284da774ce8471061744cff7fffbca0',effectiveTreeSha256:'1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4',seedCounts:{synthetic_combos:2},caseKeys:['export']};validateComboProjectionStock(controller,result,native,COMBO_PROJECTION_NATIVE,manifest.driverSha256,hash(canonicalizeJson(group)));
}
