/** Source-bound research evidence for the held four-route catalog candidate. */
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {CATALOG_FOUR_IDS,catalogFourIdentity} from '../src/admin/source-catalog-four.ts';
import {V1_CATALOG_AUTH_RESULT,V1_CATALOG_NATIVE,validateV1CatalogResearch} from './v1-catalog-evidence.ts';
const digests={native:'f45eeb789036313e22141d55ec2fcd8aea283cf4dba6d93f6ecf4497c7a2dd83',http:'5b91ba75556b0a0017b92a9f948a7802d204cecafba17e3ad52ebe8bfd1c9e1d',controller:'70445344aae1dcb0e8a4b2c3309b80757f3a3001a525cbdc8e1ee4af5cee0e4e',faultNative:'adf8ab9722ba2601aaf2f431ea4011d08bc971bc981fe5cd62aa366edc8e253a',faultHttp:'0325b2d5b293c88d606b88be7fdb37587e40169377ffa8b6133cf5b8d69ff8ed',faultController:'71c3a9fe6bf3b52fbc4c4ad4b3c3f9e228fb487bdd83edd9e658a0853ab6e832',queryNative:'499d36cef541a2acab94b6562647190bd6baeff1d8871541eb7b73ddd8c684e8',queryHttp:'d602e9a7b5ba6e682b1b10513cba8262c39a7180b3395e7da55b54a2560bba85',queryController:'d2b88955b12b5a4d0eee99a65070730f7decfc3c3a582b3674314fe90c983631',openHttp:'38896431ab7b1ced2375e28e0edd6f8f32c63a536e245ad0159b4c644aaa4ae8',openController:'10940797c5795ef7b1b0a91d10b23807eeb7c0aa5d83ac91e12edde6cdc9a941'} as const;
export { digests as catalogFourDigests, receipt as readCatalogReceipt };
export const CATALOG_FOUR_NATIVE=digests.faultNative;
export const CATALOG_FOUR_INGRESS='5a8234de02adba99eae107e0c9c56341ccf31d5745fb2d47587159cd352fc82d';
export const CATALOG_FOUR_REFRESH='0222f4037d45f51696f4c71950c45556ad98cc5542495df1c32d61e90da12efb';
const hash=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex');
function need(v:unknown):asserts v{if(!v)throw Error('Invalid catalog four evidence');}
const object=(v:unknown):Record<string,any>=>{need(v&&typeof v==='object'&&!Array.isArray(v));return v as Record<string,any>;};
const same=(a:unknown,b:unknown)=>canonicalizeJson(a)===canonicalizeJson(b);
function file(root:string,name:string):Buffer{need(!isAbsolute(name)&&!name.includes('\\')&&name.split('/').every(x=>x&&x!=='.'&&x!=='..'));const p=resolve(root,name),r=relative(root,p),i=lstatSync(p);need(r!=='..'&&!r.startsWith(`..${sep}`)&&!isAbsolute(r)&&i.isFile()&&!i.isSymbolicLink()&&realpathSync(p)===p&&i.size<=64*1024*1024);return readFileSync(p);}
function receipt(root:string,lane:string,digest:string){const b=file(root,`provenance/qualification/${lane}-${digest}.json`);need(hash(b)===digest);return object(JSON.parse(b.toString()));}
function stock(root:string,group:string,controllerLane:string,controllerDigest:string,resultLane:string,resultDigest:string,nativeDigest:string,driver:string){
 const c=receipt(root,controllerLane,controllerDigest),r=receipt(root,resultLane,resultDigest);
 need(c.schemaVersion===1&&c.backend==='rootless-podman'&&c.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&c.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&c.platform==='linux/amd64'&&c.profile==='sqlite-read'&&c.group===group&&c.readonlyBind===true&&c.readonlyRoot===true&&c.uid===1000&&c.network==='none'&&c.memoryBytes===4294967296&&c.cpuQuota===200000&&c.isolatedNamespaceChecksPassed===true&&c.removed===true&&c.freshData===true&&c.completed===true&&c.nativeCapsuleSha256===nativeDigest&&c.resultSha256===resultDigest&&c.driverSha256===hash(file(root,driver)));
 need(r.classification==='research-only-not-qualification'&&r.stage==='complete'&&r.image===c.manifest);return r;
}
export function validateCatalogFourResearch(root:string):void{
 validateV1CatalogResearch(root);
 const native=receipt(root,'catalog-four-native',digests.native),query=receipt(root,'catalog-query-native',digests.queryNative),fault=receipt(root,'catalog-four-fault-native',digests.faultNative),refresh=receipt(root,'catalog-refresh-native',CATALOG_FOUR_REFRESH);
 for(const [value,fixture] of [[native,'test/fixtures/catalog-four-native/lifecycle.mjs'],[query,'test/fixtures/catalog-query-native/lifecycle.mjs'],[fault,'test/fixtures/catalog-four-native/storage-fault.mjs'],[refresh,'test/fixtures/catalog-refresh-native/lifecycle.mjs']] as const){need(value.status==='research-observed'&&value.qualification===false);const key=fixture.endsWith('storage-fault.mjs')?'test/fixtures/pinned-ingress/sqlite-read-native-failure.mjs':'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs';need(value.inputSha256[key]===hash(file(root,fixture)));}
 const matched=stock(root,'catalog-four','catalog-four-controller',digests.controller,'catalog-four-http',digests.http,digests.native,'test/fixtures/ingress-cohorts/sqlite-read-catalog-four/http-driver.mjs');
 const q=stock(root,'catalog-query','catalog-query-controller',digests.queryController,'catalog-query-http',digests.queryHttp,digests.queryNative,'test/fixtures/ingress-cohorts/sqlite-read-catalog-query/http-driver.mjs');
 const f=stock(root,'catalog-four-fault','catalog-four-fault-controller',digests.faultController,'catalog-four-fault-http',digests.faultHttp,digests.native,'test/fixtures/ingress-cohorts/sqlite-read-catalog-four-fault/http-driver.mjs');
 const open=stock(root,'catalog-four-open','catalog-four-open-controller',digests.openController,'catalog-four-open-http',digests.openHttp,V1_CATALOG_NATIVE,'test/fixtures/ingress-cohorts/sqlite-read-catalog-four-open/http-driver.mjs');
 const expected={models_get:{status:200,projection:{modelCount:4,expectedPresent:true}},query_get:{status:404,projection:{}},query_post:{status:200,projection:{modelCount:1,expectedPresent:true}},model_get:{status:200,projection:{found:true}},model_missing:{status:404,projection:{}}};
 need(Array.isArray(native.observations)&&native.observations.length===2);for(const [name,value] of Object.entries(expected)){need(same(matched.cases[name].first,value)&&same(matched.cases[name].warm,value)&&matched.cases[name].nativeMatched===true);for(const phase of native.observations)for(const k of ['first','warm'])need(phase.cases[name][k].status===value.status&&same(phase.cases[name][k].projection,value.projection));}
 need(Array.isArray(refresh.observations)&&refresh.observations.length===2);for(const phase of refresh.observations)for(const [name,value] of Object.entries(expected)){const item=phase.cases[name];need(Number.isSafeInteger(item.failureAttempts)&&item.failureAttempts>0&&Number.isSafeInteger(item.recoveryAttempts)&&item.recoveryAttempts>0);for(const k of ['fault','recovery'])need(item[k].status===value.status&&same(item[k].projection,value.projection));}
 need(Array.isArray(query.observations)&&query.observations.length===2);for(const phase of query.observations)for(const name of ['runtime','invalid','anonymous'])need(phase.cases[name].status===200&&phase.cases[name].found===true);
 for(const [name,status,found] of [['runtime',200,true],['session',200,true],['invalid',401,false],['anonymous',401,false]] as const)for(const k of ['first','warm'])need(q.cases[name][k].status===status&&q.cases[name][k].found===found&&q.cases[name].expectedMatched===true);
 for(const [name,recovery] of [['models_get',200],['query_get',404],['query_post',200],['model_get',200],['model_missing',404]] as const)need(f.storageFault[name].status===500&&f.storageFault[name].recoveredStatus===recovery&&f.storageFault[name].recoveredThrew===false);
 for(const [name,status] of [['models',200],['query_get',404],['query_post',200],['model_get',404]] as const)need(fault.cases[name].faultCalls>0&&fault.cases[name].recoveredStatus===status&&fault.cases[name].recoveredThrew===false);
 for(const [name,status] of [['models_get',200],['query_get',404],['query_post',200],['model_get',404]] as const)for(const k of ['anonymous','invalid'])need(open.cases[name][k].status===status);
 const auth=receipt(root,'v1-catalog-auth-result',V1_CATALOG_AUTH_RESULT);for(const name of ['models_get','query_get','query_post','model_get'])need(auth.cases[name].anonymousStatus===401&&auth.cases[name].invalidStatus===401);
 for(const id of CATALOG_FOUR_IDS)need(catalogFourIdentity(id));
}

/** Validate references for a held candidate; registration is owned by the central generator. */
export function validateCatalogFourReferences(effect:unknown,ingress:unknown,id:string,binding:{handlerSha256:string;handlerGitBlobSha:string;databaseInitializationRequired?:true},outcomePath:string,root:string):void{
 const identity=catalogFourIdentity(id);need(identity&&binding.handlerSha256===identity[0]&&binding.handlerGitBlobSha===identity[1]&&binding.databaseInitializationRequired===true);
 const exact=(v:unknown,artifact:string,digest:string)=>{const row=object(v);need(Object.keys(row).sort().join(',')==='artifact,sha256'&&row.artifact===artifact&&row.sha256===digest);};
 exact(effect,`provenance/qualification/catalog-four-fault-native-${CATALOG_FOUR_NATIVE}.json`,CATALOG_FOUR_NATIVE);exact(ingress,`provenance/qualification/ingress-${CATALOG_FOUR_INGRESS}.json`,CATALOG_FOUR_INGRESS);
 const manifest=receipt(root,'ingress',CATALOG_FOUR_INGRESS);need(manifest.schemaVersion===1&&manifest.classification==='catalog-four-candidate'&&same(manifest.operations,CATALOG_FOUR_IDS)&&manifest.nativeSha256===digests.native&&manifest.httpSha256===digests.http&&manifest.denialHttpSha256===V1_CATALOG_AUTH_RESULT&&manifest.queryNativeSha256===digests.queryNative&&manifest.queryHttpSha256===digests.queryHttp&&manifest.faultNativeSha256===digests.faultNative&&manifest.faultHttpSha256===digests.faultHttp&&manifest.refreshNativeSha256===CATALOG_FOUR_REFRESH&&manifest.openHttpSha256===digests.openHttp);
 need(/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(outcomePath)||/^\.agents\/state\/omp-provider-release\/qualification-observations\/[a-f0-9]{64}\.json$/.test(outcomePath));
 const outcome=object(JSON.parse(file(root,outcomePath).toString())),projection=id==='GET /api/v1/models'?{modelCount:5}:id==='POST /api/v1/models/query'?{modelCount:1}:{found:true};need(outcome.operationId===id&&same(outcome.observation?.before,projection)&&same(outcome.observation?.after,projection)&&same(outcome.observation?.result,{status:200,body:projection}));
 validateCatalogFourResearch(root);
}
