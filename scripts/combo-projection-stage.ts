/** Private staging of the real client projector inside the existing offline producers. */
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {lstatSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {isAbsolute,resolve} from 'node:path';
import {getOperation} from '../src/admin/registry.ts';
import {COMBO_EXPORT_ID,COMBO_EXPORT_SHA256,COMBO_EXPORT_BLOB,comboExportContract} from '../src/admin/source-combo-export.ts';
import {operationContractTemplate} from './generate-contracts.ts';
import {stageComboExport} from './combo-export-native-stage.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
const hash=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex');
export function projectionDescriptor(){
 const base=getOperation(COMBO_EXPORT_ID);if(!base||base.source.sha256!==COMBO_EXPORT_SHA256||base.source.gitBlobSha!==COMBO_EXPORT_BLOB||base.source.file!=='src/app/api/combos/export/route.ts')throw Error('missing source operation');
 const {qualification:_ignoredQualification,...stableBase}=base;return {...stableBase,...comboExportContract(operationContractTemplate(COMBO_EXPORT_ID) as unknown as OperationSourceContract),mediaType:{request:null,response:'application/json'},coverage:{status:'invokable',adapterId:'typed.fixture.combo-export',reason:null}};
}
export function projectionHarness(root:string,parent:string){
 if(execFileSync('bun',['--revision'],{encoding:'utf8'}).trim()!=='1.4.2+744846f84')throw Error('unexpected projection builder');
 const bundle=resolve(parent,'projection-bundle.mjs'),meta=resolve(parent,'projection-meta.json');execFileSync('bun',['build',resolve(root,'test/fixtures/combo-projection/project.ts'),'--target=node','--format=esm','--outfile',bundle,`--metafile=${meta}`],{cwd:root,stdio:'ignore',timeout:120000});
 const metadata=JSON.parse(readFileSync(meta,'utf8')),names=Object.keys(metadata.inputs).sort(),inputs:Record<string,string>={},graph:Record<string,string[]>={};
 if(!names.includes('test/fixtures/combo-projection/project.ts')||Object.keys(metadata.outputs).length!==1)throw Error('invalid projection bundle graph');
 for(const name of names){if(isAbsolute(name)||name.includes('\\')||name.split('/').some((x:string)=>!x||x==='.'||x==='..'))throw Error('invalid projection input path');const path=resolve(root,name),info=lstatSync(path);if(!info.isFile()||info.isSymbolicLink()||realpathSync(path)!==path)throw Error('unsafe projection input');inputs[name]=hash(readFileSync(path));const edges=metadata.inputs[name].imports;if(!Array.isArray(edges))throw Error('invalid projection imports');graph[name]=edges.map((edge:{path:string;external?:boolean})=>{if(typeof edge.path!=='string'||(edge.external?!edge.path.startsWith('node:'):!names.includes(edge.path)))throw Error('unbound projection import');return `${edge.external?'external:':''}${edge.path}`;}).sort();}
 const reached=new Set<string>(),todo=['test/fixtures/combo-projection/project.ts'];while(todo.length){const name=todo.pop()!;if(reached.has(name))continue;reached.add(name);todo.push(...graph[name]!.filter(x=>!x.startsWith('external:')));}if(reached.size!==names.length)throw Error('unreachable projection input');
 const code=readFileSync(bundle),descriptor=projectionDescriptor();
 const bootstrap=`const {projectionFacts}=await import('data:text/javascript;base64,${code.toString('base64')}');\nconst projectionDescriptor=${JSON.stringify(descriptor)};\n`;
 const originalNative=readFileSync(resolve(root,'test/fixtures/combo-export-native/lifecycle.mjs'),'utf8'),nneedle='return {status:response.status,visibleCount:body.combos.length',sneedle="return {status:r.response.status,visibleCount:r.body.combos.length";
 const originalStock=readFileSync(resolve(root,'test/fixtures/ingress-cohorts/sqlite-read-combo-export/http-driver.mjs'),'utf8');if(originalNative.split(nneedle).length!==2||originalStock.split(sneedle).length!==2)throw Error('fixture source drift');
 const native=bootstrap+originalNative.replace(nneedle,'return {projection:projectionFacts(body,projectionDescriptor),status:response.status,visibleCount:body.combos.length');
 let stock=bootstrap+originalStock.replace(sneedle,"return {projection:projectionFacts(r.body,projectionDescriptor),status:r.response.status,visibleCount:r.body.combos.length");
 const match="for(const k of ['status','visibleCount','secretAbsent','hiddenAbsent','attachment','freePresent','paidPresent'])check(observed[k]===ref[label][k],'native_mismatch');";if(stock.split(match).length!==2)throw Error('stock comparison drift');stock=stock.replace(match,match+"for(const label of ['normal','filtered'])check(JSON.stringify((label==='normal'?normal:filtered).projection)===JSON.stringify(ref[label].projection),'projection_mismatch');");
 return {native,stock,bundleSha256:hash(code),descriptorSha256:hash(JSON.stringify(descriptor)),nativeSha256:hash(native),driverSha256:hash(stock),inputs,graph};
}
export function stageComboProjection(root:string,parent:string){const projection=projectionHarness(root,parent),out=stageComboExport(root,parent);writeFileSync(resolve(out.stage,'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'),projection.native);return {...out,projection};}
export function stageComboProjectionHttp(root:string,parent:string,nativePath:string,projection:ReturnType<typeof projectionHarness>){
 const path=resolve(root,'scripts/combo-export-http-stage.py'),bytes=readFileSync(path);if(hash(bytes)!=='12eaeca7c7f91fec6b4ed66a773b3dc3847e2236b40dd5f3c9af8778cc1df937')throw Error('unexpected image staging owner');let source=bytes.toString();
 const changes:readonly [string,string][]=[
  ["ROOT = Path(__file__).resolve().parents[1]",`ROOT = Path(${JSON.stringify(root)})`],
  ['if len(sys.argv) != 2:', 'if len(sys.argv) != 3:'],
  ["group_name = 'combo-export'","group_name = 'combo-projection'"],
  ["if inputs.get(staged) != digest((ROOT / source).read_bytes()):",`if inputs.get(staged) != (${JSON.stringify(projection.nativeSha256)} if source == 'test/fixtures/combo-export-native/lifecycle.mjs' else digest((ROOT / source).read_bytes())):`],
  ["driver = ROOT / ('test/fixtures/ingress-cohorts/sqlite-read-' + group_name) / 'http-driver.mjs'","driver = Path(sys.argv[2]).resolve(strict=True)"],
  ["shutil.copy2(driver, stage / ('test/fixtures/ingress-cohorts/sqlite-read-' + group_name))","shutil.copy2(driver, stage / ('test/fixtures/ingress-cohorts/sqlite-read-' + group_name) / 'http-driver.mjs')"],
 ];
 for(const [before,after] of changes){if(source.split(before).length!==2)throw Error('image staging boundary changed');source=source.replace(before,after);}
 const driver=resolve(parent,'projection-driver.mjs'),script=resolve(parent,'projection-http-stage.py');writeFileSync(driver,projection.stock,{mode:0o600});writeFileSync(script,source,{mode:0o600});
 const result=execFileSync('python3',[script,nativePath,driver],{cwd:root,encoding:'utf8',timeout:120000}).trim();return {stage:result,driver};
}
