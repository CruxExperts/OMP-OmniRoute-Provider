/** Build a private health HEAD eligibility overlay from exact signed source and observations. */
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { canonicalJson, operationContractTemplate, operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from './generate-contracts.ts';
import { HEALTH_HEAD_INGRESS, HEALTH_HEAD_NATIVE, validateHealthHeadReferences } from './health-head-evidence.ts';
import { HEALTH_HEAD_ID, healthHeadContract } from '../src/admin/source-health-head.ts';
import { getOperation } from '../src/admin/registry.ts';
import type { OperationSourceContract } from '../src/admin/eligibility.ts';
const root=realpathSync(resolve(import.meta.dir,'..')),hash=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex');
function need(v:unknown):asserts v{if(!v)throw Error('Invalid private health HEAD candidate input');}
export function buildHealthHeadCandidate(outputDirectory:string){
 const output=resolve(outputDirectory),base=resolve(root,'.agents/state/health-head'),rel=relative(base,output);
 need(isAbsolute(outputDirectory)&&rel!==''&&rel!=='..'&&!rel.startsWith(`..${sep}`)&&!isAbsolute(rel)&&realpathSync(resolve(output,'..'))===resolve(output,'..'));
 const env:NodeJS.ProcessEnv=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('GIT_')));env.GIT_CONFIG_NOSYSTEM='1';env.GIT_CONFIG_GLOBAL=process.platform==='win32'?'NUL':'/dev/null';env.GIT_NO_REPLACE_OBJECTS='1';
 const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:root,env,encoding:'utf8'}).trim();need(/^[a-f0-9]{40}$/.test(revision));need(execFileSync('git',['status','--porcelain','--untracked-files=all'],{cwd:root,env,encoding:'utf8'}).trim()==='');
 const keyHome=mkdtempSync(resolve(tmpdir(),'health-head-signature-'));
 try{const verifyEnv={...env,GNUPGHOME:keyHome};execFileSync('gpg',['--batch','--no-options','--import',resolve(root,'.github/crux-experts-release-signing-key.asc')],{env:verifyEnv,stdio:'ignore',timeout:120000});const verified=spawnSync('git',['-c','gpg.program=gpg','verify-commit','--raw',revision],{cwd:root,env:verifyEnv,encoding:'utf8',timeout:120000});const signers=[...(verified.stderr??'').matchAll(/^\[GNUPG:\] VALIDSIG ([A-F0-9]{40})\b/gm)];need(verified.status===0&&signers.length===1&&signers[0]![1]==='AF7968466B5B39C5E928FEFE716342D3EFBA5522');}finally{rmSync(keyHome,{recursive:true,force:true});}
 const baselineBytes=execFileSync('git',['show',`${revision}:contracts/release-eligibility.json`],{cwd:root,env,maxBuffer:64*1024*1024}),baseline=JSON.parse(baselineBytes.toString());need(Array.isArray(baseline.operations)&&!baseline.operations.some((v:{operationId:string})=>v.operationId===HEALTH_HEAD_ID));
 const lifecycleDigest='280ec10a0b62a5b1c44831548d457657cca9898b2a8e5618d82a1414d780de8b',life={artifact:`provenance/qualification/core-lifecycle-${lifecycleDigest}.json`,sha256:lifecycleDigest},lifeBytes=readFileSync(resolve(root,life.artifact));need(hash(lifeBytes)===life.sha256);
 const lifecycle=JSON.parse(lifeBytes.toString());need(lifecycle.inputSha256&&typeof lifecycle.inputSha256==='object'&&!Array.isArray(lifecycle.inputSha256));
 for(const [name,digest] of Object.entries(lifecycle.inputSha256)){need(typeof digest==='string'&&!isAbsolute(name)&&!name.includes('\\')&&name.split('/').every(part=>part&&part!=='.'&&part!=='..'));need(hash(readFileSync(resolve(root,name)))===digest);}
 const testId='test/health-head-candidate.test.ts',caseSha256=testCaseSourceHash(testId),effect={artifact:`provenance/qualification/health-head-native-${HEALTH_HEAD_NATIVE}.json`,sha256:HEALTH_HEAD_NATIVE},ingress={artifact:`provenance/qualification/ingress-${HEALTH_HEAD_INGRESS}.json`,sha256:HEALTH_HEAD_INGRESS};
 const original=getOperation(HEALTH_HEAD_ID);need(original&&original.coverage.status==='unqualified');const contract=healthHeadContract(operationContractTemplate(HEALTH_HEAD_ID) as unknown as OperationSourceContract),binding=operationEvidenceBinding(HEALTH_HEAD_ID,contract),path=outcomeArtifactPath(HEALTH_HEAD_ID);
 validateHealthHeadReferences(effect,ingress,HEALTH_HEAD_ID,binding,path,root);
 const bytes=readFileSync(resolve(root,path)),value=JSON.parse(bytes.toString()),digest=hash(canonicalJson(value)),outcomeSha256=testOutcomeHash(HEALTH_HEAD_ID,testId,caseSha256,binding,contract,path);
 const {handlerSha256,handlerGitBlobSha,sideEffectSha256:_,...eligibilityBinding}=binding;need(original.source.sha256===handlerSha256&&original.source.gitBlobSha===handlerGitBlobSha);
 const operation={operationId:HEALTH_HEAD_ID,status:'verified',reason:'Private candidate pending combined-source review and acceptance.',source:{file:original.source.file,sha256:original.source.sha256,gitBlobSha:original.source.gitBlobSha},contract,binding:eligibilityBinding,test:{id:testId,caseSha256,outcomeSha256,observedOutcome:`provenance/qualification/${digest}.json`},evidence:[{kind:'bodyless-source-handler',detail:'Pinned handler returns 200 without invoking its GET dependencies.'},{kind:'isolated-stock-auth',detail:'Stock HEAD observations cover valid, invalid and missing runtime credentials, and one storage fault and recovery.'}],lifecycleEvidence:life,effectEvidence:effect,ingressEvidence:ingress};
 mkdirSync(output,{mode:0o700});mkdirSync(resolve(output,'cases'),{mode:0o700});writeFileSync(resolve(output,'cases',`${digest}.json`),bytes,{mode:0o600,flag:'wx'});writeFileSync(resolve(output,'candidate.json'),JSON.stringify({status:'held-not-production-qualification',baselineRevision:revision,baselineEligibilitySha256:hash(baselineBytes),operations:[operation]},null,2)+'\n',{mode:0o600,flag:'wx'});return {status:'held',operations:1,baselineRevision:revision};
}
if(import.meta.main){if(process.argv.length!==3||!process.argv[2])throw Error('usage: bun scripts/build-health-head-candidate.ts ABSOLUTE_PRIVATE_OUTPUT');console.log(JSON.stringify(buildHealthHeadCandidate(process.argv[2])));}
