/** Source, synthetic SQLite and offline stock bindings for settings cluster. */
import {createHash} from 'node:crypto';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {SETTINGS_CLUSTER_IDENTITIES,settingsClusterIdentity} from '../src/admin/source-settings-cluster.ts';
import {V1_CATALOG_NATIVE,validateV1CatalogResearch} from './v1-catalog-evidence.ts';
export const SETTINGS_CLUSTER_NATIVE='630eb8c3e99315ae004adf246e0572910e845f049a947fe767ba9733aae5cbde';
export const SETTINGS_CLUSTER_HTTP='8b07aefe567edcedaa62f0583af9ec073d1e4261cdb6ccde383f32fbc0df2d9a';
export const SETTINGS_CLUSTER_CONTROLLER='f49eb7306ef626780ce465ebe89d2d569a19b07886d3ae82286d9abcb844a632';
export const SETTINGS_CLUSTER_INGRESS='ed88a6f95253effef0852584235df50b3fcfc22747467a14cd48093305b29f53';
export const SETTINGS_CLUSTER_ALIAS_NATIVE='26a3d15f3db14a535895db98381aba709a2e4983067a42ded45b56f91c9ad4cf';
export const SETTINGS_CLUSTER_ALIAS_HTTP='4fd87623cb8dd67f837ecf5fededd609cf018447a7d1ec267e999effaed50e87';
export const SETTINGS_CLUSTER_ALIAS_CONTROLLER='7f5d05151a30276b4e7c991f5edb4271bef892fdd4345523e78d51d500f06753';
export const SETTINGS_CLUSTER_ALIAS_INGRESS='7f8ffc59cd9adec8c2d7ac31ee0ad177fb4e9238a0f302b87d6eacd83ab6c786';
export const SETTINGS_CLUSTER_ALIAS_IDS=['PUT /api/settings/model-aliases','POST /api/settings/model-aliases','GET /api/settings/model-aliases'] as const;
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
    "defaultCount": 2,
    "overrideCount": 1,
    "filterCount": 1,
    "defaultRawCount": 1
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
 need(Array.isArray(native.observations)&&native.observations.length===2);for(const [i,v] of native.observations.entries()){const row=object(v),cases=object(row.cases);need(row.phase===(i?'warm':'cold')&&row.beforeImport===Boolean(i)&&row.driver==='node:sqlite'&&row.countsUnchanged===false&&same(Object.keys(cases).sort(),[...ids].sort()));for(const id of ids){const read=id.startsWith('GET ');const edited=id==='PUT /api/settings/payload-rules'||id==='PUT /api/settings/system-prompt';need(same(cases[id],{seeded:edited?true:null,seededEdit:edited?true:null,clearApplied:edited?true:null,invalidStatus:read?null:400,invalidUnchanged:true,successStatus:200,persisted:true,faultStatus:read?null:500,recoveryStatus:read?null:200}));}}
 const result=receipt(root,'settings-cluster-result',SETTINGS_CLUSTER_HTTP),c=receipt(root,'settings-cluster-controller',SETTINGS_CLUSTER_CONTROLLER);
 need(c.schemaVersion===1&&c.backend==='rootless-podman'&&c.profile==='sqlite-read'&&c.group==='settings-cluster'&&c.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&c.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&c.platform==='linux/amd64');
 need(c.producerSha256==='3aa2a4fb88e31a2f5bdb310862cbba5e8bd705a7d6374bf093f01931ddc48c64'&&c.groupSha256==='819531c96c227f25a621281581f880ccbfa59cbc40812d7dc5b5c594819a616c'&&c.driverSha256===sha(settingsClusterDriver(root,'http'))&&c.nativeCapsuleSha256===SETTINGS_CLUSTER_NATIVE&&c.resultSha256===SETTINGS_CLUSTER_HTTP&&c.readonlyBind===true&&c.readonlyRoot===true&&c.uid===1000&&c.network==='none'&&c.memoryBytes===4294967296&&c.cpuQuota===200000&&c.isolatedNamespaceChecksPassed===true&&c.removed===true&&c.freshData===true&&c.completed===true);
 need(result.classification==='research-only-not-qualification'&&result.stage==='complete'&&result.image===c.manifest&&same(result.seedCounts,{synthetic_home:0})&&result.rowsUnchanged===false&&same(Object.keys(object(result.cases)).sort(),ids.map(label).sort()));for(const id of ids){const name=label(id),read=id.startsWith('GET ');need(same(result.cases[name],{projection:projections[name],replacementSeeded:replacementCases.has(name)?true:null,replacementApplied:replacementCases.has(name)?true:null,clearApplied:['put_payload_rules','put_system_prompt'].includes(name)?true:null,anonymousStatus:401,invalidCredentialStatus:403,deniedUnchanged:true,invalidStatus:read?null:400,invalidSchemaStatus:read?null:400,invalidUnchanged:true,successStatus:200,persisted:true,faultStatus:read?null:500,faultLeaked:read?null:leak.has(name),dbUnchanged:read?null:true,inMemoryChanged:read?null:memoryChanged.has(name),recoveryStatus:read?null:200}));}
}
export function settingsClusterAliasHttpDriver(root:string):Buffer{
 const cases=JSON.parse(file(root,'test/fixtures/settings-cluster/cases.json').toString()).filter((c:any)=>c.route==='model-aliases');need(same(cases.map((c:any)=>c.id),SETTINGS_CLUSTER_ALIAS_IDS));
 const tmp=mkdtempSync(resolve(tmpdir(),'settings-alias-bundle-'));try{const bundle=resolve(tmp,'projection.mjs');execFileSync('bun',['build',resolve(root,'src/admin/source-settings-cluster.ts'),'--target=node','--format=esm','--outfile',bundle],{cwd:root,stdio:'ignore',timeout:120000});const prefix=`const CASES=${JSON.stringify(cases)};\nconst IDENTITIES=${JSON.stringify(SETTINGS_CLUSTER_IDENTITIES)};\nconst {projectSettingsCluster}=await import("data:text/javascript;base64,${readFileSync(bundle).toString('base64')}");\n`;return Buffer.concat([Buffer.from(prefix),file(root,'test/fixtures/settings-cluster/alias-http-driver.mjs')]);}finally{rmSync(tmp,{recursive:true,force:true});}
}
export function validateSettingsClusterAliasResearch(root:string):void{
 validateV1CatalogResearch(root);
 const native=receipt(root,'settings-cluster-native',SETTINGS_CLUSTER_ALIAS_NATIVE),baseline=receipt(root,'v1-catalog-native',V1_CATALOG_NATIVE),inputs=object(native.inputSha256),prior=object(baseline.inputSha256);
 const cases=JSON.parse(file(root,'test/fixtures/settings-cluster/cases.json').toString()).filter((c:any)=>c.route==='model-aliases');
 need(same(cases.map((c:any)=>c.id),SETTINGS_CLUSTER_ALIAS_IDS));
 const nativeDriver=Buffer.concat([Buffer.from(`const CASES=${JSON.stringify(cases)};\n`),file(root,'test/fixtures/settings-cluster/alias-native-lifecycle.mjs')]);
 need(native.status==='research-observed'&&native.qualification===false&&same(Object.keys(inputs).sort(),Object.keys(prior).sort()));
 for(const [name,digest] of Object.entries(prior))need(inputs[name]===(name==='test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'?sha(nativeDriver):digest));
 const source=object(native.sourceIdentity),baseSource=object(baseline.sourceIdentity);
 need(source.sourceArchiveSha256===baseSource.sourceArchiveSha256&&source.effectiveTreeSha256===baseSource.effectiveTreeSha256&&object(source.sourceFilesSha256)['src/app/api/settings/model-aliases/route.ts']===SETTINGS_CLUSTER_IDENTITIES[SETTINGS_CLUSTER_ALIAS_IDS[0]]![0]);
 need(Array.isArray(native.observations)&&native.observations.length===2);
 for(const [i,v] of native.observations.entries()){const row=object(v),observed=object(row.cases);need(row.phase===(i?'warm':'cold')&&row.beforeImport===Boolean(i)&&row.afterImport===true&&row.driver==='node:sqlite'&&row.countsUnchanged===false&&same(Object.keys(observed).sort(),[...SETTINGS_CLUSTER_ALIAS_IDS].sort()));for(const id of SETTINGS_CLUSTER_ALIAS_IDS){const read=id.startsWith('GET ');need(same(observed[id],{hydrated:read?true:null,seeded:null,seededEdit:null,clearApplied:null,invalidStatus:read?null:400,invalidUnchanged:true,successStatus:200,persisted:true,faultStatus:read?null:500,recoveryStatus:read?null:200}));}}
 const result=receipt(root,'settings-cluster-result',SETTINGS_CLUSTER_ALIAS_HTTP),controller=receipt(root,'settings-cluster-controller',SETTINGS_CLUSTER_ALIAS_CONTROLLER),priorResult=receipt(root,'settings-cluster-result',SETTINGS_CLUSTER_HTTP);
 need(controller.schemaVersion===1&&controller.backend==='rootless-podman'&&controller.profile==='sqlite-read'&&controller.group==='settings-cluster'&&controller.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&controller.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&controller.platform==='linux/amd64');
 need(controller.producerSha256==='3aa2a4fb88e31a2f5bdb310862cbba5e8bd705a7d6374bf093f01931ddc48c64'&&controller.groupSha256==='e258d22677f132dbfd6ba62fc43b4f76a426b9c7898adeaf0bcf0ba5aa89b004'&&controller.driverSha256===sha(settingsClusterAliasHttpDriver(root))&&controller.nativeCapsuleSha256===SETTINGS_CLUSTER_ALIAS_NATIVE&&controller.resultSha256===SETTINGS_CLUSTER_ALIAS_HTTP&&controller.readonlyBind===true&&controller.readonlyRoot===true&&controller.uid===1000&&controller.network==='none'&&controller.memoryBytes===4294967296&&controller.cpuQuota===200000&&controller.isolatedNamespaceChecksPassed===true&&controller.removed===true&&controller.freshData===true&&controller.completed===true);
 need(result.classification==='research-only-not-qualification'&&result.stage==='complete'&&result.image===controller.manifest&&same(result.seedCounts,{synthetic_home:0})&&result.rowsUnchanged===false&&same(Object.keys(object(result.cases)).sort(),SETTINGS_CLUSTER_ALIAS_IDS.map(label).sort()));
 for(const id of SETTINGS_CLUSTER_ALIAS_IDS){const name=label(id);need(same(result.cases[name],{hydrated:id.startsWith('GET ')?true:null,...object(priorResult.cases)[name]}));}
 const manifest=receipt(root,'ingress',SETTINGS_CLUSTER_ALIAS_INGRESS);need(same(manifest,{schemaVersion:1,classification:'research-only-not-qualification',profile:'settings-cluster-alias',operations:SETTINGS_CLUSTER_ALIAS_IDS,nativeSha256:SETTINGS_CLUSTER_ALIAS_NATIVE,httpSha256:SETTINGS_CLUSTER_ALIAS_HTTP,controllerSha256:SETTINGS_CLUSTER_ALIAS_CONTROLLER}));
}
export function validateSettingsClusterReferences(effect:unknown,ingress:unknown,id:string,binding:{handlerSha256:string;handlerGitBlobSha:string;databaseInitializationRequired?:true;sideEffect:string},outcomePath:string,root:string):void{
 const identity=settingsClusterIdentity(id);need(identity&&binding.databaseInitializationRequired===true&&binding.sideEffect===(id.startsWith('GET ')?'lifecycle':'mutation')&&binding.handlerSha256===identity[0]&&binding.handlerGitBlobSha===identity[1]);
 if(SETTINGS_CLUSTER_ALIAS_IDS.includes(id as typeof SETTINGS_CLUSTER_ALIAS_IDS[number])&&object(effect).sha256===SETTINGS_CLUSTER_ALIAS_NATIVE){
  need(same(effect,{artifact:`provenance/qualification/settings-cluster-native-${SETTINGS_CLUSTER_ALIAS_NATIVE}.json`,sha256:SETTINGS_CLUSTER_ALIAS_NATIVE})&&same(ingress,{artifact:`provenance/qualification/ingress-${SETTINGS_CLUSTER_ALIAS_INGRESS}.json`,sha256:SETTINGS_CLUSTER_ALIAS_INGRESS}));
  need(/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(outcomePath)||/^\.agents\/state\/omp-provider-release\/qualification-observations\/[a-f0-9]{64}\.json$/.test(outcomePath));const outcome=object(JSON.parse(file(root,outcomePath).toString())),obs=object(outcome.observation);need(outcome.operationId===id&&same(obs.before,{synthetic:true})&&same(obs.after,{persisted:true})&&same(obs.result,{status:200,body:projections[label(id)]}));validateSettingsClusterAliasResearch(root);return;
 }
 const exact=(v:unknown,p:string,d:string)=>{const row=object(v);need(Object.keys(row).sort().join(',')==='artifact,sha256'&&row.artifact===`provenance/qualification/${p}-${d}.json`&&row.sha256===d)};exact(effect,'settings-cluster-native',SETTINGS_CLUSTER_NATIVE);exact(ingress,'ingress',SETTINGS_CLUSTER_INGRESS);
 const manifest=receipt(root,'ingress',SETTINGS_CLUSTER_INGRESS);need(same(manifest,{schemaVersion:1,classification:'research-only-not-qualification',profile:'settings-cluster',operations:ids,nativeSha256:SETTINGS_CLUSTER_NATIVE,httpSha256:SETTINGS_CLUSTER_HTTP,controllerSha256:SETTINGS_CLUSTER_CONTROLLER}));
 need(/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(outcomePath)||/^\.agents\/state\/omp-provider-release\/qualification-observations\/[a-f0-9]{64}\.json$/.test(outcomePath));const outcome=object(JSON.parse(file(root,outcomePath).toString())),obs=object(outcome.observation);need(outcome.operationId===id&&same(obs.before,{synthetic:true})&&same(obs.after,{persisted:true})&&same(obs.result,{status:200,body:projections[label(id)]}));validateSettingsClusterResearch(root);
}
