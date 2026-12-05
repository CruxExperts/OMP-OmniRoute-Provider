import {expect,test} from 'bun:test';
import {getOperation,projectResponse} from '../src/admin/registry.ts';
import {CATALOG_FOUR_IDS,catalogFourContract} from '../src/admin/source-catalog-four.ts';
import {catalogFixtureSourceRoot,catalogHarness} from './fixtures/v1-catalog/route-harness.ts';
const root=catalogFixtureSourceRoot();
for(const id of CATALOG_FOUR_IDS)test.skipIf(!root)(`${id} uses its pinned handler and bounded projection`,async()=>{
 const h=catalogHarness(root!),isPost=id.startsWith('POST '),query=id.endsWith('/query'),detail=id.endsWith('/{model}');
 const route=h.load(detail?'models/[...model]/route.ts':query?'models/query/route.ts':'models/route.ts');
 if(query&&!isPost)h.addQueryModel();
 const url=detail?'/api/v1/models/fixture/chat':id.slice(id.indexOf(' ')+1),request=new Request('http://fixture.invalid'+url,{method:isPost?'POST':'GET',headers:{authorization:'Bearer fixture-key'},...(isPost?{body:JSON.stringify({kind:'image',limit:1})}:{})});
 const response=detail?await route.GET(request,{params:Promise.resolve({model:['fixture','chat']})}):await route[isPost?'POST':'GET'](request);
 expect(response.status).toBe(200);const body=await response.json(),base=getOperation(id)!,descriptor={...base,...catalogFourContract(id,base)};
 const projected=detail||query&&!isPost?{found:true}:{modelCount:isPost?1:5};expect(projectResponse(descriptor,body)).toEqual(projected);
 expect(descriptor.auth.domain).toBe('runtime');expect(descriptor.confirmation.required).toBe(true);expect(descriptor.retry.allowed).toBe(false);
});
