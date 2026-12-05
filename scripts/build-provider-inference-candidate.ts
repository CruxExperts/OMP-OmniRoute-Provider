/** Build a private provider-only overlay after strict external host receipts pass. */
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {basename,isAbsolute,relative,resolve,sep} from 'node:path';
import {PROVIDER_INFERENCE_ROUTES} from '../src/inference-routes.ts';
import {providerInferenceContract} from '../src/admin/source-provider-inference-contract.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
import {canonicalizeJson,getOperation} from '../src/admin/registry.ts';
import {operationContractTemplate,operationEvidenceBinding,outcomeArtifactPath,testCaseSourceHash,testOutcomeHash,validateCoreLifecycleEvidence} from './generate-contracts.ts';
import {PROVIDER_INFERENCE_CASE_NAMES,PROVIDER_INFERENCE_EXPECTED_CASE,PROVIDER_INFERENCE_FIXTURE_INPUTS,PROVIDER_INFERENCE_RUNTIME_INPUTS,validateProviderInferenceEvidence} from './provider-inference-evidence.ts';

const root=realpathSync(resolve(import.meta.dir,'..'));
const hash=(value:string|Uint8Array)=>createHash('sha256').update(value).digest('hex');
function need(value:unknown):asserts value{if(!value)throw Error('invalid provider inference candidate input');}
const artifact=(prefix:string,sha256:string)=>({artifact:`provenance/qualification/${prefix}${sha256}.json`,sha256});
const native=artifact('provider-inference-native-','aedcc4707c690ca704e20da60b6fc066eaacb7ad78b22d3d27565f10f7f060d8');
const stock=artifact('provider-inference-stock-','760bc53448dc6f149594067058ac4610901086c0eca1d6890f21b4961d7d69e4');
const stockController=artifact('provider-inference-stock-controller-','36e7899e5022bf213a7614ce91f9b9b04a7b038a55186184040c01d67d2c991e');
const lifecycle=artifact('core-lifecycle-','f6a59b181d29993517c9370db9eed08f0afb12109c89abdecb7efa971b0104c4');

export function buildProviderInferenceCandidate(outputDirectory:string,archivePath:string,hostOutputDirectory:string,refresh=false):void {
 const output=resolve(outputDirectory),state=resolve(root,'.agents/state/provider-inference'),rel=relative(state,output);
 need(isAbsolute(outputDirectory)&&rel!==''&&rel!=='..'&&!rel.startsWith(`..${sep}`)&&!isAbsolute(rel)&&realpathSync(resolve(output,'..'))===resolve(output,'..')&&!existsSync(output));
 for(const value of [archivePath,hostOutputDirectory])need(isAbsolute(value)&&realpathSync(value)===value);
 const env:NodeJS.ProcessEnv=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('GIT_')));env.GIT_CONFIG_NOSYSTEM='1';env.GIT_CONFIG_GLOBAL=process.platform==='win32'?'NUL':'/dev/null';env.GIT_NO_REPLACE_OBJECTS='1';
 const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:root,env,encoding:'utf8'}).trim();need(/^[a-f0-9]{40}$/.test(revision));need(execFileSync('git',['status','--porcelain','--untracked-files=all'],{cwd:root,env,encoding:'utf8'}).trim()==='');
 const keyHome=mkdtempSync(resolve(tmpdir(),'provider-inference-signature-'));
 try{const verifyEnv={...env,GNUPGHOME:keyHome};execFileSync('gpg',['--batch','--no-options','--import',resolve(root,'.github/crux-experts-release-signing-key.asc')],{env:verifyEnv,stdio:'ignore',timeout:120000});const checked=spawnSync('git',['-c','gpg.program=gpg','verify-commit','--raw',revision],{cwd:root,env:verifyEnv,encoding:'utf8',timeout:120000}),signers=[...(checked.stderr??'').matchAll(/^\[GNUPG:\] VALIDSIG ([A-F0-9]{40})\b/gm)];need(checked.status===0&&signers.length===1&&signers[0]![1]==='AF7968466B5B39C5E928FEFE716342D3EFBA5522');}finally{rmSync(keyHome,{recursive:true,force:true});}
 const archiveSha=hash(readFileSync(archivePath));
 for(const [version,binary] of [['19.4.3','ea713a087e5627cc4aecfba4385e6a47c8f428df85cf1ba61a8ec103e2f7388d'],['19.4.4','4dd0a99606debdb0cc3bf374583ef687216cf977837d06c6d3cc998ce550f9f6']] as const){
  execFileSync('python3',[resolve(root,'scripts/provider-inference-host.py'),'--verify-only','--native',resolve(root,native.artifact),'--binary-sha256',binary,'--archive',archivePath,'--archive-sha256',archiveSha,'--output-dir',resolve(hostOutputDirectory,`host-${version}`)],{cwd:root,stdio:'ignore',timeout:120000});
 }
 const baselineBytes=execFileSync('git',['show',`${revision}:contracts/release-eligibility.json`],{cwd:root,env,maxBuffer:64*1024*1024});const baseline=JSON.parse(baselineBytes.toString());need(Array.isArray(baseline.operations));const existing=new Set(baseline.operations.map((entry:{operationId:string})=>entry.operationId));
 for(const ref of [native,stock,stockController,lifecycle])need(hash(readFileSync(resolve(root,ref.artifact)))===ref.sha256);
 const testId='test/provider-inference-candidates.test.ts',caseSha256=testCaseSourceHash(testId),runtimeInputs=Object.fromEntries(PROVIDER_INFERENCE_RUNTIME_INPUTS.map(path=>[path,hash(readFileSync(resolve(root,path)))])),fixtureInputs=Object.fromEntries(PROVIDER_INFERENCE_FIXTURE_INPUTS.map(path=>[path,hash(readFileSync(resolve(root,path)))]));
 const temporary=mkdtempSync(resolve(tmpdir(),'provider-inference-candidate-'));
 try{
  const copy=(path:string)=>{const dest=resolve(temporary,path);mkdirSync(resolve(dest,'..'),{recursive:true});copyFileSync(resolve(root,path),dest);};
  for(const path of [...PROVIDER_INFERENCE_RUNTIME_INPUTS,...PROVIDER_INFERENCE_FIXTURE_INPUTS,'provenance/route-sources.json',native.artifact,stock.artifact,stockController.artifact])copy(path);
  const artifacts:{path:string;bytes:Buffer}[]=[],operations=[];let lifecycleBinding: string|undefined;
  for(const route of PROVIDER_INFERENCE_ROUTES){
   const id=route.operationId;need(existing.has(id)===refresh);const original=getOperation(id);need(original&&original.coverage.status===(refresh?'invokable':'unqualified'));
   const contract=providerInferenceContract(id,operationContractTemplate(id) as unknown as OperationSourceContract),binding=operationEvidenceBinding(id,contract);need(binding.databaseInitializationRequired===true);const tuple=canonicalizeJson({sourceDerivation:binding.sourceDerivation??null,effectiveTreeSha256:binding.effectiveTreeSha256??null});if(lifecycleBinding===undefined){validateCoreLifecycleEvidence(lifecycle,binding);lifecycleBinding=tuple;}else need(tuple===lifecycleBinding);
   const outcomePath=outcomeArtifactPath(id),outcomeBytes=readFileSync(resolve(root,outcomePath)),outcome=JSON.parse(outcomeBytes.toString()),outcomeSha256=testOutcomeHash(id,testId,caseSha256,binding,contract,outcomePath),outcomeDigest=hash(canonicalizeJson(outcome)),observedOutcome=`provenance/qualification/${outcomeDigest}.json`;
   const test={id:testId,caseSha256,outcomeSha256,observedOutcome};mkdirSync(resolve(temporary,'provenance/qualification'),{recursive:true});writeFileSync(resolve(temporary,observedOutcome),outcomeBytes);artifacts.push({path:observedOutcome,bytes:outcomeBytes});
   const proof={schemaVersion:1,kind:'provider-inference',operationId:id,route,binding,test,runtimeInputs,fixtureInputs,native,stock,stockController,expectedHostCases:Object.fromEntries(PROVIDER_INFERENCE_CASE_NAMES.map(name=>[name,PROVIDER_INFERENCE_EXPECTED_CASE]))};
   const proofBytes=Buffer.from(canonicalizeJson(proof)+'\n'),proofSha=hash(proofBytes),executionEvidence=artifact('provider-inference-',proofSha);writeFileSync(resolve(temporary,executionEvidence.artifact),proofBytes);validateProviderInferenceEvidence(executionEvidence,id,binding,temporary,test,caseSha256);artifacts.push({path:executionEvidence.artifact,bytes:proofBytes});
   const {handlerSha256,handlerGitBlobSha,sideEffectSha256:_,...eligibilityBinding}=binding;need(original.source.sha256===handlerSha256&&original.source.gitBlobSha===handlerGitBlobSha);
   operations.push({operationId:id,status:'verified',reason:'Private provider candidate pending final archive and stock host verification.',source:{file:original.source.file,sha256:original.source.sha256,gitBlobSha:original.source.gitBlobSha},contract,binding:eligibilityBinding,test,evidence:[{kind:'guarded-provider',detail:'The registered provider preserves reviewed streaming and credential boundaries.'},{kind:'isolated-stock',detail:'Pinned native and stock handlers were observed with a synthetic provider.'}],lifecycleEvidence:lifecycle,executionEvidence});
  }
  mkdirSync(output,{mode:0o700});mkdirSync(resolve(output,'provenance/qualification'),{recursive:true,mode:0o700});mkdirSync(resolve(output,'cases'),{mode:0o700});for(const row of artifacts){writeFileSync(resolve(output,row.path),row.bytes,{mode:0o600,flag:'wx'});if(/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(row.path))writeFileSync(resolve(output,'cases',basename(row.path)),row.bytes,{mode:0o600,flag:'wx'});}
  writeFileSync(resolve(output,'candidate.json'),canonicalizeJson({schemaVersion:1,status:'held-not-production-qualification',baselineRevision:revision,baselineEligibilitySha256:hash(baselineBytes),hostEvidenceArchiveSha256:archiveSha,...(refresh?{refreshProviderEvidence:true}:{}),operations})+'\n',{mode:0o600,flag:'wx'});
 }finally{rmSync(temporary,{recursive:true,force:true});}
}
if(import.meta.main){const refresh=process.argv.length===6&&process.argv[5]==='--refresh';need(refresh||process.argv.length===5);buildProviderInferenceCandidate(process.argv[2]!,process.argv[3]!,process.argv[4]!,refresh);console.log(JSON.stringify({status:'held',operations:8}));}
