import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {isAbsolute,resolve,sep} from 'node:path';
import {providerInferenceRoute,PROVIDER_INFERENCE_ROUTES} from '../src/inference-routes.ts';
import type {OperationEvidenceBinding} from '../src/admin/eligibility.ts';

type RecordValue=Record<string,unknown>;
type EvidenceRef={artifact:string;sha256:string};
type TestReference={id:string;caseSha256:string;outcomeSha256:string;observedOutcome:string};
const hash=(data:string|Uint8Array)=>createHash('sha256').update(data).digest('hex');
const object=(value:unknown):RecordValue=>{if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid provider inference evidence');return value as RecordValue;};
const canonical=(value:unknown):string=>JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a<b?-1:a>b?1:0)):item);
function need(value:unknown):asserts value{if(!value)throw Error('invalid provider inference evidence');}
export const PROVIDER_INFERENCE_CASE_NAMES=['normal_chat','normal_alias','normal_responses','raw_chat','raw_alias','raw_responses','canonical_chat','canonical_responses'] as const;
export const PROVIDER_INFERENCE_EXPECTED_CASE=Object.freeze({configured:true,exitOk:true,reply:true,exactPath:true,requestCount:1,providerRequests:1,keyInOutput:false});
export const PROVIDER_INFERENCE_RUNTIME_INPUTS=['src/index.ts','src/inference.ts','src/inference-routes.ts','package.json'] as const;
export const PROVIDER_INFERENCE_FIXTURE_INPUTS=['test/provider-inference-candidates.test.ts','test/vscode-inference-transport.test.ts','test/live-inference-plugin.test.ts','test/fixtures/vscode-inference-native/lifecycle.mjs','test/fixtures/ingress-cohorts/sqlite-read-vscode-inference/http-driver.mjs','test/fixtures/ingress-cohorts/sqlite-read-vscode-inference-omp/http-driver.mjs','scripts/vscode-inference-native-stage.ts','scripts/vscode-inference-http-stage.py','scripts/vscode-inference-omp-stage.py','scripts/provider-inference-evidence.ts','scripts/provider-inference-fresh.ts','scripts/verify-qualification.ts','scripts/provider-inference-host.py','scripts/vscode-inference-observation.py','scripts/official-image-ingress.py','src/provider-inference-receipts.ts','src/admin/source-provider-inference-contract.ts'] as const;

function file(root:string,path:string,max=10_000_000):Buffer {
  need(!isAbsolute(path)&&!path.includes('\\')&&path.split('/').every(x=>x&&x!=='.'&&x!=='..'));
  const target=resolve(root,path),info=lstatSync(target),canonicalRoot=realpathSync(root),actual=realpathSync(target);
  need(info.isFile()&&!info.isSymbolicLink()&&info.size<=max&&actual.startsWith(canonicalRoot+sep));return readFileSync(actual);
}
function content(root:string,value:unknown,prefix:string):RecordValue {
  const ref=object(value),artifact=ref.artifact,digest=ref.sha256;
  need(Object.keys(ref).sort().join(',')==='artifact,sha256'&&typeof artifact==='string'&&typeof digest==='string'&&/^[a-f0-9]{64}$/.test(digest));
  need(artifact===`provenance/qualification/${prefix}${digest}.json`);
  const bytes=file(root,artifact);need(hash(bytes)===digest);return object(JSON.parse(bytes.toString('utf8')));
}
function exactInputs(root:string,value:unknown,paths:readonly string[]):void {
  const items=object(value);need(canonical(Object.keys(items).sort())===canonical([...paths].sort()));
  for(const path of paths)need(items[path]===hash(file(root,path)));
}
function stockEvidence(value:RecordValue):void {
  need(!Object.hasOwn(value,'failure')&&value.classification==='research-only-not-qualification'&&value.stage==='complete'&&value.image==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32');
  const observations=object(value.cases),auth=object(value.auth),abort=object(value.abort);
  const expected={status:200,media:'text/event-stream',providerDispatched:true,toolMarker:true,credentialLeak:false};
  const denied={status:401,providerDispatched:false,credentialLeak:false},cancelled={status:200,providerDispatched:true,providerClosed:true};
  for(const name of PROVIDER_INFERENCE_CASE_NAMES){need(canonical(observations[name])===canonical(expected));const a=object(auth[name]);need(canonical(a.anonymous)===canonical(denied)&&canonical(a.invalid)===canonical(denied)&&canonical(abort[name])===canonical(cancelled));}
}
function nativeEvidence(root:string,value:RecordValue,binding:OperationEvidenceBinding,sourceFile:string):void {
  need(value.status==='research-observed'&&value.qualification===false&&Array.isArray(value.observations)&&value.observations.length===2);
  const identity=object(value.sourceIdentity),sources=object(identity.sourceFilesSha256),manifest=object(object(JSON.parse(file(root,'provenance/route-sources.json',64_000_000).toString('utf8'))).root);
  need(sources[sourceFile]===binding.handlerSha256&&identity.sourceArchiveSha256===manifest.sourceArchiveSha256);
  need(object(value.inputSha256)['test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs']===hash(file(root,PROVIDER_INFERENCE_FIXTURE_INPUTS[3]!)));
  const expected={status:200,media:'text/event-stream',providerDispatched:true,toolMarker:true,credentialLeak:false};
  for(const [index,rowValue] of value.observations.entries()) {const row=object(rowValue);need(row.phase===(index?'warm':'cold')&&row.driver==='node:sqlite');const cases=object(row.cases);for(const name of PROVIDER_INFERENCE_CASE_NAMES)need(canonical(cases[name])===canonical(expected));}
}
/** Validate provider-only proof. This function never grants an administration adapter. */
export function validateProviderInferenceEvidence(ref:EvidenceRef,operationId:string,binding:OperationEvidenceBinding,root:string,test:TestReference,currentCaseSha256:string):void {
  const route=providerInferenceRoute(operationId);need(route&&PROVIDER_INFERENCE_ROUTES.includes(route));
  const proof=content(root,ref,'provider-inference-');
  need(canonical(Object.keys(proof).sort())===canonical(['schemaVersion','kind','operationId','route','binding','test','runtimeInputs','fixtureInputs','native','stock','stockController','expectedHostCases'].sort()));
  need(proof.schemaVersion===1&&proof.kind==='provider-inference'&&proof.operationId===operationId&&canonical(proof.route)===canonical(route)&&canonical(proof.binding)===canonical(binding)&&canonical(proof.test)===canonical(test));
  need(test.id==='test/provider-inference-candidates.test.ts'&&test.caseSha256===currentCaseSha256&&/^[a-f0-9]{64}$/.test(test.caseSha256)&&/^[a-f0-9]{64}$/.test(test.outcomeSha256)&&/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(test.observedOutcome));
  exactInputs(root,proof.runtimeInputs,PROVIDER_INFERENCE_RUNTIME_INPUTS);exactInputs(root,proof.fixtureInputs,PROVIDER_INFERENCE_FIXTURE_INPUTS);
  const outcome=object(JSON.parse(file(root,test.observedOutcome).toString('utf8'))),outcomeName=test.observedOutcome.slice('provenance/qualification/'.length,-'.json'.length);
  need(hash(canonical(outcome))===outcomeName&&outcome.operationId===operationId&&outcome.testId===test.id&&outcome.caseSha256===test.caseSha256&&canonical(outcome.binding)===canonical(binding));
  const observation=object(outcome.observation);
  need(canonical(observation)===canonical({before:{providerCalls:0},after:{providerCalls:1},result:{status:200,body:{text:'fixture reply'}}})&&hash(canonical(observation))===test.outcomeSha256);
  const nativeRef=object(proof.native),native=content(root,nativeRef,'provider-inference-native-');need(nativeRef.sha256==='aedcc4707c690ca704e20da60b6fc066eaacb7ad78b22d3d27565f10f7f060d8');
  const sourceFile=`src/app${route.sourcePathTemplate.replace('{token}','[token]')}/route.ts`;
  nativeEvidence(root,native,binding,sourceFile);
  const stock=content(root,proof.stock,'provider-inference-stock-');need(object(proof.stock).sha256==='760bc53448dc6f149594067058ac4610901086c0eca1d6890f21b4961d7d69e4');stockEvidence(stock);
  const stockController=content(root,proof.stockController,'provider-inference-stock-controller-');need(object(proof.stockController).sha256==='36e7899e5022bf213a7614ce91f9b9b04a7b038a55186184040c01d67d2c991e');
  need(stockController.backend==='rootless-podman'&&stockController.group==='vscode-inference'&&stockController.network==='none'&&stockController.uid===1000&&stockController.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32');
  for(const key of ['readonlyBind','readonlyRoot','isolatedNamespaceChecksPassed','removed','freshData','completed'])need(stockController[key]===true);
  need(stockController.producerSha256==='5f02cc6043bbba9605f703bcd1bcffd648703a9bb5590c1f2bf3e14b744c8bb0'&&stockController.driverSha256===hash(file(root,PROVIDER_INFERENCE_FIXTURE_INPUTS[4]!))&&stockController.nativeCapsuleSha256===nativeRef.sha256&&stockController.resultSha256===object(proof.stock).sha256);
  need(canonical(proof.expectedHostCases)===canonical(Object.fromEntries(PROVIDER_INFERENCE_CASE_NAMES.map(name=>[name,PROVIDER_INFERENCE_EXPECTED_CASE]))));
}
