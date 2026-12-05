import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { canonicalJson, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from './generate-contracts.ts';
import { validateUsageModelsNativeEvidence, validateUsageModelsFailureEvidence } from './settings-read-native-evidence.ts';
import { usageModelsIdentity } from '../src/admin/source-usage-models.ts';
import type { OperationEvidenceBinding, OperationSourceContract } from '../src/admin/eligibility.ts';

const IMAGE = '2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32';
const CONFIG = 'cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680';
const INDEX = '2c4c755a54f8ce5341bc1856580b71f47a0f16a9afab4a55f84d540810631f68';
const ATTEST = 'a99152c0821536db0332b06de9253af8fb92e13d7f499f013c03e672302fb70a';
const STATEMENT = '6f5c9b642cab9a5cb34759aca264738a4adb7d6f9a6339c4426f09b0e3f58ea8';
const REVISION = '1c880c5c95b3f0240d5e4c6c8f0947ec46b5d25e';
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const asRecord = (value: unknown): Record<string, any> => { if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('invalid image evidence object'); return value as Record<string, any>; };
const requireImage = (ok: unknown, message: string): void => { if (!ok) throw Error(`usage image evidence: ${message}`); };
const equal = (a: unknown, b: unknown) => canonicalJson(a as never) === canonicalJson(b as never);
const bytesJson = (bytes: Uint8Array, digest: string) => { requireImage(hash(bytes) === digest, 'registry bytes changed'); return asRecord(JSON.parse(Buffer.from(bytes).toString('utf8'))); };

/** Verify content-addressed registry linkage only. It is not signer verification. */
export function validateUsageImageRegistry(indexBytes: Uint8Array, imageBytes: Uint8Array, attestationBytes: Uint8Array, statementBytes: Uint8Array): void {
 const index=bytesJson(indexBytes,INDEX),image=bytesJson(imageBytes,IMAGE),attestation=bytesJson(attestationBytes,ATTEST),statement=bytesJson(statementBytes,STATEMENT);
 const manifests=Array.isArray(index.manifests)?index.manifests:[];
 requireImage(index.schemaVersion===2 && manifests.some((m: any)=>m.digest===`sha256:${IMAGE}`&&m.platform?.os==='linux'&&m.platform?.architecture==='amd64') && manifests.some((m: any)=>m.digest===`sha256:${ATTEST}`&&m.annotations?.['vnd.docker.reference.digest']===`sha256:${IMAGE}`&&m.annotations?.['vnd.docker.reference.type']==='attestation-manifest'), 'index linkage');
 requireImage(image.schemaVersion===2 && image.config?.digest===`sha256:${CONFIG}` && attestation.subject?.digest===`sha256:${IMAGE}` && Array.isArray(attestation.layers) && attestation.layers.some((l: any)=>l.digest===`sha256:${STATEMENT}`&&l.annotations?.['in-toto.io/predicate-type']==='https://slsa.dev/provenance/v1'), 'image or attestation linkage');
 requireImage(statement._type==='https://in-toto.io/Statement/v1' && statement.predicateType==='https://slsa.dev/provenance/v1' && Array.isArray(statement.subject) && statement.subject.some((s: any)=>s.digest?.sha256===IMAGE) && statement.predicate?.buildDefinition?.externalParameters?.request?.root?.request?.args?.['vcs:revision']===REVISION, 'SLSA subject or revision');
}

/** Checks private research output. It proves neither controller binding nor qualification. */
export function validateUsageImageResearch(input: { result: unknown; driver: Uint8Array; native: unknown; binding: OperationEvidenceBinding; contract: OperationSourceContract; operationId: string; root: string; directOutcomePath?: string }): { classification: 'research-only'; controllerBindingVerified: false; controlledFailuresVerified: false; modelEvidence: 'listed'; finalSessionRowCountsUnchanged: true } {
 const {result,driver,native,binding,contract,operationId:id,root}=input,identity=usageModelsIdentity(id);
 requireImage(identity && binding.handlerSha256===identity[0] && binding.handlerGitBlobSha===identity[1], 'route identity');
 validateUsageModelsNativeEvidence(native,binding,id,root);
 const digest=hash(driver);
 requireImage(digest==='7b5542517c1ff7a16e33cd006776cc790536d140dba8e938705140b3f7fac446','unknown probe bytes');
 const r=asRecord(result),statuses=asRecord(r.statuses),roles=asRecord(statuses.roles),checks=asRecord(r.checks);
 requireImage(equal(Object.keys(r).sort(),['checks','imageClaim','kind','limitations','observation','qualification','setup','stage','statuses']) && r.kind==='official-gateway-usage-models-probe' && r.qualification===false && r.stage==='complete' && r.imageClaim===`sha256:${IMAGE}`, 'probe identity');
 requireImage(equal(Object.keys(statuses).sort(),['anonymous0','anonymous1','anonymous2','create_admin_key','create_admin_token','create_manage_key','create_read_token','create_unscoped_key','create_write_token','empty1','empty2','emptyLocal','login','roles','validation']) && [statuses.anonymous0,statuses.anonymous1,statuses.anonymous2].every(v=>v===401) && statuses.login===200 && ['create_unscoped_key','create_manage_key','create_admin_key'].every(k=>statuses[k]===201) && ['create_read_token','create_write_token','create_admin_token'].every(k=>statuses[k]===200) && statuses.empty1===200 && statuses.empty2===200 && statuses.emptyLocal===404 && equal(statuses.validation,[400,404,400]), 'status cases');
 requireImage(equal(roles,{unscoped:[403,403,403],session:[200,200,200],manage:[200,200,200],admin:[200,200,200],omaRead:[200,200,200],omaWrite:[200,200,200],omaAdmin:[200,200,200]}), 'role cases');
 const expectedChecks={nativeHttpProjectionMatched:true,finalSessionReadRowCountsUnchanged:true,scopeStatusesObserved:true,syntheticModelListed:true,syntheticSeedOnly:true};
 requireImage(equal(checks,expectedChecks) && equal(r.limitations,['OCI image identity is verified by the controller, not this process.','Audit storage failure can return an empty history and is not exercised here.','No controlled database-failure boundary or provider secret migration is claimed.']), 'probe limitations');
 const stages=['fresh','login','create_unscoped_key','create_manage_key','create_admin_key','create_read_token','create_write_token','create_admin_token','seed','afterReads'];
 requireImage(Array.isArray(r.setup) && r.setup.length===stages.length && r.setup.every((row: any,i: number)=>row?.stage===stages[i]), 'setup stages');
 const seed=asRecord(r.setup[8].counts),after=asRecord(r.setup[9].counts);
 for (const counts of r.setup.map((x: any)=>asRecord(x.counts))) requireImage(equal(Object.keys(counts).sort(),['api_keys','audit_log','bankedRows','cli_access_tokens','provider_connections','seen_models','usage_history','usedCliTokens'])&&Object.values(counts).every(v=>Number.isSafeInteger(v)&&(v as number)>=0),'row-count shape');
 requireImage(seed.provider_connections===1&&seed.usage_history===1&&seed.seen_models===1&&seed.bankedRows===1&&seed.api_keys===3&&seed.cli_access_tokens===3&&['provider_connections','usage_history','seen_models','bankedRows'].every(k=>after[k]===seed[k])&&after.usedCliTokens===3, 'bounded row counts');
 const observation=asRecord(r.observation),n=asRecord(native),phases=n.observations;
 requireImage(Array.isArray(phases)&&phases.length===2&&phases.every((row: any)=>equal(row.projection,observation)), 'native and HTTP projections differ');
 const testId='test/admin-usage-models-candidate.test.ts',caseHash=testCaseSourceHash(testId),artifact=input.directOutcomePath ?? outcomeArtifactPath(id);
 testOutcomeHash(id,testId,caseHash,binding,contract,artifact);
 const direct=asRecord(JSON.parse(readFileSync(resolve(root,artifact),'utf8'))).observation,body=direct?.result?.body;
 requireImage(direct?.result?.status===200 && equal(direct.before,direct.after), 'direct read outcome');
 if(id==='GET /api/usage/local-summary') requireImage(body?.source==='retained_local_history'&&body.requests===observation.usage.requests&&body.tokens===observation.usage.tokens&&body.activeDays===observation.usage.activeDays&&body.calendarDays===30&&body.windowStartUtcMidnight===true,'direct usage comparison');
 else if(id==='GET /api/settings/banked-reset-auto/history') requireImage(body?.availability==='unknown'&&body.newestFirst===true&&Array.isArray(body.entries)&&body.entries[0]?.status===observation.history.entryStatus,'direct history comparison');
 else requireImage(body?.totalUnseen===observation.inbox.totalUnseen&&body.returnedModels===observation.inbox.returnedModels&&body.freeModels===1&&body.providerGroups===1,'direct inbox comparison');
 return {classification:'research-only',controllerBindingVerified:false,controlledFailuresVerified:false,modelEvidence:'listed',finalSessionRowCountsUnchanged:true};
}


/** Check the controller's bounded observation and exact input bytes; no signer claim. */
export function validateUsageImageController(input: { controller: unknown; resultBytes: Uint8Array; driver: Uint8Array; nativeBytes: Uint8Array; observer: Uint8Array; launcher: Uint8Array }): void {
 const c=asRecord(input.controller);
 requireImage(equal(Object.keys(c).sort(),['backend','config','cpuQuota','driverSha256','isolatedNamespaceChecksPassed','launcherSha256','manifest','memoryBytes','nativeCapsuleSha256','network','observerSha256','platform','profile','readonlyBind','readonlyRoot','removed','resultSha256','schemaVersion','uid']) && c.schemaVersion===1 && c.backend==='rootless-podman' && c.manifest===`sha256:${IMAGE}` && c.config===`sha256:${CONFIG}` && c.platform==='linux/amd64' && c.profile==='probe.mjs' && c.readonlyBind===true && c.readonlyRoot===true && c.uid===1000 && c.network==='none' && c.memoryBytes===4294967296 && c.cpuQuota===200000 && c.isolatedNamespaceChecksPassed===true && c.removed===true, 'controller isolation');
 requireImage(c.driverSha256==='7b5542517c1ff7a16e33cd006776cc790536d140dba8e938705140b3f7fac446' && hash(input.driver)===c.driverSha256 && c.nativeCapsuleSha256==='2c67ebec038c3debf484444b57c10ea4a94d01240b5d7111e1edac47db81aa22' && hash(input.nativeBytes)===c.nativeCapsuleSha256 && c.resultSha256===hash(input.resultBytes) && c.observerSha256==='77cdcc6536bc60fd94e5ea307ec67fe0ba07dc0f7adfc81c1d472737baac30be' && hash(input.observer)===c.observerSha256 && c.launcherSha256==='b064aea168ea52222a2058cca2ed5afd07901fb1d080cbfcb3487b79ad7e4ca0' && hash(input.launcher)===c.launcherSha256, 'controller input binding');
}

/** One research comparison using the exact result/native bytes bound by the controller record. */
export function validateUsageImageEvidence(input: { index: Uint8Array; image: Uint8Array; attestation: Uint8Array; statement: Uint8Array; controllerBytes: Uint8Array; resultBytes: Uint8Array; driver: Uint8Array; nativeBytes: Uint8Array; observer: Uint8Array; launcher: Uint8Array; binding: OperationEvidenceBinding; contract: OperationSourceContract; operationId: string; root: string; directOutcomePath?: string }): ReturnType<typeof validateUsageImageResearch> {
 validateUsageImageRegistry(input.index,input.image,input.attestation,input.statement);
 const controller=JSON.parse(Buffer.from(input.controllerBytes).toString('utf8'));
 validateUsageImageController({controller,resultBytes:input.resultBytes,nativeBytes:input.nativeBytes,driver:input.driver,observer:input.observer,launcher:input.launcher});
 return validateUsageImageResearch({result:JSON.parse(Buffer.from(input.resultBytes).toString('utf8')),native:JSON.parse(Buffer.from(input.nativeBytes).toString('utf8')),driver:input.driver,binding:input.binding,contract:input.contract,operationId:input.operationId,root:input.root,...(input.directOutcomePath ? {directOutcomePath:input.directOutcomePath} : {})});
}

function readOwned(root: string, path: string): Buffer {
 requireImage(!isAbsolute(path) && !path.includes('\\') && path.split('/').every(p=>p && p!=='.' && p!=='..'), 'unsafe artifact path');
 const full=resolve(root,path), rel=relative(root,full), info=lstatSync(full);
 requireImage(rel!=='..'&&!rel.startsWith(`..${sep}`)&&!isAbsolute(rel)&&info.isFile()&&!info.isSymbolicLink()&&realpathSync(full)===full&&info.size<=2*1024*1024,'invalid artifact file');
 return readFileSync(full);
}
function contentAddressed(root: string, ref: unknown, prefix: string): Buffer {
 const x=asRecord(ref);
 requireImage(equal(Object.keys(x).sort(),['artifact','sha256'])&&typeof x.sha256==='string'&&/^[a-f0-9]{64}$/.test(x.sha256)&&x.artifact===`provenance/qualification/${prefix}-${x.sha256}.json`,'artifact reference');
 const data=readOwned(root,x.artifact);requireImage(hash(data)===x.sha256,'artifact digest');return data;
}

/** Retained image and fault observations; exact producer bytes must be present. */
export function validateUsageImageComposite(value: unknown, binding: OperationEvidenceBinding, operationId: string, root: string, contract: OperationSourceContract, directOutcomePath: string, nativeReference: unknown): void {
 const envelope=asRecord(value);
 requireImage(equal(Object.keys(envelope).sort(),['classification','controller','failure','profile','result','schemaVersion'])&&envelope.schemaVersion===1&&envelope.classification==='research-only-not-qualification'&&envelope.profile==='usage-models','composite identity');
 const controllerBytes=contentAddressed(root,envelope.controller,'usage-image-controller'),resultBytes=contentAddressed(root,envelope.result,'usage-image-result'),failureBytes=contentAddressed(root,envelope.failure,'usage-models-native-failure'),nativeBytes=contentAddressed(root,nativeReference,'usage-models-direct-native');
 validateUsageModelsFailureEvidence(JSON.parse(failureBytes.toString('utf8')),binding,operationId,root);
 const driver=readOwned(root,'test/fixtures/official-image/usage-models.mjs'),producer=readOwned(root,'scripts/official-image-ingress.py');
 validateUsagePortableController({controller:JSON.parse(controllerBytes.toString('utf8')),driver,producer,nativeBytes,resultBytes});
 const prefix='test/fixtures/official-image/registry/';
 validateUsageImageRegistry(readOwned(root,`${prefix}index.json`),readOwned(root,`${prefix}manifest.json`),readOwned(root,`${prefix}attestation-manifest.json`),readOwned(root,`${prefix}provenance.json`));
 validateUsageImageResearch({result:JSON.parse(resultBytes.toString('utf8')),native:JSON.parse(nativeBytes.toString('utf8')),driver,binding,contract,operationId,root,directOutcomePath});
}

/** Portable controller record describes observed runtime; authenticity requires a fresh owned producer replay. */
export function validateUsagePortableController(input: {controller: unknown; driver: Uint8Array; producer: Uint8Array; nativeBytes: Uint8Array; resultBytes: Uint8Array}): void {
 const controller=asRecord(input.controller);
 requireImage(equal(Object.keys(controller).sort(),['backend','completed','config','cpuQuota','driverSha256','freshData','isolatedNamespaceChecksPassed','manifest','memoryBytes','nativeCapsuleSha256','network','platform','producerSha256','profile','readonlyBind','readonlyRoot','removed','resultSha256','schemaVersion','uid']) && controller.schemaVersion===1 && controller.backend==='rootless-podman' && controller.profile==='usage-models' && controller.completed===true && controller.freshData===true && controller.manifest===`sha256:${IMAGE}` && controller.config===`sha256:${CONFIG}` && controller.platform==='linux/amd64' && controller.readonlyBind===true && controller.readonlyRoot===true && controller.uid===1000 && controller.network==='none' && controller.memoryBytes===4294967296 && controller.cpuQuota===200000 && controller.isolatedNamespaceChecksPassed===true && controller.removed===true,'portable controller record');
 requireImage(controller.driverSha256===hash(input.driver)&&controller.driverSha256==='7b5542517c1ff7a16e33cd006776cc790536d140dba8e938705140b3f7fac446'&&controller.producerSha256===hash(input.producer)&&controller.nativeCapsuleSha256===hash(input.nativeBytes)&&controller.resultSha256===hash(input.resultBytes),'portable producer binding');
}
