import {expect,test} from 'bun:test';
import {adapterFor,invokeHeadAdapter} from '../src/admin/adapters.ts';
import {getOperation} from '../src/admin/registry.ts';
import {v1CatalogContract} from '../src/admin/source-v1-catalog-contracts.ts';
import {V1_HEAD_IDS} from '../scripts/v1-catalog-head-evidence.ts';
for(const id of V1_HEAD_IDS)test(`${id} uses the normal bounded HEAD adapter`,async()=>{
 const base=getOperation(id)!;const descriptor={...base,...v1CatalogContract(id,base),adapterId:'typed.fixture.v1-head',coverage:{status:'invokable' as const,adapterId:'typed.fixture.v1-head',reason:null}};
 expect(adapterFor(descriptor)).toBe('head');
 const original=globalThis.fetch;let calls=0;
 try{globalThis.fetch=Object.assign(async (_url:unknown,init?:RequestInit)=>{calls++;expect(init?.method).toBe('HEAD');expect(init?.redirect).toBe('error');return new Response(null,{status:200,headers:{'content-type':'application/json'}});},{preconnect:original.preconnect}) as typeof fetch;
  const response=await invokeHeadAdapter({descriptor,endpoint:'http://127.0.0.1:20128',resolvedPath:id.includes('{model}')?'/api/v1/models/fixture':id.split(' ')[1]!,queryParameters:[],credential:{kind:'apiKey',value:'fixture-key'}});
  expect(response.status).toBe(200);expect(response.data).toBeUndefined();expect(calls).toBe(1);
 }finally{globalThis.fetch=original;}
});
