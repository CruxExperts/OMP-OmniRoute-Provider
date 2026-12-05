import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import type { OperationEvidenceBinding } from '../src/admin/eligibility.ts';
import { keyTemplateIdentity } from '../src/admin/source-key-templates.ts';
import { canonicalizeJson } from '../src/admin/registry.ts';
const sha=(bytes:Uint8Array|string)=>createHash('sha256').update(bytes).digest('hex');
const same=(a:unknown,b:unknown)=>canonicalizeJson(a)===canonicalizeJson(b);
function requireEvidence(value:unknown,message:string):asserts value {if(!value)throw Error(`key template evidence: ${message}`);}
function object(value:unknown):Record<string,unknown>{requireEvidence(value&&typeof value==='object'&&!Array.isArray(value),'invalid object');return value as Record<string,unknown>;}
function file(root:string,name:string):Buffer {
 requireEvidence(!isAbsolute(name)&&!name.includes('\\')&&name.split('/').every(x=>x&&x!=='.'&&x!=='..'),'unsafe input');
 const path=resolve(root,name),rel=relative(root,path),info=lstatSync(path);requireEvidence(rel!=='..'&&!rel.startsWith(`..${sep}`)&&!isAbsolute(rel)&&info.isFile()&&!info.isSymbolicLink()&&realpathSync(path)===path&&info.size<=32*1024*1024,'invalid input');return readFileSync(path);
}
function bindingFor(id:string,b:OperationEvidenceBinding){const expected=keyTemplateIdentity(id);requireEvidence(expected&&same(expected,[b.handlerSha256,b.handlerGitBlobSha])&&b.databaseInitializationRequired===true&&b.sideEffect===(id.startsWith('GET ')?'lifecycle':'mutation'),'source binding');return expected;}
/** Direct native cold/warm behavior only; forwarded actor is not HTTP authentication. */
export function validateKeyTemplateNativeEvidence(value:unknown,binding:OperationEvidenceBinding,id:string,root:string):void {
 const identity=bindingFor(id,binding),r=object(value);
 requireEvidence(same(Object.keys(r).sort(),['boundary','inputSha256','observations','qualification','sourceIdentity','status'])&&r.status==='research-observed'&&r.qualification===false&&r.boundary==='Original handlers, forwarded synthetic trusted identity and real native core; not an HTTP or authentication test.','native identity');
 const fixture='test/fixtures/pinned-ingress/key-template-native-lifecycle.mjs',fixtureHash='32d0d7dae45040ab12435a119c1894309385f78881fe53e9d52bdf781d6ff673';
 const sidecar=object(JSON.parse(file(root,'test/pinned-ingress.test.ts.inputs.json').toString()));requireEvidence(Array.isArray(sidecar.files)&&sidecar.files.every(x=>typeof x==='string'),'native declaration');
 const names=['test/pinned-ingress.test.ts','test/pinned-ingress.test.ts.inputs.json',...(sidecar.files as string[]),fixture],inputs=object(r.inputSha256);
 requireEvidence(new Set(names).size===names.length&&same(Object.keys(inputs).sort(),[...names].sort()),'native input closure');
 requireEvidence(sha(file(root,'scripts/pinned-ingress.py'))==='903a27bceb8cc358cae5ccc764b1888f96c6aa17f7e1facfce80c7a883a24c63'&&sha(file(root,'test/fixtures/key-template-native/owner.patch'))==='e04571023acec7aab5656bf52b3cf47872249f7aa64a8d1ddf3b14f6e147edbd'&&sha(file(root,'test/fixtures/key-template-native/lifecycle.mjs'))===fixtureHash,'native fixture identity');
 const sidecarHash='07960b7f992355da616c22350457c052488bdc5f5ec68b7b6e996f43d80d8db3';requireEvidence(sha(`${JSON.stringify({schemaVersion:1,files:[...(sidecar.files as string[]),fixture]},null,2)}\n`)===sidecarHash,'native staged declaration');
 for(const name of names){const expected=name==='scripts/pinned-ingress.py'?'77603d18743ead8cd9a909cdc3b0ad9a33077ce9d9996eefa98dd9e2e82d9098':name==='test/pinned-ingress.test.ts.inputs.json'?sidecarHash:name===fixture?fixtureHash:sha(file(root,name));requireEvidence(inputs[name]===expected,`native input mismatch: ${name}`);}
 requireEvidence(sha(canonicalizeJson(r.sourceIdentity))==='8d033e56fb9ab4ad04aeec2fc24d422918b41f6fd09e41900676d9ae1bf2e5bf','native source identity');
 const source=object(r.sourceIdentity),files=object(source.sourceFilesSha256),path=id.includes('/api/keys/')?'src/app/api/keys/[id]/template-policy/route.ts':id.endsWith('{id}')?'src/app/api/key-templates/[id]/route.ts':'src/app/api/key-templates/route.ts';
 requireEvidence(same(source.sourceDerivation,binding.sourceDerivation)&&source.effectiveTreeSha256===binding.effectiveTreeSha256&&files[path]===identity[0],'native source mismatch');
 const expected=['cold','warm'].map((phase,index)=>({phase,beforeImport:Boolean(index),afterImport:true,driver:'node:sqlite',templateCount:1,revision:2,previewStatus:200,warningCodes:['KEY_DISABLED','KEY_REVOKED'],secretExcluded:true,unreplayed:true,backupCompletion:'unknown'}));
 requireEvidence(same(r.observations,expected),'native observations');
}

/** Controller-observed stock image research, never an eligibility or replay assertion. */
export function validateKeyTemplateImageResearch(input:{resultBytes:Uint8Array;controllerBytes:Uint8Array;driver:Uint8Array;launcher:Uint8Array;observer:Uint8Array;nativeBytes:Uint8Array;binding:OperationEvidenceBinding;operationId:string;root:string}):{classification:'research-only';authentication:'list-tested'|'session-only';backupCompletion:'unknown';controllerAuthenticated:false} {
 const {resultBytes,controllerBytes,driver,launcher,observer,nativeBytes,binding,operationId:id,root}=input;
 validateKeyTemplateNativeEvidence(JSON.parse(Buffer.from(nativeBytes).toString()),binding,id,root);
 requireEvidence(sha(nativeBytes)==='d0613595a3df6137d7dc2fead4395752181f96d1fa4c6c11140077686640bae4'&&sha(driver)==='1040b1c2d4dee8d2663793ea6aeea293cab41c39a7b7f20fe921f69feb00c9b7','image driver or native digest');
 const c=object(JSON.parse(Buffer.from(controllerBytes).toString())),r=object(JSON.parse(Buffer.from(resultBytes).toString()));
 const image='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32';
 requireEvidence(same(Object.keys(c).sort(),['backend','config','cpuQuota','driverSha256','isolatedNamespaceChecksPassed','launcherSha256','manifest','memoryBytes','nativeCapsuleSha256','network','observerSha256','platform','profile','readonlyBind','readonlyRoot','removed','resultSha256','schemaVersion','uid'])&&c.schemaVersion===1&&c.backend==='rootless-podman'&&c.manifest===image&&c.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&c.platform==='linux/amd64'&&c.profile==='probe.mjs'&&c.readonlyBind===true&&c.readonlyRoot===true&&c.uid===1000&&c.network==='none'&&c.memoryBytes===4294967296&&c.cpuQuota===200000&&c.isolatedNamespaceChecksPassed===true&&c.removed===true,'image controller observation');
 requireEvidence(c.driverSha256===sha(driver)&&c.nativeCapsuleSha256===sha(nativeBytes)&&c.resultSha256===sha(resultBytes)&&c.launcherSha256==='b8f87bff86ed21d48b1498873cad1da415b07ab03bb712738bd2170d770cbaae'&&c.launcherSha256===sha(launcher)&&c.observerSha256==='333aebd5ba7c92689d2580f23db466b62b0d6926ed3b991b14933cdeae993880' && c.observerSha256===sha(observer),'image controller inputs');
 requireEvidence(same(Object.keys(r).sort(),['checks','imageClaim','kind','limitations','qualification','snapshots','stage','statuses'])&&r.kind==='official-gateway-key-template-probe'&&r.qualification===false&&r.stage==='complete'&&r.imageClaim===image,'image result identity');
 const statuses={anonymous:401,login:200,activeKey:201,unscoped:403,manageKey:201,manageList:200,list:200,activePreview:200,revokedPreview:200,ackRequired:409,create:201,read:200,patch:200,stale:409,createDeleteTarget:201,delete:200,finalList:200};
 const checks={revokedCredentialPresented:false,warningCodes:['KEY_DISABLED','KEY_REVOKED'],activePolicyPreviewed:true,sourceKeyNeverSubmittedAfterRevocation:true,warningAcknowledgementEnforced:true,createReadPatchStaleDeleteReconciled:true,nativeSummaryMatched:true,fixtureSecretsAbsentFromCheckedResponses:true,unreplayed:true};
 requireEvidence(same(r.statuses,statuses)&&same(r.checks,checks)&&same(r.limitations,['Image identity and cleanup are verified by the controller.','Backup and audit completion are not established by a successful mutation.','The revoked synthetic row is inspected as management and is never used as a credential.']),'image observed cases');
 const stages=['fresh','login','activeKey','manageKey','syntheticRow','beforeTemplate','created','patched','stale','secondCreated','deleted','final'];
 requireEvidence(Array.isArray(r.snapshots)&&r.snapshots.length===stages.length&&r.snapshots.every((v:unknown,i:number)=>object(v).stage===stages[i]),'image snapshots');
 const snapshots=r.snapshots as Record<string,unknown>[];const count=(i:number)=>object(snapshots[i]!.counts);
 requireEvidence(count(0).api_keys===0&&count(0).key_templates===0&&count(5).key_templates===0&&count(6).key_templates===1&&same(snapshots[6]!.revisions,[1])&&same(snapshots[7]!.revisions,[2])&&same(snapshots[8]!.revisions,[2])&&count(9).key_templates===2&&count(10).key_templates===1&&same(snapshots[11]!.revisions,[2]),'image revision observations');
 return {classification:'research-only',authentication:id==='GET /api/key-templates'?'list-tested':'session-only',backupCompletion:'unknown',controllerAuthenticated:false};
}

/** A portable controller record is research evidence; a fresh replay establishes execution. */
export function validateKeyTemplatePortableController(input:{controller:unknown;driver:Uint8Array;producer:Uint8Array;nativeBytes:Uint8Array;resultBytes:Uint8Array}):void {
 const c=object(input.controller);
 requireEvidence(same(Object.keys(c).sort(),['backend','completed','config','cpuQuota','driverSha256','freshData','isolatedNamespaceChecksPassed','manifest','memoryBytes','nativeCapsuleSha256','network','platform','producerSha256','profile','readonlyBind','readonlyRoot','removed','resultSha256','schemaVersion','uid'])&&c.schemaVersion===1&&c.backend==='rootless-podman'&&c.profile==='key-templates'&&c.completed===true&&c.freshData===true&&c.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&c.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&c.platform==='linux/amd64'&&c.readonlyBind===true&&c.readonlyRoot===true&&c.uid===1000&&c.network==='none'&&c.memoryBytes===4294967296&&c.cpuQuota===200000&&c.isolatedNamespaceChecksPassed===true&&c.removed===true,'portable controller isolation');
 requireEvidence(c.driverSha256==='1040b1c2d4dee8d2663793ea6aeea293cab41c39a7b7f20fe921f69feb00c9b7'&&c.driverSha256===sha(input.driver)&&c.producerSha256===sha(input.producer)&&c.nativeCapsuleSha256===sha(input.nativeBytes)&&c.resultSha256===sha(input.resultBytes),'portable controller input binding');
}
