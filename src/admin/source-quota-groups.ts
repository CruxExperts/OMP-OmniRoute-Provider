/** Source-bound management view for pinned quota groups. */
import type {OperationSourceContract} from './eligibility.ts';
import type {JsonSchema} from './registry.ts';
export const QUOTA_GROUPS_ID='GET /api/quota/groups';
const identity=['8360d2b5f000612ca6785859dd6051f30e4e268f374e5d2720e92b5c2d9e41e2','e5b61ecc720b8e606c2bccc0919e121ddd98a432'] as const;
export function quotaGroupsIdentity(id:string):readonly [string,string]|undefined{return id===QUOTA_GROUPS_ID?identity:undefined;}
const text:JsonSchema={type:'string'};
const schema:JsonSchema={type:'object',properties:{groups:{type:'array',items:{type:'object',properties:{id:text,name:text,createdAt:text},required:['id','name','createdAt'],additionalProperties:false}}},required:['groups'],additionalProperties:false};
export function quotaGroupsContract(id:string,base:OperationSourceContract):OperationSourceContract{
 if(!quotaGroupsIdentity(id))throw Error('unreviewed quota groups operation');
 return {...base,request:{...base.request,body:null,pathSchema:{type:'object',properties:{},additionalProperties:false},querySchema:{type:'object',properties:{},additionalProperties:false}},auth:{domain:'management',specificationAlternatives:base.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'management',localOnly:false,handlerGuard:'requireManagementAuth',bootstrap:'none',alternatives:[{kind:'dashboard-session'}]}},response:{...base.response,schema,variants:base.response.variants.map(v=>v.statusCode==='200'?{...v,content:v.content.map(c=>c.mediaType==='application/json'?{...c,schema}:c)}:v)},secrets:{inputFields:[],outputFields:['key','apiKey','token','authorization']},sideEffect:'lifecycle',pagination:{mode:'none',parameters:[]},streaming:{mode:'json',framing:'application/json'},confirmation:{required:true,reason:'Reading quota groups may initialize local storage.'},retry:{allowed:false,maxAttempts:1,statusCodes:[]},reconciliation:null,mutationSafety:{preflight:{kind:'not-applicable',sourceReason:'A separate read cannot settle storage initialization.'},reconciliation:{kind:'unknown'},settlement:{responseComplete:{statusCodes:[]},definiteRejection:null}}};
}
export function projectQuotaGroups(source:{operationId:string;sha256:string;gitBlobSha:string},value:unknown){
 if(source.operationId!==QUOTA_GROUPS_ID||source.sha256!==identity[0]||source.gitBlobSha!==identity[1])throw Error('unreviewed quota groups source');
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid quota groups response');const groups=(value as Record<string,unknown>).groups;if(!Array.isArray(groups))throw Error('invalid quota groups response');
 return {groups:groups.map(v=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('invalid quota group');const o=v as Record<string,unknown>;if(typeof o.id!=='string'||typeof o.name!=='string'||typeof o.createdAt!=='string')throw Error('invalid quota group');return {id:o.id,name:o.name,createdAt:o.createdAt};})};
}
