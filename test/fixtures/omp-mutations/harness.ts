/** Real pinned OMP handler, YAML, backup and SQLite helpers in a synthetic home. */
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {Database} from 'bun:sqlite';
import {mkdtempSync,mkdirSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import ts from 'typescript';
import {z} from 'zod';
import {readRouteSources} from '../../../scripts/route-source-store.ts';
const repo=path.resolve(import.meta.dir,'../../..'),manifest=readRouteSources(path.join(repo,'provenance/route-sources.json')) as any;
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');type Obj=Record<string,any>;
export function createOmpHarness(sourceRoot:string){
 const allowed=realpathSync(path.join(repo,'.agents/state')),source=realpathSync(sourceRoot),relative=path.relative(allowed,source);if(!relative||relative.startsWith('..')||path.isAbsolute(relative))throw Error('source outside task state');
 const parent=path.join(allowed,'omp-mutation-fixtures');mkdirSync(parent,{recursive:true,mode:0o700});const home=mkdtempSync(path.join(parent,'home-')),agent=path.join(home,'.omp','agent');mkdirSync(agent,{recursive:true});
 const confined=(v:unknown)=>{if(typeof v!=='string'||!path.isAbsolute(v))throw Error('unconfined path');const p=path.resolve(v),r=path.relative(home,p);if(!r||r.startsWith('..')||path.isAbsolute(r))throw Error('unconfined path');return p;};
 let failSuffix:string|undefined;const guarded:any={};for(const op of ['readFile','access','writeFile','mkdir','rm','unlink','readdir','stat','copyFile'])guarded[op]=async(...args:any[])=>{args[0]=confined(args[0]);if(op==='copyFile')args[1]=confined(args[1]);if(failSuffix&&args[0].endsWith(failSuffix)&&['writeFile','copyFile','rm','unlink'].includes(op))throw Object.assign(Error('fixture-private-fault'),{code:'EACCES'});return (fs as any)[op](...args);};
 const read=(p:string)=>{const x=manifest.sourceCorpus.files.find((r:any)=>r.path===p);if(!x)throw Error('missing pinned source');const b=readFileSync(path.join(source,p));if(b.length!==x.bytes||sha(b)!==x.sha256||createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${b.length}\0`),b])).digest('hex')!==x.gitBlobSha)throw Error('source drift');return b.toString();};
 const fakeProcess={env:{HOME:home},versions:{bun:'fixture'}};const compile=(text:string,dep:(s:string)=>unknown):Obj=>{const js=ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,m={exports:{} as Obj};new Function('require','module','exports','process','console',js)(dep,m,m.exports,fakeProcess,{log(){},error(){},warn(){}});return m.exports;};
 const reject=(s:string):never=>{throw Error('unexpected import '+s);},load=(p:string,dep:(s:string)=>unknown)=>compile(read(p),dep),next={NextResponse:{json:(v:unknown,i?:ResponseInit)=>Response.json(v,i)}};
 const dependencies=process.env.PINNED_INGRESS_DEPENDENCIES;if(!dependencies)throw Error('PINNED_INGRESS_DEPENDENCIES is required');const depRoot=path.join(home,'node_modules');mkdirSync(depRoot);
 const catalog=JSON.parse(readFileSync(path.join(repo,'test/fixtures/pinned-ingress/dependencies.json'),'utf8'));
 const pins = [
  { name: 'js-yaml', version: '5.4.2', sha256: '0003d2f51f6717c17a708449d05f2f8d8c90a52e9ba4587ff7e8e474c9792209' },
  { name: 'argparse', version: '2.0.1', sha256: '27903847fc8215e6fc5a33e81490f7baba66403f8aade33771b988cca097728c' },
 ];
 for (const pin of pins) {
  const matches = catalog.packages.filter((row:any) => row.name === pin.name && row.version === pin.version && row.sha256 === pin.sha256);
  if (matches.length !== 1 || !/^([a-f0-9]{64})\.tgz$/.test(matches[0].file)) throw Error('invalid pinned dependency');
  const archive = path.join(dependencies, matches[0].file);
  if (sha(readFileSync(archive)) !== pin.sha256) throw Error('pinned dependency drift');
  const dir = path.join(depRoot, pin.name); mkdirSync(dir);
  execFileSync('tar', ['-xzf', archive, '-C', dir, '--strip-components', '1'], {stdio:'ignore'});
 }
 const yaml=createRequire(import.meta.url)(path.join(depRoot,'js-yaml'));
 const guard=load('src/lib/api/requireCliToolsAuth.ts',s=>s==='@/lib/api/requireManagementAuth'?{requireManagementAuth:async(r:Request)=>r.headers.get('authorization')===['Bearer','fixture-manage'].join(' ')?null:Response.json({error:'denied'},{status:401})}:reject(s));
 const backup=load('src/shared/services/backupService.ts',s=>s==='fs/promises'?guarded:s==='path'?path:s==='@/lib/dataPaths'?{resolveDataDir:()=>path.join(home,'data')}:reject(s));
 const helpers=load('src/app/api/cli-tools/_lib/readExistingConfig.ts',s=>s==='fs/promises'?guarded:s==='path'?path:s==='os'?{homedir:()=>home}:s==='next/server'?next:s==='js-yaml'?yaml:s==='@omniroute/open-sse/utils/error'?{sanitizeErrorMessage:()=> 'sanitized'}:reject(s));
 const roles=load('src/shared/constants/ompRoles.ts',reject),validation=load('src/shared/validation/helpers.ts',s=>s==='zod'?{z}:s==='next/server'?next:reject(s));
 const schemaSource=read('src/shared/validation/schemas/cli.ts'),ast=ts.createSourceFile('cli.ts',schemaSource,ts.ScriptTarget.Latest,true),decl=(n:string)=>{const d=ast.statements.find(s=>ts.isVariableStatement(s)&&s.declarationList.declarations.some(v=>v.name.getText(ast)===n));if(!d)throw Error('missing schema');return d.getText(ast);};const schema=compile('import {z} from "zod";import {OMP_ROLE_IDS} from "roles";\n'+decl('cliAuthOnlyConfigSchema')+'\n'+decl('ompSettingsSchema'),s=>s==='zod'?{z}:s==='roles'?roles:reject(s));
 class ConfinedDatabase extends Database{constructor(file:string,options?:any){super(confined(file),options);}}
 const omp=load('src/lib/db/omp.ts',s=>s==='os'?{homedir:()=>home}:s==='path'?path:s==='./adapters/runtimeRequire'?{runtimeRequire:(name:string)=>name==='bun:sqlite'?{Database:ConfinedDatabase}:reject(name)}:reject(s));
 const deps:Record<string,unknown>={'next/server':next,'child_process':{exec:()=>reject('exec')},'util':{promisify:()=>async()=>{throw Error('not installed');}},'path':path,'os':{homedir:()=>home,platform:()=> 'linux'},'fs/promises':guarded,'js-yaml':yaml,'@/shared/validation/helpers':validation,'@/shared/validation/schemas/cli':schema,'@/lib/db/omp':omp,'@/lib/api/requireCliToolsAuth':guard,'@/shared/services/backupService':backup,'@/shared/constants/ompRoles':roles,'@omniroute/open-sse/utils/error':{sanitizeErrorMessage:()=> 'sanitized'},'../_lib/readExistingConfig':helpers};
 const route=load('src/app/api/cli-tools/omp-settings/route.ts',s=>Object.hasOwn(deps,s)?deps[s]:reject(s));const db=new Database(path.join(agent,'agent.db'));db.exec('CREATE TABLE auth_credentials (provider TEXT, credential_type TEXT, data TEXT, disabled_cause TEXT, identity_key TEXT, created_at INTEGER, updated_at INTEGER)');
 const request=async(method:'POST'|'DELETE',authorized=true,assignments?:Record<string,string|null>)=>{const b={baseUrl:'http://127.0.0.1:20128',apiKey:['synthetic','omp','key'].join('-'),roles:assignments??Object.fromEntries(roles.OMP_ROLE_IDS.map((role:string)=>[role,role==='default'?'fixture-model':`fixture-${role}`]))};const response=await route[method](new Request('http://fixture.invalid',{method,headers:{...(authorized?{authorization:['Bearer','fixture-manage'].join(' ')}:{}),'content-type':'application/json'},...(method==='POST'?{body:JSON.stringify(b)}:{})}));return response.status;};
 return {home,agent,db,request,roles:roles.OMP_ROLE_IDS,setFault:(v:string|undefined)=>{failSuffix=v;},close:()=>{db.close();rmSync(home,{recursive:true,force:true});}};
}
