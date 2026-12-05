import type { OperationSourceContract } from './eligibility.ts';
import { SETTINGS_STORE_IDENTITIES } from './source-settings-store-reads.ts';
export const settingsStoreIdentity=(id:string)=>Object.hasOwn(SETTINGS_STORE_IDENTITIES,id)?SETTINGS_STORE_IDENTITIES[id]:undefined;
/** These proposed lifecycle reads stay held until separate acceptance evidence exists. */
export function settingsStoreContract(id:string,base:OperationSourceContract):OperationSourceContract {
 if(!settingsStoreIdentity(id))throw Error('unreviewed settings store read');
 const boolean={type:'boolean' as const};
 const properties=id.endsWith('/memory')?{enabled:boolean}:id.endsWith('/qdrant')?{enabled:boolean,configured:boolean}:{redisUrlConfigured:boolean};
 const schema={type:'object' as const,properties,required:Object.keys(properties),additionalProperties:false};
 return {...base,request:{...base.request,pathSchema:{type:'object',properties:{},additionalProperties:false},pathParameters:[],querySchema:{type:'object',properties:{},additionalProperties:false},parameters:[],body:null},auth:{domain:'management',specificationAlternatives:base.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'management',localOnly:false,handlerGuard:id.endsWith('/quota-store')?'requireManagementAuth':'isAuthenticated',bootstrap:'none',alternatives:[{kind:'dashboard-session'}]}},response:{...base.response,schema},secrets:{inputFields:[],outputFields:[]},sideEffect:'lifecycle',pagination:{mode:'none',parameters:[]},streaming:{mode:'json',framing:'application/json'},confirmation:{required:true,reason:'A cold read can initialize the settings database.'},retry:{allowed:false,maxAttempts:1,statusCodes:[]},reconciliation:null,mutationSafety:{preflight:{kind:'not-applicable',sourceReason:'No independent read settles initialization.'},reconciliation:{kind:'unknown'},settlement:{responseComplete:{statusCodes:[]},definiteRejection:null}}};
}
