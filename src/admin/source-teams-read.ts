/** Bounded management views for the pinned team read handlers. */
import type {OperationSourceContract} from './eligibility.ts';
import type {JsonSchema} from './registry.ts';
export const TEAMS_READ_IDENTITIES:Readonly<Record<string,readonly [string,string]>>={
 'GET /api/teams':['70935ee9a0a4b4646e964f62d1ac13404b583d95fc7d79312f10d511a667f405','a3671de132564e03633268d8d5f993a1700d7c93'],
 'GET /api/teams/{id}':['d3aee9320af6f9d699709c3d76aece29f5717146742f7fae9fefa56b333115d0','40eab559290ff142883385b39a526b4772f3bacf'],
 'GET /api/teams/{id}/members':['0cd13d98a9bc375dc9f2efd59db84a11e1c5a07321dc5ee6b0685ecdc6669af6','c1931f69a9e23b45c57888c022e0ad9e8db0fe71'],
 'GET /api/teams/{id}/usage':['f926c3063a2600a9a7894e44b76ecb6dd5a034edbf46520d22faf26cd4517f39','db3178c6a79296d27ccbbe128f933ab2445e2480'],
};
export const TEAMS_READ_IDS=Object.freeze(Object.keys(TEAMS_READ_IDENTITIES));
export function teamsReadIdentity(id:string):readonly [string,string]|undefined{return Object.hasOwn(TEAMS_READ_IDENTITIES,id)?TEAMS_READ_IDENTITIES[id]:undefined;}
const text:JsonSchema={type:'string'},nullableText:JsonSchema={type:['string','null']},count:JsonSchema={type:'integer',minimum:0,maximum:Number.MAX_SAFE_INTEGER},flag:JsonSchema={type:'boolean'},money:JsonSchema={type:'number'};
const obj=(properties:Record<string,JsonSchema>,required=Object.keys(properties)):JsonSchema=>({type:'object',properties,required,additionalProperties:false});
const team=obj({id:text,name:text,status:{type:'string',enum:['active','archived']}});
const budget=obj({maxBudgetUsd:money,duration:{type:'string',enum:['1d','7d','30d']},windowStartIso:text,resetAtIso:text,estimatedListCostUsd:money,hasUnpricedUsage:flag,hasPartialRetainedUsage:flag,exceeded:flag});
export function teamsReadContract(id:string,base:OperationSourceContract):OperationSourceContract{
 if(!teamsReadIdentity(id))throw Error('unreviewed team read operation');const list=id==='GET /api/teams',detail=id==='GET /api/teams/{id}',members=id.endsWith('/members'),usage=id.endsWith('/usage');
 const schema:JsonSchema=list?obj({teams:{type:'array',items:team},keyOptionCount:count},['teams']):detail?obj({team,memberCount:count,budget:{oneOf:[budget,{type:'null'}]}}):members?obj({memberCount:count}):obj({requests:count,successfulRequests:count,promptUnits:count,completionUnits:count,estimatedListCostUsd:money,hasUnpricedUsage:flag,enforcementMode:{type:'string',const:'soft_committed_usage'},startIso:nullableText,endIso:nullableText});
 const query:Record<string,JsonSchema>=list?{includeArchived:{type:['boolean','string']},includeKeyOptions:{type:['boolean','string']}}:usage?{startDate:text,endDate:text}:{};
 const pathSchema:JsonSchema=list?{type:'object',properties:{},additionalProperties:false}:{type:'object',properties:{id:{type:'string',minLength:1}},required:['id'],additionalProperties:false};
 return {...base,request:{...base.request,body:null,pathSchema,querySchema:{type:'object',properties:query,additionalProperties:false}},auth:{domain:'management',specificationAlternatives:base.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'management',localOnly:false,handlerGuard:'requireManagementAuth',bootstrap:'none',alternatives:[{kind:'dashboard-session'}]}},response:{...base.response,schema,variants:base.response.variants.map(v=>v.statusCode==='200'?{...v,content:v.content.map(c=>c.mediaType==='application/json'?{...c,schema}:c)}:v)},secrets:{inputFields:[],outputFields:['key','apiKey','token','authorization','description','assignedAt']},sideEffect:'lifecycle',pagination:{mode:'none',parameters:[]},streaming:{mode:'json',framing:'application/json'},confirmation:{required:true,reason:detail?'Reading a team may initialize storage and advance an expired budget window.':'Reading teams may initialize local storage.'},retry:{allowed:false,maxAttempts:1,statusCodes:[]},reconciliation:null,mutationSafety:{preflight:{kind:'not-applicable',sourceReason:'A separate read cannot settle storage initialization or budget window changes.'},reconciliation:{kind:'unknown'},settlement:{responseComplete:{statusCodes:[]},definiteRejection:null}}};
}
function record(value:unknown):Record<string,unknown>{if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid team response');return value as Record<string,unknown>;}
function string(value:unknown):string{if(typeof value!=='string')throw Error('invalid team response');return value;}
function number(value:unknown):number{if(typeof value!=='number'||!Number.isFinite(value))throw Error('invalid team response');return value;}
function n(value:unknown):number{const x=number(value);if(!Number.isSafeInteger(x)||x<0)throw Error('invalid team response');return x;}
function bool(value:unknown):boolean{if(typeof value!=='boolean')throw Error('invalid team response');return value;}
function nullable(value:unknown):string|null{return value===null?null:string(value);}
function array(value:unknown):unknown[]{if(!Array.isArray(value))throw Error('invalid team response');return value;}
const projectTeam=(value:unknown)=>{const x=record(value),status=string(x.status);if(!['active','archived'].includes(status))throw Error('invalid team response');return {id:string(x.id),name:string(x.name),status};};
export function projectTeamsRead(source:{operationId:string;sha256:string;gitBlobSha:string},value:unknown):Record<string,unknown>{
 const identity=teamsReadIdentity(source.operationId);if(!identity||source.sha256!==identity[0]||source.gitBlobSha!==identity[1])throw Error('unreviewed team source');const x=record(value),id=source.operationId;
 if(id==='GET /api/teams'){const out:Record<string,unknown>={teams:array(x.teams).map(projectTeam)};if(x.keyOptions!==undefined)out.keyOptionCount=n(array(x.keyOptions).length);return out;}
 if(id.endsWith('/members'))return {memberCount:n(array(x.members).length)};
 if(id.endsWith('/usage')){const report=record(x.report),summary=record(report.summary),range=record(report.range);if(report.enforcementMode!=='soft_committed_usage')throw Error('invalid team response');return {requests:n(summary.requests),successfulRequests:n(summary.successfulRequests),promptUnits:n(summary.inputTokens),completionUnits:n(summary.outputTokens),estimatedListCostUsd:number(summary.estimatedListCostUsd),hasUnpricedUsage:bool(summary.hasUnpricedUsage),enforcementMode:report.enforcementMode,startIso:nullable(range.startIso),endIso:nullable(range.endIso)};}
 const b=x.budgetStatus===null?null:record(x.budgetStatus);return {team:projectTeam(x.team),memberCount:n(array(x.members).length),budget:b===null?null:{maxBudgetUsd:number(b.maxBudgetUsd),duration:string(b.budgetDuration),windowStartIso:string(b.windowStartIso),resetAtIso:string(b.resetAtIso),estimatedListCostUsd:number(b.estimatedListCostUsd),hasUnpricedUsage:bool(b.hasUnpricedUsage),hasPartialRetainedUsage:bool(b.hasPartialRetainedUsage),exceeded:bool(b.exceeded)}};
}
