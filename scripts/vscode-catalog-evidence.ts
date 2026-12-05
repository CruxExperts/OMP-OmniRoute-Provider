/** Bind the fixed-path VS Code candidate to source, isolated stock, and fault evidence. */
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {stageSharedCatalogFault} from './shared-catalog-fault-stage.ts';
import { canonicalizeJson } from '../src/admin/registry.ts';
import {VSCODE_CATALOG_IDENTITIES} from '../src/admin/source-vscode-catalog.ts';
export const VSCODE_IDS=Object.keys(VSCODE_CATALOG_IDENTITIES);
export const VSCODE_NATIVE='88308b4c503154ef9fee798c03adf94bf5e29998d2b973c34655d842884e83d1';
export const VSCODE_FAULT='e98f5ee351f5c915dbd9cae8294409c0ca1c9a0cfe474b57219c4f422f06a1f6';
export const VSCODE_HTTP='a945f12ca2cba3c2846442ad86ec7b336b885d1b7cd9d6810943e82fe13b3179';
export const VSCODE_CONTROLLER='29ec0bc39a507ff89d4ddacbc66b2fac07df4580415b9741eb1f4e0b15d03bf5';
export const VSCODE_INGRESS='e81f7457ba2a5163ff18098230e1a706f548cc53ff2cae367b3e6dadeb3451b4';
const names=['normal_models','normal_alias','raw_models','raw_alias'] as const;
const hash=(value:Uint8Array)=>createHash('sha256').update(value).digest('hex');
function need(value:unknown):asserts value{if(!value)throw Error('Invalid VS Code catalog research');}
const object=(value:unknown):Record<string,any>=>{need(value&&typeof value==='object'&&!Array.isArray(value));return value as Record<string,any>;};
function load(root:string,prefix:string,digest:string):any{const bytes=readFileSync(resolve(root,`provenance/qualification/${prefix}-${digest}.json`));need(hash(bytes)===digest);return JSON.parse(bytes.toString());}
export function validateVscodeResearch(root:string):void{
 need(realpathSync(root)===root);const native=load(root,'vscode-catalog-native',VSCODE_NATIVE),fault=load(root,'vscode-catalog-fault',VSCODE_FAULT),stock=load(root,'vscode-catalog-http',VSCODE_HTTP),controller=load(root,'vscode-catalog-controller',VSCODE_CONTROLLER),ingress=load(root,'ingress',VSCODE_INGRESS);
 need(native.status==='research-observed'&&native.qualification===false&&fault.status==='research-observed'&&fault.qualification===false&&fault.driver==='node:sqlite'&&JSON.stringify(native.inputSha256)===JSON.stringify(fault.inputSha256));
 need(fault.sourceIdentity.coreOriginalSha256==='f4954e5cd92c411f376f0a120aedea6c4b34b327cda321ef83bd4f2677387c6e'&&fault.sourceIdentity.coreExecutedSha256==='ea15d25f00368779143e4404408a5b6e271c7db3529c2f5507c25d98e24c9ae5');
 const parent=mkdtempSync(resolve(realpathSync(tmpdir()),'vscode-catalog-input-'));
 try{const {stage}=stageSharedCatalogFault(root,parent);const declaration=object(JSON.parse(readFileSync(resolve(stage,'test/pinned-ingress.test.ts.inputs.json'),'utf8')));need(declaration.schemaVersion===1&&Array.isArray(declaration.files));const paths=['test/pinned-ingress.test.ts','test/pinned-ingress.test.ts.inputs.json',...declaration.files];need(new Set(paths).size===paths.length&&JSON.stringify(Object.keys(native.inputSha256).sort())===JSON.stringify([...paths].sort()));for(const name of paths){need(typeof name==='string'&&!name.startsWith('/')&&!name.includes('\\')&&name.split('/').every((p:string)=>p&&p!=='.'&&p!=='..'));need(native.inputSha256[name]===hash(readFileSync(resolve(stage,name))));}}finally{rmSync(parent,{recursive:true,force:true});}
 for(const [index,id] of VSCODE_IDS.entries()){const file=`src/app${id.slice(4).replace('{token}','[token]')}/route.ts`;need(native.sourceIdentity.sourceFilesSha256[file]===VSCODE_CATALOG_IDENTITIES[id]![0]);const name=names[index]!,expected=index<2?121:334;
  for(const [phase,row] of native.observations.entries()){const item=object(row.cases[name]);need(row.phase===(phase?'warm':'cold')&&row.driver==='node:sqlite'&&item.status===200&&item.contentType==='application/json'&&item.modelCount===expected&&item.normalUrlPresent===(index<2)&&item.rawCredentialInPayload===false&&Array.isArray(item.changedTables));}
  const proof=object(stock.vscodeProof[name]),obs=object(stock.cases[name]),nf=object(fault.cases[index===0?'normal':index===1?'normal_alias':index===2?'raw':'raw_alias']),sf=object(stock.storageFault[index===0?'normal':index===1?'normal_alias':index===2?'raw':'raw_alias']);
  need(proof.validStatus===200&&proof.contentType==='application/json'&&proof.count===expected&&proof.normalUrlPresent===(index<2)&&proof.rawCredentialInPayload===false&&proof.invalidStatus===401&&proof.anonymousStatus===401&&proof.pathOnlyStatus===200&&proof.conflictStatus===401&&proof.errorLeaksKey===false&&obs.status===200&&obs.modelCount===expected);
  need(nf.status===500&&nf.threw===false&&nf.leaked===true&&nf.faultCalls>0&&nf.recoveredStatus===200&&nf.recoveredThrew===false&&sf.status===500&&sf.threw===false&&sf.leaked===true&&sf.recoveredStatus===200&&sf.recoveredThrew===false);
  for(const phase of ['before','hidden','recovered']){const v=object(stock.visibility[phase][name]);need(v.status===200&&v.present===(phase!=='hidden'));}
 }
 need(native.observations.length===2&&JSON.stringify(native.observations[0].cases.models_get.seedCounts)===JSON.stringify({provider_connections:0,combos:1,api_keys:1})&&JSON.stringify(stock.seedChecks)===JSON.stringify({provider_connections:0,combos:1,api_keys:1}));
 need(stock.visibility.candidateSelected===true&&stock.visibility.hideStatus===200&&stock.visibility.restoreStatus===200&&stock.visibility.management.status===200&&stock.visibility.management.present===true);
 const group={driverSha256:hash(readFileSync(resolve(root,'test/fixtures/ingress-cohorts/sqlite-read-vscode-catalog/http-driver.mjs'))),nativeSha256:VSCODE_NATIVE,sourceArchiveSha256:native.sourceIdentity.sourceArchiveSha256,effectiveTreeSha256:native.sourceIdentity.effectiveTreeSha256,seedCounts:{synthetic_home:0},caseKeys:['models_get','normal_models','normal_alias','raw_models','raw_alias']};
 need(hash(Buffer.from(canonicalizeJson(group)))===controller.groupSha256);
 need(controller.schemaVersion===1&&controller.backend==='rootless-podman'&&controller.profile==='sqlite-read'&&controller.group==='vscode-catalog'&&controller.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&controller.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&controller.platform==='linux/amd64'&&controller.network==='none'&&controller.uid===1000&&controller.readonlyBind===true&&controller.readonlyRoot===true&&controller.isolatedNamespaceChecksPassed===true&&controller.removed===true&&controller.freshData===true&&controller.completed===true&&controller.nativeCapsuleSha256===VSCODE_NATIVE&&controller.resultSha256===VSCODE_HTTP&&controller.producerSha256==='cb036e4e1fb2afab7483b9c783bac014399487c4f2c0fc6400d8e1cb6b5dd7a8'&&controller.groupSha256==='2b181e62cf1223af78b0d8aeb411dd03d0daa9ed98e5205b62f2524304e4b985'&&controller.driverSha256===hash(readFileSync(resolve(root,'test/fixtures/ingress-cohorts/sqlite-read-vscode-catalog/http-driver.mjs'))));
 need(ingress.schemaVersion===1&&ingress.classification==='vscode-catalog-research-candidate'&&JSON.stringify(ingress.operations)===JSON.stringify(VSCODE_IDS)&&ingress.nativeSha256===VSCODE_NATIVE&&ingress.stockSha256===VSCODE_HTTP&&ingress.faultSha256===VSCODE_FAULT&&ingress.controllerSha256===VSCODE_CONTROLLER);
}
export function validateVscodeReferences(effect:unknown,ingress:unknown,id:string,binding:{handlerSha256:string;handlerGitBlobSha:string;databaseInitializationRequired?:true},outcomePath:string,root:string):void{
 const expected=VSCODE_CATALOG_IDENTITIES[id];need(expected&&binding.handlerSha256===expected[0]&&binding.handlerGitBlobSha===expected[1]&&binding.databaseInitializationRequired===true);
 for(const [value,prefix,digest] of [[effect,'vscode-catalog-native',VSCODE_NATIVE],[ingress,'ingress',VSCODE_INGRESS]] as const){const row=object(value);need(Object.keys(row).sort().join(',')==='artifact,sha256'&&row.artifact===`provenance/qualification/${prefix}-${digest}.json`&&row.sha256===digest);}
 need(/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(outcomePath)||/^\.agents\/state\/omp-provider-release\/qualification-observations\/[a-f0-9]{64}\.json$/.test(outcomePath));
 const observation=object(JSON.parse(readFileSync(resolve(root,outcomePath),'utf8')));need(observation.operationId===id&&observation.observation?.result?.status===200&&observation.observation?.result?.body?.modelCount===(id.includes('/raw/')?334:121));validateVscodeResearch(root);
}
