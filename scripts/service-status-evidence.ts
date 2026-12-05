/** Verify the pinned service settings and isolated SQLite and stock observations. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { canonicalizeJson } from '../src/admin/registry.ts';
import { SERVICE_STATUS_IDENTITIES, serviceStatusIdentity } from '../src/admin/source-service-status.ts';
import { V1_CATALOG_NATIVE, validateV1CatalogResearch } from './v1-catalog-evidence.ts';
export const SERVICE_STATUS_NATIVE='307ca9691029cab01acc9b77b48ca5b85b00852603739353e6502bf1ea207b21';
export const SERVICE_STATUS_HTTP='0144e7001f8b51a3e3d589b069b7b3ece5b3df611f0d697dd212d10b849a9ca4';
export const SERVICE_STATUS_CONTROLLER='1791e4680916977ce4857a792f4805b58eda1c0a18988ce695eb5a9ba49b047a';
export const SERVICE_STATUS_INGRESS='a2ad424b10494ddcdb8a97023ccd2a86b7f6691576854da264d7221240e561e6';
const sha=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex'),same=(a:unknown,b:unknown)=>canonicalizeJson(a)===canonicalizeJson(b);
function need(v:unknown):asserts v{if(!v)throw Error('Invalid service status evidence');}
function object(v:unknown):Record<string,any>{need(v&&typeof v==='object'&&!Array.isArray(v));return v as Record<string,any>;}
const file=(root:string,name:string)=>readFileSync(resolve(root,name));
const receipt=(root:string,prefix:string,digest:string)=>{const b=file(root,`provenance/qualification/${prefix}-${digest}.json`);need(sha(b)===digest);return object(JSON.parse(b.toString()));};
const ids=Object.keys(SERVICE_STATUS_IDENTITIES);
const missing={state:'unknown',health:'unknown',autoStart:false,autoRestartAdopted:false,adopted:false},seeded={state:'stopped',health:'unknown',autoStart:true,autoRestartAdopted:true,adopted:false};
const nativeExpected={missingStatus:200,missing,absentRows:0,seededStatus:200,seeded,keyStored:false,faultStatus:500,recoveryStatus:200,recovered:seeded};
const httpExpected={missingStatus:200,missing:{...missing,updateAvailable:false},missingRows:0,anonymousStatus:401,invalidCredentialStatus:403,seededStatus:200,seeded:{...seeded,updateAvailable:false},faultStatus:500,faultLeaked:true,recoveryStatus:200,recovered:{...seeded,updateAvailable:false}};
function label(id:string):string {const m=/^GET \/api\/services\/([a-z0-9]+)\/status$/.exec(id);need(m);return m[1]!;}
export function validateServiceStatusResearch(root:string):void {
 validateV1CatalogResearch(root);
 const native=receipt(root,'service-status-native',SERVICE_STATUS_NATIVE),baseline=receipt(root,'v1-catalog-native',V1_CATALOG_NATIVE),inputs=object(native.inputSha256),prior=object(baseline.inputSha256),fixture='test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs';
 need(native.status==='research-observed'&&native.qualification===false&&same(Object.keys(inputs).sort(),Object.keys(prior).sort()));
 for(const [name,digest] of Object.entries(prior))need(inputs[name]===(name===fixture?sha(file(root,'test/fixtures/service-status/native-lifecycle.mjs')):digest));
 const source=object(native.sourceIdentity),priorSource=object(baseline.sourceIdentity),files=object(source.sourceFilesSha256);
 need(source.sourceArchiveSha256===priorSource.sourceArchiveSha256&&source.effectiveTreeSha256===priorSource.effectiveTreeSha256&&files['src/lib/db/versionManager.ts']==='57fb4124008a06950bf1d05bc991c655760b233db29de1dcf5023ad85e968106');
 for(const id of ids)need(files[`src/app${id.slice(4)}/route.ts`]===serviceStatusIdentity(id)![0]);
 need(Array.isArray(native.observations)&&native.observations.length===2);
 for(const [index,value] of native.observations.entries()){const row=object(value),cases=object(row.cases);need(row.phase===(index?'warm':'cold')&&row.beforeImport===Boolean(index)&&row.driver==='node:sqlite'&&row.countsUnchanged===false&&same(Object.keys(cases).sort(),[...ids,'GET /api/services/9router/status'].sort()));for(const id of ids)need(same(cases[id],nativeExpected));}
 const result=receipt(root,'service-status-result',SERVICE_STATUS_HTTP),controller=receipt(root,'service-status-controller',SERVICE_STATUS_CONTROLLER),driver=file(root,'test/fixtures/service-status/http-driver.mjs');
 need(controller.schemaVersion===1&&controller.backend==='rootless-podman'&&controller.profile==='sqlite-read'&&controller.group==='service-status'&&controller.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&controller.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&controller.platform==='linux/amd64');
 need(controller.producerSha256==='4d70ea8f558758df80b0fbe89473002082566fdd0bc0d64fa34c1508df858efc'&&controller.groupSha256==='627f829314bfa916dcbba4c5ffd159dc7c2125d008c5b73da946e4801bd8a6bb'&&controller.driverSha256===sha(driver)&&controller.nativeCapsuleSha256===SERVICE_STATUS_NATIVE&&controller.resultSha256===SERVICE_STATUS_HTTP&&controller.readonlyBind===true&&controller.readonlyRoot===true&&controller.uid===1000&&controller.network==='none'&&controller.memoryBytes===4294967296&&controller.cpuQuota===200000&&controller.isolatedNamespaceChecksPassed===true&&controller.removed===true&&controller.freshData===true&&controller.completed===true);
 need(result.classification==='research-only-not-qualification'&&result.stage==='complete'&&result.image===controller.manifest&&same(result.seedCounts,{synthetic_home:0})&&result.rowsUnchanged===false&&same(Object.keys(object(result.cases)).sort(),ids.map(label).sort()));
 for(const id of ids)need(same(result.cases[label(id)],httpExpected));
}
export function validateServiceStatusReferences(effect:unknown,ingress:unknown,id:string,binding:{handlerSha256:string;handlerGitBlobSha:string;databaseInitializationRequired?:true;sideEffect:string},outcomePath:string,root:string):void {
 const identity=serviceStatusIdentity(id);need(identity&&binding.databaseInitializationRequired===true&&binding.sideEffect==='lifecycle'&&binding.handlerSha256===identity[0]&&binding.handlerGitBlobSha===identity[1]);
 const exact=(value:unknown,prefix:string,digest:string)=>{const row=object(value);need(Object.keys(row).sort().join(',')==='artifact,sha256'&&row.artifact===`provenance/qualification/${prefix}-${digest}.json`&&row.sha256===digest);};
 exact(effect,'service-status-native',SERVICE_STATUS_NATIVE);exact(ingress,'ingress',SERVICE_STATUS_INGRESS);
 const manifest=receipt(root,'ingress',SERVICE_STATUS_INGRESS);need(same(manifest,{schemaVersion:1,classification:'research-only-not-qualification',profile:'service-status',operations:ids,nativeSha256:SERVICE_STATUS_NATIVE,httpSha256:SERVICE_STATUS_HTTP,controllerSha256:SERVICE_STATUS_CONTROLLER}));
 need(/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(outcomePath)||/^\.agents\/state\/omp-provider-release\/qualification-observations\/[a-f0-9]{64}\.json$/.test(outcomePath));
 const outcome=object(JSON.parse(file(root,outcomePath).toString())),obs=object(outcome.observation);need(outcome.operationId===id&&same(obs.before,{...missing,updateAvailable:false})&&same(obs.after,{...seeded,updateAvailable:true})&&same(obs.result,{status:200,body:{...seeded,updateAvailable:true}}));validateServiceStatusResearch(root);
}
