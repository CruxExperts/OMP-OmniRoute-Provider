/** Candidate bounded cache-health view for the pinned local SQLite handler. */
import type {OperationSourceContract} from './eligibility.ts';
import type {JsonSchema} from './registry.ts';
export const USAGE_CACHE_HEALTH_ID='GET /api/usage/cache-health';
const identity=['428998285ac52d29fba5929c097cd194c6e4eb05dcd2c385be2393d08dcb5cd3','dda8baa2e046dc54260a0e59fb065cfebb1c374d'] as const;
export function usageCacheHealthIdentity(id:string):readonly [string,string]|undefined{return id===USAGE_CACHE_HEALTH_ID?identity:undefined;}
const count:JsonSchema={type:'integer',minimum:0,maximum:Number.MAX_SAFE_INTEGER};
const properties:Record<string,JsonSchema>={timeRange:{type:'string',enum:['1h','24h','7d','30d']},totalCalls:count,cacheReadTotal:count,cacheWriteTotal:count,warmCalls:count,coldCalls:count,rewriteCalls:count,uncachedCalls:count,verdict:{type:'string',enum:['healthy','degraded','thrash','no-data']},truncated:{type:'boolean'}};
const schema:JsonSchema={type:'object',properties,required:Object.keys(properties),additionalProperties:false};
export function usageCacheHealthContract(id:string,base:OperationSourceContract):OperationSourceContract{
 if(!usageCacheHealthIdentity(id))throw Error('unreviewed usage cache health operation');
 const query={range:{type:'string' as const,enum:['1h','24h','7d','30d']},model:{type:'string' as const,maxLength:200}};
 return {...base,request:{...base.request,body:null,pathParameters:[],pathSchema:{type:'object',properties:{},additionalProperties:false},querySchema:{type:'object',properties:query,additionalProperties:false},parameters:base.request.parameters},auth:{domain:'management',specificationAlternatives:base.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'management',localOnly:false,handlerGuard:'none',bootstrap:'none',alternatives:[{kind:'dashboard-session'}]}},response:{...base.response,schema,variants:base.response.variants.map(v=>v.statusCode==='200'?{...v,content:v.content.map(c=>c.mediaType==='application/json'?{...c,schema}:c)}:v)},secrets:{inputFields:[],outputFields:['model','requested_model','byModel','since']},sideEffect:'lifecycle',pagination:{mode:'none',parameters:[]},streaming:{mode:'json',framing:'application/json'},confirmation:{required:true,reason:'Reading usage can initialize local storage and returns a restricted summary.'},retry:{allowed:false,maxAttempts:1,statusCodes:[]},reconciliation:null,mutationSafety:{preflight:{kind:'not-applicable',sourceReason:'A separate read cannot settle database initialization.'},reconciliation:{kind:'unknown'},settlement:{responseComplete:{statusCodes:[]},definiteRejection:null}}};
}
export function projectUsageCacheHealth(source:{operationId:string;sha256:string;gitBlobSha:string},value:unknown):Record<string,unknown>{
 if(source.operationId!==USAGE_CACHE_HEALTH_ID||source.sha256!==identity[0]||source.gitBlobSha!==identity[1])throw Error('unreviewed usage cache health source');
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid usage cache health response');const row=value as Record<string,unknown>,result:Record<string,unknown>={};
 if(!['1h','24h','7d','30d'].includes(String(row.timeRange))||typeof row.truncated!=='boolean'||!['healthy','degraded','thrash','no-data'].includes(String(row.verdict)))throw Error('invalid usage cache health response');
 result.timeRange=row.timeRange;for(const key of ['totalCalls','cacheReadTotal','cacheWriteTotal','warmCalls','coldCalls','rewriteCalls','uncachedCalls']){const v=row[key];if(!Number.isSafeInteger(v)||(v as number)<0)throw Error('invalid usage cache health response');result[key]=v;}
 result.verdict=row.verdict;result.truncated=row.truncated;return result;
}
