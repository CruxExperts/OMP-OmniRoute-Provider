import {PROVIDER_INFERENCE_ROUTES} from './inference-routes.ts';

/** Offline validation of the exact retained OMP/image observations, never an admin grant. */
export const PROVIDER_INFERENCE_OPERATION_IDS=Object.freeze(PROVIDER_INFERENCE_ROUTES.map(route=>route.operationId));
export const PROVIDER_INFERENCE_NATIVE_SHA256='aedcc4707c690ca704e20da60b6fc066eaacb7ad78b22d3d27565f10f7f060d8';
export const PROVIDER_INFERENCE_DRIVER_SHA256='b2d5b1979ad74ef81f444ab9d35d5dc22c13dd7244733be396d389bc65288893';
export const PROVIDER_INFERENCE_OWNER_SHA256='6573f6451baf5dff04dad3a19eff65a2ba30f28200ac3c1d530f6c9cb6a327ea';
export const PROVIDER_INFERENCE_GROUP_SHA256='bb0a951a1e921ed327317c84d690f3c2bf4e39a13e8d0c273a0af8ea37db6aeb';
export const PROVIDER_INFERENCE_HOST_SHA256=Object.freeze({'19.4.3':'ea713a087e5627cc4aecfba4385e6a47c8f428df85cf1ba61a8ec103e2f7388d','19.4.4':'4dd0a99606debdb0cc3bf374583ef687216cf977837d06c6d3cc998ce550f9f6'});
const names=['normal_chat','normal_alias','normal_responses','raw_chat','raw_alias','raw_responses','canonical_chat','canonical_responses'] as const;
const expected={configured:true,exitOk:true,reply:true,exactPath:true,requestCount:1,providerRequests:1,keyInOutput:false};
function need(value:unknown):asserts value{if(!value)throw Error('invalid provider inference host receipt');}
function record(value:unknown):Record<string,unknown>{need(value&&typeof value==='object'&&!Array.isArray(value));return value as Record<string,unknown>;}
function same(left:unknown,right:unknown):boolean{
 if(left===right)return true;
 if(!left||!right||typeof left!=='object'||typeof right!=='object'||Array.isArray(left)||Array.isArray(right))return false;
 const a=left as Record<string,unknown>,b=right as Record<string,unknown>,ak=Object.keys(a).sort(),bk=Object.keys(b).sort();
 return ak.length===bk.length&&ak.every((key,index)=>key===bk[index]&&same(a[key],b[key]));
}
export function validateProviderHostReceipts(controllerValue:unknown,resultValue:unknown,archiveSha256:string,hostVersion:'19.4.3'|'19.4.4'):void{
 const controller=record(controllerValue),result=record(resultValue);
 need(/^[a-f0-9]{64}$/.test(archiveSha256)&&Object.hasOwn(PROVIDER_INFERENCE_HOST_SHA256,hostVersion));
 need(controller.schemaVersion===1&&controller.backend==='rootless-podman'&&controller.profile==='sqlite-read'&&controller.group==='vscode-inference-omp'&&controller.platform==='linux/amd64'&&controller.uid===1000&&controller.network==='none');
 need(controller.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&controller.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680');
 need(controller.cpuQuota===200000&&controller.memoryBytes===4294967296&&controller.producerSha256===PROVIDER_INFERENCE_OWNER_SHA256&&controller.groupSha256===PROVIDER_INFERENCE_GROUP_SHA256);
 need(controller.ompBinarySha256===PROVIDER_INFERENCE_HOST_SHA256[hostVersion]&&controller.packageArchiveSha256===archiveSha256&&controller.nativeCapsuleSha256===PROVIDER_INFERENCE_NATIVE_SHA256&&controller.driverSha256===PROVIDER_INFERENCE_DRIVER_SHA256&&typeof controller.resultSha256==='string'&&/^[a-f0-9]{64}$/.test(controller.resultSha256));
 for(const key of ['readonlyBind','readonlyRoot','isolatedNamespaceChecksPassed','removed','freshData','completed'])need(controller[key]===true);
 need(result.classification==='research-only-not-qualification'&&result.stage==='complete'&&result.image===controller.manifest&&!Object.hasOwn(result,'error')&&same(result.seedCounts,{synthetic_home:0})&&result.rowsUnchanged===false);
 const checks=record(result.checks),statuses=record(result.statuses),cases=record(result.cases);
 need(checks.complete===true&&checks.freshDatabase===true&&checks.gatewayModelDiscovered===true&&checks.ompInstallExit===true&&checks.localArchiveFetched===true&&checks.ompDiscoveryExit===true&&checks.ompModelPresent===true);
 need(statuses.initialModels===401&&statuses.login===200&&statuses.nodeCreate===201&&statuses.providerCreate===201&&statuses.runtimeModels===200&&(statuses.modelCreate===200||statuses.modelCreate===201)&&(statuses.keyCreate===200||statuses.keyCreate===201));
 need(Object.keys(cases).length===names.length);for(const name of names){const row=record(cases[name]);const {thinkingProbes,...outcome}=row;need(Number.isInteger(thinkingProbes)&&Number(thinkingProbes)>=0&&Number(thinkingProbes)<=40&&same(outcome,expected));}
}
