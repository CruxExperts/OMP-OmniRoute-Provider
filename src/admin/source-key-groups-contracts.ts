/** Held proposals for pinned key-group reads; no release eligibility is granted. */
import type {OperationSourceContract} from './eligibility.ts';
import {KEY_GROUP_READ_IDENTITIES} from './source-key-groups-reads.ts';
export const keyGroupReadIdentity=(id:string)=>Object.hasOwn(KEY_GROUP_READ_IDENTITIES,id)?KEY_GROUP_READ_IDENTITIES[id]:undefined;
export function keyGroupReadContract(id:string,base:OperationSourceContract):OperationSourceContract {
 if(!keyGroupReadIdentity(id))throw Error('unreviewed key group read');
 const number={type:'integer' as const,minimum:0};
 const properties=id.endsWith('/groups')?{groupCount:number}:id.endsWith('/keys')?{memberCount:number}:id.endsWith('/permissions')?{permissionCount:number}:{memberCount:number,permissionCount:number};
 const schema={type:'object' as const,properties,required:Object.keys(properties),additionalProperties:false};
 const pathSchema=id.endsWith('/groups')?{type:'object' as const,properties:{},additionalProperties:false}:{type:'object' as const,properties:{id:{type:'string' as const,pattern:'^[A-Za-z0-9_-]{1,128}$'}},required:['id'],additionalProperties:false};
 return {...base,request:{...base.request,pathSchema,querySchema:{type:'object',properties:{},additionalProperties:false},parameters:[],body:null},auth:{domain:'management',specificationAlternatives:base.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'management',localOnly:false,handlerGuard:'none',bootstrap:'none',alternatives:[{kind:'dashboard-session'}]}},response:{...base.response,schema},secrets:{inputFields:[],outputFields:['name','description','keyId','modelPattern','provider']},sideEffect:'lifecycle',pagination:{mode:'none',parameters:[]},streaming:{mode:'json',framing:'application/json'},confirmation:{required:true,reason:'The read can initialize the local database, and authentication can migrate stored credentials.'},retry:{allowed:false,maxAttempts:1,statusCodes:[]},reconciliation:null,mutationSafety:{preflight:{kind:'not-applicable',sourceReason:'No independent read settles initialization or authentication-triggered credential migration.'},reconciliation:{kind:'unknown'},settlement:{responseComplete:{statusCodes:[]},definiteRejection:null}}};
}
