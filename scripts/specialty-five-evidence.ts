/** Exact source, isolated native refresh-fault and matched stock-image evidence. */
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {SPECIALTY_FIVE_IDS,specialtyFiveIdentity} from '../src/admin/source-specialty-five.ts';
import {V1_CATALOG_AUTH_RESULT,validateV1CatalogResearch} from './v1-catalog-evidence.ts';
export const SPECIALTY_FIVE_NATIVE='947872ba109a22b2173aac28f99a516e1187eb84143c27390266136afc1d7dd7';
export const SPECIALTY_FIVE_HTTP='4323f9da1659042bc7f1e609f95ea86e885a05cd4df1e8692fdc6ad6a7fd2fef';
export const SPECIALTY_FIVE_CONTROLLER='8ce28548edc79bb9d604947675f23a5edf41160f93ea4717efc477bd9121a2aa';
const names=['embedding','multimodal','image','music','video'];
const hash=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex');
const need=(v:unknown)=>{if(!v)throw Error('Invalid specialty-five evidence');};
const object=(v:unknown):Record<string,any>=>{need(v&&typeof v==='object'&&!Array.isArray(v));return v as Record<string,any>;};
const same=(a:unknown,b:unknown)=>canonicalizeJson(a)===canonicalizeJson(b);
function file(root:string,name:string):Buffer{need(!isAbsolute(name)&&!name.includes('\\')&&name.split('/').every(x=>x&&x!=='.'&&x!=='..'));const p=resolve(root,name),r=relative(root,p),i=lstatSync(p);need(r!=='..'&&!r.startsWith(`..${sep}`)&&!isAbsolute(r)&&i.isFile()&&!i.isSymbolicLink()&&realpathSync(p)===p&&i.size<=64*1024*1024);return readFileSync(p);}
export function validateSpecialtyFiveNative(nativeValue:unknown,root:string):void{
 const native=object(nativeValue),inputs=object(native.inputSha256),decl=object(JSON.parse(file(root,'test/pinned-ingress.test.ts.inputs.json').toString()));need(native.status==='research-observed'&&native.qualification===false&&decl.schemaVersion===1&&Array.isArray(decl.files));
 const extra=['test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs','test/fixtures/pinned-ingress/sqlite-read-projection.ts'],paths=['test/pinned-ingress.test.ts','test/pinned-ingress.test.ts.inputs.json',...decl.files,...extra];need(new Set(paths).size===paths.length&&same(Object.keys(inputs).sort(),paths.sort()));
 for(const name of paths){const expected=name==='scripts/pinned-ingress.py'?'6a0a5679221d678145fe53ab88628b54eaa3983a90bc337efb00b4de94576128':name==='test/pinned-ingress.test.ts.inputs.json'?'1e986a01eae1bb5a7c68fff2a5d6144a06e29bf298d3109f0face537cdc29b08':name===extra[0]?hash(file(root,'test/fixtures/specialty-five-native/lifecycle.mjs')):name===extra[1]?hash(file(root,'src/admin/source-v1-catalog-reads.ts')):hash(file(root,name));need(inputs[name]===expected);}
 const source=object(native.sourceIdentity),files=object(source.sourceFilesSha256);need(source.sourceArchiveSha256==='263fc515823b2e99e7694e4ae5294ce4c284da774ce8471061744cff7fffbca0'&&source.effectiveTreeSha256==='1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4'&&files['src/app/api/v1/models/catalog.ts']==='f706d64537dc83b03bbe21cdbfeaac8d447f90318b68de8debf539c34a8bc156'&&files['open-sse/services/aihordeImageCatalog.ts']==='52fcf1b18e98abfc93fdced6c73c7a0451a7b8406e0760e6ca007f05ec637c8b');
 for(const id of SPECIALTY_FIVE_IDS)need(files[`src/app${id.slice(4)}/route.ts`]===specialtyFiveIdentity(id)?.[0]);
 need(Array.isArray(native.observations)&&native.observations.length===2);for(const [i,value] of native.observations.entries()){const row=object(value),cases=object(row.cases);need(row.phase===(i?'warm':'cold')&&row.driver==='node:sqlite'&&same(Object.keys(cases).sort(),[...names].sort()));for(const name of names){const c=object(cases[name]);need(Number.isSafeInteger(c.failureAttempts)&&c.failureAttempts>0);for(const variant of ['before','fault','recovery']){const x=object(c[variant]);need(x.status===200&&x.modelCount===1&&x.expectedPresent===true&&Number.isSafeInteger(x.changes)&&x.changes>=0&&Array.isArray(x.changedTables)&&x.changedTables.every((v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9_]+$/.test(v)));}}}
}
export function validateSpecialtyFiveStock(controllerValue:unknown,resultValue:unknown,nativeSha:string,driverSha:string,expectedGroup:string):void{
 const c=object(controllerValue),r=object(resultValue);need(c.schemaVersion===1&&c.backend==='rootless-podman'&&c.profile==='sqlite-read'&&c.group==='specialty-five'&&c.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&c.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&c.platform==='linux/amd64');
 need(c.producerSha256==='cb036e4e1fb2afab7483b9c783bac014399487c4f2c0fc6400d8e1cb6b5dd7a8'&&c.driverSha256===driverSha&&c.nativeCapsuleSha256===nativeSha&&c.groupSha256===expectedGroup&&c.readonlyBind===true&&c.readonlyRoot===true&&c.uid===1000&&c.network==='none'&&c.memoryBytes===4294967296&&c.cpuQuota===200000&&c.isolatedNamespaceChecksPassed===true&&c.removed===true&&c.freshData===true&&c.completed===true);
 need(r.classification==='research-only-not-qualification'&&r.stage==='complete'&&r.image===c.manifest&&same(r.seedCounts,{synthetic_models:4})&&typeof r.rowsUnchanged==='boolean'&&same(Object.keys(object(r.cases)).sort(),[...names].sort()));for(const name of names){const row=object(r.cases[name]);need(row.status===200&&row.nativeMatched===true&&same(row.first,{modelCount:1,expectedPresent:true})&&same(row.warm,row.first));for(const key of ['firstChangedTables','warmChangedTables'])need(Array.isArray(row[key])&&row[key].every((v:unknown)=>['key_value','provider_connections','api_keys','proxy_payload_traffic'].includes(String(v))));}
}
export function validateSpecialtyFiveResearch(root:string):void{
 validateV1CatalogResearch(root);
 const load=(lane:string,digest:string)=>{const b=file(root,`provenance/qualification/specialty-five-${lane}-${digest}.json`);need(hash(b)===digest);return object(JSON.parse(b.toString()));};
 const native=load('native',SPECIALTY_FIVE_NATIVE),http=load('http',SPECIALTY_FIVE_HTTP),controller=load('controller',SPECIALTY_FIVE_CONTROLLER),driver=file(root,'test/fixtures/ingress-cohorts/sqlite-read-specialty-five/http-driver.mjs');
 validateSpecialtyFiveNative(native,root);validateSpecialtyFiveStock(controller,http,SPECIALTY_FIVE_NATIVE,hash(driver),'1ccd8bfc81bea1eebd2e859679ab56862e3f7dcb6ea2c3a144a59e86dbc6e171');need(controller.resultSha256===SPECIALTY_FIVE_HTTP);
 const auth=object(JSON.parse(file(root,`provenance/qualification/v1-catalog-auth-result-${V1_CATALOG_AUTH_RESULT}.json`).toString()));for(const name of names){const row=object(auth.cases[name]);need(row.anonymousStatus===401&&row.invalidStatus===401);}
}
export const SPECIALTY_FIVE_INGRESS='bcd9ec5091c272b005112e166fd913e4c5c7992b4e963f812810c7cad133c636';
/** These references validate a scoped candidate; publication and eligibility remain separate. */
export function validateSpecialtyFiveReferences(effect:unknown,ingress:unknown,id:string,binding:{handlerSha256:string;handlerGitBlobSha:string;databaseInitializationRequired?:true},outcomePath:string,root:string):void{
 const identity=specialtyFiveIdentity(id);need(identity&&binding.handlerSha256===identity[0]&&binding.handlerGitBlobSha===identity[1]&&binding.databaseInitializationRequired===true);
 const exact=(v:unknown,artifact:string,digest:string)=>{const row=object(v);need(Object.keys(row).sort().join(',')==='artifact,sha256'&&row.artifact===artifact&&row.sha256===digest);};
 exact(effect,`provenance/qualification/specialty-five-native-${SPECIALTY_FIVE_NATIVE}.json`,SPECIALTY_FIVE_NATIVE);exact(ingress,`provenance/qualification/ingress-${SPECIALTY_FIVE_INGRESS}.json`,SPECIALTY_FIVE_INGRESS);
 const b=file(root,`provenance/qualification/ingress-${SPECIALTY_FIVE_INGRESS}.json`);need(hash(b)===SPECIALTY_FIVE_INGRESS);const manifest=object(JSON.parse(b.toString()));need(manifest.schemaVersion===1&&manifest.classification==='specialty-five-candidate'&&same(manifest.operations,SPECIALTY_FIVE_IDS)&&manifest.nativeSha256===SPECIALTY_FIVE_NATIVE&&manifest.httpSha256===SPECIALTY_FIVE_HTTP&&manifest.denialHttpSha256===V1_CATALOG_AUTH_RESULT);
 need(/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(outcomePath)||/^\.agents\/state\/omp-provider-release\/qualification-observations\/[a-f0-9]{64}\.json$/.test(outcomePath));const outcome=object(JSON.parse(file(root,outcomePath).toString()));need(outcome.operationId===id&&same(outcome.observation?.before,{modelCount:1})&&same(outcome.observation?.after,{modelCount:1})&&same(outcome.observation?.result,{status:200,body:{modelCount:1}}));
 validateSpecialtyFiveResearch(root);
}
