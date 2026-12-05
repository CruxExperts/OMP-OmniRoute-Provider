/** Freshly exercise the complete admitted HEAD group against the offline stock image. */
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {V1_CATALOG_NATIVE} from './v1-catalog-evidence.ts';
import {V1_HEAD_IDS,V1_HEAD_KEY,validateV1CatalogHeadResearch,validateV1HeadReferences} from './v1-catalog-head-evidence.ts';
import {operationEvidenceBinding} from './generate-contracts.ts';
const hash=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const need=(v:unknown)=>{if(!v)throw Error('Invalid fresh v1 HEAD observation');};
const object=(v:unknown):Record<string,any>=>{need(v&&typeof v==='object'&&!Array.isArray(v));return v as Record<string,any>;};
const names=['models_head','query_head','model_head'];
/** Compare supported behavior and immutable bindings; asynchronous effect timing may vary. */
export function validateFreshV1HeadObservation(controllerValue:unknown,resultBytes:Uint8Array,expected:unknown,driverSha:string):void{
 const c=object(controllerValue),r=object(JSON.parse(Buffer.from(resultBytes).toString())),reference=object(expected);
 need(c.schemaVersion===1&&c.backend==='rootless-podman'&&c.profile==='sqlite-read'&&c.group==='v1-catalog-head-key'&&c.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&c.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&c.platform==='linux/amd64');
 need(c.producerSha256==='cb036e4e1fb2afab7483b9c783bac014399487c4f2c0fc6400d8e1cb6b5dd7a8'&&c.groupSha256==='e66395d013cda583a21f226983530336267ce2db8dd442bc51dd7951db043e64'&&c.driverSha256===driverSha&&c.nativeCapsuleSha256===V1_CATALOG_NATIVE&&c.resultSha256===hash(resultBytes));
 need(c.readonlyBind===true&&c.readonlyRoot===true&&c.uid===1000&&c.network==='none'&&c.memoryBytes===4294967296&&c.cpuQuota===200000&&c.isolatedNamespaceChecksPassed===true&&c.freshData===true&&c.removed===true&&c.completed===true);
 need(r.classification==='research-only-not-qualification'&&r.stage==='complete'&&r.image===c.manifest&&JSON.stringify(r.seedCounts)===JSON.stringify({synthetic_home:0})&&typeof r.rowsUnchanged==='boolean');
 const observed=object(r.cases),retained=object(reference.cases);need(JSON.stringify(Object.keys(observed).sort())===JSON.stringify([...names].sort()));
 for(const name of names){const row=object(observed[name]),prior=object(retained[name]);need(row.status===prior.status&&row.status===200&&row.empty===true&&row.contentType==='application/json'&&prior.empty===true&&prior.contentType===row.contentType);need(Array.isArray(row.changedTables)&&row.changedTables.every((v:unknown)=>v==='key_value'||v==='proxy_payload_traffic'));}
}
export function verifyFreshV1CatalogHeads(entries:readonly unknown[],root:string):number{
 const selected=entries.map(object).filter(row=>V1_HEAD_IDS.includes(row.operationId));
 if(!selected.length)return 0;
 need(selected.length===V1_HEAD_IDS.length&&new Set(selected.map(row=>row.operationId)).size===V1_HEAD_IDS.length&&selected.every(row=>row.status==='verified'));
 need(isAbsolute(root)&&realpathSync(root)===root);validateV1CatalogHeadResearch(root);
 for(const row of selected){const binding=operationEvidenceBinding(row.operationId,row.contract);validateV1HeadReferences(row.effectEvidence,row.ingressEvidence,row.operationId,binding,row.test.observedOutcome,root);}
 const wrapper=process.env.PINNED_INGRESS_PODMAN;need(wrapper&&isAbsolute(wrapper)&&realpathSync(wrapper)===wrapper);
 const native=resolve(root,`provenance/qualification/v1-catalog-native-${V1_CATALOG_NATIVE}.json`),retainedPath=resolve(root,`provenance/qualification/v1-catalog-head-key-result-${V1_HEAD_KEY}.json`);
 const retained=JSON.parse(readFileSync(retainedPath,'utf8')),driverSha=hash(readFileSync(resolve(root,'test/fixtures/ingress-cohorts/sqlite-read-v1-catalog-head-key/http-driver.mjs')));
 const parent=mkdtempSync(resolve(realpathSync(tmpdir()),'v1-head-image-'));let stage:string|undefined;
 try{
  const stageText=execFileSync('python3',[resolve(root,'scripts/v1-catalog-http-stage.py'),native,'head-key'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:120000,maxBuffer:1024*1024}).trim();
  const state=realpathSync(resolve(root,'.agents/state/v1-catalog')),rel=relative(state,stageText);need(isAbsolute(stageText)&&realpathSync(stageText)===stageText&&/^http-stage-[A-Za-z0-9_]+$/.test(rel)&&!rel.startsWith(`..${sep}`));stage=stageText;
  const output=resolve(parent,'case'),completion=object(JSON.parse(execFileSync('python3',[resolve(stage,'scripts/official-image-ingress.py'),'--profile','sqlite-read','--group','v1-catalog-head-key','--native-capsule',native,'--output-dir',output],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900000,maxBuffer:1024*1024})));
  need(completion.profile==='sqlite-read'&&completion.completed===true);
  const controller=JSON.parse(readFileSync(resolve(output,'controller.json'),'utf8')),result=readFileSync(resolve(output,'result.json'));validateFreshV1HeadObservation(controller,result,retained,driverSha);
  rmSync(stage,{recursive:true,force:true});rmSync(parent,{recursive:true,force:true});return selected.length;
 }catch{const error=Error('Fresh v1 HEAD replay failed; private workspace retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});if(stage)Object.defineProperty(error,'stage',{value:stage,enumerable:false});throw error;}
}
