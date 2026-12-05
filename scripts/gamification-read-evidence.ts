/** Verify source-bound gamification research; this never grants eligibility. */
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {GAMIFICATION_READ_IDENTITIES} from '../src/admin/source-gamification-reads.ts';
import {canonicalizeJson} from '../src/admin/registry.ts';
const hash=(v:Uint8Array)=>createHash('sha256').update(v).digest('hex');
const same=(a:unknown,b:unknown)=>canonicalizeJson(a)===canonicalizeJson(b);
function requireEvidence(value:unknown,message:string):asserts value{if(!value)throw Error(`Gamification read evidence: ${message}`);}
function object(v:unknown):Record<string,unknown>{requireEvidence(v&&typeof v==='object'&&!Array.isArray(v),'invalid object');return v as Record<string,unknown>;}
function file(root:string,name:string):Buffer{
 requireEvidence(!isAbsolute(name)&&!name.includes('\\')&&name.split('/').every(x=>x&&x!=='.'&&x!=='..'),'invalid path');
 const p=resolve(root,name),rel=relative(root,p),info=lstatSync(p);requireEvidence(rel!=='..'&&!rel.startsWith(`..${sep}`)&&!isAbsolute(rel)&&info.isFile()&&!info.isSymbolicLink()&&realpathSync(p)===p&&info.size<=32_000_000,'invalid file');return readFileSync(p);
}
const cases=['anomalies','badges','badges/earned','leaderboard','level'];
const projections:Record<string,unknown>={'anomalies':{count:0},'badges':{count:23},'badges/earned':{count:0},'leaderboard':{count:1},'level':{totalXp:42,currentLevel:1,currentStreak:0,longestStreak:0}};
function validateInputs(value:Record<string,unknown>,root:string,failure:boolean):void{
 const input=object(value.inputSha256),declaration=object(JSON.parse(file(root,'test/pinned-ingress.test.ts.inputs.json').toString()));
 requireEvidence(declaration.schemaVersion===1&&Array.isArray(declaration.files)&&declaration.files.every(x=>typeof x==='string'),'declaration');
 const owner='test/fixtures/pinned-ingress/gamification-read-lifecycle.mjs',projection='test/fixtures/pinned-ingress/gamification-projection.ts',fault='test/fixtures/pinned-ingress/gamification-read-failure.mjs';
 const files=[...(declaration.files as string[]),owner,projection,...(failure?[fault]:[])],paths=['test/pinned-ingress.test.ts','test/pinned-ingress.test.ts.inputs.json',...files];
 requireEvidence(new Set(paths).size===paths.length&&same(Object.keys(input).sort(),[...paths].sort()),'input closure');
 const modifiedSidecar=hash(Buffer.from(`${JSON.stringify({schemaVersion:1,files},null,2)}\n`));
 requireEvidence(modifiedSidecar===(failure?'07f210103bbf45a38bbc6374f046710eca08edf6fe5a7ca64efa15f1967c1ae2':'1abafcae1a8dc06692357e9c033267c80446dd5128f91c03da1ddada0a74f080'),'staged declaration');
 const patch='test/fixtures/gamification-native/read-owner.patch';requireEvidence(hash(file(root,patch))==='e6ec9ce12130bd259f8f649998208704c8521e9d9542470ec577998d7bbaf509','owner patch');
 if(failure)requireEvidence(hash(file(root,'test/fixtures/gamification-native/read-failure-owner.patch'))==='07a5c89e2aac708b93a94b719e7572b27f436d6ae679525722ad8bdc2582d944','fault patch');
 for(const path of paths){const digest=path==='scripts/pinned-ingress.py'?(failure?'d4a17efb71bb85ac83abecf2bd2937edfc5ed8cae0b5e809b0d3fa98f5a7b843':'807ab31bbb7200d2fcf2d3242819808d461b913f6ebb019318b7dd3b23516d41'):path==='test/pinned-ingress.test.ts.inputs.json'?modifiedSidecar:hash(file(root,path===owner?'test/fixtures/gamification-native/read-lifecycle.mjs':path===projection?'src/admin/source-gamification-reads.ts':path===fault?'test/fixtures/gamification-native/read-failure.mjs':path));requireEvidence(input[path]===digest,`input mismatch: ${path}`);}
}
export function validateGamificationReadNative(value:unknown,root:string):void{
 const v=object(value);requireEvidence(v.status==='research-observed'&&v.qualification===false,'native identity');validateInputs(v,root,false);
 const source=object(v.sourceIdentity),files=object(source.sourceFilesSha256);
 for(const [id,identity] of Object.entries(GAMIFICATION_READ_IDENTITIES))requireEvidence(files[`src/app${id.slice(4)}/route.ts`]===identity[0],'handler source');
 requireEvidence(Array.isArray(v.observations)&&v.observations.length===2,'phases');
 for(const [index,entry] of v.observations.entries()){
  const row=object(entry),c=object(row.cases);requireEvidence(row.phase===(index?'warm':'cold')&&row.beforeImport===Boolean(index)&&row.afterImport===true&&row.driver==='node:sqlite'&&row.invalidLimitStatus===400&&same(Object.keys(c).sort(),cases),'phase');
  for(const name of cases){const x=object(c[name]);requireEvidence(x.status===200&&x.denied===401&&same(x.projection,projections[name])&&same(x.changedTables,name==='badges'&&index===0?['badge_definitions']:[]),'case');}
  const badge=object(c.badges);requireEvidence(badge.definitionsBefore===(index?23:0)&&badge.definitionsAfter===23,'badge seed');
 }
}
export function validateGamificationReadFailure(value:unknown,root:string):void{
 const v=object(value),source=object(v.sourceIdentity),c=object(v.cases);requireEvidence(v.status==='research-observed'&&v.qualification===false&&v.driver==='node:sqlite'&&same(Object.keys(c).sort(),cases),'fault identity');validateInputs(v,root,true);
 requireEvidence(source.coreOriginalSha256==='f4954e5cd92c411f376f0a120aedea6c4b34b327cda321ef83bd4f2677387c6e'&&source.coreExecutedSha256==='58de5b5a7a073102dad64818328f07e0d258a61541ed189b408509ab90ec1fb7','fault source');
 for(const name of cases){const x=object(c[name]);requireEvidence(x.status===null&&x.threw===true&&x.leaked===true&&typeof x.faultCalls==='number'&&x.faultCalls>0&&x.recoveredStatus===200&&x.unchanged===true&&x.recoveryUnchanged===true&&same(x.projection,projections[name]),'fault case');}
}

/** Verify a disposable stock-image controller and each route's independent observation. */
export function validateGamificationReadHttp(input:{controller:unknown;resultBytes:Uint8Array;nativeBytes:Uint8Array;root:string}):void{
 const {root,resultBytes,nativeBytes}=input,c=object(input.controller),result=object(JSON.parse(Buffer.from(resultBytes).toString('utf8'))),native=object(JSON.parse(Buffer.from(nativeBytes).toString('utf8')));
 validateGamificationReadNative(native,root);
 const groupBytes=file(root,'test/fixtures/official-image/sqlite-read-groups/gamification.json'),group=object(JSON.parse(groupBytes.toString())),index=object(JSON.parse(file(root,'test/fixtures/official-image/sqlite-read-profiles.json').toString())),groups=object(index.groups);
 const driver=file(root,'test/fixtures/ingress-cohorts/sqlite-read-gamification/http-driver.mjs'),producer=file(root,'scripts/official-image-ingress.py');
 requireEvidence(index.schemaVersion===1&&groups.gamification===hash(groupBytes)&&same(Object.keys(group).sort(),['caseKeys','driverSha256','effectiveTreeSha256','nativeSha256','seedCounts','sourceArchiveSha256'])&&group.driverSha256===hash(driver)&&group.nativeSha256===hash(nativeBytes),'group identity');
 const source=object(JSON.parse(file(root,'provenance/route-sources.json').toString()).root);
 requireEvidence(group.sourceArchiveSha256===source.sourceArchiveSha256&&group.effectiveTreeSha256===source.effectiveTreeSha256&&same(group.seedCounts,{leaderboard:1,user_levels:1,badge_definitions:23,user_badges:0})&&same(group.caseKeys,['anomalies','badges','earned','level','leaderboard']),'group binding');
 requireEvidence(same(Object.keys(c).sort(),['backend','completed','config','cpuQuota','driverSha256','freshData','group','groupSha256','isolatedNamespaceChecksPassed','manifest','memoryBytes','nativeCapsuleSha256','network','platform','producerSha256','profile','readonlyBind','readonlyRoot','removed','resultSha256','schemaVersion','uid'])&&c.schemaVersion===1&&c.backend==='rootless-podman'&&c.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&c.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&c.platform==='linux/amd64'&&c.profile==='sqlite-read'&&c.group==='gamification'&&c.groupSha256===hash(Buffer.from(canonicalizeJson(group)))&&c.producerSha256===hash(producer)&&c.driverSha256===hash(driver)&&c.nativeCapsuleSha256===hash(nativeBytes)&&c.resultSha256===hash(resultBytes)&&c.readonlyBind===true&&c.readonlyRoot===true&&c.uid===1000&&c.network==='none'&&c.memoryBytes===4294967296&&c.cpuQuota===200000&&c.isolatedNamespaceChecksPassed===true&&c.removed===true&&c.freshData===true&&c.completed===true,'controller isolation');
 const cse=object(result.cases);requireEvidence(result.classification==='research-only-not-qualification'&&result.stage==='complete'&&result.image===c.manifest&&result.rowsUnchanged===true&&result.invalidLimitStatus===400&&same(result.seedCounts,group.seedCounts)&&same(Object.keys(cse).sort(),['anomalies','badges','earned','leaderboard','level'])&&same(result.badgeSeed,{status:200,before:0,after:23,changedTables:['badge_definitions']}),'image observation');
 const mapping:Record<string,string>={anomalies:'anomalies',badges:'badges',earned:'badges/earned',level:'level',leaderboard:'leaderboard'};
 for(const [key,name] of Object.entries(mapping)){const row=object(cse[key]);requireEvidence(row.anonymousStatus===401&&[401,403].includes(Number(row.invalidStatus))&&row.denialUnchanged===true&&row.status===200&&row.readUnchanged===true&&row.nativeColdMatched===true&&row.nativeWarmMatched===true&&same(row.projection,projections[name]),'image route');}
 requireEvidence(!/fixture-private|Bearer |\/home\//.test(Buffer.from(resultBytes).toString('utf8')),'private image output');
}

export const GAMIFICATION_NATIVE_SHA256='d8b9c3a4f9b0a627cb3c8b3d3010239e90429c78afb3e7905f91506f63289450';
export const GAMIFICATION_FAULT_SHA256='c800eb0f1b280ee3ec1c819e5e4af65fb8e5daa95ebb5cf118a512c105e740c5';
export const GAMIFICATION_INGRESS_SHA256='3355397b6ad3dab9871dadff284543724fa245637c5fe99ef22a66bfe263ded7';
const CONTROLLER_SHA='a6da7a9f3a8649c97cae731147ed7170e09b8062ec0aec062d80176606db36bc';
const RESULT_SHA='753d6304e396b644f9cc93bc869e582281178ee32d6f0acd3377659c85b983af';
const reference=(prefix:string,digest:string)=>({artifact:`provenance/qualification/${prefix}-${digest}.json`,sha256:digest});
/** Check all independent witnesses and the per-operation direct projection without promoting a record. */
export function validateGamificationReadReferences(effect:unknown,ingress:unknown,id:string,binding:unknown,directPath:string,root:string):void{
 const identity=GAMIFICATION_READ_IDENTITIES[id],b=object(binding);requireEvidence(identity&&b.handlerSha256===identity[0]&&b.handlerGitBlobSha===identity[1]&&b.sideEffect==='lifecycle'&&b.databaseInitializationRequired===true&&same(b.sourceDerivation,{record:'provenance/derivations/omniroute-3.8.54-startup/manifest.json',sha256:'f2b898a24644ee6f08fb08d06a1246bba31aeaa85577af233aa4097fe1d39f07'})&&b.effectiveTreeSha256==='1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4','operation binding');
 const nativeRef=reference('gamification-read-native',GAMIFICATION_NATIVE_SHA256), ingressRef=reference('ingress',GAMIFICATION_INGRESS_SHA256);
 requireEvidence(same(effect,nativeRef)&&same(ingress,ingressRef),'reference identity');
 const readRef=(r:{artifact:string;sha256:string})=>{const bytes=file(root,r.artifact);requireEvidence(hash(bytes)===r.sha256,'reference digest');return bytes;};
 const envelope=object(JSON.parse(readRef(ingressRef).toString()));requireEvidence(same(envelope,{schemaVersion:1,classification:'research-only-not-qualification',profile:'gamification-read',controller:reference('gamification-read-controller',CONTROLLER_SHA),result:reference('gamification-read-http',RESULT_SHA),fault:reference('gamification-read-failure',GAMIFICATION_FAULT_SHA256)}),'envelope');
 const nativeBytes=readRef(nativeRef),fault=JSON.parse(readRef(reference('gamification-read-failure',GAMIFICATION_FAULT_SHA256)).toString()),controller=JSON.parse(readRef(reference('gamification-read-controller',CONTROLLER_SHA)).toString()),resultBytes=readRef(reference('gamification-read-http',RESULT_SHA));
 validateGamificationReadFailure(fault,root);validateGamificationReadHttp({controller,resultBytes,nativeBytes,root});
 const route=id.slice('GET /api/gamification/'.length),key=route==='badges/earned'?'earned':route,result=object(JSON.parse(resultBytes.toString())),row=object(object(result.cases)[key]);
 const direct=object(JSON.parse(file(root,directPath).toString())),observation=object(direct.observation),outcome=object(observation.result);
 requireEvidence(direct.operationId===id&&outcome.status===200&&same(outcome.body,row.projection),'direct and image projection mismatch');
}
