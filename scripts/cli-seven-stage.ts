/** Stage an offline stock-image CLI group with only synthetic version probes. */
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {cpSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {isAbsolute,resolve} from 'node:path';
import {CLI_SETTINGS_IDENTITIES} from '../src/admin/source-cli-settings-reads.ts';
import {CLI_SEVEN_IDS} from '../src/admin/source-cli-seven.ts';
import {CLI_MASKED_IDS} from '../src/admin/source-cli-masked.ts';
const hash=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex');
export function cliDescriptors(ids: readonly string[]) {
  if(!ids.length || new Set(ids).size!==ids.length)throw Error('invalid CLI descriptor set');
  return Object.fromEntries(ids.map(operationId=>{const identity=Object.hasOwn(CLI_SETTINGS_IDENTITIES,operationId)?CLI_SETTINGS_IDENTITIES[operationId]:undefined;if(!identity||operationId==='GET /api/cli-tools/omp-settings')throw Error('unreviewed CLI descriptor');return [operationId,{operationId,sha256:identity[0],gitBlobSha:identity[1]}];}));
}
/** Rebuild the exact bundle and retain every input reported by Bun's metafile. */
export function buildCliProjection(root:string,parent:string):{code:Buffer;inputs:Record<string,string>;graph:Record<string,{path:string;kind:string}[]>} {
 const revision=execFileSync('bun',['--revision'],{cwd:root,encoding:'utf8',timeout:120000}).trim();if(revision!=='1.4.2+744846f84')throw Error('unqualified CLI projection builder');
 const bundle=resolve(parent,'cli-seven-client.mjs'),metafile=resolve(parent,'cli-seven-metafile.json');
 execFileSync('bun',['build',resolve(root,'test/fixtures/cli-seven/projection.ts'),'--target=node','--format=esm','--outfile',bundle,`--metafile=${metafile}`],{cwd:root,stdio:'ignore',timeout:120000});
 const meta=JSON.parse(readFileSync(metafile,'utf8'));if(!meta||typeof meta.inputs!=='object'||!meta.inputs||Array.isArray(meta.inputs))throw Error('invalid CLI build graph');
 const inputs:Record<string,string>={},graph:Record<string,{path:string;kind:string}[]>={};for(const name of Object.keys(meta.inputs).sort()){if(!name||name.startsWith('/')||name.includes('\\')||name.split('/').some(x=>!x||x==='.'||x==='..'))throw Error('unsafe CLI build input');const imports=meta.inputs[name].imports;if(!Array.isArray(imports)||imports.some((edge:any)=>!edge||edge.external===true||typeof edge.path!=='string'||typeof edge.kind!=='string'||!Object.hasOwn(meta.inputs,edge.path)))throw Error('unbound CLI build import');inputs[name]=hash(readFileSync(resolve(root,name)));graph[name]=imports.map((edge:any)=>({path:edge.path,kind:edge.kind}));}
 const entry='test/fixtures/cli-seven/projection.ts',owner='src/admin/source-cli-settings-reads.ts',outputs=Object.values(meta.outputs??{}) as any[];
 if(!Object.hasOwn(inputs,entry)||!Object.hasOwn(inputs,owner)||graph[owner]!.length!==0||outputs.length!==1||outputs[0].entryPoint!==entry||!Array.isArray(outputs[0].imports)||outputs[0].imports.length!==0||JSON.stringify(outputs[0].exports)!==JSON.stringify(['clientProjection']))throw Error('invalid CLI build graph');
 const seen=new Set<string>(),pending=[entry];while(pending.length){const name=pending.pop()!;if(seen.has(name))continue;seen.add(name);for(const edge of graph[name]!)pending.push(edge.path);}if(seen.size!==Object.keys(inputs).length)throw Error('unreachable CLI build input');
 return {code:readFileSync(bundle),inputs,graph};
}
export function renderCliDriver(root:string,groupName:string,ids:readonly string[],code:Buffer):string {
 if(groupName!=='cli-seven'&&groupName!=='cli-masked')throw Error('invalid CLI driver group');
 const bootstrap=`const {clientProjection}=await import('data:text/javascript;base64,${code.toString('base64')}');\nconst projectionDescriptors=${JSON.stringify(cliDescriptors(ids))};\n`;
 return bootstrap+readFileSync(resolve(root,`test/fixtures/ingress-cohorts/sqlite-read-${groupName}/http-driver.mjs`),'utf8');
}
export function renderCliImageProducer(root:string):string {
 const owner=readFileSync(resolve(root,'scripts/official-image-ingress.py'),'utf8');if(hash(owner)!=='ef60b41d82cdd36b16330351efeddb595b9c6fb1a2edf0f4ed14a9e564c4d118')throw Error('image owner changed');const needle="'--env', 'HOME=/tmp', '--env', 'HOSTNAME=127.0.0.1'";if(owner.split(needle).length!==2)throw Error('image PATH boundary changed');return owner.replace(needle,"'--env', 'HOME=/tmp', '--env', 'PATH=/tmp/cli-seven-bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', '--env', 'HOSTNAME=127.0.0.1'");
}
export function cliSevenDescriptors(){return cliDescriptors(CLI_SEVEN_IDS);}
export function stageCliSeven(root:string,parent:string,sourcePath:string){return stageCliGroup(root,parent,sourcePath,'cli-seven',CLI_SEVEN_IDS);}
export function stageCliGroup(root:string,parent:string,sourcePath:string,groupName:string,ids:readonly string[]){
 const expected=groupName==='cli-seven'?CLI_SEVEN_IDS:groupName==='cli-masked'?CLI_MASKED_IDS:undefined;
 if(!expected||JSON.stringify(ids)!==JSON.stringify(expected)||!isAbsolute(root)||realpathSync(root)!==root||!isAbsolute(parent)||realpathSync(parent)!==parent)throw Error('invalid CLI group or stage root');
 const sourceBytes=readFileSync(sourcePath),sourceHash=hash(sourceBytes),sourceFile=resolve(root,`provenance/qualification/${groupName}-source-${sourceHash}.json`),info=lstatSync(sourcePath);
 if(sourcePath!==sourceFile||realpathSync(sourcePath)!==sourceFile||!info.isFile()||info.isSymbolicLink()||info.size>2_000_000)throw Error('invalid CLI source receipt');
 const source=JSON.parse(sourceBytes.toString());if(source.classification!=='research-only-not-qualification'||JSON.stringify(Object.keys(source.cases??{}).sort())!==JSON.stringify([...ids].sort()))throw Error('incomplete CLI source receipt');
 const built=buildCliProjection(root,parent),code=built.code,descriptors=cliDescriptors(ids);
 const driver=renderCliDriver(root,groupName,ids,code),stagedOwner=renderCliImageProducer(root);
 const state=resolve(root,'.agents/state/cli-seven');mkdirSync(state,{recursive:true,mode:0o700});const stage=mkdtempSync(resolve(state,'image-stage-'));mkdirSync(resolve(stage,'scripts'));mkdirSync(resolve(stage,'provenance'));mkdirSync(resolve(stage,`test/fixtures/ingress-cohorts/sqlite-read-${groupName}`),{recursive:true});writeFileSync(resolve(stage,'scripts/official-image-ingress.py'),stagedOwner);cpSync(resolve(root,'provenance/route-sources.json'),resolve(stage,'provenance/route-sources.json'));cpSync(resolve(root,'test/fixtures/official-image'),resolve(stage,'test/fixtures/official-image'),{recursive:true});writeFileSync(resolve(stage,`test/fixtures/ingress-cohorts/sqlite-read-${groupName}/http-driver.mjs`),driver);
 const corpus=JSON.parse(readFileSync(resolve(root,'provenance/route-sources.json'),'utf8')).root,group={driverSha256:hash(driver),nativeSha256:hash(readFileSync(sourcePath)),sourceArchiveSha256:corpus.sourceArchiveSha256,effectiveTreeSha256:corpus.effectiveTreeSha256,seedCounts:{synthetic_home:0},caseKeys:ids.map(x=>x.slice('GET /api/cli-tools/'.length,-'-settings'.length))};const descriptor=JSON.stringify(group,null,2)+'\n',fixture=resolve(stage,'test/fixtures/official-image');writeFileSync(resolve(fixture,`sqlite-read-groups/${groupName}.json`),descriptor);writeFileSync(resolve(fixture,'sqlite-read-profiles.json'),JSON.stringify({schemaVersion:1,groups:{[groupName]:hash(descriptor)}},null,2)+'\n');return {stage,group,bundleSha256:hash(code),descriptorSha256:hash(JSON.stringify(descriptors)),producerSha256:hash(stagedOwner),inputs:built.inputs,graph:built.graph};
}
