/** Replay every catalog-four native and isolated stock evidence lane. */
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {CATALOG_FOUR_IDS} from '../src/admin/source-catalog-four.ts';
import {operationEvidenceBinding} from './generate-contracts.ts';
import {validateCatalogFourReferences,validateCatalogFourResearch} from './catalog-four-evidence.ts';
import {V1_CATALOG_NATIVE} from './v1-catalog-evidence.ts';
import {stageCatalogFour} from './catalog-four-native-stage.ts';
import {stageCatalogQuery} from './catalog-query-native-stage.ts';
import {stageCatalogRefresh} from './catalog-refresh-native-stage.ts';
import {stageCatalogFourFault} from './catalog-four-fault-stage.ts';
const hash=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex');
function need(v:unknown):asserts v{if(!v)throw Error('Invalid fresh catalog four observation');}
const object=(v:unknown):Record<string,any>=>{need(v&&typeof v==='object'&&!Array.isArray(v));return v as Record<string,any>;};
const same=(a:unknown,b:unknown)=>canonicalizeJson(a)===canonicalizeJson(b);
const cases=['models_get','query_get','query_post','model_get','model_missing'] as const;
const files={matched:'catalog-four-native-f45eeb789036313e22141d55ec2fcd8aea283cf4dba6d93f6ecf4497c7a2dd83',query:'catalog-query-native-499d36cef541a2acab94b6562647190bd6baeff1d8871541eb7b73ddd8c684e8',refresh:'catalog-refresh-native-0222f4037d45f51696f4c71950c45556ad98cc5542495df1c32d61e90da12efb',fault:'catalog-four-fault-native-adf8ab9722ba2601aaf2f431ea4011d08bc971bc981fe5cd62aa366edc8e253a'} as const;
type Lane=keyof typeof files;
const references={
 'catalog-four':['catalog-four-controller-70445344aae1dcb0e8a4b2c3309b80757f3a3001a525cbdc8e1ee4af5cee0e4e','catalog-four-http-5b91ba75556b0a0017b92a9f948a7802d204cecafba17e3ad52ebe8bfd1c9e1d'],
 'catalog-query':['catalog-query-controller-d2b88955b12b5a4d0eee99a65070730f7decfc3c3a582b3674314fe90c983631','catalog-query-http-d602e9a7b5ba6e682b1b10513cba8262c39a7180b3395e7da55b54a2560bba85'],
 'catalog-four-fault':['catalog-four-fault-controller-71c3a9fe6bf3b52fbc4c4ad4b3c3f9e228fb487bdd83edd9e658a0853ab6e832','catalog-four-fault-http-0325b2d5b293c88d606b88be7fdb37587e40169377ffa8b6133cf5b8d69ff8ed'],
 'catalog-four-open':['catalog-four-open-controller-10940797c5795ef7b1b0a91d10b23807eeb7c0aa5d83ac91e12edde6cdc9a941','catalog-four-open-http-38896431ab7b1ced2375e28e0edd6f8f32c63a536e245ad0159b4c644aaa4ae8'],
 'v1-catalog-auth':['v1-catalog-auth-controller-3e7f026b3e906e58e8c6154d56dde9f1056c561baf3e51b370679b248b9b849a','v1-catalog-auth-result-41704408f17e5fdb5b587b62a1acb41d03f3122058eddf527cabcbc306169daa'],
} as const;
type Group=keyof typeof references;
function retained(root:string,name:string){return object(JSON.parse(readFileSync(resolve(root,`provenance/qualification/${name}.json`),'utf8')));}
function closedNative(lane:Lane,value:unknown):unknown{
 const r=object(value);need(r.status==='research-observed'&&r.qualification===false);
 if(lane==='fault'){const cs=object(r.cases);need(r.driver==='node:sqlite'&&same(Object.keys(cs).sort(),['model_get','models','query_get','query_post']));return Object.fromEntries(Object.entries(cs).map(([name,v])=>{const x=object(v);need(Number.isSafeInteger(x.faultCalls)&&x.faultCalls>0);return [name,{status:x.status,threw:x.threw,leaked:x.leaked,recoveredStatus:x.recoveredStatus,recoveredThrew:x.recoveredThrew}];}));}
 need(Array.isArray(r.observations)&&r.observations.length===2);return r.observations.map((v:any,i:number)=>{const row=object(v),cs=object(row.cases);need(row.phase===(i?'warm':'cold')&&row.beforeImport===Boolean(i)&&row.afterImport===true&&typeof row.countsUnchanged==='boolean'&&row.driver==='node:sqlite'&&same(Object.keys(cs).sort(),lane==='query'?['anonymous','invalid','runtime']:[...cases].sort()));return Object.fromEntries(Object.entries(cs).map(([name,v])=>{const x=object(v);if(lane==='query')return [name,{status:x.status,found:x.found}];if(lane==='refresh')need(Number.isSafeInteger(x.failureAttempts)&&x.failureAttempts>0&&Number.isSafeInteger(x.recoveryAttempts)&&x.recoveryAttempts>0);const phases=lane==='refresh'?['first','warm','fault','recovery']:['first','warm'];return [name,Object.fromEntries(phases.map(k=>{const p=object(x[k]);return [k,{status:p.status,projection:p.projection}];}))];}));});
}
/** Check source/input closure and compare stable bounded observations, not async table timings. */
export function validateFreshCatalogNative(lane:Lane,value:unknown,reference:unknown,stage:string):void{
 const row=object(value),prior=object(reference),inputs=object(row.inputSha256),decl=object(JSON.parse(readFileSync(resolve(stage,'test/pinned-ingress.test.ts.inputs.json'),'utf8')));need(decl.schemaVersion===1&&Array.isArray(decl.files));const paths=['test/pinned-ingress.test.ts','test/pinned-ingress.test.ts.inputs.json',...decl.files];need(new Set(paths).size===paths.length&&same(Object.keys(inputs).sort(),[...paths].sort())&&same(inputs,prior.inputSha256));
 for(const name of paths){need(typeof name==='string'&&!isAbsolute(name)&&!name.includes('\\')&&name.split('/').every(x=>x&&x!=='.'&&x!=='..'));const p=resolve(stage,name),rel=relative(stage,p);need(!rel.startsWith(`..${sep}`)&&realpathSync(p)===p&&inputs[name]===hash(readFileSync(p)));}
 const source=object(row.sourceIdentity),expected=object(prior.sourceIdentity);need(source.sourceArchiveSha256===expected.sourceArchiveSha256&&source.effectiveTreeSha256===expected.effectiveTreeSha256&&same(source.sourceFilesSha256,expected.sourceFilesSha256));if(lane==='fault')need(source.coreOriginalSha256===expected.coreOriginalSha256&&source.coreExecutedSha256===expected.coreExecutedSha256);
 need(same(closedNative(lane,row),closedNative(lane,prior)));
}
function closedStock(group:Group,value:unknown):unknown{
 const r=object(value);need(r.classification==='research-only-not-qualification'&&r.stage==='complete');const cs=object(r.cases);
 if(group==='v1-catalog-auth')return Object.fromEntries(['models_get','query_get','query_post','model_get'].map(name=>{const x=object(cs[name]);return [name,{anonymousStatus:x.anonymousStatus,invalidStatus:x.invalidStatus}];}));
 if(group==='catalog-four-open')return Object.fromEntries(['models_get','query_get','query_post','model_get'].map(name=>{const x=object(cs[name]);return [name,{anonymous:x.anonymous,invalid:x.invalid}];}));
 if(group==='catalog-query')return Object.fromEntries(['runtime','session','invalid','anonymous'].map(name=>{const x=object(cs[name]);need(x.expectedMatched===true);return [name,{first:x.first,warm:x.warm}];}));
 const result=Object.fromEntries(cases.map(name=>{const x=object(cs[name]);need(x.nativeMatched===true);return [name,{first:x.first,warm:x.warm}];}));
 if(group!=='catalog-four-fault')return result;
 return {cases:result,storageFault:Object.fromEntries(cases.map(name=>{const x=object(r.storageFault[name]);return [name,{status:x.status,threw:x.threw,leaked:x.leaked,recoveredStatus:x.recoveredStatus,recoveredThrew:x.recoveredThrew}];}))};
}
/** Validate current image owner, driver, native input and all meaningful results. */
export function validateFreshCatalogStock(group:Group,controllerValue:unknown,resultBytes:Uint8Array,referenceController:unknown,referenceResult:unknown,nativeSha:string,driverSha:string,groupSha:string):void{
 const c=object(controllerValue),prior=object(referenceController),r=object(JSON.parse(Buffer.from(resultBytes).toString()));
 for(const key of ['schemaVersion','backend','manifest','config','platform','profile','group','readonlyBind','readonlyRoot','uid','network','memoryBytes','cpuQuota','producerSha256','isolatedNamespaceChecksPassed','removed','completed'])need(c[key]===prior[key]);
 if('freshData' in prior)need(c.freshData===true);need(same(r.seedCounts,object(referenceResult).seedCounts)&&same(Object.keys(object(r.cases)).sort(),Object.keys(object(object(referenceResult).cases)).sort()));need(c.driverSha256===driverSha&&c.nativeCapsuleSha256===nativeSha&&c.groupSha256===groupSha&&c.resultSha256===hash(resultBytes)&&r.image===c.manifest&&same(closedStock(group,r),closedStock(group,referenceResult)));
}
export function verifyFreshCatalogFour(entries:readonly unknown[],root:string):number{
 const selected=entries.map(object).filter(x=>CATALOG_FOUR_IDS.includes(x.operationId));if(!selected.length)return 0;
 need(selected.length===CATALOG_FOUR_IDS.length&&new Set(selected.map(x=>x.operationId)).size===CATALOG_FOUR_IDS.length&&selected.every(x=>x.status==='verified')&&isAbsolute(root)&&realpathSync(root)===root);validateCatalogFourResearch(root);
 for(const row of selected)validateCatalogFourReferences(row.effectEvidence,row.ingressEvidence,row.operationId,operationEvidenceBinding(row.operationId,row.contract),row.test.observedOutcome,root);
 const names=['PINNED_INGRESS_NODE','PINNED_INGRESS_ARCHIVE','PINNED_INGRESS_DEPENDENCIES','PINNED_INGRESS_BWRAP','PINNED_INGRESS_PODMAN'] as const,env=names.map(name=>{const v=process.env[name];need(v&&isAbsolute(v)&&realpathSync(v)===v);return v;});
 const parent=mkdtempSync(resolve(realpathSync(tmpdir()),'catalog-four-fresh-')),stages:string[]=[];
 try{
  const paths:Partial<Record<Lane,string>>={};
  for(const [lane,stageFn] of [['matched',stageCatalogFour],['query',stageCatalogQuery],['refresh',stageCatalogRefresh],['fault',stageCatalogFourFault]] as const){
   const laneParent=resolve(parent,lane);mkdirSync(laneParent,{mode:0o700});const {stage,output}=stageFn(root,laneParent),done=object(JSON.parse(execFileSync('python3',[resolve(stage,'scripts/pinned-ingress.py'),'--real-core','--node',env[0]!,'--source-archive',env[1]!,'--dependency-dir',env[2]!,'--bwrap',env[3]!,'--output-dir',output],{cwd:stage,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900000,maxBuffer:1024*1024})));
   need(done.exitCode===0&&done.researchOnly===true&&typeof done.output==='string'&&/^ingress-run-[a-f0-9]{12}$/.test(relative(output,done.output))&&realpathSync(done.output)===done.output);
   const path=resolve(done.output,`export/sqlite-read-native${lane==='fault'?'-failure':''}.json`);validateFreshCatalogNative(lane,JSON.parse(readFileSync(path,'utf8')),retained(root,files[lane]),stage);paths[lane]=path;
  }
  for(const [group,script,lane,arg,stateDir] of [
   ['catalog-four','catalog-four-http-stage.py','matched',undefined,'catalog-four'],['catalog-query','catalog-query-http-stage.py','query',undefined,'catalog-query'],['catalog-four-fault','catalog-four-fault-http-stage.py','matched',undefined,'catalog-four'],['catalog-four-open','catalog-four-open-http-stage.py','v1',undefined,'v1-catalog'],['v1-catalog-auth','v1-catalog-http-stage.py','v1','auth','v1-catalog'],
  ] as const){
   const native=lane==='v1'?resolve(root,`provenance/qualification/v1-catalog-native-${V1_CATALOG_NATIVE}.json`):paths[lane]!;
   const args=[resolve(root,'scripts',script),native,...(arg?[arg]:[])],text=execFileSync('python3',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:120000,maxBuffer:1024*1024}).trim(),state=realpathSync(resolve(root,'.agents/state',stateDir)),rel=relative(state,text);need(isAbsolute(text)&&realpathSync(text)===text&&/^http-stage-[A-Za-z0-9_]+$/.test(rel));stages.push(text);
   const descriptor=object(JSON.parse(readFileSync(resolve(text,'test/fixtures/official-image/sqlite-read-groups',`${group}.json`),'utf8'))),driverSha=hash(readFileSync(resolve(root,'test/fixtures/ingress-cohorts',`sqlite-read-${group}`,'http-driver.mjs'))),nativeSha=hash(readFileSync(native));need(descriptor.driverSha256===driverSha&&descriptor.nativeSha256===nativeSha&&descriptor.sourceArchiveSha256==='263fc515823b2e99e7694e4ae5294ce4c284da774ce8471061744cff7fffbca0'&&descriptor.effectiveTreeSha256==='1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4');
   const expectedCases=group==='catalog-query'?['runtime','invalid','anonymous','session']:group==='catalog-four-open'?['models_get','query_get','query_post','model_get']:group==='v1-catalog-auth'?['models_get','models_head','query_get','query_head','query_post','model_get','model_head','embedding','multimodal','image','music','video']:[...cases];
   need(same(descriptor.caseKeys,expectedCases)&&same(descriptor.seedCounts,group==='catalog-four-open'||group==='v1-catalog-auth'?{synthetic_home:0}:{synthetic_models:4}));
   const output=resolve(parent,`image-${group}`),done=object(JSON.parse(execFileSync('python3',[resolve(text,'scripts/official-image-ingress.py'),'--profile','sqlite-read','--group',group,'--native-capsule',native,'--output-dir',output],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900000,maxBuffer:1024*1024})));need(done.profile==='sqlite-read'&&done.completed===true);
   const [controller,result]=references[group];validateFreshCatalogStock(group,JSON.parse(readFileSync(resolve(output,'controller.json'),'utf8')),readFileSync(resolve(output,'result.json')),retained(root,controller),retained(root,result),nativeSha,driverSha,hash(canonicalizeJson(descriptor)));
  }
  for(const stage of stages)rmSync(stage,{recursive:true,force:true});rmSync(parent,{recursive:true,force:true});return selected.length;
 }catch{const error=Error('Fresh catalog four replay failed; private workspace retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});Object.defineProperty(error,'stages',{value:stages,enumerable:false});throw error;}
}
if(import.meta.main){need(process.argv.length===3&&isAbsolute(process.argv[2]!));const data=object(JSON.parse(readFileSync(process.argv[2]!,'utf8')));console.log(JSON.stringify({verified:verifyFreshCatalogFour(data.operations,realpathSync(process.cwd()))}));}
