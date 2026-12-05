/** Hash-checked group handler over a disposable SQLite-backed adapter seam. */
import {Database} from 'bun:sqlite';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,realpathSync} from 'node:fs';
import {isAbsolute,resolve} from 'node:path';
import ts from 'typescript';
import {resolveQualificationSource} from '../../../scripts/route-source-store.ts';
export function quotaGroupsSourceRoot():string|undefined{const override=process.env.QUOTA_READ_SOURCE_ROOT;if(override!==undefined)return override;const root=resolveQualificationSource(process.cwd()).root;return existsSync(root)?root:undefined;}
export function quotaGroupsHarness(root:string){
 if(!isAbsolute(root)||realpathSync(root)!==root)throw Error('invalid source root');const db=new Database(':memory:');db.exec('CREATE TABLE quota_groups(id TEXT,name TEXT,created_at TEXT)');db.query('INSERT INTO quota_groups VALUES (?,?,?)').run('fixture-group','Fixture Group','2026-01-01T00:00:00.000Z');let fail=false;
 const modules:Record<string,unknown>={'next/server':{NextResponse:{json:Response.json}},'@/lib/api/requireManagementAuth':{requireManagementAuth:(request:Request,options:unknown)=>{if(options!==undefined)throw Error('unexpected auth options');return request.headers.get('cookie')==='auth_token=fixture'?null:Response.json({error:'denied'},{status:401});}},'@/lib/db/quotaGroups':{listGroups:()=>{if(fail)throw Error('fixture-private-storage-failure');return db.query('SELECT id,name,created_at createdAt FROM quota_groups ORDER BY created_at').all();}},'@/shared/schemas/quota':{},'@omniroute/open-sse/utils/error':{buildErrorBody:(_status:number,message:string)=>({error:{message}})}};
 const file=resolve(root,'src/app/api/quota/groups/route.ts');if(realpathSync(file)!==file)throw Error('invalid route path');const bytes=readFileSync(file);if(createHash('sha256').update(bytes).digest('hex')!=='8360d2b5f000612ca6785859dd6051f30e4e268f374e5d2720e92b5c2d9e41e2')throw Error('source mismatch');const code=ts.transpileModule(bytes.toString(),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,module={exports:{} as Record<string,any>};new Function('require','module','exports',code)((id:string)=>{if(!Object.hasOwn(modules,id))throw Error(`unapproved source dependency: ${id}`);return modules[id];},module,module.exports);
 return {db,route:module.exports,fail:(v:boolean)=>{fail=v;},close:()=>db.close()};
}
