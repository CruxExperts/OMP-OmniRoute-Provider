import {expect,test} from 'bun:test';
import {getOperation,projectResponse} from '../src/admin/registry.ts';
import {USAGE_CACHE_HEALTH_ID,usageCacheHealthContract,usageCacheHealthIdentity,projectUsageCacheHealth} from '../src/admin/source-usage-cache-health.ts';
const [sha256,gitBlobSha]=usageCacheHealthIdentity(USAGE_CACHE_HEALTH_ID)!;
const source={operationId:USAGE_CACHE_HEALTH_ID,sha256,gitBlobSha};
const summary={timeRange:'24h',totalCalls:1,cacheReadTotal:100,cacheWriteTotal:20,warmCalls:1,coldCalls:0,rewriteCalls:0,uncachedCalls:0,verdict:'healthy',truncated:false};
test('cache health returns useful aggregates without model names or log data',()=>{
 expect(projectUsageCacheHealth(source,{...summary,byModel:[{model:'fixture-private-model'}],since:'fixture-private-time',apiKey:'fixture-private-key'})).toEqual(summary);
 expect(()=>projectUsageCacheHealth({...source,sha256:'0'.repeat(64)},summary)).toThrow();for(const bad of [{...summary,totalCalls:-1},{...summary,cacheReadTotal:Infinity},{...summary,verdict:'unknown'},{...summary,timeRange:'7d'},{...summary,truncated:'false'}])expect(()=>projectUsageCacheHealth(source,bad)).toThrow();
});
test('candidate contract is narrow, management-scoped and retains uncertain lifecycle',()=>{
 const base=getOperation(USAGE_CACHE_HEALTH_ID)!;expect(base.source).toMatchObject({sha256,gitBlobSha});const contract=usageCacheHealthContract(USAGE_CACHE_HEALTH_ID,base);expect(projectResponse({...base,...contract},{...summary,byModel:[{model:'fixture-private-model'}]})).toEqual(summary);expect(contract.request.querySchema).toMatchObject({additionalProperties:false,properties:{range:{enum:['24h']},model:{minLength:1,maxLength:200}}});expect(contract.auth).toMatchObject({domain:'management',sourcePolicy:{status:'qualified',routeClass:'management',handlerGuard:'none'}});expect(contract.sideEffect).toBe('lifecycle');expect(contract.confirmation.required).toBe(true);expect(contract.retry.allowed).toBe(false);expect(contract.mutationSafety?.reconciliation.kind).toBe('unknown');
});
