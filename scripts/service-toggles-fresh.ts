/** Fresh single-group stock proof; no service is launched. */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { canonicalizeJson } from '../src/admin/registry.ts';
import { SERVICE_TOGGLE_IDENTITIES } from '../src/admin/source-service-toggles.ts';
import { operationEvidenceBinding } from './generate-contracts.ts';
import { SERVICE_TOGGLES_NATIVE, SERVICE_TOGGLES_HTTP, validateServiceTogglesReferences } from './service-toggles-evidence.ts';
const sha=(v:Uint8Array)=>createHash('sha256').update(v).digest('hex'),same=(a:unknown,b:unknown)=>canonicalizeJson(a)===canonicalizeJson(b);
function need(v:unknown):asserts v{if(!v)throw Error('Invalid fresh service toggle observation');}
function object(v:unknown):Record<string,any>{need(v&&typeof v==='object'&&!Array.isArray(v));return v as Record<string,any>;}
export function validateFreshServiceToggles(controllerValue:unknown,resultBytes:Uint8Array,reference:unknown,driverSha:string):void{
 const c=object(controllerValue),r=object(JSON.parse(Buffer.from(resultBytes).toString())),prior=object(reference);
 need(c.schemaVersion===1&&c.backend==='rootless-podman'&&c.profile==='sqlite-read'&&c.group==='service-toggles'&&c.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&c.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&c.platform==='linux/amd64');
 need(c.producerSha256==='3aa2a4fb88e31a2f5bdb310862cbba5e8bd705a7d6374bf093f01931ddc48c64'&&c.groupSha256==='92c70e6588df77f1d0dec744bdfbee0f371533da88613cc620c616de70c8aa9d'&&c.driverSha256===driverSha&&c.nativeCapsuleSha256===SERVICE_TOGGLES_NATIVE&&c.resultSha256===sha(resultBytes));
 need(c.readonlyBind===true&&c.readonlyRoot===true&&c.uid===1000&&c.network==='none'&&c.memoryBytes===4294967296&&c.cpuQuota===200000&&c.isolatedNamespaceChecksPassed===true&&c.freshData===true&&c.removed===true&&c.completed===true);
 need(r.classification==='research-only-not-qualification'&&r.stage==='complete'&&r.image===c.manifest&&r.rowsUnchanged===false&&same(r.seedCounts,{synthetic_home:0})&&same(r.cases,prior.cases));
}
export function verifyFreshServiceToggles(entries:readonly unknown[],root:string):number{
 const ids=Object.keys(SERVICE_TOGGLE_IDENTITIES),selected=entries.map(object).filter(row=>ids.includes(row.operationId));if(!selected.length)return 0;
 need(selected.length===ids.length&&new Set(selected.map(row=>row.operationId)).size===ids.length&&selected.every(row=>row.status==='verified'));
 need(isAbsolute(root)&&realpathSync(root)===root);for(const row of selected){const binding=operationEvidenceBinding(row.operationId,row.contract);validateServiceTogglesReferences(row.effectEvidence,row.ingressEvidence,row.operationId,binding,object(row.test).observedOutcome,root);}
 const wrapper=process.env.PINNED_INGRESS_PODMAN;need(wrapper&&isAbsolute(wrapper)&&realpathSync(wrapper)===wrapper);
 const native=resolve(root,`provenance/qualification/service-toggles-native-${SERVICE_TOGGLES_NATIVE}.json`),driverSha=sha(readFileSync(resolve(root,'test/fixtures/service-toggles/http-driver.mjs'))),prior=JSON.parse(readFileSync(resolve(root,`provenance/qualification/service-toggles-result-${SERVICE_TOGGLES_HTTP}.json`),'utf8'));
 const stage=execFileSync('python3',[resolve(root,'test/fixtures/service-toggles/http-stage.py'),native],{cwd:root,encoding:'utf8',timeout:120000}).trim(),state=realpathSync(resolve(root,'.agents/state/service-toggles')),rel=relative(state,stage);
 need(isAbsolute(stage)&&realpathSync(stage)===stage&&/^http-stage-[A-Za-z0-9_]+$/.test(rel)&&!rel.startsWith(`..${sep}`));const parent=mkdtempSync(resolve(state,'fresh-'));
 try{const output=resolve(parent,'case'),done=object(JSON.parse(execFileSync('python3',[resolve(stage,'scripts/official-image-ingress.py'),'--profile','sqlite-read','--group','service-toggles','--native-capsule',native,'--output-dir',output],{cwd:root,encoding:'utf8',timeout:900000,maxBuffer:1024*1024})));need(done.profile==='sqlite-read'&&done.completed===true);
  validateFreshServiceToggles(JSON.parse(readFileSync(resolve(output,'controller.json'),'utf8')),readFileSync(resolve(output,'result.json')),prior,driverSha);rmSync(stage,{recursive:true,force:true});rmSync(parent,{recursive:true,force:true});return selected.length;
 }catch{const error=Error('Fresh service toggles replay failed; private workspace retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});Object.defineProperty(error,'stage',{value:stage,enumerable:false});throw error;}
}
