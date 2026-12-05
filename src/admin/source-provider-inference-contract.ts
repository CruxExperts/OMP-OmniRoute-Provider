import { providerInferenceRoute } from '../inference-routes.ts';
import type { OperationSourceContract } from './eligibility.ts';

/** Provider-only source semantics; execution belongs to the guarded inference API. */
export function providerInferenceContract(operationId:string,base:OperationSourceContract):OperationSourceContract {
  const route=providerInferenceRoute(operationId);
  if(!route)throw Error('unreviewed provider inference route');
  return {
    ...base,
    request:route.selector==='canonical'?base.request:{...base.request,pathSchema:{type:'object',properties:{},additionalProperties:false}},
    auth:{domain:'runtime',specificationAlternatives:base.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'client-api',localOnly:false,alternatives:[{kind:'runtime-api-key',sourceScopes:[]}]}},
    secrets:{inputFields:[],outputFields:[]},
    sideEffect:'lifecycle',
    pagination:{mode:'none',parameters:[]},
    streaming:{mode:'sse',framing:'text/event-stream'},
    confirmation:{required:false,reason:'Inference is initiated by the user through the provider, not the administration executor.'},
    retry:{allowed:true,maxAttempts:20,statusCodes:[408,500,502,503,504]},
    reconciliation:null,
    mutationSafety:{preflight:{kind:'not-applicable',sourceReason:'An inference attempt may have been processed or billed even when its result is interrupted.'},reconciliation:{kind:'unknown'},settlement:{responseComplete:{statusCodes:[]},definiteRejection:null}},
  };
}
