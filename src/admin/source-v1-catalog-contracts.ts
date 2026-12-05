/** Candidate v1 catalog contracts: all variants remain held pending full qualification. */
import type {OperationSourceContract} from './eligibility.ts';
import {V1_CATALOG_IDENTITIES} from './source-v1-catalog-reads.ts';
export function v1CatalogIdentity(id:string):readonly [string,string]|undefined{return Object.hasOwn(V1_CATALOG_IDENTITIES,id)?V1_CATALOG_IDENTITIES[id]:undefined;}
export function v1CatalogContract(id:string,base:OperationSourceContract):OperationSourceContract{
 if(!Object.hasOwn(V1_CATALOG_IDENTITIES,id))throw Error('unreviewed v1 catalog operation');
 const head=id.startsWith('HEAD '),specialty=['GET /api/v1/embeddings','GET /api/v1/multimodal-embeddings','GET /api/v1/images/generations','GET /api/v1/music/generations','GET /api/v1/videos/generations'].includes(id),single=id==='GET /api/v1/models/query'||id==='GET /api/v1/models/{model}';
 const schema=single?{type:'object' as const,properties:{found:{type:'boolean' as const,const:true}},required:['found'],additionalProperties:false}
  :{type:'object' as const,properties:{modelCount:{type:'integer' as const,minimum:0,maximum:10000}},required:['modelCount'],additionalProperties:false};
 const variants=base.response.variants.map(variant=>variant.statusCode==='200'?{...variant,content:variant.content.map(item=>item.mediaType==='application/json'?{...item,schema}:item)}:variant);
 return {...base,auth:(head||specialty)?{domain:'runtime',specificationAlternatives:base.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'client-api',localOnly:false,alternatives:[{kind:'runtime-api-key',sourceScopes:[]}]}}:base.auth,response:head?base.response:{...base.response,schema,variants},secrets:{inputFields:base.secrets.inputFields,outputFields:['id','name','description','owned_by','root','provider','url','path','apiKey']},
  sideEffect:'lifecycle',confirmation:{required:true,reason:'Catalog reads may initialize storage, record metrics, and trigger provider refresh.'},retry:{allowed:false,maxAttempts:1,statusCodes:[]},reconciliation:null,
  mutationSafety:{preflight:{kind:'not-applicable',sourceReason:'A separate read cannot settle catalog initialization or refresh effects.'},reconciliation:{kind:'unknown'},settlement:{responseComplete:{statusCodes:[]},definiteRejection:null}}};
}
