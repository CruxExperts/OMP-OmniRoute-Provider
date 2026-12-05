/** Validate the three bodyless HEAD observations across source and stock auth modes. */
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {V1_CATALOG_NATIVE,V1_CATALOG_HTTP,V1_CATALOG_AUTH_RESULT,validateV1CatalogResearch} from './v1-catalog-evidence.ts';
const hash=(v:Uint8Array)=>createHash('sha256').update(v).digest('hex');
const need=(v:unknown)=>{if(!v)throw Error('Invalid v1 catalog HEAD evidence');};
const file=(root:string,p:string)=>readFileSync(resolve(root,p));
export const V1_HEAD_OPEN='e4aed40829356ae46bc4246e83e723f0f706b69c2ebbdc9f7d4e8ee816186fd3';
export const V1_HEAD_OPEN_CONTROLLER='779d3cb9f9894cc3378e58adfbb5044de63c3c68f4e7c5e0499e5a7aba45907b';
export const V1_HEAD_KEY='4d02a52dbd27449a83a555b9176f8e448c9ee0b5d851049ba062bffad1ba2981';
export const V1_HEAD_KEY_CONTROLLER='4894537c3e5af8f88d77d628a4efc1c12a812e5309e7098460d4e8188c7fbf93';
export const V1_HEAD_IDS=['HEAD /api/v1/models','HEAD /api/v1/models/query','HEAD /api/v1/models/{model}'] as const;
const names=['models_head','query_head','model_head'];
export function validateV1CatalogHeadResearch(root:string):void{
 validateV1CatalogResearch(root);
 const load=(p:string,d:string)=>{const b=file(root,`provenance/qualification/v1-catalog-${p}-${d}.json`);need(hash(b)===d);return JSON.parse(b.toString());};
 const native=load('native',V1_CATALOG_NATIVE),session=load('http',V1_CATALOG_HTTP),denied=load('auth-result',V1_CATALOG_AUTH_RESULT);
 const open=load('head-open-result',V1_HEAD_OPEN),openController=load('head-open-controller',V1_HEAD_OPEN_CONTROLLER),key=load('head-key-result',V1_HEAD_KEY),keyController=load('head-key-controller',V1_HEAD_KEY_CONTROLLER);
 for(const [lane,result,controller,digest,producer,groupSha] of [
  ['head-open',open,openController,V1_HEAD_OPEN,'74ea9d14f5acee257794ed14f38ef97539c3f57ae75a25bf12e2fcf2f9947bdd','38c9221efecff8ef73a8044999d8eef646bcb1f3019a7f2e6eab8a867d13feb3'],
  ['head-key',key,keyController,V1_HEAD_KEY,'cb036e4e1fb2afab7483b9c783bac014399487c4f2c0fc6400d8e1cb6b5dd7a8','e66395d013cda583a21f226983530336267ce2db8dd442bc51dd7951db043e64'],
 ] as const){
  const driver=file(root,`test/fixtures/ingress-cohorts/sqlite-read-v1-catalog-${lane}/http-driver.mjs`);
  need(controller.schemaVersion===1&&controller.backend==='rootless-podman'&&controller.profile==='sqlite-read'&&controller.group===`v1-catalog-${lane}`&&controller.producerSha256===producer&&controller.groupSha256===groupSha&&controller.driverSha256===hash(driver)&&controller.nativeCapsuleSha256===V1_CATALOG_NATIVE&&controller.resultSha256===digest);
  need(controller.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&controller.platform==='linux/amd64'&&controller.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&controller.readonlyBind===true&&controller.readonlyRoot===true&&controller.uid===1000&&controller.network==='none'&&controller.memoryBytes===4294967296&&controller.cpuQuota===200000&&controller.isolatedNamespaceChecksPassed===true&&controller.removed===true&&controller.freshData===true&&controller.completed===true);
  need(result.classification==='research-only-not-qualification'&&result.stage==='complete'&&result.image===controller.manifest&&JSON.stringify(result.seedCounts)===JSON.stringify({synthetic_home:0})&&JSON.stringify(Object.keys(result.cases).sort())===JSON.stringify([...names].sort()));
 }
 for(const name of names){
  for(const row of native.observations)need(row.cases[name].status===200&&row.cases[name].empty===true&&row.cases[name].changes===0&&row.cases[name].changedTables.length===0);
  need(session.cases[name].status===200&&session.cases[name].empty===true&&denied.cases[name].anonymousStatus===401&&denied.cases[name].invalidStatus===401&&denied.cases[name].empty===true);
  for(const response of [open.cases[name].anonymous,open.cases[name].invalid,key.cases[name]])need(response.status===200&&response.empty===true&&response.contentType==='application/json');
  for(const changes of [open.cases[name].anonymousChangedTables,open.cases[name].invalidChangedTables,key.cases[name].changedTables])need(Array.isArray(changes)&&changes.every((x:unknown)=>x==='key_value'||x==='proxy_payload_traffic'));
 }
}
export const V1_HEAD_INGRESS='13a7c58d5b9084f6945c63ae4bb6d0b3f1887c27b71fd5a24384b1599fed98e7';
/** Admission is source-specific; these references alone do not publish eligibility. */
export function validateV1HeadReferences(effect:unknown,ingress:unknown,id:string,binding:{handlerSha256:string;handlerGitBlobSha:string;databaseInitializationRequired?:true},outcomePath:string,root:string):void{
 const identity=V1_HEAD_IDS.includes(id as typeof V1_HEAD_IDS[number]);need(identity&&binding.databaseInitializationRequired===true);
 const expectedIdentity:Record<string,readonly [string,string]>={
  'HEAD /api/v1/models':['11e62a01a72590e18354e8629024961e707a9ec2a83ea096804f7b0a74b5bf30','babb86da5a8150bc52623021cfc9d574866eaddb'],
  'HEAD /api/v1/models/query':['d0801096e8529715341d5c497f7338e8fe153bcacbdcfa6763479d824c37d82b','e7c4ed486a12f3312039c7bb95c9c7c0f274f03e'],
  'HEAD /api/v1/models/{model}':['de9bcb8b9e7677c73d303d4ae8e5a490aeea1f746455088367827b2b52bb7f03','a24816a4e0c36c185d65cad94e38708724d5ec22'],
 };
 need(binding.handlerSha256===expectedIdentity[id]?.[0]&&binding.handlerGitBlobSha===expectedIdentity[id]?.[1]);
 const exact=(value:unknown,artifact:string,digest:string)=>{need(value&&typeof value==='object'&&!Array.isArray(value));const v=value as Record<string,unknown>;need(Object.keys(v).sort().join(',')==='artifact,sha256'&&v.artifact===artifact&&v.sha256===digest);};
 exact(effect,`provenance/qualification/v1-catalog-native-${V1_CATALOG_NATIVE}.json`,V1_CATALOG_NATIVE);
 exact(ingress,`provenance/qualification/ingress-${V1_HEAD_INGRESS}.json`,V1_HEAD_INGRESS);
 const bytes=file(root,`provenance/qualification/ingress-${V1_HEAD_INGRESS}.json`);need(hash(bytes)===V1_HEAD_INGRESS);const manifest=JSON.parse(bytes.toString());
 need(manifest.schemaVersion===1&&manifest.classification==='head-research-candidate'&&JSON.stringify(manifest.operations)===JSON.stringify(V1_HEAD_IDS)&&manifest.nativeSha256===V1_CATALOG_NATIVE&&manifest.sessionHttpSha256===V1_CATALOG_HTTP&&manifest.denialHttpSha256===V1_CATALOG_AUTH_RESULT&&manifest.openHttpSha256===V1_HEAD_OPEN&&manifest.keyHttpSha256===V1_HEAD_KEY);
 need(/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(outcomePath)||/^\.agents\/state\/omp-provider-release\/qualification-observations\/[a-f0-9]{64}\.json$/.test(outcomePath));
 const outcome=JSON.parse(file(root,outcomePath).toString()),observation=outcome.observation;need(outcome.operationId===id&&observation?.before?.catalogCalls===0&&observation?.after?.catalogCalls===0&&observation?.result?.status===200&&observation?.result?.body===null);
 validateV1CatalogHeadResearch(root);
}
