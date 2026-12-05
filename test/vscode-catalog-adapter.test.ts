import {expect,test} from 'bun:test';
import {getOperation,projectResponse} from '../src/admin/registry.ts';
import {invokeJsonAdapter} from '../src/admin/adapters.ts';
import {vscodeCatalogContract} from '../src/admin/source-vscode-catalog-contracts.ts';
import {VSCODE_CATALOG_IDENTITIES,VSCODE_PATH_PLACEHOLDER} from '../src/admin/source-vscode-catalog.ts';
import {fixtureRegistry} from './fixtures/admin-qualification.fixture.ts';
for(const id of Object.keys(VSCODE_CATALOG_IDENTITIES)) test(`${id} only dispatches the fixed path and projects a bounded count`,async()=>{
 const base=getOperation(id)!;const descriptor={...base,...vscodeCatalogContract(id,base),mediaType:{...base.mediaType,response:'application/json'},adapterId:'typed.fixture.vscode-catalog',coverage:{status:'invokable' as const,adapterId:'typed.fixture.vscode-catalog',reason:null}};
 const adapter=fixtureRegistry([descriptor]).require(id),input=adapter.validate({});const path=adapter.buildPath(input);
 expect(path).toBe(id.slice(4).replace('{token}',VSCODE_PATH_PLACEHOLDER));
 expect(()=>adapter.validate({path:{token:'fixture-secret'}})).toThrow();
 expect(projectResponse(descriptor,{object:'list',data:[{id:'private',url:'http://fixture/fixture-secret'}]})).toEqual({modelCount:1});
 expect(()=>projectResponse(descriptor,{error:'fixture-secret'})).toThrow();
 expect(()=>projectResponse({...descriptor,source:{...descriptor.source,sha256:'0'.repeat(64)}},{object:'list',data:[]})).toThrow();
 const original=globalThis.fetch;let calls=0;
 try{
  globalThis.fetch=Object.assign(async (url:unknown,init?:RequestInit)=>{calls++;expect(String(url)).not.toContain('fixture-secret');expect(init?.redirect).toBe('error');expect(new Headers(init?.headers).get('authorization')).toBe('Bearer fixture-secret');return Response.json({object:'list',data:[{url:'fixture-secret'}]},{headers:{'x-echo':'fixture-secret'}});},{preconnect:original.preconnect}) as typeof fetch;
  const args={descriptor,endpoint:'http://127.0.0.1:20128',resolvedPath:path,queryParameters:[],credential:{kind:'apiKey' as const,value:'fixture-secret'}};
  const response=await invokeJsonAdapter(args);expect(response.headers).toEqual({});expect(adapter.project(response.data)).toEqual({modelCount:1});
  await expect(invokeJsonAdapter({...args,resolvedPath:path.replace(VSCODE_PATH_PLACEHOLDER,'fixture-secret')})).rejects.toThrow();expect(calls).toBe(1);
  globalThis.fetch=Object.assign(async()=>Response.json({error:'fixture-secret'},{status:500,headers:{'x-echo':'fixture-secret'}}),{preconnect:original.preconnect}) as typeof fetch;
  expect(await invokeJsonAdapter(args)).toEqual({status:500,headers:{}});
  globalThis.fetch=Object.assign(async()=>new Response('{fixture-secret',{status:200,headers:{'content-type':'application/json'}}),{preconnect:original.preconnect}) as typeof fetch;
  try{await invokeJsonAdapter(args);throw Error('expected failure')}catch(error){expect((error as Error).message).not.toContain('fixture-secret');expect((error as Error).cause).toBeUndefined();}
  globalThis.fetch=Object.assign(async()=>{throw Error('fixture-secret')},{preconnect:original.preconnect}) as typeof fetch;
  try{await invokeJsonAdapter(args);throw Error('expected failure')}catch(error){expect(JSON.stringify(error)).not.toContain('fixture-secret');expect((error as Error).message).not.toContain('fixture-secret');expect((error as Error).cause).toBeUndefined();}
 }finally{globalThis.fetch=original;}
});

test('normal catalog response stream errors and cancellation discard private causes',async()=>{
 const id='GET /api/v1/vscode/{token}/models',base=getOperation(id)!;
 const descriptor={...base,...vscodeCatalogContract(id,base),mediaType:{...base.mediaType,response:'application/json'},adapterId:'typed.fixture.vscode-catalog',coverage:{status:'invokable' as const,adapterId:'typed.fixture.vscode-catalog',reason:null}};
 const args={descriptor,endpoint:'http://127.0.0.1:20128',resolvedPath:id.slice(4).replace('{token}',VSCODE_PATH_PLACEHOLDER),queryParameters:[],credential:{kind:'apiKey' as const,value:'fixture-secret'}};
 const original=globalThis.fetch,marker='private-stream-url-fixture-secret';
 const verify=async(promise:Promise<unknown>,code:string)=>{try{await promise;throw Error('expected failure');}catch(error){expect(error).toMatchObject({name:'AdminAdapterError',code});expect((error as Error).cause).toBeUndefined();expect(String(error)).not.toContain(marker);expect(JSON.stringify(error)).not.toContain(marker);}};
 try{
  globalThis.fetch=Object.assign(async()=>new Response(new ReadableStream({start(controller){controller.error(Error(marker));}}),{headers:{'content-type':'application/json'}}),{preconnect:original.preconnect}) as typeof fetch;
  await verify(invokeJsonAdapter(args),'request_failed');
  const abort=new AbortController();
  globalThis.fetch=Object.assign(async()=>new Response(new ReadableStream({pull(controller){abort.abort(Error(marker));controller.error(Error(marker));}}),{headers:{'content-type':'application/json'}}),{preconnect:original.preconnect}) as typeof fetch;
  await verify(invokeJsonAdapter({...args,signal:abort.signal}),'cancelled');
 }finally{globalThis.fetch=original;}
});
