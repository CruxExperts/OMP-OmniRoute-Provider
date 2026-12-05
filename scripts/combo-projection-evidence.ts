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
export const COMBO_PROJECTION_NATIVE='185234d70aa8ff1eab426c9a84fd84be9e4c7cd3ad754852dd0009041e3856ab';
export const COMBO_PROJECTION_HTTP='81f5e4797396ce966c8fbfbdb54883b5bc461cec0bd9984d34ee586dc5e102e1';
export const COMBO_PROJECTION_CONTROLLER='a1f025b1926ced6887d458c3804fb319e663f941db851e7cc4f2208a0106caef';
export function validateComboProjectionResearch(root:string):void{
 const load=(lane:string,digest:string)=>{const bytes=readFileSync(resolve(root,`provenance/qualification/combo-projection-${lane}-${digest}.json`));need(hash(bytes)===digest);return bytes;};
 const nbytes=load('native',COMBO_PROJECTION_NATIVE),result=load('http',COMBO_PROJECTION_HTTP),cbytes=load('controller',COMBO_PROJECTION_CONTROLLER),native=JSON.parse(nbytes.toString()),controller=JSON.parse(cbytes.toString());
 const manifestBytes=readFileSync(resolve(root,'test/fixtures/combo-projection/source-inputs.json'));need(hash(manifestBytes)==='d93f6d65f0dc3e3187871fd957c10c476ce02a60d1fa576facf9a12dcdab1d7a');const manifest=obj(JSON.parse(manifestBytes.toString()));need(manifest.schemaVersion===1&&manifest.builder==='bun 1.4.4'&&manifest.bundleSha256==='b168bef6caa14fb79cb356c9d1340d7b3cfc96ed8e1850d70d26a4de1d3d449d'&&manifest.descriptorSha256===hash(JSON.stringify(projectionDescriptor()))&&manifest.nativeFixtureSha256==='6edc5d60315f497a170f15b3fa85af813393ada5181cef4fc2e55e8ada504be3'&&manifest.driverSha256==='304a1196da59027c2da925b698e7857067b80efdab44616a92e7769e0ac7e26c');
 const inputs=obj(manifest.inputs);need(Object.keys(inputs).length===36);for(const [path,digest] of Object.entries(inputs)){need(!path.startsWith('/')&&!path.includes('\\')&&path.split('/').every(v=>v&&v!=='.'&&v!=='..')&&typeof digest==='string'&&hash(readFileSync(resolve(root,path)))===digest);}
 validateComboProjectionNative(native,root,manifest.nativeFixtureSha256);const group={driverSha256:manifest.driverSha256,nativeSha256:COMBO_PROJECTION_NATIVE,sourceArchiveSha256:'263fc515823b2e99e7694e4ae5294ce4c284da774ce8471061744cff7fffbca0',effectiveTreeSha256:'1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4',seedCounts:{synthetic_combos:2},caseKeys:['export']};validateComboProjectionStock(controller,result,native,COMBO_PROJECTION_NATIVE,manifest.driverSha256,hash(canonicalizeJson(group)));
}
