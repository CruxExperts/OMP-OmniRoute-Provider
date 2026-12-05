/** Independently validate the bounded OMP stock observation without promoting it. */
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {CLI_SETTINGS_SOURCE_SHA256, validateCliSettingsResearch} from './cli-settings-evidence.ts';
const hash=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex');
const need=(v:unknown)=>{if(!v)throw Error('Invalid OMP stock research evidence');};
const asObject=(v:unknown):Record<string,any>=>{need(v&&typeof v==='object'&&!Array.isArray(v));return v as Record<string,any>;};
const equal=(a:unknown,b:unknown)=>canonicalizeJson(a)===canonicalizeJson(b);
export const CLI_OMP_RESULT_SHA256='f71be3ebe7c6ef81e4f490724362fd9f3f99775154e83ba9b9f3bf599871e930';
export const CLI_OMP_CONTROLLER_SHA256='9054bc7d878829e62eb63db382e429ecda9b6ede44e78f68ceba1aeea0f48826';
export function validateCliOmpResearch(root:string):void{
 validateCliSettingsResearch(root);
 const file=(name:string)=>readFileSync(resolve(root,name));
 const resultBytes=file(`provenance/qualification/cli-settings-omp-result-${CLI_OMP_RESULT_SHA256}.json`);
 const controllerBytes=file(`provenance/qualification/cli-settings-omp-controller-${CLI_OMP_CONTROLLER_SHA256}.json`);
 need(hash(resultBytes)===CLI_OMP_RESULT_SHA256&&hash(controllerBytes)===CLI_OMP_CONTROLLER_SHA256);
 const result=asObject(JSON.parse(resultBytes.toString())),controller=asObject(JSON.parse(controllerBytes.toString()));
 const index=asObject(JSON.parse(file('test/fixtures/official-image/sqlite-read-profiles.json').toString()));
 const descriptor=file('test/fixtures/official-image/sqlite-read-groups/cli-settings-omp.json'),group=asObject(JSON.parse(descriptor.toString()));
 const driver=file('test/fixtures/ingress-cohorts/sqlite-read-cli-settings-omp/http-driver.mjs');
 need(asObject(index.groups)['cli-settings-omp']===hash(descriptor)&&group.driverSha256===hash(driver)&&group.nativeSha256===CLI_SETTINGS_SOURCE_SHA256);
 need(equal(group.caseKeys,['omp'])&&equal(group.seedCounts,{synthetic_home:0}));
 need(controller.schemaVersion===1&&controller.backend==='rootless-podman'&&controller.profile==='sqlite-read'&&controller.group==='cli-settings-omp');
 need(controller.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&controller.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&controller.platform==='linux/amd64');
 need(controller.groupSha256===hash(canonicalizeJson(group))&&controller.driverSha256===hash(driver)&&controller.nativeCapsuleSha256===CLI_SETTINGS_SOURCE_SHA256&&controller.resultSha256===hash(resultBytes));
 need(controller.producerSha256===hash(file('scripts/official-image-ingress.py'))&&controller.readonlyBind===true&&controller.readonlyRoot===true&&controller.uid===1000&&controller.network==='none'&&controller.memoryBytes===4294967296&&controller.cpuQuota===200000&&controller.isolatedNamespaceChecksPassed===true&&controller.removed===true&&controller.freshData===true&&controller.completed===true);
 need(result.classification==='research-only-not-qualification'&&result.stage==='complete'&&result.image===controller.manifest&&result.rowsUnchanged===true&&equal(result.seedCounts,group.seedCounts));
 need(equal(result.cases,{omp:{anonymousStatus:401,invalidStatus:403,absent:true,agentDbFallback:true,seeded:true,malformedMasked:true,readFailureStatus:500,readsUnchanged:true}}));
 need(!/fixture-private|Bearer |\/home\//.test(resultBytes.toString()));
}
