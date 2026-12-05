/** Isolated replay of the pinned settings-store handlers using the existing worker. */
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {copyFileSync,lstatSync,mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {stageSqliteReadNative} from './sqlite-read-native-replay.ts';
const hash=(value:Uint8Array)=>createHash('sha256').update(value).digest('hex');
function need(value:unknown):asserts value {if(!value)throw Error('Invalid settings-store research receipt');}
function record(value:unknown):Record<string,unknown>{need(value&&typeof value==='object'&&!Array.isArray(value));return value as Record<string,unknown>;}
function file(root:string,name:string):string{need(!isAbsolute(name)&&!name.includes('\\')&&name.split('/').every(x=>x&&x!=='.'&&x!=='..'));const p=resolve(root,name),r=relative(root,p),info=lstatSync(p);need(r!=='..'&&!r.startsWith(`..${sep}`)&&!isAbsolute(r)&&info.isFile()&&!info.isSymbolicLink()&&realpathSync(p)===p&&info.size<32_000_000);return p;}
export function validateSettingsStoreNative(receipt:unknown,stage:string,root:string):void{
 const data=record(receipt),inputs=record(data.inputSha256),identity=record(data.sourceIdentity);need(data.status==='research-observed'&&data.qualification===false);
 need(identity.sourceArchiveSha256==='263fc515823b2e99e7694e4ae5294ce4c284da774ce8471061744cff7fffbca0'&&identity.effectiveTreeSha256==='1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4');
 const d=record(JSON.parse(readFileSync(file(stage,'test/pinned-ingress.test.ts.inputs.json'),'utf8')));need(d.schemaVersion===1&&Array.isArray(d.files)&&d.files.every(x=>typeof x==='string'));
 const paths=['test/pinned-ingress.test.ts','test/pinned-ingress.test.ts.inputs.json',...(d.files as string[])];need(new Set(paths).size===paths.length&&JSON.stringify(Object.keys(inputs).sort())===JSON.stringify([...paths].sort()));
 for(const name of paths)need(inputs[name]===hash(readFileSync(file(stage,name))));
 need(hash(readFileSync(file(stage,'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs')))===hash(readFileSync(file(root,'test/fixtures/settings-store-native/lifecycle.mjs'))));
 need(hash(readFileSync(file(stage,'test/fixtures/pinned-ingress/sqlite-read-projection.ts')))===hash(readFileSync(file(root,'src/admin/source-settings-store-reads.ts'))));
 need(Array.isArray(data.observations)&&data.observations.length===2);
 for(const [i,row] of data.observations.entries()){
  const observation=record(row),cases=record(observation.cases);need(observation.phase===(i?'warm':'cold')&&observation.beforeImport===Boolean(i)&&observation.driver==='node:sqlite'&&observation.countsUnchanged===true&&JSON.stringify(Object.keys(cases).sort())===JSON.stringify(['memory','qdrant','quota-store']));
  const projections={memory:{enabled:true},qdrant:{enabled:true,hasApiKey:true},'quota-store':{redisUrlConfigured:true}};
  for(const [name,projection] of Object.entries(projections)){const result=record(cases[name]);need(result.status===200&&result.denied===401&&result.rowsUnchanged===true&&JSON.stringify(result.projection)===JSON.stringify(projection));}
 }
 need(!JSON.stringify(data.observations).includes('fixture-private'));
}
export function replaySettingsStoreNative(root:string):unknown{
 need(isAbsolute(root)&&realpathSync(root)===root);
 const env=['PINNED_INGRESS_NODE','PINNED_INGRESS_ARCHIVE','PINNED_INGRESS_DEPENDENCIES','PINNED_INGRESS_BWRAP'].map(name=>{const value=process.env[name];need(value&&isAbsolute(value));return value;});
 const parent=mkdtempSync(resolve(realpathSync(tmpdir()),'settings-store-replay-'));
 try{const {stage,output}=stageSqliteReadNative(root,parent,'native');copyFileSync(file(root,'test/fixtures/settings-store-native/lifecycle.mjs'),resolve(stage,'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'));copyFileSync(file(root,'src/admin/source-settings-store-reads.ts'),resolve(stage,'test/fixtures/pinned-ingress/sqlite-read-projection.ts'));
  const text=execFileSync('python3',[file(stage,'scripts/pinned-ingress.py'),'--real-core','--node',env[0]!, '--source-archive',env[1]!, '--dependency-dir',env[2]!, '--bwrap',env[3]!, '--output-dir',output],{cwd:stage,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900_000,maxBuffer:1024*1024});
  const result=record(JSON.parse(text));need(result.exitCode===0&&result.researchOnly===true&&result.scenario==='actual-core-cold-warm'&&typeof result.output==='string');const run=result.output;need(/^ingress-run-[a-f0-9]{12}$/.test(relative(output,run))&&realpathSync(run)===run);
  const receipt:unknown=JSON.parse(readFileSync(file(run,'export/sqlite-read-native.json'),'utf8'));validateSettingsStoreNative(receipt,stage,root);rmSync(parent,{recursive:true,force:true});return receipt;
 }catch{const error=Error('Settings-store replay failed; its private workspace was retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});throw error;}
}

/** Validate independent stock-image observations and their reviewed descriptor. */
export function validateSettingsStoreImage(root:string,controller:unknown,resultBytes:Uint8Array,nativeBytes:Uint8Array):void {
 const groupPath='test/fixtures/official-image/sqlite-read-groups/settings-store.json';
 const descriptorBytes=readFileSync(file(root,groupPath)),group=record(JSON.parse(descriptorBytes.toString())),index=record(JSON.parse(readFileSync(file(root,'test/fixtures/official-image/sqlite-read-profiles.json'),'utf8')));
 need(index.schemaVersion===1&&record(index.groups)['settings-store']===hash(descriptorBytes));
 const canonical=(x:unknown):string=>JSON.stringify(x===null||typeof x!=='object'?x:Array.isArray(x)?x.map(v=>JSON.parse(canonical(v))):Object.fromEntries(Object.entries(x as Record<string,unknown>).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,JSON.parse(canonical(v))])));
 const source=record(JSON.parse(readFileSync(file(root,'provenance/route-sources.json'),'utf8')).root);
 need(group.sourceArchiveSha256===source.sourceArchiveSha256&&group.effectiveTreeSha256===source.effectiveTreeSha256);
 need(group.nativeSha256===hash(nativeBytes)&&group.driverSha256===hash(readFileSync(file(root,'test/fixtures/ingress-cohorts/sqlite-read-settings-store/http-driver.mjs'))));
 const c=record(controller),result=record(JSON.parse(Buffer.from(resultBytes).toString()));
 need(c.schemaVersion===1&&c.backend==='rootless-podman'&&c.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&c.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&c.platform==='linux/amd64'&&c.profile==='sqlite-read'&&c.group==='settings-store');
 need(c.producerSha256===hash(readFileSync(file(root,'scripts/official-image-ingress.py')))&&c.producerSha256==='ef60b41d82cdd36b16330351efeddb595b9c6fb1a2edf0f4ed14a9e564c4d118'&&c.driverSha256===group.driverSha256&&c.nativeCapsuleSha256===group.nativeSha256&&c.groupSha256===hash(Buffer.from(canonical(group)))&&c.resultSha256===hash(resultBytes));
 need(c.readonlyBind===true&&c.readonlyRoot===true&&c.uid===1000&&c.network==='none'&&c.memoryBytes===4294967296&&c.cpuQuota===200000&&c.isolatedNamespaceChecksPassed===true&&c.removed===true&&c.freshData===true&&c.completed===true);
 need(result.classification==='research-only-not-qualification'&&result.stage==='complete'&&result.image===c.manifest&&result.rowsUnchanged===true&&JSON.stringify(result.seedCounts)===JSON.stringify(group.seedCounts));
 const cases=record(result.cases),native=record(JSON.parse(Buffer.from(nativeBytes).toString()));need(Array.isArray(native.observations)&&native.observations.length===2&&JSON.stringify(Object.keys(cases).sort())===JSON.stringify(['memory','qdrant','quota-store']));
 for(const name of ['memory','qdrant','quota-store']){const row=record(cases[name]);need(row.anonymousStatus===401&&row.invalidStatus===403&&row.denialUnchanged===true&&row.status===200&&row.readUnchanged===true&&row.nativeColdMatched===true&&row.nativeWarmMatched===true);for(const phase of native.observations){const expected=record(record(record(phase).cases)[name]);need(JSON.stringify(row.projection)===JSON.stringify(expected.projection));}}
 need(!JSON.stringify(result).includes('fixture-private'));
}

/** Run the shared image owner once and validate before returning sanitized receipts. */
export function replaySettingsStoreImage(root:string,nativeReference:string):{controller:unknown;resultBytes:Buffer}{
 need(isAbsolute(root)&&realpathSync(root)===root);const match=/^provenance\/qualification\/settings-store-native-([a-f0-9]{64})\.json$/.exec(nativeReference);need(match);const native=file(root,nativeReference);need(hash(readFileSync(native))===match[1]);need(process.env.PINNED_INGRESS_PODMAN&&isAbsolute(process.env.PINNED_INGRESS_PODMAN));
 const parent=mkdtempSync(resolve(realpathSync(tmpdir()),'settings-store-image-'));
 try{const output=resolve(parent,'case');const completion=record(JSON.parse(execFileSync('python3',[file(root,'scripts/official-image-ingress.py'),'--profile','sqlite-read','--group','settings-store','--native-capsule',native,'--output-dir',output],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900_000,maxBuffer:1024*1024})));need(completion.profile==='sqlite-read'&&completion.completed===true);
  const controller:unknown=JSON.parse(readFileSync(file(output,'controller.json'),'utf8')),resultBytes=readFileSync(file(output,'result.json'));validateSettingsStoreImage(root,controller,resultBytes,readFileSync(native));rmSync(parent,{recursive:true,force:true});return {controller,resultBytes};
 }catch{const error=Error('Settings-store image replay failed; its private workspace was retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});throw error;}
}
