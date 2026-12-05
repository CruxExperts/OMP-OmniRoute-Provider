/** Hash-checked upstream cache-health route and helpers against disposable SQLite. */
import {Database} from 'bun:sqlite';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,realpathSync} from 'node:fs';
import {isAbsolute,relative,resolve} from 'node:path';
import ts from 'typescript';
import * as zod from 'zod';
import {resolveQualificationSource} from '../../../scripts/route-source-store.ts';
const sources:Record<string,string>={
 'src/app/api/usage/cache-health/route.ts':'428998285ac52d29fba5929c097cd194c6e4eb05dcd2c385be2393d08dcb5cd3',
 'src/lib/usage/cacheHealth.ts':'d732a36d4fed9edd602b4ae7b9ce08cdfd9ff65a060c529750aed3e3f39583d3',
 'src/lib/usage/cacheWriteSummary.ts':'c85175967a8563a8832a502a574edeac215b1fe41dd71ace0d77e9b8478c1a16',
 'open-sse/utils/cacheWriteUsage.ts':'4dc099c1064bd2957decc7c896ebfb76b4b74822f40673c272afaed1b720c02f',
 'open-sse/utils/usageEvidence.ts':'28773b71ba29f1074f07216b532420346e40d370a537ab28267ed8a4bbeb455a',
};
export function usageCacheHealthSourceRoot():string|undefined{const override=process.env.USAGE_CACHE_HEALTH_SOURCE_ROOT;if(override!==undefined)return override;const root=resolveQualificationSource(process.cwd()).root;return existsSync(root)?root:undefined;}
export function usageCacheHealthHarness(root:string){
 if(!isAbsolute(root)||realpathSync(root)!==root)throw Error('invalid source root');
 const db=new Database(':memory:');db.exec('CREATE TABLE call_logs (id TEXT PRIMARY KEY, timestamp TEXT, status INTEGER, model TEXT, requested_model TEXT, tokens_cache_read INTEGER, tokens_cache_creation INTEGER, tokens_cache_creation_5m INTEGER, tokens_cache_creation_1h INTEGER, cache_creation_tier_status TEXT, cache_write_cost_usd REAL, cache_write_priced_tokens INTEGER)');
 db.query('INSERT INTO call_logs (id,timestamp,status,model,requested_model,tokens_cache_read,tokens_cache_creation) VALUES (?,?,?,?,?,?,?)').run('fixture-log',new Date().toISOString(),200,'fixture-model','fixture-model',100,20);
 let fail=false;const cache=new Map<string,Record<string,any>>();const load=(name:string):Record<string,any>=>{
  if(cache.has(name))return cache.get(name)!;if(!Object.hasOwn(sources,name))throw Error('unapproved source dependency');const file=resolve(root,name),rel=relative(root,file);if(!rel||rel.startsWith('..')||isAbsolute(rel)||realpathSync(file)!==file)throw Error('invalid source path');const bytes=readFileSync(file);if(createHash('sha256').update(bytes).digest('hex')!==sources[name])throw Error('source mismatch');
  const code=ts.transpileModule(bytes.toString(),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,module={exports:{} as Record<string,any>};cache.set(name,module.exports);
  const requireModule=(id:string):unknown=>{if(id==='zod')return zod;if(id==='next/server')return {NextResponse:{json:Response.json}};if(id==='@/lib/db/core')return {getDbInstance:()=>{if(fail)throw Error('fixture-private-sqlite-failure');return db;}};if(id==='@/lib/usage/cacheHealth')return load('src/lib/usage/cacheHealth.ts');if(id==='./cacheWriteSummary')return load('src/lib/usage/cacheWriteSummary.ts');if(id==='@omniroute/open-sse/utils/cacheWriteUsage.ts')return load('open-sse/utils/cacheWriteUsage.ts');if(id==='./usageEvidence.ts')return load('open-sse/utils/usageEvidence.ts');throw Error('unapproved source dependency');};
  new Function('require','module','exports',code)(requireModule,module,module.exports);return module.exports;
 };
 const route=load('src/app/api/usage/cache-health/route.ts');return {db,route,fail:(value:boolean)=>{fail=value;},close:()=>db.close()};
}
