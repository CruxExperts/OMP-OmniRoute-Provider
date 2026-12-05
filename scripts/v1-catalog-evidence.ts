/** Validate retained research observations, without changing operation eligibility. */
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {V1_CATALOG_IDENTITIES} from '../src/admin/source-v1-catalog-reads.ts';
export const V1_CATALOG_NATIVE='cbf21fb794d1184956a64d6e41827f9193cd279bff1cdc173e93032fb5c32f2d';
export const V1_CATALOG_HTTP='62fc5dfcbbef51d1a6e84d5c581568ffef6bd746bd581b6910d09363d7f3f5e7';
export const V1_CATALOG_CONTROLLER='aefe5386bb9e86363d8f8184c54bb919c8920b21b0b2dc073c8e694324b8ff6c';
export const V1_CATALOG_AUTH_RESULT='41704408f17e5fdb5b587b62a1acb41d03f3122058eddf527cabcbc306169daa';
export const V1_CATALOG_AUTH_CONTROLLER='3e7f026b3e906e58e8c6154d56dde9f1056c561baf3e51b370679b248b9b849a';
const hash=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex');
const need=(v:unknown)=>{if(!v)throw Error('Invalid v1 catalog research evidence');};
const object=(v:unknown):Record<string,any>=>{need(v&&typeof v==='object'&&!Array.isArray(v));return v as Record<string,any>;};
const same=(a:unknown,b:unknown)=>canonicalizeJson(a)===canonicalizeJson(b);
function file(root:string,name:string):Buffer{need(!isAbsolute(name)&&!name.includes('\\')&&name.split('/').every(x=>x&&x!=='.'&&x!=='..'));const p=resolve(root,name),r=relative(root,p),i=lstatSync(p);need(r!=='..'&&!r.startsWith(`..${sep}`)&&!isAbsolute(r)&&i.isFile()&&!i.isSymbolicLink()&&realpathSync(p)===p&&i.size<=64*1024*1024);return readFileSync(p);}
const cases=['models_get','models_head','query_get','query_head','query_post','model_get','model_head','embedding','multimodal','image','music','video'];
export function validateV1CatalogResearch(root:string):void{
 const receipt=(lane:string,digest:string)=>{const b=file(root,`provenance/qualification/v1-catalog-${lane}-${digest}.json`);need(hash(b)===digest);return object(JSON.parse(b.toString()));};
 const native=receipt('native',V1_CATALOG_NATIVE),http=receipt('http',V1_CATALOG_HTTP),controller=receipt('controller',V1_CATALOG_CONTROLLER);
 need(native.status==='research-observed'&&native.qualification===false&&Array.isArray(native.observations)&&native.observations.length===2);
 const inputs=object(native.inputSha256),decl=object(JSON.parse(file(root,'test/pinned-ingress.test.ts.inputs.json').toString()));
 need(decl.schemaVersion===1&&Array.isArray(decl.files));
 const extra=['test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs','test/fixtures/pinned-ingress/sqlite-read-projection.ts'];
 const paths=['test/pinned-ingress.test.ts','test/pinned-ingress.test.ts.inputs.json',...decl.files,...extra];
 need(new Set(paths).size===paths.length&&same(Object.keys(inputs).sort(),paths.sort()));
 for(const name of paths){const expected=name==='scripts/pinned-ingress.py'?'6a0a5679221d678145fe53ab88628b54eaa3983a90bc337efb00b4de94576128':name==='test/pinned-ingress.test.ts.inputs.json'?'1e986a01eae1bb5a7c68fff2a5d6144a06e29bf298d3109f0face537cdc29b08':name===extra[0]?hash(file(root,'test/fixtures/v1-catalog-native/lifecycle.mjs')):name===extra[1]?hash(file(root,'src/admin/source-v1-catalog-reads.ts')):hash(file(root,name));need(inputs[name]===expected);}
 const source=object(native.sourceIdentity),files=object(source.sourceFilesSha256);need(source.sourceArchiveSha256==='263fc515823b2e99e7694e4ae5294ce4c284da774ce8471061744cff7fffbca0'&&source.effectiveTreeSha256==='1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4'&&files['src/app/api/v1/models/catalog.ts']==='f706d64537dc83b03bbe21cdbfeaac8d447f90318b68de8debf539c34a8bc156');
 const routeFor=(id:string)=>id.includes('{model}')?'src/app/api/v1/models/[...model]/route.ts':`src/app${id.slice(id.indexOf(' ')+1)}/route.ts`;
 for(const [id,identity] of Object.entries(V1_CATALOG_IDENTITIES))need(files[routeFor(id)]===identity[0]);
 for(const [index,value] of native.observations.entries()){const row=object(value),observed=object(row.cases);need(row.phase===(index?'warm':'cold')&&row.driver==='node:sqlite'&&same(Object.keys(observed).sort(),[...cases].sort()));for(const name of cases){const item=object(observed[name]);need(Number.isInteger(item.status)&&Number.isSafeInteger(item.changes)&&item.changes>=0&&Array.isArray(item.changedTables)&&item.changedTables.every((v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9_]+$/.test(v)));}for(const name of ['models_head','query_head','model_head'])need(observed[name].status===200&&observed[name].empty===true);need(observed.models_get.status===200&&observed.models_get.modelCount===1&&observed.query_get.status===404&&observed.query_post.status===200&&observed.query_post.modelCount===1&&observed.model_get.status===200);for(const name of ['embedding','multimodal','image','music','video'])need(observed[name].status===200&&observed[name].modelCount===((name==='embedding'||name==='multimodal')?1:0));}
 const driver=file(root,'test/fixtures/ingress-cohorts/sqlite-read-v1-catalog/http-driver.mjs');
 need(controller.schemaVersion===1&&controller.backend==='rootless-podman'&&controller.profile==='sqlite-read'&&controller.group==='v1-catalog'&&controller.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&controller.platform==='linux/amd64');
 need(controller.producerSha256==='cb036e4e1fb2afab7483b9c783bac014399487c4f2c0fc6400d8e1cb6b5dd7a8'&&controller.driverSha256===hash(driver)&&controller.nativeCapsuleSha256===V1_CATALOG_NATIVE&&controller.resultSha256===V1_CATALOG_HTTP&&controller.groupSha256==='99ad2b20dfd254e688fb4f950e7f84ca909808e20d6b4fcdb2a6d31ac5654ed2');
 need(controller.readonlyBind===true&&controller.readonlyRoot===true&&controller.uid===1000&&controller.network==='none'&&controller.memoryBytes===4294967296&&controller.cpuQuota===200000&&controller.isolatedNamespaceChecksPassed===true&&controller.removed===true&&controller.completed===true);
 need(http.classification==='research-only-not-qualification'&&http.stage==='complete'&&http.image===controller.manifest&&same(Object.keys(object(http.cases)).sort(),[...cases].sort())&&http.denialStatus===401&&http.invalidFilterStatus===400&&http.rowsUnchanged===false);
 for(const name of cases){const row=object(http.cases[name]);need(Number.isInteger(row.status)&&Array.isArray(row.changedTables)&&row.changedTables.every((v:unknown)=>v==='key_value'||v==='proxy_payload_traffic'));}
 for(const name of ['models_head','query_head','model_head'])need(http.cases[name].status===200&&http.cases[name].empty===true);
 for(const name of ['models_get','query_post','embedding','multimodal','image','music','video'])need(http.cases[name].status===200);
 need(http.cases.query_get.status===404&&http.cases.model_get.status===404);
 const auth=receipt('auth-result',V1_CATALOG_AUTH_RESULT),authController=receipt('auth-controller',V1_CATALOG_AUTH_CONTROLLER);
 const authDriver=file(root,'test/fixtures/ingress-cohorts/sqlite-read-v1-catalog-auth/http-driver.mjs');
 need(authController.schemaVersion===1&&authController.backend==='rootless-podman'&&authController.profile==='sqlite-read'&&authController.group==='v1-catalog-auth'&&authController.manifest===controller.manifest&&authController.platform==='linux/amd64');
 need(authController.producerSha256===controller.producerSha256&&authController.driverSha256===hash(authDriver)&&authController.nativeCapsuleSha256===V1_CATALOG_NATIVE&&authController.resultSha256===V1_CATALOG_AUTH_RESULT&&authController.groupSha256==='47e6317eb7f596bd970536e03544ffdb96fb32ac82ef040e59b8db8b54066cd4');
 need(authController.readonlyBind===true&&authController.readonlyRoot===true&&authController.uid===1000&&authController.network==='none'&&authController.memoryBytes===4294967296&&authController.cpuQuota===200000&&authController.isolatedNamespaceChecksPassed===true&&authController.removed===true&&authController.completed===true);
 need(auth.classification==='research-only-not-qualification'&&auth.stage==='complete'&&auth.image===controller.manifest&&auth.rowsUnchanged===false&&same(Object.keys(object(auth.cases)).sort(),[...cases].sort()));
 for(const name of cases){const row=object(auth.cases[name]);need(row.anonymousStatus===401&&row.invalidStatus===401&&row.empty===name.endsWith('_head'));for(const field of ['anonymousChangedTables','invalidChangedTables'])need(Array.isArray(row[field])&&row[field].every((v:unknown)=>v==='key_value'||v==='proxy_payload_traffic'));}
}
