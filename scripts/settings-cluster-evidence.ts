/** Source, synthetic SQLite and offline stock bindings for settings cluster. */
import {createHash} from 'node:crypto';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {SETTINGS_CLUSTER_IDENTITIES,settingsClusterIdentity} from '../src/admin/source-settings-cluster.ts';
import {V1_CATALOG_NATIVE,validateV1CatalogResearch} from './v1-catalog-evidence.ts';
export const SETTINGS_CLUSTER_NATIVE='2cea8ff154b928c31ded8af10d26e6e8e571a53d58476e5c0580d54fff985bcb';
export const SETTINGS_CLUSTER_HTTP='bdb1bd743ec757815dfad48184cd25552c915ff3f363930e83b30a402dd13c3f';
export const SETTINGS_CLUSTER_CONTROLLER='6ca0edb1fe6008b991fcde22e42f612119e13d195862781db6fa0e85a781c3bb';
export const SETTINGS_CLUSTER_INGRESS='d9903d36bced1c8a80c4da26af6c619b25a31201a7a3401eae6908d1ed18a077';
const sha=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex'),same=(a:unknown,b:unknown)=>canonicalizeJson(a as never)===canonicalizeJson(b as never);
function need(v:unknown):asserts v{if(!v)throw Error('Invalid settings cluster evidence')}
function object(v:unknown):Record<string,any>{need(v&&typeof v==='object'&&!Array.isArray(v));return v as Record<string,any>}
const file=(root:string,p:string)=>readFileSync(resolve(root,p));const receipt=(root:string,p:string,d:string)=>{const bytes=file(root,`provenance/qualification/${p}-${d}.json`);need(sha(bytes)===d);return object(JSON.parse(bytes.toString()))};
const replacementCases=new Set(['put_payload_rules','put_quota_store','put_system_prompt','put_thinking_budget','put_model_aliases']);
const ids=Object.keys(SETTINGS_CLUSTER_IDENTITIES),memoryChanged=new Set(['put_background_degradation','put_cli_versions','put_system_prompt','put_task_routing','put_thinking_budget','put_model_aliases','post_model_aliases']),leak=new Set(['put_memory','put_qdrant','put_quota_store']);
const projections:Readonly<Record<string,unknown>>={
  "put_auto_disable_accounts": {
    "enabled": true
  },
  "put_background_degradation": {
    "enabled": true
  },
  "put_cli_versions": {
    "items": [
      {
        "key": "claude",
        "overrideConfigured": true
      },
      {
        "key": "codex",
        "overrideConfigured": false
      }
    ]
  },
  "put_memory": {
    "enabled": true
  },
  "put_payload_rules": {
    "defaultCount": 0,
    "overrideCount": 0,
    "filterCount": 0,
    "defaultRawCount": 0
  },
  "put_qdrant": {
    "enabled": true
  },
  "put_quota_store": {
    "driver": "sqlite",
    "redisUrlConfigured": false
  },
  "put_system_prompt": {
    "enabled": true
  },
  "put_task_routing": {
    "enabled": true
  },
  "put_thinking_budget": {
    "mode": "custom"
  },
  "put_model_aliases": {
    "aliases": [
      {
        "from": "fixture-old",
        "to": "fixture-new"
      }
    ],
    "omittedCount": 0
  },
  "post_model_aliases": {
    "aliases": [
      {
        "from": "fixture-other",
        "to": "fixture-target"
      }
    ],
    "omittedCount": 0
  },
  "get_model_aliases": {
    "aliases": [
      {
        "from": "fixture-other",
        "to": "fixture-target"
      },
      {
        "from": "fixture-fault",
        "to": "fixture-target"
      }
    ],
    "omittedCount": 0
  }
};
const label=(id:string)=>{const m=/^(GET|PUT|POST) \/api\/settings\/([a-z0-9-]+)$/.exec(id);need(m);return m[1]!.toLowerCase()+'_'+m[2]!.replaceAll('-','_')};
export function settingsClusterDriver(root:string,kind:'native'|'http'):Buffer{const cases=JSON.parse(file(root,'test/fixtures/settings-cluster/cases.json').toString()),source=file(root,`test/fixtures/settings-cluster/${kind==='native'?'native-lifecycle.mjs':'http-driver.mjs'}`);need(Array.isArray(cases)&&same(cases.map((x:any)=>x.id),ids));let prefix=`const CASES=${JSON.stringify(cases)};\n`;if(kind==='http'){const tmp=mkdtempSync(resolve(tmpdir(),'settings-cluster-bundle-'));try{const bundle=resolve(tmp,'projection.mjs');execFileSync('bun',['build',resolve(root,'src/admin/source-settings-cluster.ts'),'--target=node','--format=esm','--outfile',bundle],{cwd:root,stdio:'ignore',timeout:120000});prefix+=`const IDENTITIES=${JSON.stringify(SETTINGS_CLUSTER_IDENTITIES)};\nconst {projectSettingsCluster}=await import("data:text/javascript;base64,${readFileSync(bundle).toString('base64')}");\n`;}finally{rmSync(tmp,{recursive:true,force:true});}}return Buffer.concat([Buffer.from(prefix),source]);}
export function validateSettingsClusterResearch(root:string):void{
 validateV1CatalogResearch(root);const native=receipt(root,'settings-cluster-native',SETTINGS_CLUSTER_NATIVE),baseline=receipt(root,'v1-catalog-native',V1_CATALOG_NATIVE),inputs=object(native.inputSha256),prior=object(baseline.inputSha256),fixture='test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs';
 need(native.status==='research-observed'&&native.qualification===false&&same(Object.keys(inputs).sort(),Object.keys(prior).sort()));for(const [name,digest] of Object.entries(prior))need(inputs[name]===(name===fixture?sha(settingsClusterDriver(root,'native')):digest));
 const source=object(native.sourceIdentity),priorSource=object(baseline.sourceIdentity),files=object(source.sourceFilesSha256),corpus=object(JSON.parse(file(root,'provenance/route-sources.json').toString())).root.sourceCorpus.files;
 need(source.sourceArchiveSha256===priorSource.sourceArchiveSha256&&source.effectiveTreeSha256===priorSource.effectiveTreeSha256&&Array.isArray(corpus)&&corpus.some((x:any)=>x.path==='src/lib/db/settings.ts'&&x.sha256===files[x.path]));for(const id of ids){const identity=settingsClusterIdentity(id)!;need(files[identity[2]]===identity[0]);}
 need(Array.isArray(native.observations)&&native.observations.length===2);for(const [i,v] of native.observations.entries()){const row=object(v),cases=object(row.cases);need(row.phase===(i?'warm':'cold')&&row.beforeImport===Boolean(i)&&row.driver==='node:sqlite'&&row.countsUnchanged===false&&same(Object.keys(cases).sort(),[...ids].sort()));for(const id of ids){const read=id.startsWith('GET ');need(same(cases[id],{invalidStatus:read?null:400,invalidUnchanged:true,successStatus:200,persisted:true,faultStatus:read?null:500,recoveryStatus:read?null:200}));}}
 const result=receipt(root,'settings-cluster-result',SETTINGS_CLUSTER_HTTP),c=receipt(root,'settings-cluster-controller',SETTINGS_CLUSTER_CONTROLLER);
 need(c.schemaVersion===1&&c.backend==='rootless-podman'&&c.profile==='sqlite-read'&&c.group==='settings-cluster'&&c.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&c.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&c.platform==='linux/amd64');
 need(c.producerSha256==='3aa2a4fb88e31a2f5bdb310862cbba5e8bd705a7d6374bf093f01931ddc48c64'&&c.groupSha256==='3e6ab1ba34814014252f7bebbe5530f5121d8e8a016eb40dd8b71bbdecc38351'&&c.driverSha256===sha(settingsClusterDriver(root,'http'))&&c.nativeCapsuleSha256===SETTINGS_CLUSTER_NATIVE&&c.resultSha256===SETTINGS_CLUSTER_HTTP&&c.readonlyBind===true&&c.readonlyRoot===true&&c.uid===1000&&c.network==='none'&&c.memoryBytes===4294967296&&c.cpuQuota===200000&&c.isolatedNamespaceChecksPassed===true&&c.removed===true&&c.freshData===true&&c.completed===true);
 need(result.classification==='research-only-not-qualification'&&result.stage==='complete'&&result.image===c.manifest&&same(result.seedCounts,{synthetic_home:0})&&result.rowsUnchanged===false&&same(Object.keys(object(result.cases)).sort(),ids.map(label).sort()));for(const id of ids){const name=label(id),read=id.startsWith('GET ');need(same(result.cases[name],{projection:projections[name],replacementSeeded:replacementCases.has(name)?true:null,replacementApplied:replacementCases.has(name)?true:null,anonymousStatus:401,invalidCredentialStatus:403,deniedUnchanged:true,invalidStatus:read?null:400,invalidSchemaStatus:read?null:400,invalidUnchanged:true,successStatus:200,persisted:true,faultStatus:read?null:500,faultLeaked:read?null:leak.has(name),dbUnchanged:read?null:true,inMemoryChanged:read?null:memoryChanged.has(name),recoveryStatus:read?null:200}));}
}
export function validateSettingsClusterReferences(effect:unknown,ingress:unknown,id:string,binding:{handlerSha256:string;handlerGitBlobSha:string;databaseInitializationRequired?:true;sideEffect:string},outcomePath:string,root:string):void{
 const identity=settingsClusterIdentity(id);need(identity&&binding.databaseInitializationRequired===true&&binding.sideEffect===(id.startsWith('GET ')?'lifecycle':'mutation')&&binding.handlerSha256===identity[0]&&binding.handlerGitBlobSha===identity[1]);
 const exact=(v:unknown,p:string,d:string)=>{const row=object(v);need(Object.keys(row).sort().join(',')==='artifact,sha256'&&row.artifact===`provenance/qualification/${p}-${d}.json`&&row.sha256===d)};exact(effect,'settings-cluster-native',SETTINGS_CLUSTER_NATIVE);exact(ingress,'ingress',SETTINGS_CLUSTER_INGRESS);
 const manifest=receipt(root,'ingress',SETTINGS_CLUSTER_INGRESS);need(same(manifest,{schemaVersion:1,classification:'research-only-not-qualification',profile:'settings-cluster',operations:ids,nativeSha256:SETTINGS_CLUSTER_NATIVE,httpSha256:SETTINGS_CLUSTER_HTTP,controllerSha256:SETTINGS_CLUSTER_CONTROLLER}));
 need(/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(outcomePath)||/^\.agents\/state\/omp-provider-release\/qualification-observations\/[a-f0-9]{64}\.json$/.test(outcomePath));const outcome=object(JSON.parse(file(root,outcomePath).toString())),obs=object(outcome.observation);need(outcome.operationId===id&&same(obs.before,{synthetic:true})&&same(obs.after,{persisted:true})&&same(obs.result,{status:200,body:projections[label(id)]}));validateSettingsClusterResearch(root);
}
