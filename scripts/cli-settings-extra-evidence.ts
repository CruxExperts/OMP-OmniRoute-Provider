/** Research evidence only; no operation is release-qualified by this module. */
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {CLI_EXTRA_NAMES,CLI_EXTRA_IDS,cliExtraIdentity} from '../src/admin/source-cli-settings-extra.ts';
const sha=(v:Uint8Array)=>createHash('sha256').update(v).digest('hex');
export const CLI_EXTRA_NATIVE='801e28e7657b0ade3e98a390f79ce69151e89af0e6718fd2d3e86a532ff7d78d';
export const CLI_EXTRA_HTTP='7afbfbfd6d77218c428b63768d16573e4550d0e4f0dc1e27c2c8ee994ea83f8c';
export const CLI_EXTRA_CONTROLLER='ad35b146ffc45997ff34ce356e740121655ae76d9eec7bed9db88150a17fcced';
function need(v:unknown):asserts v{if(!v)throw Error('Invalid CLI mutation research evidence');}
export function validateCliExtraResearch(root:string){
 const file=(p:string)=>readFileSync(resolve(root,p)),read=(kind:string,digest:string)=>{const b=file(`provenance/qualification/cli-settings-extra-${kind}-${digest}.json`);need(sha(b)===digest);return JSON.parse(b.toString());};
 const native=read('native',CLI_EXTRA_NATIVE),stock=read('http',CLI_EXTRA_HTTP),controller=read('controller',CLI_EXTRA_CONTROLLER);
 need(native.classification==='research-only-not-qualification'&&stock.classification===native.classification&&stock.stage==='complete'&&stock.rowsUnchanged===true&&native.dependencySha256==='4909da857f775ea729461e552fdc85966e7825c1020605066b3a9ad29642dbdc');
 const inputs=['test/fixtures/cli-settings-extra/harness.ts','test/fixtures/cli-settings-extra/source.test.ts','provenance/route-sources.json'];need(JSON.stringify(Object.keys(native.inputSha256).sort())===JSON.stringify(inputs.sort()));for(const p of inputs)need(sha(file(p))===native.inputSha256[p]);
 need(JSON.stringify(Object.keys(native.cases).sort())===JSON.stringify([...CLI_EXTRA_NAMES].sort())&&JSON.stringify(Object.keys(stock.cases).sort())===JSON.stringify([...CLI_EXTRA_NAMES].sort()));
 for(const name of CLI_EXTRA_NAMES){const a=native.cases[name],b=stock.cases[name];for(const [key,value] of Object.entries(a))need(b[key]===value);need(b.invalidPost===403&&b.invalidDelete===403&&b.deniedPost===401&&b.deniedDelete===401&&b.postStatus===200&&b.deleteStatus===200&&b.faultStatus===500&&b.deleteFaultStatus===500&&b.credentialLookup===true&&b.backupPreserved===true&&b.postDbRow===true&&b.deleteDbRowRemoved===true&&b.unknownOnFailure===true);}
 const driver=sha(file('test/fixtures/ingress-cohorts/sqlite-read-cli-settings-extra/http-driver.mjs')),producer=sha(file('scripts/official-image-ingress.py'));
 const corpus=JSON.parse(file('provenance/route-sources.json').toString()).root;const group={caseKeys:[...CLI_EXTRA_NAMES],driverSha256:driver,effectiveTreeSha256:corpus.effectiveTreeSha256,nativeSha256:CLI_EXTRA_NATIVE,seedCounts:{synthetic_home:0},sourceArchiveSha256:corpus.sourceArchiveSha256};const groupSha=sha(Buffer.from(JSON.stringify(group)));
 need(JSON.stringify(stock.seedCounts)===JSON.stringify({synthetic_home:0})&&controller.groupSha256===groupSha);
 need(controller.backend==='rootless-podman'&&controller.profile==='sqlite-read'&&controller.group==='cli-settings-extra'&&controller.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&controller.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&controller.nativeCapsuleSha256===CLI_EXTRA_NATIVE&&controller.resultSha256===CLI_EXTRA_HTTP&&controller.driverSha256===driver&&controller.producerSha256===producer&&controller.network==='none'&&controller.platform==='linux/amd64'&&controller.memoryBytes===4294967296&&controller.cpuQuota===200000&&controller.readonlyRoot===true&&controller.readonlyBind===true&&controller.uid===1000&&controller.freshData===true&&controller.removed===true&&controller.completed===true&&controller.isolatedNamespaceChecksPassed===true);
 return {operations:CLI_EXTRA_NAMES.length*2,status:'held' as const};
}
export const CLI_EXTRA_INGRESS='3e8990e7d9b2d57eb884db40733a9b76afde901b3e2cc4ae99cad356736bdc2c';
export function validateCliExtraReferences(effect:unknown,ingress:unknown,id:string,bindingValue:unknown,root:string):void{
 const identity=cliExtraIdentity(id),binding=bindingValue as Record<string,any>;need(identity&&binding&&binding.handlerSha256===identity[0]&&binding.handlerGitBlobSha===identity[1]&&binding.sideEffect===(id.startsWith('POST ')?'mutation':'destructive')&&binding.databaseInitializationRequired===true&&binding.sourceDerivation?.record==='provenance/derivations/omniroute-3.8.54-startup/manifest.json'&&binding.sourceDerivation?.sha256==='f2b898a24644ee6f08fb08d06a1246bba31aeaa85577af233aa4097fe1d39f07'&&binding.effectiveTreeSha256==='1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4');
 need(JSON.stringify(effect)===JSON.stringify({artifact:`provenance/qualification/cli-settings-extra-native-${CLI_EXTRA_NATIVE}.json`,sha256:CLI_EXTRA_NATIVE})&&JSON.stringify(ingress)===JSON.stringify({artifact:`provenance/qualification/ingress-${CLI_EXTRA_INGRESS}.json`,sha256:CLI_EXTRA_INGRESS}));
 const bytes=readFileSync(resolve(root,`provenance/qualification/ingress-${CLI_EXTRA_INGRESS}.json`));need(sha(bytes)===CLI_EXTRA_INGRESS);const r=JSON.parse(bytes.toString());need(r.schemaVersion===1&&r.classification==='research-only-not-qualification'&&r.profile==='cli-settings-extra'&&JSON.stringify(r.operations)===JSON.stringify(CLI_EXTRA_IDS)&&r.sourceSha256===CLI_EXTRA_NATIVE&&r.httpSha256===CLI_EXTRA_HTTP&&r.controllerSha256===CLI_EXTRA_CONTROLLER);validateCliExtraResearch(root);
}
