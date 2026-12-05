/** Independently validate the bounded OMP stock observation without promoting it. */
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {CLI_SETTINGS_SOURCE_SHA256, validateCliSettingsResearch} from './cli-settings-evidence.ts';
import {ompSettingsIdentity} from '../src/admin/source-omp-settings.ts';
const hash=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex');
const need=(v:unknown)=>{if(!v)throw Error('Invalid OMP stock research evidence');};
const asObject=(v:unknown):Record<string,any>=>{need(v&&typeof v==='object'&&!Array.isArray(v));return v as Record<string,any>;};
const equal=(a:unknown,b:unknown)=>canonicalizeJson(a)===canonicalizeJson(b);
export const CLI_OMP_RESULT_SHA256='6652c948a48b2a6aa2d9666e3048c620300a8a7ed23bb03bd1d48e6f38d761bc';
export const CLI_OMP_CONTROLLER_SHA256='ffbbe67f0c18ac67617a5842f6e2b065ea30dcf79beba659fb48ae330de35988';
export const CLI_OMP_INGRESS_SHA256='2b65699bd50a6893423115babde4934a7df0f93d385e448b86e07591a94fba8b';
export function validateCliOmpResearch(root:string):void{
 validateCliSettingsResearch(root);
 const file=(name:string)=>{const base=realpathSync(root),p=resolve(base,name),info=lstatSync(p);need(p.startsWith(`${base}${sep}`)&&info.isFile()&&!info.isSymbolicLink()&&realpathSync(p)===p&&info.size<=64*1024*1024);return readFileSync(p);};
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
 need(equal(result.cases,{omp:{anonymousStatus:401,invalidStatus:403,absent:true,agentDbFallback:true,seeded:true,malformedMasked:true,readFailureStatus:500,recoveredStatus:200,recoveredMasked:true,readsUnchanged:true}}));
 need(!/fixture-private|Bearer |\/home\//.test(resultBytes.toString()));
}

/** Require exact source, native observation and official-image evidence for OMP only. */
export function validateCliOmpReferences(effect:unknown,ingress:unknown,id:string,bindingValue:unknown,root:string):void{
 const identity=ompSettingsIdentity(id),binding=asObject(bindingValue),derivation=asObject(binding.sourceDerivation);
 need(identity&&binding.handlerSha256===identity[0]&&binding.handlerGitBlobSha===identity[1]&&binding.sideEffect==='lifecycle'&&binding.databaseInitializationRequired===true
  &&derivation.record==='provenance/derivations/omniroute-3.8.54-startup/manifest.json'&&derivation.sha256==='f2b898a24644ee6f08fb08d06a1246bba31aeaa85577af233aa4097fe1d39f07'
  &&binding.effectiveTreeSha256==='1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4');
 const ref=(prefix:string,sha256:string)=>({artifact:`provenance/qualification/${prefix}-${sha256}.json`,sha256});
 need(equal(effect,ref('cli-settings-source',CLI_SETTINGS_SOURCE_SHA256))&&equal(ingress,ref('ingress',CLI_OMP_INGRESS_SHA256)));
 const base=realpathSync(root),path=resolve(base,`provenance/qualification/ingress-${CLI_OMP_INGRESS_SHA256}.json`),info=lstatSync(path);
 need(path.startsWith(`${base}${sep}`)&&info.isFile()&&!info.isSymbolicLink()&&realpathSync(path)===path&&info.size<2_000_000);
 const bytes=readFileSync(path);need(hash(bytes)===CLI_OMP_INGRESS_SHA256);
 need(equal(JSON.parse(bytes.toString()),{schemaVersion:1,classification:'research-only-not-qualification',profile:'cli-settings-omp',controller:ref('cli-settings-omp-controller',CLI_OMP_CONTROLLER_SHA256),result:ref('cli-settings-omp-result',CLI_OMP_RESULT_SHA256)}));
 validateCliOmpResearch(base);
}
