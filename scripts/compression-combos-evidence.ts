/** Verify the pinned service settings and isolated SQLite and stock observations. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { canonicalizeJson } from '../src/admin/registry.ts';
import { COMPRESSION_COMBO_IDENTITIES, compressionComboIdentity } from '../src/admin/source-compression-combos.ts';
import { V1_CATALOG_NATIVE, validateV1CatalogResearch } from './v1-catalog-evidence.ts';
export const COMPRESSION_COMBOS_NATIVE='2204131e65e9ea95e77227a21b493fee96e58115cfd79f0b0cbea2e0b08c4a34';
export const COMPRESSION_COMBOS_HTTP='196e34781a780a610bcc599a254cb731aaff17ea7dd9853bfab9dc27cb0394be';
export const COMPRESSION_COMBOS_CONTROLLER='8d8d99f7307039849cadab089203ab455c181b5db06a810545063b21eeb9210f';
export const COMPRESSION_COMBOS_INGRESS='ed378d0577c708a181879ccee40983c1571fa2dc329e5184c74bb6d013e7fdcf';
const sha=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex'),same=(a:unknown,b:unknown)=>canonicalizeJson(a)===canonicalizeJson(b);
function need(v:unknown):asserts v{if(!v)throw Error('Invalid compression combos evidence');}
function object(v:unknown):Record<string,any>{need(v&&typeof v==='object'&&!Array.isArray(v));return v as Record<string,any>;}
const file=(root:string,name:string)=>readFileSync(resolve(root,name));
const receipt=(root:string,prefix:string,digest:string)=>{const b=file(root,`provenance/qualification/${prefix}-${digest}.json`);need(sha(b)===digest);return object(JSON.parse(b.toString()));};
const ids=Object.keys(COMPRESSION_COMBO_IDENTITIES);
const names=['list','detail','assignments'];
const nativeExpected={list:{initialStatus:200,initialCount:1,seededStatus:200,seededCount:2,faultThrown:true,recoveryStatus:200},detail:{missingStatus:404,seededStatus:200,id:'fixture-combo',outputMode:true,isDefault:false,pipelineCount:1,faultThrown:true,recoveryStatus:200},assignments:{missingStatus:404,seededStatus:200,count:1,routingId:'fixture-routing',faultThrown:true,recoveryStatus:200}};
const httpExpected={list:{anonymousStatus:401,invalidCredentialStatus:403,successStatus:200,projection:{count:2,ids:['11111111-1111-4111-8111-111111111111','default-caveman']},faultStatus:500,faultMediaType:null,faultLeaked:false,recoveryStatus:200,initialStatus:200,initialCount:1,legacyUpgraded:true},detail:{anonymousStatus:401,invalidCredentialStatus:403,successStatus:200,projection:{id:'11111111-1111-4111-8111-111111111111',outputMode:true,isDefault:false,pipelineCount:1},faultStatus:500,faultMediaType:null,faultLeaked:false,recoveryStatus:200,missingStatus:404},assignments:{anonymousStatus:401,invalidCredentialStatus:403,successStatus:200,projection:{count:1,routingIds:['22222222-2222-4222-8222-222222222222']},faultStatus:500,faultMediaType:null,faultLeaked:false,recoveryStatus:200,missingStatus:404}};
const label=(id:string)=>id.endsWith('/assignments')?'assignments':id.endsWith('/{id}')?'detail':'list';
export function validateCompressionCombosResearch(root:string):void {
 validateV1CatalogResearch(root);
 const native=receipt(root,'compression-combos-native',COMPRESSION_COMBOS_NATIVE),baseline=receipt(root,'v1-catalog-native',V1_CATALOG_NATIVE),inputs=object(native.inputSha256),prior=object(baseline.inputSha256),fixture='test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs';
 need(native.status==='research-observed'&&native.qualification===false&&same(Object.keys(inputs).sort(),Object.keys(prior).sort()));
 for(const [name,digest] of Object.entries(prior))need(inputs[name]===(name===fixture?sha(file(root,'test/fixtures/compression-combos/native-lifecycle.mjs')):digest));
 const source=object(native.sourceIdentity),priorSource=object(baseline.sourceIdentity),files=object(source.sourceFilesSha256);
 need(source.sourceArchiveSha256===priorSource.sourceArchiveSha256&&source.effectiveTreeSha256===priorSource.effectiveTreeSha256&&typeof files['src/lib/db/compressionCombos.ts']==='string');
 for(const id of ids){const identity=compressionComboIdentity(id)!;need(files[identity[2]]===identity[0]);}const corpus=object(JSON.parse(file(root,'provenance/route-sources.json').toString())).root.sourceCorpus.files;need(Array.isArray(corpus)&&corpus.some((x:any)=>x.path==='src/lib/db/compressionCombos.ts'&&x.sha256===files[x.path]));
 need(Array.isArray(native.observations)&&native.observations.length===2);
 for(const [index,value] of native.observations.entries()){const row=object(value),cases=object(row.cases);need(row.phase===(index?'warm':'cold')&&row.beforeImport===Boolean(index)&&row.driver==='node:sqlite'&&row.countsUnchanged===false&&same(Object.keys(cases).sort(),names.slice().sort()));need(same(cases,nativeExpected));}
 const result=receipt(root,'compression-combos-result',COMPRESSION_COMBOS_HTTP),controller=receipt(root,'compression-combos-controller',COMPRESSION_COMBOS_CONTROLLER),driver=file(root,'test/fixtures/compression-combos/http-driver.mjs');
 need(controller.schemaVersion===1&&controller.backend==='rootless-podman'&&controller.profile==='sqlite-read'&&controller.group==='compression-combos'&&controller.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&controller.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&controller.platform==='linux/amd64');
 need(controller.producerSha256==='3aa2a4fb88e31a2f5bdb310862cbba5e8bd705a7d6374bf093f01931ddc48c64'&&controller.groupSha256==='4c1403673ac6892075dc4ce81e954188fb59f1b372597edf4955f90ce5f4b8a4'&&controller.driverSha256===sha(driver)&&controller.nativeCapsuleSha256===COMPRESSION_COMBOS_NATIVE&&controller.resultSha256===COMPRESSION_COMBOS_HTTP&&controller.readonlyBind===true&&controller.readonlyRoot===true&&controller.uid===1000&&controller.network==='none'&&controller.memoryBytes===4294967296&&controller.cpuQuota===200000&&controller.isolatedNamespaceChecksPassed===true&&controller.removed===true&&controller.freshData===true&&controller.completed===true);
 need(result.classification==='research-only-not-qualification'&&result.stage==='complete'&&result.image===controller.manifest&&same(result.seedCounts,{synthetic_home:0})&&result.rowsUnchanged===false&&same(Object.keys(object(result.cases)).sort(),ids.map(label).sort()));
 need(same(result.cases,httpExpected));
}
export function validateCompressionCombosReferences(effect:unknown,ingress:unknown,id:string,binding:{handlerSha256:string;handlerGitBlobSha:string;databaseInitializationRequired?:true;sideEffect:string},outcomePath:string,root:string):void {
 const identity=compressionComboIdentity(id);need(identity&&binding.databaseInitializationRequired===true&&binding.sideEffect==='lifecycle'&&binding.handlerSha256===identity[0]&&binding.handlerGitBlobSha===identity[1]);
 const exact=(value:unknown,prefix:string,digest:string)=>{const row=object(value);need(Object.keys(row).sort().join(',')==='artifact,sha256'&&row.artifact===`provenance/qualification/${prefix}-${digest}.json`&&row.sha256===digest);};
 exact(effect,'compression-combos-native',COMPRESSION_COMBOS_NATIVE);exact(ingress,'ingress',COMPRESSION_COMBOS_INGRESS);
 const manifest=receipt(root,'ingress',COMPRESSION_COMBOS_INGRESS);need(same(manifest,{schemaVersion:1,classification:'research-only-not-qualification',profile:'compression-combos',operations:ids,nativeSha256:COMPRESSION_COMBOS_NATIVE,httpSha256:COMPRESSION_COMBOS_HTTP,controllerSha256:COMPRESSION_COMBOS_CONTROLLER}));
 need(/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(outcomePath)||/^\.agents\/state\/omp-provider-release\/qualification-observations\/[a-f0-9]{64}\.json$/.test(outcomePath));
 const outcome=object(JSON.parse(file(root,outcomePath).toString())),obs=object(outcome.observation),name=label(id),projection=name==='list'?{combos:[{id:'default-caveman',isDefault:true,outputMode:false,pipelineCount:1},{id:'11111111-1111-4111-8111-111111111111',isDefault:false,outputMode:true,pipelineCount:1}],unsupportedCount:0}:name==='detail'?{isDefault:false,outputMode:true,pipelineCount:1}:{routingComboIds:['22222222-2222-4222-8222-222222222222'],unsupportedCount:0};need(outcome.operationId===id&&same(obs,{before:{status:name==='list'?200:404},after:{status:200},result:{status:200,body:projection}}));validateCompressionCombosResearch(root);
}
