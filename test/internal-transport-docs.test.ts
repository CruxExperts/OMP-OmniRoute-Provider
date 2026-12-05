import {expect,test} from 'bun:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import ts from 'typescript';
import {generateOperations,internalTransportOrDocumentationMethod} from '../scripts/generate-contracts.ts';
import {verifyDescriptor} from '../scripts/verify-contracts.ts';
import {readRouteSources,resolveQualificationSource} from '../scripts/route-source-store.ts';

const root=resolve(import.meta.dir,'..');
const sourceRoot=process.env.OMNIROUTE_PINNED_SOURCE_ROOT ?? resolveQualificationSource(root).root;
const manifest=readRouteSources(resolve(root,'provenance/route-sources.json')) as any;
const paths=['/api/internal/codex-responses-ws','/api/tools/traffic-inspector/internal/ingest','/api/docs','/api/docs/codex-cli'];
const routes=paths.map(path=>manifest.routeFiles.find((r:any)=>r.routeTemplate===path)!);
function source(path:string):string{
 const receipt=manifest.sourceCorpus.files.find((item:any)=>item.path===path),bytes=readFileSync(resolve(sourceRoot,path));
 if(!receipt || bytes.length!==receipt.bytes || createHash('sha256').update(bytes).digest('hex')!==receipt.sha256 || createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${bytes.length}\0`),bytes])).digest('hex')!==receipt.gitBlobSha) throw Error(`Pinned source drift: ${path}`);
 return bytes.toString();
}
function load(path:string,dependency:(name:string)=>unknown):Record<string,any>{
 const compiled=ts.transpileModule(source(path),{fileName:path,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const module={exports:{} as Record<string,any>};new Function('require','module','exports',compiled)(dependency,module,module.exports);return module.exports;
}
test('only pinned methods, source, closure and direct exports receive the disposition',()=>{
 const pin={repository:'fixture',tag:'fixture',commit:'fixture',releaseId:1,archiveUrl:'fixture',archiveSha256:'fixture',packageGitBlobSha:'fixture'};
 for(const [i,route] of routes.entries()){
  const method=i<2?'POST':'GET',reason=internalTransportOrDocumentationMethod(route,method)!;expect(reason).toBeDefined();
  expect(internalTransportOrDocumentationMethod(route,method==='GET'?'POST':'GET')).toBeUndefined();
  for(const change of [{sha256:'0'.repeat(64)},{gitBlobSha:'0'.repeat(40)},{sourceFile:'other'},{routeTemplate:'/other'},{resolvedImportsSha256:'0'.repeat(64)},{exports:{...route.exports,direct:[]}},{exports:{...route.exports,resolved:[]}},{exports:{...route.exports,reExports:[method]}}]) expect(internalTransportOrDocumentationMethod({...route,...change},method)).toBeUndefined();
  const id=`${method} ${route.routeTemplate}`;
  const check=(r:any)=>verifyDescriptor({operationId:id,method,pathTemplate:r.routeTemplate,source:{file:r.sourceFile,sha256:r.sha256,gitBlobSha:r.gitBlobSha},coverage:{status:'non-invokable',adapterId:null,reason}},new Map([[`${id} ${r.sourceFile}`,r]]),pin,new Map());
  expect(()=>check(route)).not.toThrow();expect(()=>check({...route,resolvedImportsSha256:'0'.repeat(64)})).toThrow('non-invokable reason drift');
 }
});
test('pinned transport handlers implement secret-gated server protocols',()=>{
 const ws=source(routes[0].sourceFile),ingest=source(routes[1].sourceFile);
 expect(ws).toContain('x-omniroute-ws-bridge-secret');expect(ws).toContain('bridgeSecretMatches(expectedSecret, receivedSecret)');
 for(const action of ['authenticate','prepare','release','log'])expect(ws).toContain(`action === "${action}"`);
 expect(ingest).toContain('INSPECTOR_INTERNAL_INGEST_TOKEN');expect(ingest).toContain('tokenMatches(token)');expect(ingest).toContain('globalTrafficBuffer');expect(ingest).toContain('server.cjs');
});
test('pinned documentation handlers return the reference shell and bundled guide',async()=>{
 const shell=load(routes[2].sourceFile,name=>{throw Error(`Unexpected dependency: ${name}`);});const response:Response=shell.GET();expect(response.status).toBe(200);expect(response.headers.get('content-type')).toContain('text/html');expect(await response.text()).toContain('/openapi.yaml');
 let requested='';const guide=load(routes[3].sourceFile,name=>{if(name==='fs/promises')return {readFile:async(path:string)=>{requested=path;return 'fixture guide';}};if(name==='path')return {default:require('node:path')};if(name==='next/server')return {NextResponse:{json:(body:unknown,init?:ResponseInit)=>Response.json(body,init)}};throw Error(`Unexpected dependency: ${name}`);});
 const result:Response=await guide.GET();expect(await result.json()).toEqual({content:'fixture guide'});expect(requested).toBe(resolve(process.cwd(),'docs/guides/CODEX-CLI-CONFIGURATION.md'));
});

test('generation retains the complete route inventory and classifies the four methods',()=>{
 const generated=generateOperations(manifest,new Map()) as any,existing=JSON.parse(readFileSync(resolve(root,'contracts/operations.json'),'utf8'));
 const ids=(rows:any[])=>rows.map(x=>x.operationId).sort();expect(ids(generated.operations)).toEqual(ids(existing.operations));
 for(const [i,path] of paths.entries()){const id=`${i<2?'POST':'GET'} ${path}`,entry=generated.operations.find((x:any)=>x.operationId===id);expect(entry.coverage.status).toBe('non-invokable');expect(entry.coverage.reason).toBe(internalTransportOrDocumentationMethod(routes[i],i<2?'POST':'GET'));}
});
