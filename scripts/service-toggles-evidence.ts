/** Verify the pinned service settings and isolated SQLite and stock observations. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { canonicalizeJson } from '../src/admin/registry.ts';
import { SERVICE_TOGGLE_IDENTITIES, serviceToggleIdentity } from '../src/admin/source-service-toggles.ts';
import { V1_CATALOG_NATIVE, validateV1CatalogResearch } from './v1-catalog-evidence.ts';
export const SERVICE_TOGGLES_NATIVE='8e4dd9e49ba4b12c071bfe8cce2b0beed725b6036a9e794b99f32bd2a7a4e981';
export const SERVICE_TOGGLES_HTTP='5add34dc34bacf5555c0c325e52133fe634bcb5a001eb563a23b4446ef96a6df';
export const SERVICE_TOGGLES_CONTROLLER='d80ed11d040cdd914badf8cf7749b6b8fe2d4f3e14ccb6bff410da1ab3c36598';
export const SERVICE_TOGGLES_INGRESS='fc77ecb616113f5665ae546076992c39573239b1ba6a58d6f2cd7a7384ef5f10';
const sha=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex'),same=(a:unknown,b:unknown)=>canonicalizeJson(a)===canonicalizeJson(b);
function need(v:unknown):asserts v{if(!v)throw Error('Invalid service toggle evidence');}
function object(v:unknown):Record<string,any>{need(v&&typeof v==='object'&&!Array.isArray(v));return v as Record<string,any>;}
const file=(root:string,name:string)=>readFileSync(resolve(root,name));
const receipt=(root:string,prefix:string,digest:string)=>{const b=file(root,`provenance/qualification/${prefix}-${digest}.json`);need(sha(b)===digest);return object(JSON.parse(b.toString()));};
const ids=Object.keys(SERVICE_TOGGLE_IDENTITIES);
const nativeExpected={missingStatus:204,missingRows:0,before:0,invalidStatus:400,malformedStatus:400,invalidAfter:0,onStatus:204,onValue:1,offStatus:204,offValue:0,faultStatus:500,recoveryStatus:204,recovered:1,whitelistRejected:true};
const httpExpected={missingStatus:204,missingRows:0,anonymousStatus:401,invalidCredentialStatus:403,deniedAfter:0,invalidStatus:400,malformedStatus:400,invalidAfter:0,onStatus:204,onValue:1,offStatus:204,offValue:0,faultStatus:500,faultLeaked:true,recoveryStatus:204,recovered:1};
function label(id:string):string {const m=/^POST \/api\/services\/([a-z0-9]+)\/(auto-start|auto-restart-adopted)$/.exec(id);need(m);return `${m[1]}_${m[2]!.replaceAll('-','_')}`;}
export function validateServiceTogglesResearch(root:string):void {
 validateV1CatalogResearch(root);
 const native=receipt(root,'service-toggles-native',SERVICE_TOGGLES_NATIVE),baseline=receipt(root,'v1-catalog-native',V1_CATALOG_NATIVE),inputs=object(native.inputSha256),prior=object(baseline.inputSha256),fixture='test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs';
 need(native.status==='research-observed'&&native.qualification===false&&same(Object.keys(inputs).sort(),Object.keys(prior).sort()));
 for(const [name,digest] of Object.entries(prior))need(inputs[name]===(name===fixture?sha(file(root,'test/fixtures/service-toggles/native-lifecycle.mjs')):digest));
 const source=object(native.sourceIdentity),priorSource=object(baseline.sourceIdentity),files=object(source.sourceFilesSha256);
 need(source.sourceArchiveSha256===priorSource.sourceArchiveSha256&&source.effectiveTreeSha256===priorSource.effectiveTreeSha256&&files['src/lib/db/versionManager.ts']==='57fb4124008a06950bf1d05bc991c655760b233db29de1dcf5023ad85e968106');
 for(const id of ids)need(files[`src/app${id.slice(5)}/route.ts`]===serviceToggleIdentity(id)![0]);
 need(Array.isArray(native.observations)&&native.observations.length===2);
 for(const [index,value] of native.observations.entries()){const row=object(value),cases=object(row.cases);need(row.phase===(index?'warm':'cold')&&row.beforeImport===Boolean(index)&&row.driver==='node:sqlite'&&row.countsUnchanged===false&&same(Object.keys(cases).sort(),[...ids].sort()));for(const id of ids)need(same(cases[id],nativeExpected));}
 const result=receipt(root,'service-toggles-result',SERVICE_TOGGLES_HTTP),controller=receipt(root,'service-toggles-controller',SERVICE_TOGGLES_CONTROLLER),driver=file(root,'test/fixtures/service-toggles/http-driver.mjs');
 need(controller.schemaVersion===1&&controller.backend==='rootless-podman'&&controller.profile==='sqlite-read'&&controller.group==='service-toggles'&&controller.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&controller.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&controller.platform==='linux/amd64');
 need(controller.producerSha256==='3aa2a4fb88e31a2f5bdb310862cbba5e8bd705a7d6374bf093f01931ddc48c64'&&controller.groupSha256==='92c70e6588df77f1d0dec744bdfbee0f371533da88613cc620c616de70c8aa9d'&&controller.driverSha256===sha(driver)&&controller.nativeCapsuleSha256===SERVICE_TOGGLES_NATIVE&&controller.resultSha256===SERVICE_TOGGLES_HTTP&&controller.readonlyBind===true&&controller.readonlyRoot===true&&controller.uid===1000&&controller.network==='none'&&controller.memoryBytes===4294967296&&controller.cpuQuota===200000&&controller.isolatedNamespaceChecksPassed===true&&controller.removed===true&&controller.freshData===true&&controller.completed===true);
 need(result.classification==='research-only-not-qualification'&&result.stage==='complete'&&result.image===controller.manifest&&same(result.seedCounts,{synthetic_home:0})&&result.rowsUnchanged===false&&same(Object.keys(object(result.cases)).sort(),ids.map(label).sort()));
 for(const id of ids)need(same(result.cases[label(id)],httpExpected));
}
export function validateServiceTogglesReferences(effect:unknown,ingress:unknown,id:string,binding:{handlerSha256:string;handlerGitBlobSha:string;databaseInitializationRequired?:true;sideEffect:string},outcomePath:string,root:string):void {
 const identity=serviceToggleIdentity(id);need(identity&&binding.databaseInitializationRequired===true&&binding.sideEffect==='mutation'&&binding.handlerSha256===identity[0]&&binding.handlerGitBlobSha===identity[1]);
 const exact=(value:unknown,prefix:string,digest:string)=>{const row=object(value);need(Object.keys(row).sort().join(',')==='artifact,sha256'&&row.artifact===`provenance/qualification/${prefix}-${digest}.json`&&row.sha256===digest);};
 exact(effect,'service-toggles-native',SERVICE_TOGGLES_NATIVE);exact(ingress,'ingress',SERVICE_TOGGLES_INGRESS);
 const manifest=receipt(root,'ingress',SERVICE_TOGGLES_INGRESS);need(same(manifest,{schemaVersion:1,classification:'research-only-not-qualification',profile:'service-toggles',operations:ids,nativeSha256:SERVICE_TOGGLES_NATIVE,httpSha256:SERVICE_TOGGLES_HTTP,controllerSha256:SERVICE_TOGGLES_CONTROLLER}));
 need(/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(outcomePath)||/^\.agents\/state\/omp-provider-release\/qualification-observations\/[a-f0-9]{64}\.json$/.test(outcomePath));
 const outcome=object(JSON.parse(file(root,outcomePath).toString())),obs=object(outcome.observation);need(outcome.operationId===id&&same(obs.before,{exists:true,enabled:false})&&same(obs.after,{exists:true,enabled:true})&&same(obs.result,{status:204,body:null}));validateServiceTogglesResearch(root);
}
