import {expect,test} from 'bun:test';
import {usageReportingHarness,usageReportingSourceRoot} from './fixtures/usage-reporting/route-harness.ts';
const root=usageReportingSourceRoot();
test.skipIf(!root)('pinned analytics forwards range, date and API-key filters to its data source',async()=>{
 const calls:any[]=[];const h=usageReportingHarness(root!,v=>calls.push(v));
 const request=async(query:string)=>{const r:Response=await h.routes.analytics!.GET(new Request('http://fixture.invalid/api/usage/analytics'+query,{headers:{authorization:'Bearer fixture-manage'}}));return {status:r.status,body:await r.json() as any};};
 try{
  for(const range of ['1d','7d','30d','90d','180d','365d','ytd','all','unknown']){const before=Date.now(),result=await request('?range='+range),input=calls.at(-1);expect(result.status).toBe(200);expect(result.body.range).toBe(range);if(range==='all'||range==='unknown')expect(input.sinceIso).toBeNull();else{expect(typeof input.sinceIso).toBe('string');expect(Date.parse(input.sinceIso)).toBeLessThanOrEqual(before);}}
  const result=await request('?range=7d&startDate=2020-01-02&endDate=2020-02-03&apiKeyIds=alpha%2C%2Cbeta');expect(result.status).toBe(200);expect(calls.at(-1)).toMatchObject({sinceIso:'2020-01-02',untilIso:'2020-02-03',apiKeyParams:{apiKey0:'alpha',apiKey1:'beta'}});expect(calls.at(-1).apiKeyWhere).toContain('@apiKey0');expect(calls.at(-1).apiKeyWhere).toContain('@apiKey1');
  const empty=await request('?range=&startDate=&endDate=&apiKeyIds=');expect(empty.status).toBe(200);expect(empty.body.range).toBe('30d');expect(calls.at(-1)).toMatchObject({untilIso:null,apiKeyParams:{}});
  const view=await request('?view=apiKeys');expect(view.status).toBe(200);expect(view.body).toEqual({byApiKey:[]});
  h.fail(true);const log=console.error;let failure;try{console.error=()=>{};failure=await request('?range=7d');}finally{console.error=log;h.fail(false);}expect(failure.status).toBe(500);expect((await request('?range=7d')).status).toBe(200);
 }finally{h.close();}
});
