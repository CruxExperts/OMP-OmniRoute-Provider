import {QUOTA_PREVIEW_ID,quotaPreviewContract} from '../src/admin/source-quota-preview.ts';
import {QUOTA_PREVIEW_NATIVE,QUOTA_PREVIEW_INGRESS,validateQuotaPreviewReferences} from './quota-preview-evidence.ts';
import {QUOTA_POOL_LIST_LOG_IDS,quotaPoolListLogIdentity,quotaPoolListLogContract} from '../src/admin/source-quota-pool-list-log.ts';
import {QUOTA_VARIANT_NATIVE,QUOTA_LIST_LOG_INGRESS,validateQuotaListLogReferences} from './quota-pool-list-log-evidence.ts';
import {QUOTA_SCHEDULES_ID,quotaSchedulesContract} from '../src/admin/source-quota-schedules.ts';
import {QUOTA_SCHEDULES_INGRESS,validateQuotaSchedulesReferences} from './quota-schedules-evidence.ts';
import {QUOTA_POOL_DETAIL_IDS,quotaPoolDetailIdentity,quotaPoolDetailContract} from '../src/admin/source-quota-pool-details.ts';
import {QUOTA_POOL_DETAILS_INGRESS,validateQuotaPoolDetailsReferences} from './quota-pool-details-evidence.ts';
import {QUOTA_KEY_MODELS_ID,quotaKeyModelsContract} from '../src/admin/source-quota-key-models.ts';
import {QUOTA_KEY_MODELS_INGRESS,validateQuotaKeyModelsReferences} from './quota-key-models-evidence.ts';
/** Build a private candidate overlay from exact HEAD source and observed inputs. */
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {canonicalJson,operationContractTemplate,operationEvidenceBinding,outcomeArtifactPath,testCaseSourceHash,testOutcomeHash} from './generate-contracts.ts';
import {QUOTA_GROUPS_ID} from '../src/admin/source-quota-groups.ts';
import {QUOTA_PLAN_IDS,quotaPlanContract} from '../src/admin/source-quota-plans.ts';
import {QUOTA_PLANS_INGRESS,validateQuotaPlansReferences} from './quota-plans-evidence.ts';
import {QUOTA_GROUPS_INGRESS,QUOTA_NATIVE,validateQuotaGroupsReferences} from './quota-groups-evidence.ts';
import {quotaGroupsContract} from '../src/admin/source-quota-groups.ts';
import {getOperation} from '../src/admin/registry.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
const QUOTA_READ_IDS=[QUOTA_GROUPS_ID,...QUOTA_PLAN_IDS,QUOTA_KEY_MODELS_ID,...QUOTA_POOL_DETAIL_IDS,QUOTA_SCHEDULES_ID,...QUOTA_POOL_LIST_LOG_IDS,QUOTA_PREVIEW_ID];
const root=realpathSync(resolve(import.meta.dir,'..')),hash=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex');
function need(v:unknown):asserts v{if(!v)throw Error('Invalid private quota-read candidate input');}
export function quotaReadEnvelope(revision:string,inventoryHash:string,operations:unknown[]){return {status:'held-not-production-qualification',baselineRevision:revision,baselineEligibilitySha256:inventoryHash,operations};}
export function buildQuotaReadCandidate(outputDirectory:string){
 const output=resolve(outputDirectory),base=resolve(root,'.agents/state/quota-read'),rel=relative(base,output);
 need(isAbsolute(outputDirectory)&&rel!==''&&rel!=='..'&&!rel.startsWith(`..${sep}`)&&!isAbsolute(rel)&&realpathSync(resolve(output,'..'))===resolve(output,'..'));
 const env:NodeJS.ProcessEnv=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('GIT_')));env.GIT_CONFIG_NOSYSTEM='1';env.GIT_CONFIG_GLOBAL=process.platform==='win32'?'NUL':'/dev/null';env.GIT_NO_REPLACE_OBJECTS='1';
 const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:root,env,encoding:'utf8'}).trim();need(/^[a-f0-9]{40}$/.test(revision));
 need(execFileSync('git',['status','--porcelain','--untracked-files=all'],{cwd:root,env,encoding:'utf8'}).trim()==='');
 const keyHome=mkdtempSync(resolve(tmpdir(),'quota-groups-signature-'));
 try{const verifyEnv={...env,GNUPGHOME:keyHome};execFileSync('gpg',['--batch','--no-options','--import',resolve(root,'.github/crux-experts-release-signing-key.asc')],{env:verifyEnv,stdio:'ignore',timeout:120000});const verified=spawnSync('git',['-c','gpg.program=gpg','verify-commit','--raw',revision],{cwd:root,env:verifyEnv,encoding:'utf8',timeout:120000});const signers=[...(verified.stderr??'').matchAll(/^\[GNUPG:\] VALIDSIG ([A-F0-9]{40})\b/gm)];need(verified.status===0&&signers.length===1&&signers[0]![1]==='AF7968466B5B39C5E928FEFE716342D3EFBA5522');}finally{rmSync(keyHome,{recursive:true,force:true});}
 const baselineBytes=execFileSync('git',['show',`${revision}:contracts/release-eligibility.json`],{cwd:root,env,maxBuffer:64*1024*1024}),baseline=JSON.parse(baselineBytes.toString());need(Array.isArray(baseline.operations));
 const ids=new Set(baseline.operations.map((v:{operationId:string})=>v.operationId));
 const lifecycleDigest='f6a59b181d29993517c9370db9eed08f0afb12109c89abdecb7efa971b0104c4';
 const life={artifact:`provenance/qualification/core-lifecycle-${lifecycleDigest}.json`,sha256:lifecycleDigest},lifeBytes=readFileSync(resolve(root,life.artifact));need(hash(lifeBytes)===life.sha256);
 const lifecycle=JSON.parse(lifeBytes.toString());need(lifecycle.inputSha256&&typeof lifecycle.inputSha256==='object'&&!Array.isArray(lifecycle.inputSha256));
 for(const [name,digest] of Object.entries(lifecycle.inputSha256)){need(typeof digest==='string'&&!isAbsolute(name)&&!name.includes('\\')&&name.split('/').every(part=>part&&part!=='.'&&part!=='..'));need(hash(readFileSync(resolve(root,name)))===digest);}
 const outputs:{name:string;bytes:Buffer}[]=[];
 const operations=QUOTA_READ_IDS.map(id=>{need(!ids.has(id));const original=getOperation(id);need(original&&original.coverage.status==='unqualified');const group=id===QUOTA_GROUPS_ID,models=id===QUOTA_KEY_MODELS_ID,pool=Boolean(quotaPoolDetailIdentity(id)),schedules=id===QUOTA_SCHEDULES_ID,listLog=Boolean(quotaPoolListLogIdentity(id)),preview=id===QUOTA_PREVIEW_ID,effectDigest=listLog?QUOTA_VARIANT_NATIVE:preview?QUOTA_PREVIEW_NATIVE:QUOTA_NATIVE,effect={artifact:`provenance/qualification/${listLog?'quota-read-variants-native':preview?'quota-preview-native':'quota-read-native'}-${effectDigest}.json`,sha256:effectDigest},testId=group?'test/quota-groups-source.test.ts':models?'test/quota-key-models-source.test.ts':pool?'test/quota-pool-details-source.test.ts':schedules?'test/quota-schedules-source.test.ts':listLog?'test/quota-pool-list-log-source.test.ts':preview?'test/quota-preview-source.test.ts':'test/quota-plans-source.test.ts',caseSha256=testCaseSourceHash(testId),ingressDigest=group?QUOTA_GROUPS_INGRESS:models?QUOTA_KEY_MODELS_INGRESS:pool?QUOTA_POOL_DETAILS_INGRESS:schedules?QUOTA_SCHEDULES_INGRESS:listLog?QUOTA_LIST_LOG_INGRESS:preview?QUOTA_PREVIEW_INGRESS:QUOTA_PLANS_INGRESS,ingress={artifact:`provenance/qualification/ingress-${ingressDigest}.json`,sha256:ingressDigest},base=operationContractTemplate(id) as unknown as OperationSourceContract,contract=group?quotaGroupsContract(id,base):models?quotaKeyModelsContract(id,base):pool?quotaPoolDetailContract(id,base):schedules?quotaSchedulesContract(id,base):listLog?quotaPoolListLogContract(id,base):preview?quotaPreviewContract(id,base):quotaPlanContract(id,base),binding=operationEvidenceBinding(id,contract),path=outcomeArtifactPath(id);if(group)validateQuotaGroupsReferences(effect,ingress,id,binding,path,root);else if(models)validateQuotaKeyModelsReferences(effect,ingress,id,binding,path,root);else if(pool)validateQuotaPoolDetailsReferences(effect,ingress,id,binding,path,root);else if(schedules)validateQuotaSchedulesReferences(effect,ingress,id,binding,path,root);else if(listLog)validateQuotaListLogReferences(effect,ingress,id,binding,path,root);else if(preview)validateQuotaPreviewReferences(effect,ingress,id,binding,path,root);else validateQuotaPlansReferences(effect,ingress,id,binding,path,root);
  const bytes=readFileSync(resolve(root,path)),value=JSON.parse(bytes.toString()),digest=hash(canonicalJson(value)),outcomeSha256=testOutcomeHash(id,testId,caseSha256,binding,contract,path);outputs.push({name:`${digest}.json`,bytes});
  const {handlerSha256,handlerGitBlobSha,sideEffectSha256:_,...eligibilityBinding}=binding;need(original.source.sha256===handlerSha256&&original.source.gitBlobSha===handlerGitBlobSha);
  return {operationId:id,status:'verified',reason:'Private candidate pending combined-source review and acceptance.',source:{file:original.source.file,sha256:original.source.sha256,gitBlobSha:original.source.gitBlobSha},contract,binding:eligibilityBinding,test:{id:testId,caseSha256,outcomeSha256,observedOutcome:`provenance/qualification/${digest}.json`},evidence:[{kind:'quota-read-source',detail:'Pinned quota handler returns a bounded management view.'},{kind:'isolated-stock-auth',detail:'Matched SQLite and isolated stock observations cover authorization, seeded quota data and storage-fault recovery.'}],lifecycleEvidence:life,effectEvidence:effect,ingressEvidence:ingress};});
 mkdirSync(output,{mode:0o700});mkdirSync(resolve(output,'cases'),{mode:0o700});for(const item of outputs)writeFileSync(resolve(output,'cases',item.name),item.bytes,{mode:0o600,flag:'wx'});
 writeFileSync(resolve(output,'candidate.json'),JSON.stringify(quotaReadEnvelope(revision,hash(baselineBytes),operations),null,2)+'\n',{mode:0o600,flag:'wx'});return {status:'held',operations:operations.length,baselineRevision:revision};
}
if(import.meta.main){if(process.argv.length!==3||!process.argv[2])throw Error('usage: bun scripts/build-quota-read-candidate.ts ABSOLUTE_PRIVATE_OUTPUT');console.log(JSON.stringify(buildQuotaReadCandidate(process.argv[2])));}
