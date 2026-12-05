import {expect,test} from 'bun:test';
import {PROVIDER_INFERENCE_ROUTES,providerInferenceRoute} from '../src/inference-routes.ts';
import {providerInferenceContract} from '../src/admin/source-provider-inference-contract.ts';
import {getOperation} from '../src/admin/registry.ts';

test('provider-only inference contracts preserve source metadata and bind safe routes',()=>{
 expect(PROVIDER_INFERENCE_ROUTES).toHaveLength(8);
 expect(new Set(PROVIDER_INFERENCE_ROUTES.map(route=>route.operationId)).size).toBe(8);
 for(const route of PROVIDER_INFERENCE_ROUTES){
  const source=getOperation(route.operationId)!;expect(source).toBeDefined();const contract=providerInferenceContract(route.operationId,source);
  expect(providerInferenceRoute(route.operationId)).toEqual(route);expect(contract.auth.domain).toBe('runtime');expect(contract.streaming.mode).toBe('sse');expect(contract.sideEffect).toBe('lifecycle');
  expect(contract.response).toEqual(source.response);expect(contract.request.body).toEqual(source.request.body);
  expect(contract.retry).toEqual({allowed:true,maxAttempts:20,statusCodes:[408,500,502,503,504]});
  if(route.selector!=='canonical')expect(contract.request.pathSchema).toEqual({type:'object',properties:{},additionalProperties:false});
 }
 expect(()=>providerInferenceContract('POST /api/unreviewed',getOperation(PROVIDER_INFERENCE_ROUTES[0].operationId)!)).toThrow();
});
