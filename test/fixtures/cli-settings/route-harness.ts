/** Source handlers with a fake runtime, fake auth backend, and closed disposable filesystem. */
import {createHash} from 'node:crypto';
import {mkdtempSync,realpathSync,readFileSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import ts from 'typescript';
import {CLI_SETTINGS_IDENTITIES} from '../../../src/admin/source-cli-settings-reads.ts';
/** Deterministic JSON for this fixture's bounded, plain JSON observation. */
export function stableObservationJson(value:unknown):string {
 const sort=(v:unknown):unknown=>Array.isArray(v)?v.map(sort):v!==null&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sort((v as Record<string,unknown>)[k])])):v;
 return JSON.stringify(sort(value));
}
type Obj=Record<string,any>;
const sha=(data:Uint8Array)=>createHash('sha256').update(data).digest('hex');
const deny=():never=>{throw Error('unapproved fixture boundary');};
function source(root:string,name:string,digest:string):string{const p=path.resolve(root,name),rel=path.relative(root,p);if(!rel||rel.startsWith('..')||path.isAbsolute(rel)||realpathSync(p)!==p)throw Error('invalid pinned source path');const bytes=readFileSync(p);if(sha(bytes)!==digest)throw Error('pinned source mismatch');return bytes.toString('utf8');}
function compile(text:string,requireModule:(id:string)=>unknown,fakeProcess:unknown):Obj{
 const compiled=ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const module={exports:{} as Obj};new Function('require','module','exports','process','console',compiled)(requireModule,module,module.exports,fakeProcess,{log(){},error(){},warn(){}});return module.exports;
}
export function createCliSettingsHarness(name:string,sourceRoot:string){
 const workRoot=realpathSync(process.cwd()),allowed=realpathSync(path.resolve(workRoot,'.agents/state')),root=realpathSync(sourceRoot),relative=path.relative(allowed,root);
 if(!relative||relative.startsWith('..')||path.isAbsolute(relative)||!path.isAbsolute(sourceRoot)||root!==sourceRoot)throw Error('pinned source must be in private task state');
 const id=`GET /api/cli-tools/${name}-settings`,identity=CLI_SETTINGS_IDENTITIES[id];if(!identity)throw Error('unreviewed fixture route');
 const parent=path.resolve(allowed,'cli-settings-fixtures');mkdirSync(parent,{recursive:true,mode:0o700});const home=mkdtempSync(path.join(parent,`${name}-`));
 let installed=true,runnable=true,failFile=false,failBackend=false,reads=0,guardCalls=0,runtimeCalls=0,backendCalls=0;const configPath=name==='cline'?path.join(home,'.cline','data','globalState.json'):name==='kilo'?path.join(home,'.local','share','kilo','auth.json'):path.join(home,'config.json');
 const confined=(input:unknown):string=>{if(typeof input!=='string'||!path.isAbsolute(input))throw Error('outside synthetic home');const p=path.resolve(input),rel=path.relative(home,p);if(!rel||rel.startsWith('..')||path.isAbsolute(rel))throw Error('outside synthetic home');return p;};
 const sandboxFs={readFile:async(input:unknown,encoding:any)=>{reads++;const p=confined(input);if(failFile)throw Object.assign(Error('fixture-private-file-fault'),{code:'EACCES'});return fs.readFile(p,encoding);},access:async(input:unknown)=>{reads++;return fs.access(confined(input));},writeFile:deny,mkdir:deny,rm:deny,unlink:deny};
 const management={requireManagementAuth:async(request:Request,options:unknown)=>{guardCalls++;if(JSON.stringify(options)!=='{}')throw Error('unexpected guard options');return request.headers.get('authorization')==='Bearer fixture-manage'?null:Response.json({error:'denied'},{status:401});}};
 const fakeProcess={env:{HOME:home,LOCALAPPDATA:path.join(home,'appdata')}};
 const guardSource=source(root,'src/lib/api/requireCliToolsAuth.ts','b891b8933256a5ad01d9c7b54ee8a366479adadcaa41e9b486784a270d91e010');
 const guard=compile(guardSource,x=>x==='@/lib/api/requireManagementAuth'?management:deny(),fakeProcess);
 const helperSource=source(root,'src/app/api/cli-tools/_lib/readExistingConfig.ts','d72eb584ffdb91311d43266b1f145f1062661c86c5d84759f9a5062e251138b4');
 const helperModules:Record<string,unknown>={'fs/promises':sandboxFs,'path':path,'os':{homedir:()=>home},'next/server':{NextResponse:{json:(v:unknown,init?:ResponseInit)=>Response.json(v,init)}},'js-yaml':{load:(raw:string)=>JSON.parse(raw)},'@omniroute/open-sse/utils/error':{sanitizeErrorMessage:()=> 'fixture-sanitized'}};
 const helpers=compile(helperSource,spec=>Object.hasOwn(helperModules,spec)?helperModules[spec]:deny(),fakeProcess);
 const jsoncSource=source(root,'src/app/api/cli-tools/_lib/jsoncConfig.ts','2e26b8c3caa9e6244fd0071ca6f50943b307e84d16b3c11ba3a6b5e785980be8');
 const jsonc=compile(jsoncSource,spec=>spec==='node:fs'?{promises:sandboxFs}:deny(),fakeProcess);
 const droidSource=source(root,'src/shared/services/droidCustomModels.ts','b0ef17893b5756702a155add02c1dfc29e73186caba2a04b1ba05df5005292aa');const droid=compile(droidSource,deny,fakeProcess);
 const runtime={getCliPrimaryConfigPath:()=>configPath,getCliConfigPaths:()=>({config:configPath,auth:path.join(home,'auth.json')}),getCliRuntimeStatus:async()=>{runtimeCalls++;return ({installed,runnable,command:'fixture-private-command',commandPath:path.join(home,'private-bin'),runtimeMode:'fixture',reason:'fixture-private-reason'});}};
 const fixtures:Record<string,unknown>={
  'next/server':{NextResponse:{json:(v:unknown,init?:ResponseInit)=>Response.json(v,init)}},'fs/promises':sandboxFs,'path':path,'os':{homedir:()=>home,platform:()=> 'linux'},
  '@/lib/api/requireCliToolsAuth':guard,'@/shared/services/cliRuntime':runtime,
  'child_process':{exec:deny},'util':{promisify:()=>async()=>{runtimeCalls++;if(!installed)throw Error('fixture not installed');return {stdout:'fixture'};}},
  'js-yaml':{dump:deny},'smol-toml':{parse:deny,stringify:deny},
  '@/lib/db/omp':{getOmpCredentials:()=>{backendCalls++;if(failBackend)throw Error('fixture-private-backend-fault');return {baseUrl:'http://fixture-private',apiKey:'fixture-private-token',hasOmniRoute:false};},saveOmpCredentials:deny,deleteOmpCredentials:deny},
  '@/shared/constants/ompRoles':{OMP_ROLE_IDS:['default']},'../_lib/readExistingConfig':helpers,'../_lib/jsoncConfig':jsonc,'@/shared/services/droidCustomModels':droid,
  '@omniroute/open-sse/utils/error':{sanitizeErrorMessage:()=> 'fixture-sanitized'},'@omniroute/open-sse/utils/error.ts':{sanitizeErrorMessage:()=> 'fixture-sanitized'},
 };
 const code=source(root,`src/app/api/cli-tools/${name}-settings/route.ts`,identity[0]);
 const route=compile(code,spec=>{if(Object.hasOwn(fixtures,spec))return fixtures[spec];if(spec.startsWith('@/')||spec.startsWith('../'))return new Proxy({},{get:()=>deny});throw Error(`unapproved import ${spec}`);},fakeProcess);
 if(typeof route.GET!=='function')throw Error('missing pinned handler');
 return {home,configPath,id,identity,setRuntime:(i:boolean,r:boolean)=>{installed=i;runnable=r;},setFailure:(file:boolean,backend=false)=>{failFile=file;failBackend=backend;},counts:()=>({reads,guardCalls,runtimeCalls,backendCalls}),seed:(text:string)=>{mkdirSync(path.dirname(configPath),{recursive:true,mode:0o700});writeFileSync(configPath,text,{mode:0o600});},seedOmpMalformed:()=>{const dir=path.join(home,'.omp','agent');mkdirSync(dir,{recursive:true,mode:0o700});writeFileSync(path.join(dir,'models.yml'),'{invalid',{mode:0o600});},seedLegacy:(text:string)=>{const dir=path.join(home,'.deepseek');mkdirSync(dir,{recursive:true,mode:0o700});writeFileSync(path.join(dir,'config.toml'),text,{mode:0o600});},seedOmp:(models:unknown,roles:unknown)=>{const dir=path.join(home,'.omp','agent');mkdirSync(dir,{recursive:true,mode:0o700});writeFileSync(path.join(dir,'models.yml'),JSON.stringify(models),{mode:0o600});writeFileSync(path.join(dir,'config.yml'),JSON.stringify(roles),{mode:0o600});},request:async(authorized:boolean)=>{const response=await route.GET(new Request('http://fixture.invalid/api/cli-tools/'+name+'-settings',{headers:authorized?{authorization:'Bearer fixture-manage'}:{}}));return {status:response.status,body:await response.json() as unknown};},close:()=>rmSync(home,{recursive:true,force:true})};
}
