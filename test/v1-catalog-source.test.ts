import {expect,test} from 'bun:test';
import {catalogFixtureSourceRoot,catalogHarness} from './fixtures/v1-catalog/route-harness.ts';
const root = catalogFixtureSourceRoot();
const fixture=()=>catalogHarness(root!);
const request=(path:string,options:RequestInit={})=>new Request('http://fixture.invalid'+path,{...options,headers:{authorization:'Bearer fixture-key',...options.headers}});
const body=async(response:Response)=>await response.json() as any;
test.skipIf(!root)('models GET and HEAD use separate pinned paths and apply discovery filters',async()=>{
 const h=fixture(),route=h.load('models/route.ts');
 const head=await route.HEAD();expect(head.status).toBe(200);expect(await head.text()).toBe('');expect(h.calls()).toBe(0);
 let r=await route.GET(request('/api/v1/models'));expect((await body(r)).data).toHaveLength(5);
 r=await route.GET(request('/api/v1/models?kind=embedding'));expect((await body(r)).data.map((v:any)=>v.id)).toEqual(['fixture/embed']);
 r=await route.GET(request('/api/v1/models?kind=invalid'));expect(r.status).toBe(400);
 r=await route.GET(new Request('http://fixture.invalid/api/v1/models'));expect(r.status).toBe(401);
});
test.skipIf(!root)('query GET resolves literal query, HEAD has no body, POST validates and filters',async()=>{
 const h=fixture(),route=h.load('models/query/route.ts');expect((await route.HEAD()).status).toBe(200);expect(h.calls()).toBe(0);
 expect((await route.GET(request('/api/v1/models/query'))).status).toBe(404);h.addQueryModel();expect((await route.GET(request('/api/v1/models/query'))).status).toBe(200);
 let r=await route.POST(request('/api/v1/models/query',{method:'POST',body:JSON.stringify({kind:'image',limit:1})}));expect((await body(r)).data.map((v:any)=>v.id)).toEqual(['fixture/image']);
 r=await route.POST(request('/api/v1/models/query',{method:'POST',body:'{'}));expect(r.status).toBe(400);
 r=await route.POST(request('/api/v1/models/query',{method:'POST',body:JSON.stringify({kind:'invalid'})}));expect(r.status).toBe(400);
 r=await route.POST(new Request('http://fixture.invalid/api/v1/models/query',{method:'POST',body:'{}'}));expect(r.status).toBe(401);
});
test.skipIf(!root)('single model GET resolves exact and case-insensitive names, missing and denied; HEAD is bodyless',async()=>{
 const h=fixture(),route=h.load('models/[...model]/route.ts');expect(await (await route.HEAD()).text()).toBe('');expect(h.calls()).toBe(0);
 const run=(name:string,authorized=true)=>route.GET(authorized?request('/api/v1/models/'+name):new Request('http://fixture.invalid/api/v1/models/'+name),{params:Promise.resolve({model:name.split('/')})});
 expect((await body(await run('FIXTURE/CHAT'))).id).toBe('fixture/chat');expect((await run('fixture/missing')).status).toBe(404);expect((await run('fixture/chat',false)).status).toBe(401);
});
for(const [name,kind] of [['embeddings','embedding'],['multimodal-embeddings','embedding'],['images/generations','image'],['music/generations','music'],['videos/generations','video']] as const)test.skipIf(!root)(`${name} GET selects only ${kind} models and propagates denial`,async()=>{
 const h=fixture(),route=h.load(name+'/route.ts');const r=await route.GET(request('/api/v1/'+name));expect(r.status).toBe(200);expect((await body(r)).data.map((v:any)=>v.type)).toEqual([kind]);expect((await route.GET(new Request('http://fixture.invalid/api/v1/'+name))).status).toBe(401);
});
