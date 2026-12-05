/** Build a private candidate overlay from exact HEAD source and observed inputs. */
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {canonicalJson,operationContractTemplate,operationEvidenceBinding,outcomeArtifactPath,testCaseSourceHash,testOutcomeHash} from './generate-contracts.ts';
import {V1_HEAD_IDS,V1_HEAD_INGRESS,validateV1HeadReferences} from './v1-catalog-head-evidence.ts';
import {V1_CATALOG_NATIVE} from './v1-catalog-evidence.ts';
import {v1CatalogContract} from '../src/admin/source-v1-catalog-contracts.ts';
import {getOperation} from '../src/admin/registry.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
const root=realpathSync(resolve(import.meta.dir,'..')),hash=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex');
function need(v:unknown):asserts v{if(!v)throw Error('Invalid private v1 HEAD candidate input');}
export function buildV1HeadCandidate(outputDirectory:string){
 const output=resolve(outputDirectory),base=resolve(root,'.agents/state/v1-catalog'),rel=relative(base,output);
 need(isAbsolute(outputDirectory)&&rel!==''&&rel!=='..'&&!rel.startsWith(`..${sep}`)&&!isAbsolute(rel)&&realpathSync(resolve(output,'..'))===resolve(output,'..'));
 const env:NodeJS.ProcessEnv=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('GIT_')));env.GIT_CONFIG_NOSYSTEM='1';env.GIT_CONFIG_GLOBAL=process.platform==='win32'?'NUL':'/dev/null';env.GIT_NO_REPLACE_OBJECTS='1';
 const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:root,env,encoding:'utf8'}).trim();need(/^[a-f0-9]{40}$/.test(revision));
 need(execFileSync('git',['status','--porcelain','--untracked-files=all'],{cwd:root,env,encoding:'utf8'}).trim()==='');
 const keyHome=mkdtempSync(resolve(tmpdir(),'v1-head-signature-'));
 try{const verifyEnv={...env,GNUPGHOME:keyHome};execFileSync('gpg',['--batch','--no-options','--import',resolve(root,'.github/crux-experts-release-signing-key.asc')],{env:verifyEnv,stdio:'ignore',timeout:120000});const verified=spawnSync('git',['-c','gpg.program=gpg','verify-commit','--raw',revision],{cwd:root,env:verifyEnv,encoding:'utf8',timeout:120000});const signers=[...(verified.stderr??'').matchAll(/^\[GNUPG:\] VALIDSIG ([A-F0-9]{40})\b/gm)];need(verified.status===0&&signers.length===1&&signers[0]![1]==='AF7968466B5B39C5E928FEFE716342D3EFBA5522');}finally{rmSync(keyHome,{recursive:true,force:true});}
 const baselineBytes=execFileSync('git',['show',`${revision}:contracts/release-eligibility.json`],{cwd:root,env,maxBuffer:64*1024*1024}),baseline=JSON.parse(baselineBytes.toString());need(Array.isArray(baseline.operations));
 const ids=new Set(baseline.operations.map((v:{operationId:string})=>v.operationId));
 const lifecycleDigest='280ec10a0b62a5b1c44831548d457657cca9898b2a8e5618d82a1414d780de8b';
 const life={artifact:`provenance/qualification/core-lifecycle-${lifecycleDigest}.json`,sha256:lifecycleDigest},lifeBytes=readFileSync(resolve(root,life.artifact));need(hash(lifeBytes)===life.sha256);
 const lifecycle=JSON.parse(lifeBytes.toString());need(lifecycle.inputSha256&&typeof lifecycle.inputSha256==='object'&&!Array.isArray(lifecycle.inputSha256));
 for(const [name,digest] of Object.entries(lifecycle.inputSha256)){need(typeof digest==='string'&&!isAbsolute(name)&&!name.includes('\\')&&name.split('/').every(part=>part&&part!=='.'&&part!=='..'));need(hash(readFileSync(resolve(root,name)))===digest);}
 const testId='test/v1-catalog-head-candidates.test.ts',caseSha256=testCaseSourceHash(testId),effect={artifact:`provenance/qualification/v1-catalog-native-${V1_CATALOG_NATIVE}.json`,sha256:V1_CATALOG_NATIVE},ingress={artifact:`provenance/qualification/ingress-${V1_HEAD_INGRESS}.json`,sha256:V1_HEAD_INGRESS};
 const outputs:{name:string;bytes:Buffer}[]=[];
 const operations=V1_HEAD_IDS.map(id=>{need(!ids.has(id));const original=getOperation(id);need(original&&original.coverage.status==='unqualified');const contract=v1CatalogContract(id,operationContractTemplate(id) as unknown as OperationSourceContract),binding=operationEvidenceBinding(id,contract),path=outcomeArtifactPath(id);validateV1HeadReferences(effect,ingress,id,binding,path,root);
  const bytes=readFileSync(resolve(root,path)),value=JSON.parse(bytes.toString()),digest=hash(canonicalJson(value)),outcomeSha256=testOutcomeHash(id,testId,caseSha256,binding,contract,path);outputs.push({name:`${digest}.json`,bytes});
  const {handlerSha256,handlerGitBlobSha,sideEffectSha256:_,...eligibilityBinding}=binding;need(original.source.sha256===handlerSha256&&original.source.gitBlobSha===handlerGitBlobSha);
  return {operationId:id,status:'verified',reason:'Private candidate pending combined-source review and acceptance.',source:{file:original.source.file,sha256:original.source.sha256,gitBlobSha:original.source.gitBlobSha},contract,binding:eligibilityBinding,test:{id:testId,caseSha256,outcomeSha256,observedOutcome:`provenance/qualification/${digest}.json`},evidence:[{kind:'bodyless-source-handler',detail:'Pinned handler returns 200 without catalog call.'},{kind:'isolated-stock-auth',detail:'Stock HEAD observations cover runtime key, dashboard session, denied credentials and disabled API-key enforcement.'}],lifecycleEvidence:life,effectEvidence:effect,ingressEvidence:ingress};});
 mkdirSync(output,{mode:0o700});mkdirSync(resolve(output,'cases'),{mode:0o700});for(const item of outputs)writeFileSync(resolve(output,'cases',item.name),item.bytes,{mode:0o600,flag:'wx'});
 writeFileSync(resolve(output,'candidate.json'),JSON.stringify({status:'held-not-production-qualification',baselineRevision:revision,baselineEligibilitySha256:hash(baselineBytes),operations},null,2)+'\n',{mode:0o600,flag:'wx'});return {status:'held',operations:operations.length,baselineRevision:revision};
}
if(import.meta.main){if(process.argv.length!==3||!process.argv[2])throw Error('usage: bun scripts/build-v1-catalog-head-candidate.ts ABSOLUTE_PRIVATE_OUTPUT');console.log(JSON.stringify(buildV1HeadCandidate(process.argv[2])));}
