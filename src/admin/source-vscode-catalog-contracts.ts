import type {OperationSourceContract} from './eligibility.ts';
import {vscodeCatalogIdentity} from './source-vscode-catalog.ts';
export function vscodeCatalogResponse(id:string,base:OperationSourceContract['response']):OperationSourceContract['response']{
 if(!vscodeCatalogIdentity(id))throw Error('unreviewed vscode catalog operation');
 const schema={type:'object' as const,properties:{modelCount:{type:'integer' as const,minimum:0,maximum:10000}},required:['modelCount'],additionalProperties:false};
 return {...base,mediaType:'application/json',schema,variants:[{statusCode:'200',content:[{mediaType:'application/json',schema,sourceFile:`src/app${id.slice(4).replace('{token}','[token]')}/route.ts`}],headers:{}}]};
}
/** Runtime-key contract uses an internal nonsecret placeholder, never caller input. */
export function vscodeCatalogContract(id:string,base:OperationSourceContract):OperationSourceContract{
 if(!vscodeCatalogIdentity(id))throw Error('unreviewed vscode catalog operation');
 return {...base,request:{...base.request,pathSchema:{type:'object',properties:{},additionalProperties:false}},
  auth:{domain:'runtime',specificationAlternatives:base.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'client-api',localOnly:false,alternatives:[{kind:'runtime-api-key',sourceScopes:[]}]}},
  response:vscodeCatalogResponse(id,base.response),
  secrets:{inputFields:[],outputFields:['url','path','token','apiKey','id','name','root','owned_by']},sideEffect:'lifecycle',pagination:{mode:'none',parameters:[]},streaming:{mode:'json',framing:'application/json'},confirmation:{required:true,reason:'Catalog reads can initialize storage, record traffic, and refresh provider data.'},retry:{allowed:false,maxAttempts:1,statusCodes:[]},reconciliation:null,
  mutationSafety:{preflight:{kind:'not-applicable',sourceReason:'A separate read cannot settle catalog initialization or refresh effects.'},reconciliation:{kind:'unknown'},settlement:{responseComplete:{statusCodes:[]},definiteRejection:null}}};
}
