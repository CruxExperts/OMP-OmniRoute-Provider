/** Research evidence only; no operation is release-qualified by this module. */
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {CLI_MUTATION_NAMES,CLI_MUTATION_IDS,cliMutationIdentity} from '../src/admin/source-cli-settings-mutations.ts';
const sha=(v:Uint8Array)=>createHash('sha256').update(v).digest('hex');
export const CLI_MUTATIONS_NATIVE='a15e2066b221b2fe756a9f764f431b529c848b3a9451ba5484f7162a8cef71e0';
export const CLI_MUTATIONS_HTTP='4949ce85edb09a55889c7c551608f91ed4f1d47045cc773c090899dda1fac12d';
export const CLI_MUTATIONS_CONTROLLER='35981f0d79380a4e6dad31d4e1a069053ccc7fc6c5ab33dcf7a36664026851ea';
function need(v:unknown):asserts v{if(!v)throw Error('Invalid CLI mutation research evidence');}
export function validateCliMutationResearch(root:string){
 const file=(p:string)=>readFileSync(resolve(root,p)),read=(kind:string,digest:string)=>{const b=file(`provenance/qualification/cli-settings-mutations-${kind}-${digest}.json`);need(sha(b)===digest);return JSON.parse(b.toString());};
 const native=read('native',CLI_MUTATIONS_NATIVE),stock=read('http',CLI_MUTATIONS_HTTP),controller=read('controller',CLI_MUTATIONS_CONTROLLER);
 need(native.partialEffect===true&&native.classification==='research-only-not-qualification'&&stock.classification===native.classification&&stock.stage==='complete'&&stock.rowsUnchanged===true&&native.dependencySha256==='4909da857f775ea729461e552fdc85966e7825c1020605066b3a9ad29642dbdc');
 const inputs=['test/fixtures/cli-settings-mutations/harness.ts','test/fixtures/cli-settings-mutations/source.test.ts','provenance/route-sources.json'];need(JSON.stringify(Object.keys(native.inputSha256).sort())===JSON.stringify(inputs.sort()));for(const p of inputs)need(sha(file(p))===native.inputSha256[p]);
 need(JSON.stringify(Object.keys(native.cases).sort())===JSON.stringify([...CLI_MUTATION_NAMES].sort())&&JSON.stringify(Object.keys(stock.cases).sort())===JSON.stringify([...CLI_MUTATION_NAMES].sort()));
 for(const name of CLI_MUTATION_NAMES){const a=native.cases[name],b=stock.cases[name];for(const [key,value] of Object.entries(a))need(b[key]===value);need(b.invalidPost===403&&b.invalidDelete===403&&b.deniedPost===401&&b.deniedDelete===401&&b.postStatus===200&&b.deleteStatus===200&&b.faultStatus===500&&b.deleteFaultStatus===500&&b.credentialLookup===true&&b.backupPreserved===true&&b.postDbRow===true&&b.deleteDbRowRemoved===true&&b.unknownOnFailure===true);}
 const driver=sha(file('test/fixtures/ingress-cohorts/sqlite-read-cli-settings-mutations/http-driver.mjs')),producer=sha(file('scripts/official-image-ingress.py'));
 const corpus=JSON.parse(file('provenance/route-sources.json').toString()).root;const group={caseKeys:[...CLI_MUTATION_NAMES],driverSha256:driver,effectiveTreeSha256:corpus.effectiveTreeSha256,nativeSha256:CLI_MUTATIONS_NATIVE,seedCounts:{synthetic_home:0},sourceArchiveSha256:corpus.sourceArchiveSha256};const groupSha=sha(Buffer.from(JSON.stringify(group)));
 need(JSON.stringify(stock.seedCounts)===JSON.stringify({synthetic_home:0})&&controller.groupSha256===groupSha);
 need(controller.backend==='rootless-podman'&&controller.profile==='sqlite-read'&&controller.group==='cli-settings-mutations'&&controller.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&controller.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&controller.nativeCapsuleSha256===CLI_MUTATIONS_NATIVE&&controller.resultSha256===CLI_MUTATIONS_HTTP&&controller.driverSha256===driver&&controller.producerSha256===producer&&controller.network==='none'&&controller.platform==='linux/amd64'&&controller.memoryBytes===4294967296&&controller.cpuQuota===200000&&controller.readonlyRoot===true&&controller.readonlyBind===true&&controller.uid===1000&&controller.freshData===true&&controller.removed===true&&controller.completed===true&&controller.isolatedNamespaceChecksPassed===true);
 return {operations:CLI_MUTATION_NAMES.length*2,status:'held' as const};
}
export const CLI_MUTATIONS_INGRESS='466b64c948f830760a8ac09e6b386d8097c27ddf54a8797891b97d844016f09f';
export function validateCliMutationReferences(effect:unknown,ingress:unknown,id:string,bindingValue:unknown,root:string):void{
 const identity=cliMutationIdentity(id),binding=bindingValue as Record<string,any>;need(identity&&binding&&binding.handlerSha256===identity[0]&&binding.handlerGitBlobSha===identity[1]&&binding.sideEffect===(id.startsWith('POST ')?'mutation':'destructive')&&binding.databaseInitializationRequired===true&&binding.sourceDerivation?.record==='provenance/derivations/omniroute-3.8.54-startup/manifest.json'&&binding.sourceDerivation?.sha256==='f2b898a24644ee6f08fb08d06a1246bba31aeaa85577af233aa4097fe1d39f07'&&binding.effectiveTreeSha256==='1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4');
 need(JSON.stringify(effect)===JSON.stringify({artifact:`provenance/qualification/cli-settings-mutations-native-${CLI_MUTATIONS_NATIVE}.json`,sha256:CLI_MUTATIONS_NATIVE})&&JSON.stringify(ingress)===JSON.stringify({artifact:`provenance/qualification/ingress-${CLI_MUTATIONS_INGRESS}.json`,sha256:CLI_MUTATIONS_INGRESS}));
 const bytes=readFileSync(resolve(root,`provenance/qualification/ingress-${CLI_MUTATIONS_INGRESS}.json`));need(sha(bytes)===CLI_MUTATIONS_INGRESS);const r=JSON.parse(bytes.toString());need(r.schemaVersion===1&&r.classification==='research-only-not-qualification'&&r.profile==='cli-settings-mutations'&&JSON.stringify(r.operations)===JSON.stringify(CLI_MUTATION_IDS)&&r.sourceSha256===CLI_MUTATIONS_NATIVE&&r.httpSha256===CLI_MUTATIONS_HTTP&&r.controllerSha256===CLI_MUTATIONS_CONTROLLER);validateCliMutationResearch(root);
}
