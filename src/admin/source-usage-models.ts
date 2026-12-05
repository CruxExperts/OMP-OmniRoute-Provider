/** Candidate projections for pinned 3.8.54 local reads. No eligibility is granted. */
import { requiredOmaScope } from './authorization-policy.ts';
import type { OperationSourceContract } from './eligibility.ts';
import type { JsonSchema } from './registry.ts';
export const USAGE_MODELS_IDENTITIES: Readonly<Record<string, readonly [string, string]>> = {
  'GET /api/usage/local-summary': ['44b29bfab0d8b36f1e6ed639cdb41b5b7b80d6691ddda3abf84bf14b9d45717c','9452e1c42491ecd1c24900dad2782f6a6041712b'],
  'GET /api/settings/banked-reset-auto/history': ['072d95b2f4f4231335f842700083ee119cb0c0c2bc09e5b085a5347379cd8de5','cc9bd5db853e1c42d4375396e084d39e381bbdfb'],
  'GET /api/models/new': ['04728db86e869925c77456729c5ef12d1ca6b09521f0949dfc1d58d1a6996eb2','ca1c73c80f673041cb5c83fb2a59b639a35c66f5'],
};
export const usageModelsIdentity = (id: string) => Object.hasOwn(USAGE_MODELS_IDENTITIES,id) ? USAGE_MODELS_IDENTITIES[id] : undefined;
const object = (properties: Record<string,JsonSchema>): JsonSchema => ({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const count: JsonSchema = {type:'integer',minimum:0};
const timestamp: JsonSchema = {type:'string',minLength:1,maxLength:40};
const identifier: JsonSchema = {type:'string',minLength:1,maxLength:300,pattern:'^(?![\\/])(?![A-Za-z]:[\\/])[^\\x00-\\x1f\\x7f]{1,300}$'};
export function usageModelsContract(id: string, template: OperationSourceContract): OperationSourceContract {
  if (!usageModelsIdentity(id)) throw Error('unreviewed usage or inbox handler');
  const local=id.endsWith('/local-summary'), history=id.endsWith('/history');
  const properties: Record<string,JsonSchema> = local ? {connectionId:{type:'string',minLength:1,maxLength:128,pattern:'^[a-zA-Z0-9_-]+$'}} : history ? {limit:{type:'integer',minimum:1,maximum:200}} : {};
  const parameters=Object.entries(properties).map(([name,schema])=>({name,in:'query' as const,required:local,style:'form',explode:true,allowReserved:false,schema,inputAllowed:true,sourceFile:`src/app${id.slice(4)}/route.ts`}));
  const schema=local ? object({source:{type:'string',const:'retained_local_history'},from:timestamp,to:timestamp,requests:count,tokens:count,activeDays:count}) : history ? object({availability:{type:'string',const:'unknown'},counts24h:object({success:count,failed:count,dryRun:count}),entries:{type:'array',maxItems:200,items:object({timestamp,status:{type:'string',enum:['success','failed','unknown','dry-run','other']}})}}) : object({totalUnseen:count,returnedModels:count,freeModels:count,providerGroups:count,groups:{type:'array',maxItems:500,items:object({provider:identifier,models:{type:'array',maxItems:500,items:object({modelId:identifier,isFree:{type:'boolean'},firstSeenAt:timestamp})}})}});
  return {...template,request:{...template.request,pathSchema:object({}),pathParameters:[],querySchema:{type:'object',properties,...(local?{required:['connectionId']}:{}),additionalProperties:false},parameters,body:null},
    auth:{domain:'management',specificationAlternatives:template.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'management',localOnly:false,handlerGuard:'requireManagementAuth',bootstrap:'none',alternatives:[{kind:'management-api-key',anyOf:['manage','admin']},{kind:'dashboard-session'},{kind:'auth-disabled',when:'central-and-handler-auth-not-required'},{kind:'oma-access-token',minimumScope:requiredOmaScope('GET',id.slice(4))},{kind:'trusted-local',loopbackOnly:true}]}},
    response:{...template.response,schema},secrets:{inputFields:[],outputFields:[]},sideEffect:'lifecycle',pagination:{mode:'none',parameters:[]},streaming:{mode:'json',framing:'application/json'},confirmation:{required:true,reason:'This read may initialize the local database.'},retry:{allowed:false,maxAttempts:1,statusCodes:[]},reconciliation:null,mutationSafety:{preflight:{kind:'not-applicable',sourceReason:'No independent read settles initialization effects.'},reconciliation:{kind:'unknown'},settlement:{responseComplete:{statusCodes:[]},definiteRejection:null}}};
}
function record(v:unknown): Record<string,unknown> { if (!v || typeof v!=='object' || Array.isArray(v)) throw Error('invalid source response'); return v as Record<string,unknown>; }
function integer(v:unknown): number { if (!Number.isSafeInteger(v) || (v as number)<0) throw Error('invalid count'); return v as number; }
function identifierValue(v:unknown): string { if(typeof v!=='string'||v.length===0||v.length>300||/^[\\/]|^[A-Za-z]:[\\/]|[\x00-\x1f\x7f]|\.\.|:\/\//.test(v)||/(?:password|secret|api[_-]?key|token)[=:]/i.test(v)||/(?:^|[\/:\s])(?:sk-|oma_|gh[pousr]_|github_pat_|bearer\s|akia[0-9a-z]{16}|AIza[0-9A-Za-z_-]{30,}|eyJ[A-Za-z0-9_-]{10,}\.)/i.test(v)) throw Error('invalid model identifier'); return v; }
function instant(v:unknown): string { if(typeof v!=='string' || v.length>40 || !Number.isFinite(Date.parse(v))) throw Error('invalid timestamp'); return v; }
export function projectUsageModels(identity:{operationId:string;sha256:string;gitBlobSha:string},value:unknown): Record<string,unknown> {
  const expected=usageModelsIdentity(identity.operationId); if (!expected || expected[0]!==identity.sha256 || expected[1]!==identity.gitBlobSha) throw Error('source identity mismatch');
  const v=record(value);
  if(identity.operationId.endsWith('/local-summary')) { if(v.source!=='retained_local_history') throw Error('invalid history source'); return {source:v.source,from:instant(v.from),to:instant(v.to),requests:integer(v.requests),tokens:integer(v.tokens),activeDays:integer(v.activeDays)}; }
  if(identity.operationId.endsWith('/history')) { const c=record(v.counts24h); if(!Array.isArray(v.entries)||v.entries.length>200) throw Error('invalid history entries'); return {availability:'unknown',counts24h:{success:integer(c.success),failed:integer(c.failed),dryRun:integer(c.dryRun)},entries:v.entries.map(item=>{const row=record(item);return {timestamp:instant(row.timestamp),status:['success','failed','unknown','dry-run'].includes(String(row.status))?row.status:'other'};})}; }
  if(!Array.isArray(v.groups)||v.groups.length>500) throw Error('invalid inbox groups'); let returnedModels=0,freeModels=0; const groups=v.groups.map(item=>{const group=record(item),provider=identifierValue(group.provider);if(!Array.isArray(group.models)) throw Error('invalid inbox models');const models=group.models.map(m=>{const model=record(m),modelId=identifierValue(model.modelId);if(typeof model.isFree!=='boolean') throw Error('invalid inbox free flag');returnedModels++;if(model.isFree) freeModels++;return {modelId,isFree:model.isFree,firstSeenAt:instant(model.firstSeenAt)};});return {provider,models};});const totalUnseen=integer(v.totalUnseen);if(returnedModels>500 || returnedModels>totalUnseen) throw Error('invalid inbox count');return {totalUnseen,returnedModels,freeModels,providerGroups:groups.length,groups};
}
