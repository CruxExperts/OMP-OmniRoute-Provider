import { expect, test } from 'bun:test';
import { adapterFor, invokeJsonAdapter } from '../src/admin/adapters.ts';
import { getOperation } from '../src/admin/registry.ts';
import { SERVICE_TOGGLE_IDENTITIES, serviceToggleContract } from '../src/admin/source-service-toggles.ts';
import { operationContractTemplate } from '../scripts/generate-contracts.ts';
import type { OperationSourceContract } from '../src/admin/eligibility.ts';
const marker='fixture-private-upstream-error';
function installFetch(fn:(...args:Parameters<typeof fetch>)=>Promise<Response>){globalThis.fetch=Object.assign(fn,{preconnect:globalThis.fetch.preconnect});}
function descriptor(id:string){const original=getOperation(id)!;return {...original,...serviceToggleContract(id,operationContractTemplate(id) as unknown as OperationSourceContract),mediaType:{request:'application/json',response:null},adapterId:'typed.fixture.service',coverage:{status:'invokable' as const,adapterId:'typed.fixture.service',reason:null}};}
for(const id of Object.keys(SERVICE_TOGGLE_IDENTITIES)) test(`${id} uses the closed 204 transport`,async()=>{
 const d=descriptor(id);expect(adapterFor(d)).toBe('json');expect(adapterFor({...d,source:{...d.source,sha256:'0'.repeat(64)}})).toBe('unavailable');
 const saved=globalThis.fetch;let calls=0;
 try {installFetch(async(_input,init)=>{calls++;expect(init?.method).toBe('POST');expect(init?.body).toBe('{"enabled":true}');return new Response(null,{status:204});});
  expect(await invokeJsonAdapter({descriptor:d,endpoint:'http://127.0.0.1:12345',resolvedPath:d.pathTemplate,queryParameters:[],body:{enabled:true}})).toEqual({status:204,headers:{}});expect(calls).toBe(1);
 }finally{globalThis.fetch=saved;}
});
test('service transport hides upstream errors and causes',async()=>{
 const d=descriptor(Object.keys(SERVICE_TOGGLE_IDENTITIES)[0]!);const saved=globalThis.fetch;
 try{
  installFetch(async()=>new Response(marker,{status:500,headers:{'x-private':marker}}));
  expect(await invokeJsonAdapter({descriptor:d,endpoint:'http://127.0.0.1:12345',resolvedPath:d.pathTemplate,queryParameters:[],body:{enabled:true}})).toEqual({status:500,headers:{}});
  installFetch(async()=>{throw Error(marker);});
  try{await invokeJsonAdapter({descriptor:d,endpoint:'http://127.0.0.1:12345',resolvedPath:d.pathTemplate,queryParameters:[],body:{enabled:true}});throw Error('expected failure');}catch(error){expect(String(error)).not.toContain(marker);expect((error as Error).cause).toBeUndefined();}
  const redirect=new Response(null,{status:302});Object.defineProperty(redirect,'type',{value:'opaqueredirect'});installFetch(async()=>redirect);
  try{await invokeJsonAdapter({descriptor:d,endpoint:'http://127.0.0.1:12345',resolvedPath:d.pathTemplate,queryParameters:[],body:{enabled:true}});throw Error('expected redirect failure');}catch(error){expect(String(error)).not.toContain(marker);expect((error as Error).cause).toBeUndefined();}
  const controller=new AbortController();controller.abort(marker);installFetch(async()=>{throw Error(marker);});
  try{await invokeJsonAdapter({descriptor:d,endpoint:'http://127.0.0.1:12345',resolvedPath:d.pathTemplate,queryParameters:[],body:{enabled:true},signal:controller.signal});throw Error('expected cancel');}catch(error){expect(String(error)).not.toContain(marker);expect((error as Error).cause).toBeUndefined();}
  const broken=new Response(new ReadableStream({start(c){c.error(Error(marker));}}),{status:200});Object.defineProperty(broken,'status',{value:204});installFetch(async()=>broken);
  try{await invokeJsonAdapter({descriptor:d,endpoint:'http://127.0.0.1:12345',resolvedPath:d.pathTemplate,queryParameters:[],body:{enabled:true}});throw Error('expected body failure');}catch(error){expect(String(error)).not.toContain(marker);expect((error as Error).cause).toBeUndefined();}
  const cancelled=new Response(new ReadableStream({cancel(){return Promise.reject(Error(marker));}}),{status:500,headers:{'x-private':marker}});installFetch(async()=>cancelled);
  expect(await invokeJsonAdapter({descriptor:d,endpoint:'http://127.0.0.1:12345',resolvedPath:d.pathTemplate,queryParameters:[],body:{enabled:true}})).toEqual({status:500,headers:{}});
  installFetch(async()=>new Response(marker,{status:200}));
  await expect(invokeJsonAdapter({descriptor:d,endpoint:'http://127.0.0.1:12345',resolvedPath:d.pathTemplate,queryParameters:[],body:{enabled:true}})).rejects.toThrow('service setting response failed');
 }finally{globalThis.fetch=saved;}
});
