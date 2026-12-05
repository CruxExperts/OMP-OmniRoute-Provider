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
export const COMBO_PROJECTION_NATIVE='ef8ff713bc15a472e27e84dc9b4e9ee2eda5887103f0b7a893777c05e453a9cc';
export const COMBO_PROJECTION_HTTP='81f5e4797396ce966c8fbfbdb54883b5bc461cec0bd9984d34ee586dc5e102e1';
export const COMBO_PROJECTION_CONTROLLER='11e4758e4dd569704cade977060db89437dd7f44bec10cdeca7d6094454364e3';
export function validateComboProjectionResearch(root:string):void{
 const load=(lane:string,digest:string)=>{const bytes=readFileSync(resolve(root,`provenance/qualification/combo-projection-${lane}-${digest}.json`));need(hash(bytes)===digest);return bytes;};
 const nbytes=load('native',COMBO_PROJECTION_NATIVE),result=load('http',COMBO_PROJECTION_HTTP),cbytes=load('controller',COMBO_PROJECTION_CONTROLLER),native=JSON.parse(nbytes.toString()),controller=JSON.parse(cbytes.toString());
 const previous=readFileSync(resolve(root,'provenance/qualification/combo-projection-refresh-ed1edad69d67c6198bf4c77d259516db5090b04a9716b030d4ea788dd47a7fc6.json'));need(hash(previous)==='ed1edad69d67c6198bf4c77d259516db5090b04a9716b030d4ea788dd47a7fc6');
 const prior=readFileSync(resolve(root,'test/fixtures/combo-projection/source-inputs.json'));need(hash(prior)==='396fcf60a1643fd23c8cf8fe35d66ad34ebaf0d71c77f9ecfba37445749e5270');const manifestBytes=readFileSync(resolve(root,'provenance/qualification/combo-projection-refresh-8fe59694db9005d19e3bc34a218936e848f06c9101409124e07bf2f7cf5f0e24.json'));need(hash(manifestBytes)==='8fe59694db9005d19e3bc34a218936e848f06c9101409124e07bf2f7cf5f0e24');const manifest=obj(JSON.parse(manifestBytes.toString()));need(manifest.schemaVersion===1&&manifest.classification==='fresh-projection-capture'&&manifest.priorManifestSha256===hash(prior)&&manifest.priorCaptureSha256===hash(previous)&&manifest.builder==='bun 1.4.4'&&manifest.nativeSha256===COMBO_PROJECTION_NATIVE&&manifest.httpSha256===COMBO_PROJECTION_HTTP&&manifest.controllerSha256===COMBO_PROJECTION_CONTROLLER&&manifest.bundleSha256==='010040903106e41fea8990be469edec97101b2242509b5c7c1bc78940ad57014'&&manifest.descriptorSha256===hash(JSON.stringify(projectionDescriptor()))&&manifest.nativeFixtureSha256==='ae58cb879874def96320aceaaaedc5db984c8ca09cd1f5b3f5a5d96663638ab1'&&manifest.driverSha256==='7ffb8e26f9b5db5db4f3960ac0d14a10d60076f1ff8ecefe04f1c7c4e67b3592');
 const inputs=obj(manifest.inputs);need(Object.keys(inputs).length===43);for(const [path,digest] of Object.entries(inputs)){need(!path.startsWith('/')&&!path.includes('\\')&&path.split('/').every(v=>v&&v!=='.'&&v!=='..')&&typeof digest==='string'&&hash(readFileSync(resolve(root,path)))===digest);}
 const oldBytes=readFileSync(resolve(root,'provenance/qualification/combo-projection-native-185234d70aa8ff1eab426c9a84fd84be9e4c7cd3ad754852dd0009041e3856ab.json'));need(hash(oldBytes)==='185234d70aa8ff1eab426c9a84fd84be9e4c7cd3ad754852dd0009041e3856ab');const old=JSON.parse(oldBytes.toString());need(same(old.observations.map((r:any)=>r.cases),native.observations.map((r:any)=>r.cases)));
 validateComboProjectionNative(native,root,manifest.nativeFixtureSha256);const group={driverSha256:manifest.driverSha256,nativeSha256:COMBO_PROJECTION_NATIVE,sourceArchiveSha256:'263fc515823b2e99e7694e4ae5294ce4c284da774ce8471061744cff7fffbca0',effectiveTreeSha256:'1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4',seedCounts:{synthetic_combos:2},caseKeys:['export']};validateComboProjectionStock(controller,result,native,COMBO_PROJECTION_NATIVE,manifest.driverSha256,hash(canonicalizeJson(group)));
}
