/** Source-bound observations for the fixed-path VS Code view candidates. */
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {VSCODE_VIEW_IDENTITIES} from '../src/admin/source-vscode-views.ts';
import {stageVscodeViews} from './vscode-views-native-stage.ts';
import {validateVscodeViewsFault,validateVscodeViewsNativeClosure} from './vscode-views-native-replay.ts';
import {VSCODE_NATIVE,validateVscodeResearch} from './vscode-catalog-evidence.ts';
export {VSCODE_NATIVE};
export const VSCODE_VIEW_IDS=Object.keys(VSCODE_VIEW_IDENTITIES);
export const VSCODE_VIEW_FAULT='4ed2573171a7a63f06bc14c0a2fb306f42f9836c79e760e9696f276239e66433';
export const VSCODE_VIEW_HTTP='683f8dbdc9bd1253c9d6a7266e96852230272bc3579dd0d35034084d1b5774d0';
export const VSCODE_VIEW_CONTROLLER='0a7a4e7f0ee212530347b4a1e7d13405cd9a445b39292798fedbaf380d160719';
export const VSCODE_VIEW_INGRESS='2755b32937bc97da9648f602a1d9bf01e1b8907a6896bf461ba8ba35019cd2d7';
const names=['combo_slug','raw_root','raw_tags','raw_version','raw_combos','normal_root','normal_tags','normal_version','normal_combos'];
const hash=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex');
function need(x:unknown):asserts x{if(!x)throw Error('Invalid VS Code view evidence');}
function obj(x:unknown):Record<string,any>{need(x&&typeof x==='object'&&!Array.isArray(x));return x as Record<string,any>;}
function load(root:string,prefix:string,digest:string){const b=readFileSync(resolve(root,`provenance/qualification/${prefix}-${digest}.json`));need(hash(b)===digest);return obj(JSON.parse(b.toString()));}
export function validateVscodeViews(root:string):void{
 need(realpathSync(root)===root);validateVscodeResearch(root);
 const fault=load(root,'vscode-views-fault',VSCODE_VIEW_FAULT),parent=mkdtempSync(resolve(realpathSync(tmpdir()),'vscode-views-fault-input-'));try{const {stage}=stageVscodeViews(root,parent,'failure');validateVscodeViewsNativeClosure(fault,stage);validateVscodeViewsFault(fault);}finally{rmSync(parent,{recursive:true,force:true});}
 const native=load(root,'vscode-catalog-native',VSCODE_NATIVE),stock=load(root,'vscode-views-http',VSCODE_VIEW_HTTP),c=load(root,'vscode-views-controller',VSCODE_VIEW_CONTROLLER),i=load(root,'ingress',VSCODE_VIEW_INGRESS);
 need(c.schemaVersion===1&&c.backend==='rootless-podman'&&c.profile==='sqlite-read'&&c.group==='vscode-views'&&c.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&c.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&c.platform==='linux/amd64'&&c.network==='none'&&c.uid===1000&&c.readonlyBind===true&&c.readonlyRoot===true&&c.isolatedNamespaceChecksPassed===true&&c.removed===true&&c.freshData===true&&c.completed===true&&c.nativeCapsuleSha256===VSCODE_NATIVE&&c.resultSha256===VSCODE_VIEW_HTTP&&c.producerSha256==='cb036e4e1fb2afab7483b9c783bac014399487c4f2c0fc6400d8e1cb6b5dd7a8'&&c.groupSha256==='aa7d78c6e3cbf6b288ac48517e1d24b4046733248f92f65228783359a7558571'&&c.driverSha256===hash(readFileSync(resolve(root,'test/fixtures/ingress-cohorts/sqlite-read-vscode-views/http-driver.mjs'))));
 const group={driverSha256:c.driverSha256,nativeSha256:VSCODE_NATIVE,sourceArchiveSha256:native.sourceIdentity.sourceArchiveSha256,effectiveTreeSha256:native.sourceIdentity.effectiveTreeSha256,seedCounts:{synthetic_home:0},caseKeys:['normal_root','normal_tags','normal_version','normal_combos','raw_root','raw_tags','raw_version','raw_combos','combo_slug']};
 need(hash(canonicalizeJson(group))===c.groupSha256);
 need(i.schemaVersion===1&&i.classification==='vscode-views-research-candidate'&&JSON.stringify(i.operations)===JSON.stringify(VSCODE_VIEW_IDS)&&i.nativeSha256===VSCODE_NATIVE&&i.stockSha256===VSCODE_VIEW_HTTP&&i.controllerSha256===VSCODE_VIEW_CONTROLLER);
 need(stock.classification==='research-only-not-qualification'&&stock.stage==='complete'&&stock.image===c.manifest&&JSON.stringify(stock.seedChecks)===JSON.stringify({provider_connections:0,combos:1,api_keys:1})&&JSON.stringify(Object.keys(stock.cases).sort())===JSON.stringify([...names].sort()));
 for(const [index,id] of VSCODE_VIEW_IDS.entries()){
  const name=names[index]!,s=obj(stock.cases[name]),count=index===0||id.endsWith('/combos')?1:id.includes('/raw/')?334:121,isVersion=id.endsWith('/api/version');
  const file=index===0?'src/app/api/v1/vscode/combos/[token]/[[...slug]]/route.ts':`src/app${id.slice(4).replace('{token}','[token]')}/route.ts`;
  need(native.sourceIdentity.sourceFilesSha256[file]===VSCODE_VIEW_IDENTITIES[id]![0]);
  for(const row of native.observations){const n=obj(row.cases[index===0?'combo_slug_get':name]);need(n.status===200&&(isVersion||n.modelCount===count)&&Array.isArray(n.changedTables)&&n.changedTables.every((t:string)=>t==='proxy_payload_traffic'));}
  const expected=isVersion?{kind:'version',value:'0.6.4'}:id.endsWith('/api/tags')?{kind:'tags',count}:{kind:'list',count,duplicateCount:id.endsWith('/combos')?1:null};
  need(s.validStatus===200&&s.contentType==='application/json'&&JSON.stringify(s.projection)===JSON.stringify(expected)&&s.anonymousStatus===401&&s.invalidStatus===401&&s.pathOnlyStatus===200&&s.conflictStatus===(isVersion||id.endsWith('/combos')?200:401)&&s.normalUrlPresent===(index===0||name==='normal_root')&&s.validBodyContainsCredential===false&&s.pathBodyContainsCredential===(index===0||name==='normal_root')&&s.errorContainsCredential===false&&s.redirect===false&&s.redirectContainsCredential===false&&s.queryStatus===200&&JSON.stringify(s.queryProjection)===JSON.stringify(expected)&&s.changedTables.every((t:string)=>t==='proxy_payload_traffic'));
 }
 for(const name of ['normal','raw','combo']){const r=obj(stock.redirectProof[name]);need(r.placeholderStatus===308&&r.pathStatus===308&&r.locationPresent===true&&r.locationContainsCredential===true);}
 for(const [name,kind] of [['none','list'],['version','version'],['tags','tags'],['other','list']]){const r=obj(stock.slugVariants[name!]);need(r.status===200&&r.contentType==='application/json'&&r.projection.kind===kind&&r.bodyContainsCredential===false&&(kind==='version'?r.projection.value==='0.6.4':r.projection.count===1));}
}
export function validateVscodeViewReferences(effect:unknown,ingress:unknown,id:string,binding:{handlerSha256:string;handlerGitBlobSha:string;databaseInitializationRequired?:true},outcomePath:string,root:string):void{
 const identity=VSCODE_VIEW_IDENTITIES[id];need(identity&&binding.handlerSha256===identity[0]&&binding.handlerGitBlobSha===identity[1]&&(id.endsWith('/api/version')?binding.databaseInitializationRequired===undefined:binding.databaseInitializationRequired===true));
 for(const [v,p,d] of [[effect,'vscode-catalog-native',VSCODE_NATIVE],[ingress,'ingress',VSCODE_VIEW_INGRESS]] as const){const x=obj(v);need(Object.keys(x).sort().join(',')==='artifact,sha256'&&x.artifact===`provenance/qualification/${p}-${d}.json`&&x.sha256===d);}
 need(/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(outcomePath)||/^\.agents\/state\/omp-provider-release\/qualification-observations\/[a-f0-9]{64}\.json$/.test(outcomePath));
 const x=obj(JSON.parse(readFileSync(resolve(root,outcomePath),'utf8'))),body=id.endsWith('/api/version')?{version:'0.6.4'}:id===VSCODE_VIEW_IDS[0]||id.endsWith('/combos')?{comboCount:1}:{modelCount:id.includes('/raw/')?334:121};need(x.operationId===id&&x.observation?.result?.status===200&&JSON.stringify(x.observation.result.body)===JSON.stringify(body));validateVscodeViews(root);
}
