/** Fresh single-group stock proof; no service is launched. */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { canonicalizeJson } from '../src/admin/registry.ts';
import { SETTINGS_CLUSTER_IDENTITIES } from '../src/admin/source-settings-cluster.ts';
import { operationEvidenceBinding } from './generate-contracts.ts';
import { SETTINGS_CLUSTER_NATIVE, SETTINGS_CLUSTER_HTTP, SETTINGS_CLUSTER_ALIAS_NATIVE, SETTINGS_CLUSTER_ALIAS_HTTP, SETTINGS_CLUSTER_ALIAS_IDS, validateSettingsClusterReferences, settingsClusterDriver, settingsClusterAliasHttpDriver } from './settings-cluster-evidence.ts';
const sha=(v:Uint8Array)=>createHash('sha256').update(v).digest('hex'),same=(a:unknown,b:unknown)=>canonicalizeJson(a)===canonicalizeJson(b);
function need(v:unknown):asserts v{if(!v)throw Error('Invalid fresh settings cluster observation');}
function object(v:unknown):Record<string,any>{need(v&&typeof v==='object'&&!Array.isArray(v));return v as Record<string,any>;}
export function validateFreshSettingsCluster(controllerValue:unknown,resultBytes:Uint8Array,reference:unknown,driverSha:string):void{
 const c=object(controllerValue),r=object(JSON.parse(Buffer.from(resultBytes).toString())),prior=object(reference);
 need(c.schemaVersion===1&&c.backend==='rootless-podman'&&c.profile==='sqlite-read'&&c.group==='settings-cluster'&&c.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&c.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&c.platform==='linux/amd64');
 need(c.producerSha256==='3aa2a4fb88e31a2f5bdb310862cbba5e8bd705a7d6374bf093f01931ddc48c64'&&c.groupSha256==='819531c96c227f25a621281581f880ccbfa59cbc40812d7dc5b5c594819a616c'&&c.driverSha256===driverSha&&c.nativeCapsuleSha256===SETTINGS_CLUSTER_NATIVE&&c.resultSha256===sha(resultBytes));
 need(c.readonlyBind===true&&c.readonlyRoot===true&&c.uid===1000&&c.network==='none'&&c.memoryBytes===4294967296&&c.cpuQuota===200000&&c.isolatedNamespaceChecksPassed===true&&c.freshData===true&&c.removed===true&&c.completed===true);
 need(r.classification==='research-only-not-qualification'&&r.stage==='complete'&&r.image===c.manifest&&r.rowsUnchanged===false&&same(r.seedCounts,{synthetic_home:0})&&same(r.cases,prior.cases));
}
export function validateFreshSettingsClusterAliases(controllerValue:unknown,resultBytes:Uint8Array,reference:unknown,driverSha:string):void{
 const c=object(controllerValue),r=object(JSON.parse(Buffer.from(resultBytes).toString())),prior=object(reference);
 need(c.schemaVersion===1&&c.backend==='rootless-podman'&&c.profile==='sqlite-read'&&c.group==='settings-cluster'&&c.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&c.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&c.platform==='linux/amd64');
 need(c.producerSha256==='3aa2a4fb88e31a2f5bdb310862cbba5e8bd705a7d6374bf093f01931ddc48c64'&&c.groupSha256==='e258d22677f132dbfd6ba62fc43b4f76a426b9c7898adeaf0bcf0ba5aa89b004'&&c.driverSha256===driverSha&&c.nativeCapsuleSha256===SETTINGS_CLUSTER_ALIAS_NATIVE&&c.resultSha256===sha(resultBytes));
 need(c.readonlyBind===true&&c.readonlyRoot===true&&c.uid===1000&&c.network==='none'&&c.memoryBytes===4294967296&&c.cpuQuota===200000&&c.isolatedNamespaceChecksPassed===true&&c.freshData===true&&c.removed===true&&c.completed===true);
 need(r.classification==='research-only-not-qualification'&&r.stage==='complete'&&r.image===c.manifest&&r.rowsUnchanged===false&&same(r.seedCounts,{synthetic_home:0})&&same(r.cases,prior.cases));
}
function verifyFreshSettingsClusterAliases(selected:Record<string,any>[],root:string):number{
 need(selected.length===SETTINGS_CLUSTER_ALIAS_IDS.length&&new Set(selected.map(row=>row.operationId)).size===SETTINGS_CLUSTER_ALIAS_IDS.length&&selected.every(row=>SETTINGS_CLUSTER_ALIAS_IDS.includes(row.operationId)&&row.status==='verified'));
 need(isAbsolute(root)&&realpathSync(root)===root);for(const row of selected){const binding=operationEvidenceBinding(row.operationId,row.contract);validateSettingsClusterReferences(row.effectEvidence,row.ingressEvidence,row.operationId,binding,object(row.test).observedOutcome,root);}
 const wrapper=process.env.PINNED_INGRESS_PODMAN;need(wrapper&&isAbsolute(wrapper)&&realpathSync(wrapper)===wrapper);
 const native=resolve(root,`provenance/qualification/settings-cluster-native-${SETTINGS_CLUSTER_ALIAS_NATIVE}.json`),driverSha=sha(settingsClusterAliasHttpDriver(root)),prior=JSON.parse(readFileSync(resolve(root,`provenance/qualification/settings-cluster-result-${SETTINGS_CLUSTER_ALIAS_HTTP}.json`),'utf8'));
 const stage=execFileSync('python3',[resolve(root,'test/fixtures/settings-cluster/alias-http-stage.py'),native],{cwd:root,encoding:'utf8',timeout:120000}).trim(),state=realpathSync(resolve(root,'.agents/state/settings-cluster')),rel=relative(state,stage);
 need(isAbsolute(stage)&&realpathSync(stage)===stage&&/^http-stage-[A-Za-z0-9_]+$/.test(rel)&&!rel.startsWith(`..${sep}`));const parent=mkdtempSync(resolve(state,'fresh-alias-'));
 try{const output=resolve(parent,'case'),done=object(JSON.parse(execFileSync('python3',[resolve(stage,'scripts/official-image-ingress.py'),'--profile','sqlite-read','--group','settings-cluster','--native-capsule',native,'--output-dir',output],{cwd:root,encoding:'utf8',timeout:900000,maxBuffer:1024*1024})));need(done.profile==='sqlite-read'&&done.completed===true);validateFreshSettingsClusterAliases(JSON.parse(readFileSync(resolve(output,'controller.json'),'utf8')),readFileSync(resolve(output,'result.json')),prior,driverSha);rmSync(stage,{recursive:true,force:true});rmSync(parent,{recursive:true,force:true});return selected.length;
 }catch{const error=Error('Fresh settings alias replay failed; private workspace retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});Object.defineProperty(error,'stage',{value:stage,enumerable:false});throw error;}
}
export function verifyFreshSettingsCluster(entries:readonly unknown[],root:string):number{
 const ids=Object.keys(SETTINGS_CLUSTER_IDENTITIES),selected=entries.map(object).filter(row=>ids.includes(row.operationId));if(!selected.length)return 0;
 if(selected.length===SETTINGS_CLUSTER_ALIAS_IDS.length&&selected.every(row=>SETTINGS_CLUSTER_ALIAS_IDS.includes(row.operationId)))return verifyFreshSettingsClusterAliases(selected,root);
 need(selected.length===ids.length&&new Set(selected.map(row=>row.operationId)).size===ids.length&&selected.every(row=>row.status==='verified'));
 need(isAbsolute(root)&&realpathSync(root)===root);for(const row of selected){const binding=operationEvidenceBinding(row.operationId,row.contract);validateSettingsClusterReferences(row.effectEvidence,row.ingressEvidence,row.operationId,binding,object(row.test).observedOutcome,root);}
 const wrapper=process.env.PINNED_INGRESS_PODMAN;need(wrapper&&isAbsolute(wrapper)&&realpathSync(wrapper)===wrapper);
 const native=resolve(root,`provenance/qualification/settings-cluster-native-${SETTINGS_CLUSTER_NATIVE}.json`),driverSha=sha(settingsClusterDriver(root,'http')),prior=JSON.parse(readFileSync(resolve(root,`provenance/qualification/settings-cluster-result-${SETTINGS_CLUSTER_HTTP}.json`),'utf8'));
 const stage=execFileSync('python3',[resolve(root,'test/fixtures/settings-cluster/http-stage.py'),native],{cwd:root,encoding:'utf8',timeout:120000}).trim(),state=realpathSync(resolve(root,'.agents/state/settings-cluster')),rel=relative(state,stage);
 need(isAbsolute(stage)&&realpathSync(stage)===stage&&/^http-stage-[A-Za-z0-9_]+$/.test(rel)&&!rel.startsWith(`..${sep}`));const parent=mkdtempSync(resolve(state,'fresh-'));
 try{const output=resolve(parent,'case'),done=object(JSON.parse(execFileSync('python3',[resolve(stage,'scripts/official-image-ingress.py'),'--profile','sqlite-read','--group','settings-cluster','--native-capsule',native,'--output-dir',output],{cwd:root,encoding:'utf8',timeout:900000,maxBuffer:1024*1024})));need(done.profile==='sqlite-read'&&done.completed===true);
  validateFreshSettingsCluster(JSON.parse(readFileSync(resolve(output,'controller.json'),'utf8')),readFileSync(resolve(output,'result.json')),prior,driverSha);rmSync(stage,{recursive:true,force:true});rmSync(parent,{recursive:true,force:true});return selected.length;
 }catch{const error=Error('Fresh settings cluster replay failed; private workspace retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});Object.defineProperty(error,'stage',{value:stage,enumerable:false});throw error;}
}
