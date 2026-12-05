import {expect,test} from 'bun:test';
import {createHash} from 'node:crypto';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,resolve} from 'node:path';
import {providerInferenceRoute} from '../src/inference-routes.ts';
import {validateProviderInferenceEvidence} from '../scripts/provider-inference-evidence.ts';
const hash=(data:string|Uint8Array)=>createHash('sha256').update(data).digest('hex');
const canon=(value:unknown)=>JSON.stringify(value,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0)):v);
const runtime=['src/index.ts','src/inference.ts','src/inference-routes.ts','package.json'];
const fixtures=['test/provider-inference-candidates.test.ts','test/vscode-inference-transport.test.ts','test/live-inference-plugin.test.ts','test/fixtures/vscode-inference-native/lifecycle.mjs','test/fixtures/ingress-cohorts/sqlite-read-vscode-inference/http-driver.mjs','test/fixtures/ingress-cohorts/sqlite-read-vscode-inference-omp/http-driver.mjs','scripts/vscode-inference-native-stage.ts','scripts/vscode-inference-http-stage.py','scripts/vscode-inference-omp-stage.py','scripts/provider-inference-evidence.ts','scripts/provider-inference-fresh.ts','scripts/verify-qualification.ts','scripts/provider-inference-host.py','scripts/vscode-inference-observation.py','scripts/official-image-ingress.py','src/provider-inference-receipts.ts','src/admin/source-provider-inference-contract.ts'];
const native='51ae5ac0fe0479deabe159f9887bc8834485e4e4b2bc422569d683c05f6b490f',stock='760bc53448dc6f149594067058ac4610901086c0eca1d6890f21b4961d7d69e4',controller='c55822ce5a1f76a01ffb5589bf89a15e6d204711323bcf2068c3ae8a29d1605b';
const names=['normal_chat','normal_alias','normal_responses','raw_chat','raw_alias','raw_responses','canonical_chat','canonical_responses'];
test('provider proof rejects mismatched source, test outcome, and source observations',()=>{
 const root=mkdtempSync(resolve(tmpdir(),'provider-evidence-'));
 try{
  const copy=(path:string)=>{const dest=resolve(root,path);mkdirSync(dirname(dest),{recursive:true});copyFileSync(resolve(path),dest);};
  for(const path of [...runtime,...fixtures,'provenance/route-sources.json',`provenance/qualification/provider-inference-native-${native}.json`,`provenance/qualification/provider-inference-stock-${stock}.json`,`provenance/qualification/provider-inference-stock-controller-${controller}.json`])copy(path);
  const operationId='POST /api/v1/responses',route=providerInferenceRoute(operationId)!;
  const binding={handlerSha256:'131d424e99069f4b421775ed68c1a858197acb68991a79515b3afcff5a740fe5',handlerGitBlobSha:'f95a93e6137c04330bd0e180a2addf782c087bde',requestSchemaSha256:'1'.repeat(64),authSha256:'2'.repeat(64),sideEffect:'lifecycle',responseProjectionSha256:'3'.repeat(64),operationSemanticsSha256:'4'.repeat(64),routeImportsSha256:'5'.repeat(64),frameworkContextSha256:'6'.repeat(64),mutationSafetySha256:'7'.repeat(64),sideEffectSha256:'8'.repeat(64)} as const;
  const observation={before:{providerCalls:0},after:{providerCalls:1},result:{status:200,body:{text:'fixture reply'}}},caseSha256='9'.repeat(64),testId='test/provider-inference-candidates.test.ts';
  const outcome={operationId,testId,caseSha256,binding,observation},outcomeDigest=hash(canon(outcome)),observedOutcome=`provenance/qualification/${outcomeDigest}.json`;writeFileSync(resolve(root,observedOutcome),canon(outcome)+'\n');
  const testRef={id:testId,caseSha256,outcomeSha256:hash(canon(observation)),observedOutcome};
  const ref=(prefix:string,digest:string)=>({artifact:`provenance/qualification/${prefix}${digest}.json`,sha256:digest});
  const digestInputs=(paths:string[])=>Object.fromEntries(paths.map(path=>[path,hash(readFileSync(resolve(root,path)))]));
  const expected={configured:true,exitOk:true,reply:true,exactPath:true,requestCount:1,providerRequests:1,keyInOutput:false};
  const proof={schemaVersion:1,kind:'provider-inference',operationId,route,binding,test:testRef,runtimeInputs:digestInputs(runtime),fixtureInputs:digestInputs(fixtures),native:ref('provider-inference-native-',native),stock:ref('provider-inference-stock-',stock),stockController:ref('provider-inference-stock-controller-',controller),expectedHostCases:Object.fromEntries(names.map(name=>[name,expected]))};
  const save=(value:unknown)=>{const bytes=canon(value)+'\n',digest=hash(bytes),artifact=`provenance/qualification/provider-inference-${digest}.json`;writeFileSync(resolve(root,artifact),bytes);return {artifact,sha256:digest};};
  const evidence=save(proof);expect(()=>validateProviderInferenceEvidence(evidence,operationId,binding,root,testRef,caseSha256)).not.toThrow();
  expect(()=>validateProviderInferenceEvidence(evidence,operationId,binding,root,testRef,'0'.repeat(64))).toThrow();
  expect(()=>validateProviderInferenceEvidence(evidence,'POST /api/v1/chat/completions',binding,root,testRef,caseSha256)).toThrow();
  expect(()=>validateProviderInferenceEvidence(save({...proof,expectedHostCases:{...proof.expectedHostCases,raw_chat:{...expected,requestCount:2}}}),operationId,binding,root,testRef,caseSha256)).toThrow();
  writeFileSync(resolve(root,observedOutcome),canon({...outcome,observation:{...observation,after:{providerCalls:2}}})+'\n');
  expect(()=>validateProviderInferenceEvidence(evidence,operationId,binding,root,testRef,caseSha256)).toThrow();
 }finally{rmSync(root,{recursive:true,force:true});}
});
