/** Exact source, native and stock-image observations for health HEAD only. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { HEALTH_HEAD_ID, HEALTH_HEAD_SOURCE } from '../src/admin/source-health-head.ts';
import { V1_CATALOG_NATIVE, validateV1CatalogResearch } from './v1-catalog-evidence.ts';
import { validateHeldBodylessStock } from '../test/fixtures/held-bodyless/stock/fresh.ts';
export const HEALTH_HEAD_NATIVE='fbc5a83520842513519c3d6c58491f0165d291bd86b1d69d87b7b1c8375a7786';
export const HEALTH_HEAD_INGRESS='8479ddd924de2b1d7c739c68a629ed4ba6643cc497fbf4943d61ed37f4f7ad26';
const sha=(v:Uint8Array)=>createHash('sha256').update(v).digest('hex');
function need(value:unknown):asserts value {if(!value)throw Error('Invalid health HEAD evidence');}
function object(value:unknown):Record<string,any>{need(value&&typeof value==='object'&&!Array.isArray(value));return value as Record<string,any>;}
function file(root:string,name:string):Buffer{return readFileSync(resolve(root,name));}
export function validateHealthHeadResearch(root:string):void {
 validateV1CatalogResearch(root);
 const nativeBytes=file(root,`provenance/qualification/health-head-native-${HEALTH_HEAD_NATIVE}.json`);need(sha(nativeBytes)===HEALTH_HEAD_NATIVE);
 const native=object(JSON.parse(nativeBytes.toString())),previous=object(JSON.parse(file(root,`provenance/qualification/v1-catalog-native-${V1_CATALOG_NATIVE}.json`).toString()));
 need(native.status==='research-observed'&&native.qualification===false);
 const inputs=object(native.inputSha256), prior=object(previous.inputSha256), fixture='test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs';
 need(JSON.stringify(Object.keys(inputs).sort())===JSON.stringify(Object.keys(prior).sort()));
 for(const [name,digest] of Object.entries(prior))need(inputs[name]===(name===fixture?sha(file(root,'test/fixtures/health-head/native-lifecycle.mjs')):digest));
 const source=object(native.sourceIdentity), previousSource=object(previous.sourceIdentity),files=object(source.sourceFilesSha256);
 need(source.sourceArchiveSha256===previousSource.sourceArchiveSha256&&source.effectiveTreeSha256===previousSource.effectiveTreeSha256&&files['src/app/api/v1/models/health/route.ts']===HEALTH_HEAD_SOURCE[0]);
 need(Array.isArray(native.observations)&&native.observations.length===2);
 for(const [index,value] of native.observations.entries()) {const row=object(value), cases=object(row.cases),result=object(cases.health_head);
  need(row.phase===(index?'warm':'cold')&&row.beforeImport===Boolean(index)&&row.driver==='node:sqlite'&&row.countsUnchanged===true&&JSON.stringify(Object.keys(cases))==='["health_head"]'&&result.status===200&&result.empty===true&&result.contentType==='application/json'&&result.changes===0&&Array.isArray(result.changedTables)&&result.changedTables.length===0);
 }
 const dir='test/fixtures/held-bodyless/stock/', result=file(root,dir+'result.json'),controller=file(root,'provenance/qualification/health-head-controller-03a281324c7056675d081d150f4cbd62b17f72ca53cdb10d330a3cfaa6dbaadc.json'),driver=file(root,dir+'http-driver.mjs');
 need(sha(result)==='21f93cf8bdece54331804fd0558b082b87a3d9837d78546176d67de6c125456c'&&sha(controller)==='03a281324c7056675d081d150f4cbd62b17f72ca53cdb10d330a3cfaa6dbaadc'&&sha(driver)==='aed5834a182f13387425e9ae5a241d72df3a0feeeea4659d97f9800727a9182a');
 validateHeldBodylessStock(JSON.parse(controller.toString()),result,sha(driver),{anchor:V1_CATALOG_NATIVE,group:'4f412e64db2216268a4284dc4ac38d669719e6419b5069179a54972b047fdb06'});
}
export function validateHealthHeadReferences(effect:unknown,ingress:unknown,id:string,binding:{handlerSha256:string;handlerGitBlobSha:string;databaseInitializationRequired?:true},outcomePath:string,root:string):void {
 need(id===HEALTH_HEAD_ID&&binding.databaseInitializationRequired===true&&binding.handlerSha256===HEALTH_HEAD_SOURCE[0]&&binding.handlerGitBlobSha===HEALTH_HEAD_SOURCE[1]);
 const exact=(value:unknown,path:string,digest:string)=>{const row=object(value);need(Object.keys(row).sort().join(',')==='artifact,sha256'&&row.artifact===path&&row.sha256===digest);};
 exact(effect,`provenance/qualification/health-head-native-${HEALTH_HEAD_NATIVE}.json`,HEALTH_HEAD_NATIVE);exact(ingress,`provenance/qualification/ingress-${HEALTH_HEAD_INGRESS}.json`,HEALTH_HEAD_INGRESS);
 const bytes=file(root,`provenance/qualification/ingress-${HEALTH_HEAD_INGRESS}.json`);need(sha(bytes)===HEALTH_HEAD_INGRESS);const item=object(JSON.parse(bytes.toString()));
 need(item.schemaVersion===1&&item.classification==='health-head-research-candidate'&&item.operation===HEALTH_HEAD_ID&&item.nativeSha256===HEALTH_HEAD_NATIVE&&item.stockResultSha256==='21f93cf8bdece54331804fd0558b082b87a3d9837d78546176d67de6c125456c'&&item.stockControllerSha256==='03a281324c7056675d081d150f4cbd62b17f72ca53cdb10d330a3cfaa6dbaadc'&&item.stockDriverSha256==='aed5834a182f13387425e9ae5a241d72df3a0feeeea4659d97f9800727a9182a');
 need(/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(outcomePath)||/^\.agents\/state\/omp-provider-release\/qualification-observations\/[a-f0-9]{64}\.json$/.test(outcomePath));
 const outcome=object(JSON.parse(file(root,outcomePath).toString())),observation=object(outcome.observation);need(outcome.operationId===id&&object(observation.before).dependencyCalls===0&&object(observation.after).dependencyCalls===0&&object(observation.result).status===200&&object(observation.result).body===null);
 validateHealthHeadResearch(root);
}
