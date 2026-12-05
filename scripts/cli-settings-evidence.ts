/** Validate bounded source-fixture and offline stock-image research; never promote eligibility. */
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {CLI_SETTINGS_IDENTITIES} from '../src/admin/source-cli-settings-reads.ts';
const hash=(data:Uint8Array|string)=>createHash('sha256').update(data).digest('hex');
const same=(a:unknown,b:unknown)=>canonicalizeJson(a)===canonicalizeJson(b);
function need(value:unknown):asserts value{if(!value)throw Error('Invalid CLI-settings research evidence');}
function object(v:unknown):Record<string,any>{need(v&&typeof v==='object'&&!Array.isArray(v));return v as Record<string,any>;}
function file(root:string,name:string):Buffer {need(!isAbsolute(name)&&!name.includes('\\')&&name.split('/').every(x=>x&&x!=='.'&&x!=='..'));const p=resolve(root,name),r=relative(root,p),i=lstatSync(p);need(r!=='..'&&!r.startsWith(`..${sep}`)&&!isAbsolute(r)&&i.isFile()&&!i.isSymbolicLink()&&realpathSync(p)===p&&i.size<=64*1024*1024);return readFileSync(p);}
export const CLI_SETTINGS_SOURCE_SHA256='2cda743793b0562f968f29679a8a4f98307b39eb846fe130388bd96566a176e9';
export const CLI_SETTINGS_CONTROLLER_SHA256='cb98fca1279db33f4be1176fada43fe4c8b24fd4bfec514a531b72a15207ac48';
export const CLI_SETTINGS_HTTP_SHA256='2aa7c2b2a232854a4464933b46a9a149c92878b9e6c103ecf28301c09c41e844';
const sourcePath=`provenance/qualification/cli-settings-source-${CLI_SETTINGS_SOURCE_SHA256}.json`;
const names=['claude','cline','droid','kilo','openclaw','codewhale','codex','crush','deepseek-tui','forge','jcode','smelt','omp'];
const masks=new Set(['claude','cline','droid','kilo','openclaw','omp']);
export function validateCliSettingsResearch(root:string):void {
 const sourceBytes=file(root,sourcePath);need(hash(sourceBytes)===CLI_SETTINGS_SOURCE_SHA256);const source=object(JSON.parse(sourceBytes.toString())),inputs=object(source.inputSha256),cases=object(source.cases);
 need(source.classification==='research-only-not-qualification'&&source.boundary==='Pinned route, CLI guard and config reader; synthetic management auth, runtime, OMP credential and JSON-subset YAML parser; files confined to disposable homes. No image, real auth, real installation or general YAML claim.'&&source.guardSha256==='b891b8933256a5ad01d9c7b54ee8a366479adadcaa41e9b486784a270d91e010'&&source.readerSha256==='d72eb584ffdb91311d43266b1f145f1062661c86c5d84759f9a5062e251138b4'&&source.jsoncSha256==='2e26b8c3caa9e6244fd0071ca6f50943b307e84d16b3c11ba3a6b5e785980be8'&&source.droidHelperSha256==='b0ef17893b5756702a155add02c1dfc29e73186caba2a04b1ba05df5005292aa');
 const paths=['src/admin/source-cli-settings-reads.ts','test/cli-settings-source.test.ts','test/fixtures/cli-settings/route-harness.ts','package.json','bun.lock'];need(same(Object.keys(inputs).sort(),[...paths].sort()));for(const p of paths)need(inputs[p]===hash(file(root,p)));
 need(same(Object.keys(cases).sort(),Object.keys(CLI_SETTINGS_IDENTITIES).sort()));
 for(const name of names){const id=`GET /api/cli-tools/${name}-settings`,row=object(cases[id]),identity=CLI_SETTINGS_IDENTITIES[id]!;need(row.sourceSha256===identity[0]&&row.sourceGitBlobSha===identity[1]&&row.denied===401);const omp=name==='omp';
  need(same(row.uninstalled,{installed:false,runnable:omp?null:false,configured:null})&&same(row.empty,{installed:true,runnable:omp?null:true,configured:masks.has(name)?null:false})&&same(row.seeded,{installed:true,runnable:omp?null:true,configured:true}));
  need(row.failureStatus===((masks.has(name)&&!omp)?200:500));if(omp)need(row.malformedConfigMasked===true&&row.ioFailureStatus===500);if(name==='codewhale')need(row.legacyFallback===true);
 }
 const index=object(JSON.parse(file(root,'test/fixtures/official-image/sqlite-read-profiles.json').toString())),groupBytes=file(root,'test/fixtures/official-image/sqlite-read-groups/cli-settings.json'),group=object(JSON.parse(groupBytes.toString())),driver=file(root,'test/fixtures/ingress-cohorts/sqlite-read-cli-settings/http-driver.mjs'),producer=file(root,'scripts/official-image-ingress.py');
 need(index.schemaVersion===1&&object(index.groups)['cli-settings']===hash(groupBytes)&&group.driverSha256===hash(driver)&&group.nativeSha256===CLI_SETTINGS_SOURCE_SHA256&&group.sourceArchiveSha256==='263fc515823b2e99e7694e4ae5294ce4c284da774ce8471061744cff7fffbca0'&&group.effectiveTreeSha256==='1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4'&&same(group.seedCounts,{synthetic_home:0})&&same(group.caseKeys,names));
 const controllerBytes=file(root,`provenance/qualification/cli-settings-controller-${CLI_SETTINGS_CONTROLLER_SHA256}.json`),resultBytes=file(root,`provenance/qualification/cli-settings-http-${CLI_SETTINGS_HTTP_SHA256}.json`);need(hash(controllerBytes)===CLI_SETTINGS_CONTROLLER_SHA256&&hash(resultBytes)===CLI_SETTINGS_HTTP_SHA256);
 const c=object(JSON.parse(controllerBytes.toString())),result=object(JSON.parse(resultBytes.toString())),observed=object(result.cases),image='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32';
 need(c.schemaVersion===1&&c.backend==='rootless-podman'&&c.manifest===image&&c.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&c.platform==='linux/amd64'&&c.profile==='sqlite-read'&&c.group==='cli-settings'&&c.groupSha256===hash(canonicalizeJson(group))&&c.producerSha256==='ef60b41d82cdd36b16330351efeddb595b9c6fb1a2edf0f4ed14a9e564c4d118'&&c.producerSha256===hash(producer)&&c.driverSha256===hash(driver)&&c.nativeCapsuleSha256===hash(sourceBytes)&&c.resultSha256===hash(resultBytes));
 need(c.readonlyBind===true&&c.readonlyRoot===true&&c.uid===1000&&c.network==='none'&&c.memoryBytes===4294967296&&c.cpuQuota===200000&&c.isolatedNamespaceChecksPassed===true&&c.removed===true&&c.freshData===true&&c.completed===true);
 need(result.classification==='research-only-not-qualification'&&result.stage==='complete'&&result.image===image&&result.rowsUnchanged===true&&same(result.seedCounts,group.seedCounts)&&same(Object.keys(observed).sort(),[...names].sort()));
 for(const name of names){const row=object(observed[name]),src=object(cases[`GET /api/cli-tools/${name}-settings`]);need(row.anonymousStatus===401&&row.invalidStatus===403&&row.denialDatabaseUnchanged===true&&row.status===200&&row.databaseUnchanged===true&&row.homeTargetsUnchanged===true&&same(row.stockAbsentHome,{installed:false,runnable:name==='omp'?null:false,configured:null})&&same(row.sourceSeeded,src.seeded));}
 need(!/fixture-private|Bearer |\/home\//.test(resultBytes.toString()));
}
