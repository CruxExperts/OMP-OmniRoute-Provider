import {expect,test} from 'bun:test';
import {usageCacheHealthHarness,usageCacheHealthSourceRoot} from './fixtures/usage-cache-health/route-harness.ts';
const root=usageCacheHealthSourceRoot();
test.skipIf(!root)('pinned cache-health range windows, filters, validation and storage recovery',async()=>{
 const h=usageCacheHealthHarness(root!),now=Date.now(),hour=60*60*1000;
 const insert=h.db.query('INSERT INTO call_logs (id,timestamp,status,model,requested_model,tokens_cache_read,tokens_cache_creation) VALUES (?,?,?,?,?,?,?)');
 for(const [id,age] of [['recent',0.5],['two-hours',2],['two-days',48],['ten-days',240],['outside',744]] as const) insert.run(id,new Date(now-age*hour).toISOString(),200,'fixture-range','fixture-alias',10,2);
 insert.run('failed',new Date(now).toISOString(),500,'fixture-range','fixture-alias',10,2);
 insert.run('unmeasured',new Date(now).toISOString(),200,'fixture-range','fixture-alias',null,null);
 const count=()=>Number((h.db.query('SELECT total_changes() n').get() as {n:number}).n),before=count();
 const call=async(query:string)=>{const r:Response=await h.route.GET(new Request('http://fixture.invalid/api/usage/cache-health'+query));return {status:r.status,body:await r.json() as any};};
 try{
  for(const [range,total] of [['1h',1],['24h',2],['7d',3],['30d',4]] as const){
   const query=`?range=${range}&model=fixture-alias`,ok=await call(query);expect(ok.status).toBe(200);expect(ok.body.timeRange).toBe(range);expect(ok.body.totalCalls).toBe(total);expect(ok.body.cacheReadTotal).toBe(total*10);
   h.fail(true);const log=console.error;let failed;try{console.error=()=>{};failed=await call(query);}finally{console.error=log;h.fail(false);}expect(failed.status).toBe(500);expect(JSON.stringify(failed.body)).not.toContain('fixture-private');const recovered=await call(query);expect(recovered.status).toBe(200);expect(recovered.body.totalCalls).toBe(total);
  }
  for(const query of ['?range=','?range=2h','?range=30D','?model='+('x'.repeat(201))])expect((await call(query)).status).toBe(400);
  expect((await call('?range=1h&model='+('x'.repeat(200)))).status).toBe(200);expect((await call('?range=1h&model=')).status).toBe(200);expect(count()).toBe(before);
 }finally{h.close();}
});
