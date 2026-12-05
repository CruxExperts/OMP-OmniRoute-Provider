import {expect,test} from 'bun:test';
import {PROVIDER_INFERENCE_HOST_SHA256,PROVIDER_INFERENCE_NATIVE_SHA256,PROVIDER_INFERENCE_DRIVER_SHA256,PROVIDER_INFERENCE_OPERATION_IDS,validateProviderHostReceipts} from '../src/provider-inference-receipts.ts';
const names=['normal_chat','normal_alias','normal_responses','raw_chat','raw_alias','raw_responses','canonical_chat','canonical_responses'];
const goodCase={configured:true,exitOk:true,reply:true,exactPath:true,requestCount:1,providerRequests:1,keyInOutput:false};
function sample(version:'19.4.3'|'19.4.4'){
 const archive='a'.repeat(64);
 const controller={schemaVersion:1,backend:'rootless-podman',profile:'sqlite-read',group:'vscode-inference-omp',platform:'linux/amd64',uid:1000,network:'none',manifest:'sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32',config:'sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680',cpuQuota:200000,memoryBytes:4294967296,producerSha256:'f345478ebb72d4d242f8131c0ed6856537beb963a95d649a1421f7c15d008322',groupSha256:'e7cebf397d5d80f060a6779afe134255b86a1e56d803a3c38574e09c16907e84',ompBinarySha256:PROVIDER_INFERENCE_HOST_SHA256[version],packageArchiveSha256:archive,nativeCapsuleSha256:PROVIDER_INFERENCE_NATIVE_SHA256,driverSha256:PROVIDER_INFERENCE_DRIVER_SHA256,resultSha256:'b'.repeat(64),readonlyBind:true,readonlyRoot:true,isolatedNamespaceChecksPassed:true,removed:true,freshData:true,completed:true};
 const result={classification:'research-only-not-qualification',stage:'complete',image:controller.manifest,seedCounts:{synthetic_home:0},rowsUnchanged:false,checks:{complete:true,freshDatabase:true,gatewayModelDiscovered:true,ompInstallExit:true,localArchiveFetched:true,ompDiscoveryExit:true,ompModelPresent:true},statuses:{initialModels:401,login:200,nodeCreate:201,providerCreate:201,runtimeModels:200,modelCreate:200,keyCreate:201},cases:Object.fromEntries(names.map(name=>[name,{...goodCase}]))};
 return {archive,controller,result};
}
test('host receipt requires all eight cases, the exact package and approved host',()=>{
 expect(PROVIDER_INFERENCE_OPERATION_IDS).toHaveLength(8);
 for(const version of ['19.4.3','19.4.4'] as const){
  const {archive,controller,result}=sample(version);expect(()=>validateProviderHostReceipts(controller,result,archive,version)).not.toThrow();
  expect(()=>validateProviderHostReceipts(controller,result,'f'.repeat(64),version)).toThrow();
  expect(()=>validateProviderHostReceipts({...controller,ompBinarySha256:'0'.repeat(64)},result,archive,version)).toThrow();
  expect(()=>validateProviderHostReceipts(controller,{...result,error:'failure'},archive,version)).toThrow();
  const missing={...result.cases};delete missing.canonical_chat;expect(()=>validateProviderHostReceipts(controller,{...result,cases:missing},archive,version)).toThrow();
  expect(()=>validateProviderHostReceipts(controller,{...result,cases:{...result.cases,raw_chat:{...goodCase,requestCount:2}}},archive,version)).toThrow();
 }
});
