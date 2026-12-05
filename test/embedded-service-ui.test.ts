import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { embeddedServiceUiMethod } from '../scripts/generate-contracts.ts';
import { verifyDescriptor } from '../scripts/verify-contracts.ts';
import { readRouteSources, resolveQualificationSource } from '../scripts/route-source-store.ts';

const root=resolve(import.meta.dir,'..');
const sourceRoot=process.env.OMNIROUTE_PINNED_SOURCE_ROOT ?? resolveQualificationSource(root).root;
const manifest=readRouteSources(resolve(root,'provenance/route-sources.json')) as any;
const routePath='src/app/(dashboard)/dashboard/providers/services/[name]/embed/[[...path]]/route.ts';
const route=manifest.routeFiles.find((r:any)=>r.sourceFile===routePath)!;
const methods=['GET','POST','PUT','PATCH','DELETE','HEAD'];
function load(path:string, dependency:(name:string)=>unknown):Record<string,any>{
 const receipt=manifest.sourceCorpus.files.find((item:any)=>item.path===path);
 const bytes=readFileSync(resolve(sourceRoot,path));
 if(!receipt || bytes.length!==receipt.bytes || createHash('sha256').update(bytes).digest('hex')!==receipt.sha256 || createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${bytes.length}\0`),bytes])).digest('hex')!==receipt.gitBlobSha) throw Error(`Pinned source drift: ${path}`);
 const compiled=ts.transpileModule(bytes.toString(),{fileName:path,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const module={exports:{} as Record<string,any>};new Function('require','module','exports',compiled)(dependency,module,module.exports);return module.exports;
}
const unexpected=(name:string):never=>{throw Error(`Unexpected dependency: ${name}`);};

test('disposition binds six exports and the complete transitive proxy closure, leaving OPTIONS independent',()=>{
 for(const method of methods) expect(embeddedServiceUiMethod(route,method)).toContain('generic reverse proxy');
 expect(embeddedServiceUiMethod(route,'OPTIONS')).toBeUndefined();
 const withoutGet={...route,exports:{...route.exports,direct:route.exports.direct.filter((m:string)=>m!=='GET')}};
 for(const method of methods.slice(1)) expect(embeddedServiceUiMethod(withoutGet,method)).toBeDefined();
 for(const change of [{sha256:'0'.repeat(64)},{gitBlobSha:'0'.repeat(40)},{sourceFile:'other'},{routeTemplate:'/other'},{resolvedImportsSha256:'0'.repeat(64)},{exports:{...route.exports,direct:route.exports.direct.filter((m:string)=>m!=='GET')}},{exports:{...route.exports,resolved:route.exports.resolved.filter((m:string)=>m!=='GET')}},{exports:{...route.exports,reExports:['GET']}}]) expect(embeddedServiceUiMethod({...route,...change},'GET')).toBeUndefined();
 const pin={repository:'fixture',tag:'fixture',commit:'fixture',releaseId:1,archiveUrl:'fixture',archiveSha256:'fixture',packageGitBlobSha:'fixture'};
 const path='/dashboard/providers/services/{name}/embed/{path}',source={file:routePath,sha256:route.sha256,gitBlobSha:route.gitBlobSha};
 const check=(method:string,r:any,reason:string)=>verifyDescriptor({operationId:`${method} ${path}`,method,pathTemplate:path,source:{file:r.sourceFile,sha256:r.sha256,gitBlobSha:r.gitBlobSha},coverage:{status:'non-invokable',adapterId:null,reason}},new Map([[`${method} ${path} ${r.sourceFile}`,r]]),pin,new Map());
 const reason=embeddedServiceUiMethod(route,'GET')!;
 for(const method of methods) expect(()=>check(method,route,reason)).not.toThrow();
 expect(()=>check('OPTIONS',route,reason)).toThrow('non-invokable reason drift');
 expect(()=>check('GET',{...route,resolvedImportsSha256:'0'.repeat(64)},reason)).toThrow('non-invokable reason drift');
});

test('pinned wrapper and proxy forward service traffic and rewrite browser HTML without network',async()=>{
 const path=load('src/lib/services/embedPath.ts',unexpected);let fetched:{url:string,init:RequestInit}|undefined, rewrites:string[]=[];
 const proxy=load('src/lib/services/reverseProxy.ts',name=>{
  if(name==='@/lib/services/registry')return {getSupervisor:(name:string)=>name==='fixture'?{getStatus:()=>({state:'running',port:20129})}:undefined};
  if(name==='@/lib/services/apiKey')return {getOrCreateApiKey:async()=> 'service-key'};
  if(name==='@/lib/services/htmlRewriter')return {rewriteHtml:(html:string,prefix:string)=>{rewrites.push(prefix);return `rewritten:${html}`;}};
  if(name==='@/lib/services/embedPath')return path;
  if(name==='@/lib/api/errorResponse')return {createErrorResponse:({status}:any)=>new Response(null,{status})};
  if(name==='@omniroute/open-sse/utils/error')return {sanitizeErrorMessage:(s:string)=>s};
  return unexpected(name);
 });
 const handlers=load(routePath,name=>name==='@/lib/services/reverseProxy'?proxy:unexpected(name));
 const original=globalThis.fetch;
 try{
  globalThis.fetch=Object.assign(async(url:unknown,init?:RequestInit)=>{fetched={url:String(url),init:init!};return new Response('<a href="/ui">UI</a>',{headers:{'content-type':'text/html','set-cookie':'private=1','x-frame-options':'DENY'}});},{preconnect:original.preconnect}) as typeof fetch;
  for(const method of methods){
   const request=new Request('http://fixture.invalid/dashboard/providers/services/fixture/embed/ui?view=1',{method,headers:{cookie:'session=secret',authorization:'Bearer client-secret','x-test':'ok'},...(method==='GET'||method==='HEAD'?{}:{body:'payload'})});
   const response=await handlers[method](request,{params:Promise.resolve({name:'fixture',path:['ui']})});
   expect(fetched!.url).toBe('http://127.0.0.1:20129/ui?view=1');expect(fetched!.init.method).toBe(method);
   const headers=new Headers(fetched!.init.headers);expect(headers.get('authorization')).toBe('Bearer service-key');expect(headers.has('cookie')).toBe(false);expect(headers.get('x-test')).toBe('ok');
   expect(fetched!.init.body===undefined).toBe(method==='GET'||method==='HEAD');expect(response.headers.get('set-cookie')).toBeNull();expect(response.headers.get('x-frame-options')).toBeNull();expect(response.headers.get('cache-control')).toBe('no-store');expect(await response.text()).toBe('rewritten:<a href="/ui">UI</a>');
  }
  expect(rewrites).toEqual(methods.map(()=>'/dashboard/providers/services/fixture/embed'));
 }finally{globalThis.fetch=original;}
});
