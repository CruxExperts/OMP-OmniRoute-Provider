/** Validate the isolated key-group native, storage-fault and stock observations. */
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {KEY_GROUP_READ_IDENTITIES} from '../src/admin/source-key-groups-reads.ts';
import {stageKeyGroups} from './key-groups-native-stage.ts';
export const KEY_GROUP_NATIVE='0c744a0934c7bb065773ded5d95d695446bb8fddd0728b8024a3a95b26861be6';
export const KEY_GROUP_FAULT='1196a33a63a60e0d699bafdc5583281023d0c583f87292035687a4ab3e8a899a';
export const KEY_GROUP_HTTP='c0524bf898d91509ecf7812d69ccb185d42de9c7d4131b6c3fa4ca40974bb0f1';
export const KEY_GROUP_CONTROLLER='1ffa6c131e3d1f6a5f46d8d1f0015b963fa3f90d1fb0afa5acf27f559599c557';
export const KEY_GROUP_INGRESS='9077f2ca47aa815c09c6ebd477f6c913d2e89d97b707d1c17c72bae1dc5d26b6';
const sha=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex'),same=(a:unknown,b:unknown)=>canonicalizeJson(a)===canonicalizeJson(b);
function need(v:unknown):asserts v{if(!v)throw Error('Invalid key-group research evidence');}
const object=(v:unknown):Record<string,any>=>{need(v&&typeof v==='object'&&!Array.isArray(v));return v as Record<string,any>;};
const ref=(prefix:string,sha256:string)=>({artifact:`provenance/qualification/${prefix}-${sha256}.json`,sha256});
function load(root:string,prefix:string,digest:string):Record<string,any>{const b=readFileSync(resolve(root,ref(prefix,digest).artifact));need(sha(b)===digest);return object(JSON.parse(b.toString()));}
const expected={list:{groupCount:1},detail:{memberCount:0,permissionCount:1},members:{memberCount:0},permissions:{permissionCount:1}} as const;
const names=Object.keys(expected) as (keyof typeof expected)[];
export function validateKeyGroupsResearch(root:string):void{
 need(realpathSync(root)===root);const native=load(root,'key-groups-native',KEY_GROUP_NATIVE),fault=load(root,'key-groups-fault',KEY_GROUP_FAULT),result=load(root,'key-groups-http',KEY_GROUP_HTTP),controller=load(root,'key-groups-controller',KEY_GROUP_CONTROLLER),ingress=load(root,'ingress',KEY_GROUP_INGRESS);
 need(native.status==='research-observed'&&native.qualification===false&&fault.status==='research-observed'&&fault.qualification===false&&fault.driver==='node:sqlite');
 for(const [id,identity] of Object.entries(KEY_GROUP_READ_IDENTITIES)){const path=`src/app${id.slice(4).replace('{id}','[id]')}/route.ts`;need(native.sourceIdentity.sourceFilesSha256[path]===identity[0]);}
 need(native.sourceIdentity.sourceArchiveSha256==='263fc515823b2e99e7694e4ae5294ce4c284da774ce8471061744cff7fffbca0'&&native.sourceIdentity.effectiveTreeSha256==='1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4'&&fault.sourceIdentity.coreOriginalSha256==='f4954e5cd92c411f376f0a120aedea6c4b34b327cda321ef83bd4f2677387c6e'&&fault.sourceIdentity.coreExecutedSha256==='ea15d25f00368779143e4404408a5b6e271c7db3529c2f5507c25d98e24c9ae5');
 const parent=mkdtempSync(resolve(realpathSync(tmpdir()),'key-groups-evidence-'));
 try{for(const [lane,receipt] of [['native',native],['failure',fault]] as const){const {stage}=stageKeyGroups(root,parent,lane),declaration=object(JSON.parse(readFileSync(resolve(stage,'test/pinned-ingress.test.ts.inputs.json'),'utf8')));need(declaration.schemaVersion===1&&Array.isArray(declaration.files));const paths=['test/pinned-ingress.test.ts','test/pinned-ingress.test.ts.inputs.json',...declaration.files];need(new Set(paths).size===paths.length&&same(Object.keys(object(receipt.inputSha256)).sort(),[...paths].sort()));for(const p of paths){need(typeof p==='string'&&!p.startsWith('/')&&!p.includes('\\')&&p.split('/').every((x:string)=>x&&x!=='.'&&x!=='..'));need(receipt.inputSha256[p]===sha(readFileSync(resolve(stage,p))));}}}finally{rmSync(parent,{recursive:true,force:true});}
 need(Array.isArray(native.observations)&&native.observations.length===2);
 for(const [i,row] of native.observations.entries()){need(row.phase===(i?'warm':'cold')&&row.beforeImport===Boolean(i)&&row.afterImport===Boolean(i)&&row.driver==='node:sqlite'&&row.countsUnchanged===true&&same(Object.keys(object(row.cases)).sort(),[...names].sort()));for(const name of names)need(row.cases[name].status===200&&same(row.cases[name].projection,expected[name]));}
 need(same(Object.keys(object(fault.cases)).sort(),[...names].sort()));for(const name of names){const item=object(fault.cases[name]);need(item.status===500&&item.threw===false&&Number.isSafeInteger(item.faultCalls)&&item.faultCalls>0&&item.leaked===false&&item.recoveredStatus===200&&item.unchanged===true&&item.recoveryUnchanged===true&&same(item.projection,expected[name]));}
 need(result.classification==='research-only-not-qualification'&&result.stage==='complete'&&result.image==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&result.rowsUnchanged===true&&same(result.seedCounts,{groups:1,permissions:1,members:0})&&same(Object.keys(object(result.cases)).sort(),[...names].sort()));
 for(const name of names){const row=object(result.cases[name]);need(row.anonymousStatus===401&&row.invalidStatus===403&&row.denialUnchanged===true&&row.status===200&&row.readUnchanged===true&&row.nativeColdMatched===true&&row.nativeWarmMatched===true&&row.missingStatus===(name==='list'?null:404)&&same(row.projection,expected[name]));}
 const driver=readFileSync(resolve(root,'test/fixtures/ingress-cohorts/sqlite-read-key-groups/http-driver.mjs')).toString();need(driver.split('0'.repeat(64)).length===2);const driverHash=sha(driver.replace('0'.repeat(64),KEY_GROUP_NATIVE));
 const group={driverSha256:driverHash,nativeSha256:KEY_GROUP_NATIVE,sourceArchiveSha256:native.sourceIdentity.sourceArchiveSha256,effectiveTreeSha256:native.sourceIdentity.effectiveTreeSha256,seedCounts:{groups:1,permissions:1,members:0},caseKeys:['list','detail','members','permissions']};
 need(controller.schemaVersion===1&&controller.backend==='rootless-podman'&&controller.profile==='sqlite-read'&&controller.group==='key-groups'&&controller.manifest===result.image&&controller.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&controller.platform==='linux/amd64'&&controller.readonlyBind===true&&controller.readonlyRoot===true&&controller.uid===1000&&controller.network==='none'&&controller.memoryBytes===4294967296&&controller.cpuQuota===200000&&controller.isolatedNamespaceChecksPassed===true&&controller.removed===true&&controller.freshData===true&&controller.completed===true&&controller.producerSha256===sha(readFileSync(resolve(root,'scripts/official-image-ingress.py')))&&controller.driverSha256===driverHash&&controller.nativeCapsuleSha256===KEY_GROUP_NATIVE&&controller.resultSha256===KEY_GROUP_HTTP&&controller.groupSha256===sha(canonicalizeJson(group)));
 need(same(ingress,{schemaVersion:1,classification:'research-only-not-qualification',profile:'key-groups',controller:ref('key-groups-controller',KEY_GROUP_CONTROLLER),result:ref('key-groups-http',KEY_GROUP_HTTP),fault:ref('key-groups-fault',KEY_GROUP_FAULT)}));
}
export function validateKeyGroupsReferences(effect:unknown,ingress:unknown,id:string,binding:{handlerSha256:string;handlerGitBlobSha:string;databaseInitializationRequired?:true},directPath:string,root:string):void{
 const expectedIdentity=KEY_GROUP_READ_IDENTITIES[id];need(expectedIdentity&&binding.handlerSha256===expectedIdentity[0]&&binding.handlerGitBlobSha===expectedIdentity[1]&&binding.databaseInitializationRequired===true&&same(effect,ref('key-groups-native',KEY_GROUP_NATIVE))&&same(ingress,ref('ingress',KEY_GROUP_INGRESS)));
 const direct=object(JSON.parse(readFileSync(resolve(root,directPath),'utf8')));const index=Object.keys(KEY_GROUP_READ_IDENTITIES).indexOf(id),name=names[index];need(name&&direct.operationId===id&&direct.observation?.result?.status===200&&same(direct.observation.result.body,expected[name]));validateKeyGroupsResearch(root);
}
