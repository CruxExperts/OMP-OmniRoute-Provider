/** Candidate-only, source-bound projections for secret-free key-template reads. */
import { requiredOmaScope } from './authorization-policy.ts';
import type { JsonSchema } from './registry.ts';
import type { OperationSourceContract } from './eligibility.ts';
export const KEY_TEMPLATE_IDENTITIES: Readonly<Record<string,readonly [string,string]>> = {
 'GET /api/key-templates':['9b643d6f42bfa62d187efbaec3f0deea97756e0e39d95fcdcf482dcb885dcd6a','5b1443f6f42ccec2e4077b1d1c83334d857428c8'],
 'POST /api/key-templates':['9b643d6f42bfa62d187efbaec3f0deea97756e0e39d95fcdcf482dcb885dcd6a','5b1443f6f42ccec2e4077b1d1c83334d857428c8'],
 'GET /api/key-templates/{id}':['9ef00d7c68deb24f440bf039e68674153a6be0bce2569988214f9daf42e61b11','532e6322deed7154ebef9e7402a0dbdacac530c7'],
 'PATCH /api/key-templates/{id}':['9ef00d7c68deb24f440bf039e68674153a6be0bce2569988214f9daf42e61b11','532e6322deed7154ebef9e7402a0dbdacac530c7'],
 'DELETE /api/key-templates/{id}':['9ef00d7c68deb24f440bf039e68674153a6be0bce2569988214f9daf42e61b11','532e6322deed7154ebef9e7402a0dbdacac530c7'],
 'GET /api/keys/{id}/template-policy':['7b60a1c832742fe6c3a176dab6ec1099e60ddc46445085c213619d99e0688e43','ed147d399930f9a7491796e811653942ef17c846'],
};
export function keyTemplateIdentity(id:string){return Object.hasOwn(KEY_TEMPLATE_IDENTITIES,id)?KEY_TEMPLATE_IDENTITIES[id]:undefined;}
const object=(properties:Record<string,JsonSchema>,required=Object.keys(properties)):JsonSchema=>({type:'object',properties,required,additionalProperties:false});
const str:JsonSchema={type:'string',minLength:1,maxLength:500,pattern:String.raw`^(?![\\/])(?![A-Za-z]:[\\/])(?!.*(?:^|[/: ])(?:[sS][kK]-|oma_live_|ghp_|github_pat_))[^\x00-\x1f\x7f]{1,500}$`};
const optstr:JsonSchema={anyOf:[str,{type:'null'}]}, bool:JsonSchema={type:'boolean'},num:JsonSchema={type:'number',minimum:0},integer:JsonSchema={type:'integer',minimum:0},nullableNum:JsonSchema={anyOf:[num,{type:'null'}]},nullableInt:JsonSchema={anyOf:[integer,{type:'null'}]};
const array=(items:JsonSchema,maxItems=1000):JsonSchema=>({type:'array',items,maxItems});
const enumerated=(...items:string[]):JsonSchema=>({type:'string',enum:items});
const nullable=(schema:JsonSchema):JsonSchema=>({anyOf:[schema,{type:'null'}]});
const reset=enumerated('daily','weekly','monthly'),strs=array(str);
const key=object({modelAccessMode:enumerated('all','restricted'),allowedModels:strs,blockedModels:strs,allowedCombos:strs,allowedConnections:strs,preferredConnections:strs,allowedQuotas:strs,noLog:bool,autoResolve:bool,isActive:bool,isBanned:bool,accessSchedule:nullable(object({enabled:bool,from:str,until:str,days:array(integer,7),tz:str})),maxRequestsPerDay:nullableInt,maxRequestsPerMinute:nullableInt,throttleDelayMs:nullableInt,rateLimits:nullable(array(object({limit:integer,window:integer}),50)),maxSessions:integer,ipAllowlist:strs,scopes:strs,proxyId:optstr,allowedEndpoints:strs,streamDefaultMode:enumerated('legacy','json'),codexServiceMode:enumerated('inherit','default','priority','flex'),cacheDefaultMode:enumerated('legacy','bypass'),disableNonPublicModels:bool,allowUsageCommand:bool,usageLimitEnabled:bool,dailyUsageLimitUsd:nullableNum,weeklyUsageLimitUsd:nullableNum,fiveHourUsageLimitUsd:nullableNum,chaosModeEnabled:bool,compressionEnabled:bool,allowAutoCombos:bool,allowCcDiscoveryAliases:bool,catalogScope:enumerated('all','combos','models'),forcedModel:optstr});
const related=object({groupIds:strs,domainBudget:nullable(object({dailyLimitUsd:num,weeklyLimitUsd:num,monthlyLimitUsd:num,warningThreshold:{type:'number',minimum:0,maximum:1},resetInterval:reset,resetTime:str})),quotaLimits:nullable(object({tpmLimit:nullableNum,rpmLimit:nullableNum,monthlyAmountUsd:nullableNum})),tokenLimits:array(object({scopeType:enumerated('model','provider','global'),scopeValue:{anyOf:[str,{type:'string',const:''}]},tokenLimit:integer,resetInterval:reset,resetTime:optstr,enabled:bool}),200),autoCandidateOverrides:array(object({autoChannel:str,connectionId:str,excluded:bool}),500),reasoningRules:array(object({name:str,scope:{type:'string',const:'apiKey'},comboId:optstr,connectionId:optstr,modelPattern:optstr,sourceEffort:enumerated('any','missing','none','low','medium','high','xhigh','max','ultra'),requestTags:strs,tagMatchMode:enumerated('any','all'),effortMode:enumerated('inherit','default','force'),targetEffort:nullable(enumerated('none','low','medium','high','xhigh','max','ultra')),targetKind:enumerated('keep','model','combo'),targetModel:optstr,targetComboId:optstr,budgetAction:enumerated('preserve','remove','set'),budgetTokens:nullableInt,priority:{type:'integer',minimum:-1000000,maximum:1000000},enabled:bool}),100)});
const policy=object({schemaVersion:{type:'integer',const:1},key,related,expiry:{oneOf:[object({mode:{type:'string',const:'none'}}),object({mode:{type:'string',const:'relative'},ttlSeconds:{type:'integer',minimum:1,maximum:315360000}})]}});
const template=object({id:str,name:str,revision:{type:'integer',minimum:1},schemaVersion:{type:'integer',const:1},policy,createdAt:str,updatedAt:str});
const codes=enumerated('CONNECTION_NOT_FOUND','COMBO_NOT_FOUND','QUOTA_POOL_NOT_FOUND','PROXY_NOT_FOUND','GROUP_NOT_FOUND','GROUP_INACTIVE','REASONING_COMBO_NOT_FOUND','REASONING_CONNECTION_NOT_FOUND','INVALID_FIELD','UNREADABLE_SOURCE_FIELD','UNCLASSIFIED_SOURCE_FIELD');
const issue=object({path:str,value:str,code:codes,blocking:bool},['path','code','blocking']);
const warning=object({code:enumerated('KEY_REVOKED','KEY_DISABLED','KEY_BANNED','KEY_EXPIRED','EXPIRY_NOT_DERIVABLE','EXPIRY_CONVERTED_TO_RELATIVE','SSO_IDENTITY_EXCLUDED','WEIGHTED_ALLOCATION_EXCLUDED','CONTEXT_SOURCES_EXCLUDED','BILLING_TEAM_EXCLUDED','GROUP_POLICY_SHARED'),requiresAcknowledgement:bool});
const unreadable=object({id:str,name:str,revision:{type:'integer',minimum:1},code:{type:'string',const:'VALIDATION_FAILED'}});
/** Writes are deliberately not proposed until transaction and effect owners are qualified. */
export function keyTemplateReadResponse(id:string,base:OperationSourceContract['response']):OperationSourceContract['response'] {
 const schema=id==='GET /api/key-templates'?object({templates:array(template),unreadable:array(unreadable)}):id==='GET /api/key-templates/{id}'?object({template,referenceIssues:array(issue)}):object({policy,warnings:array(warning),referenceIssues:array(issue)});
 const sourceFile=id==='GET /api/key-templates'?'src/app/api/key-templates/route.ts':id==='GET /api/key-templates/{id}'?'src/app/api/key-templates/[id]/route.ts':'src/app/api/keys/[id]/template-policy/route.ts';
 const variants=base.variants.map(v=>v.statusCode==='200'?{...v,content:[{mediaType:'application/json',schema,...(v.content.length===0?{sourceFile}:{})}]}:v);
 if(!variants.some(v=>v.statusCode==='200'))throw Error('source 200 missing');
 return {...base,mediaType:'application/json',schema,variants};
}
export function keyTemplateReadContract(id:string,base:OperationSourceContract):OperationSourceContract {
 if(!keyTemplateIdentity(id)||!id.startsWith('GET '))throw Error('unreviewed template read');
 return {...base,auth:{domain:'management',specificationAlternatives:base.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'management',localOnly:false,handlerGuard:'requireManagementAuth',bootstrap:'none',alternatives:[{kind:'management-api-key',anyOf:['manage','admin']},{kind:'dashboard-session'},{kind:'auth-disabled',when:'central-and-handler-auth-not-required'},{kind:'oma-access-token',minimumScope:requiredOmaScope('GET',id.slice(4))},{kind:'trusted-local',loopbackOnly:true}]}},response:keyTemplateReadResponse(id,base.response),secrets:{inputFields:[],outputFields:['description','message']},sideEffect:'lifecycle',pagination:{mode:'none',parameters:[]},streaming:{mode:'json',framing:'application/json'},confirmation:{required:true,reason:'The read can initialize the local database and policy preview uses a read transaction.'},retry:{allowed:false,maxAttempts:1,statusCodes:[]},reconciliation:null,mutationSafety:{preflight:{kind:'not-applicable',sourceReason:'No independent read settles initialization or snapshot effects.'},reconciliation:{kind:'unknown'},settlement:{responseComplete:{statusCodes:[]},definiteRejection:null}}};
}
/** Closed error codes for source-owned read failures; diagnostic prose stays private. */
export function projectKeyTemplateReadError(identity:{operationId:string;sha256:string;gitBlobSha:string},status:number,body:unknown):Record<string,unknown>|undefined {
 const pinned=keyTemplateIdentity(identity.operationId);if(!pinned||pinned[0]!==identity.sha256||pinned[1]!==identity.gitBlobSha)return undefined;
 if(!body||typeof body!=='object'||Array.isArray(body))return undefined;const r=body as Record<string,unknown>;
 if(identity.operationId==='PATCH /api/key-templates/{id}')return status===409&&r.code==='REVISION_CONFLICT'?{code:'REVISION_CONFLICT'}:undefined;
 if(!identity.operationId.startsWith('GET '))return undefined;
 const code=r.code;if(typeof code!=='string')return undefined;
 const allowed:Record<number,readonly string[]>=identity.operationId==='GET /api/key-templates/{id}'?{404:['TEMPLATE_NOT_FOUND'],422:['VALIDATION_FAILED']}:identity.operationId==='GET /api/keys/{id}/template-policy'?{404:['KEY_NOT_FOUND'],422:['SOURCE_POLICY_UNREADABLE']}:{ }; if(!allowed[status]?.includes(code))return undefined;
 const issueCodes=['CONNECTION_NOT_FOUND','COMBO_NOT_FOUND','QUOTA_POOL_NOT_FOUND','PROXY_NOT_FOUND','GROUP_NOT_FOUND','GROUP_INACTIVE','REASONING_COMBO_NOT_FOUND','REASONING_CONNECTION_NOT_FOUND','INVALID_FIELD','UNREADABLE_SOURCE_FIELD','UNCLASSIFIED_SOURCE_FIELD'];
 const warningCodes=['KEY_REVOKED','KEY_DISABLED','KEY_BANNED','KEY_EXPIRED','EXPIRY_NOT_DERIVABLE','EXPIRY_CONVERTED_TO_RELATIVE','SSO_IDENTITY_EXCLUDED','WEIGHTED_ALLOCATION_EXCLUDED','CONTEXT_SOURCES_EXCLUDED','BILLING_TEAM_EXCLUDED','GROUP_POLICY_SHARED'];
 const issues=r.issues===undefined?[]:r.issues;if(!Array.isArray(issues)||issues.length>1000)return undefined;
 const projectedIssues=[];for(const value of issues){if(!value||typeof value!=='object'||Array.isArray(value))return undefined;const v=value as Record<string,unknown>;if(typeof v.path!=='string'||!/^[A-Za-z0-9_.]{1,160}$/.test(v.path)||typeof v.code!=='string'||!issueCodes.includes(v.code)||typeof v.blocking!=='boolean')return undefined;projectedIssues.push({path:v.path,code:v.code,blocking:v.blocking});}
 const warnings=r.warnings===undefined?[]:r.warnings;if(!Array.isArray(warnings)||warnings.length>100)return undefined;
 const projectedWarnings=[];for(const value of warnings){if(!value||typeof value!=='object'||Array.isArray(value))return undefined;const v=value as Record<string,unknown>;if(typeof v.code!=='string'||!warningCodes.includes(v.code)||typeof v.requiresAcknowledgement!=='boolean')return undefined;projectedWarnings.push({code:v.code,requiresAcknowledgement:v.requiresAcknowledgement});}
 return {code,issues:projectedIssues,warnings:projectedWarnings};
}

/** Held write candidates: current preflight cannot bind every policy snapshot safely. */
export function keyTemplateWriteResponse(id:string,base:OperationSourceContract['response']):OperationSourceContract['response'] {
 const schema=id==='POST /api/key-templates'?object({template,warnings:array(warning)}):id==='PATCH /api/key-templates/{id}'?object({template}):object({success:{type:'boolean',const:true}});
 const success=id==='POST /api/key-templates'?'201':'200';
 const variants=base.variants.map(v=>v.statusCode===success?{...v,content:[{mediaType:'application/json',schema,...(v.content.length===0?{sourceFile:id==='POST /api/key-templates'?'src/app/api/key-templates/route.ts':'src/app/api/key-templates/[id]/route.ts'}:{})}]}:v);
 if(!variants.some(v=>v.statusCode===success))throw Error('source write status missing');return {...base,mediaType:'application/json',schema,variants};
}
export function keyTemplateWriteContract(id:string,base:OperationSourceContract):OperationSourceContract {
 if(!keyTemplateIdentity(id)||!['POST /api/key-templates','PATCH /api/key-templates/{id}','DELETE /api/key-templates/{id}'].includes(id))throw Error('unreviewed template write');
 // Input schema is independent of the read projection: reasoning descriptions are required by source.
 const sourcePolicy=structuredClone(policy) as {properties:Record<string,any>};
 const rule=sourcePolicy.properties.related.properties.reasoningRules.items;rule.properties.description={type:'string',maxLength:1000};rule.required.push('description');
 const name:JsonSchema={type:'string',minLength:1,maxLength:200},description:JsonSchema={type:'string',maxLength:2000};
 const direct=object({name,description,policy:sourcePolicy as JsonSchema},['name','policy']);
 const update:JsonSchema={...object({revision:{type:'integer',minimum:1},name,description,policy:sourcePolicy as JsonSchema},['revision']),minProperties:2};
 const schema:JsonSchema=id==='POST /api/key-templates'?direct:update;
 const body=id.startsWith('DELETE ')?null:{required:true,mediaType:'application/json',schema,contentVariants:[{mediaType:'application/json',schema}]};
 const preflight:NonNullable<OperationSourceContract['mutationSafety']>['preflight']=id.startsWith('POST ')?{kind:'not-applicable',sourceReason:'Direct creation has no pre-existing target; the complete submitted policy is bound to the confirmed plan. Creation from an existing key is excluded until its source snapshot can be bound.'}:id.startsWith('PATCH ')?{kind:'not-applicable',sourceReason:'The source requires the selected ID and expected revision and performs an atomic revision-checked update. A conflict or lost response remains unknown; no automatic retry is permitted.'}:{kind:'unavailable',reason:'Deletion has no revision precondition and the selected-template lifecycle read cannot yet serve as an automatic safety preflight.'};
 return {...base,request:{...base.request,body},auth:{domain:'management',specificationAlternatives:base.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'management',localOnly:false,handlerGuard:'requireManagementAuth',bootstrap:'none',alternatives:[{kind:'management-api-key',anyOf:['manage','admin']},{kind:'dashboard-session'},{kind:'auth-disabled',when:'central-and-handler-auth-not-required'},{kind:'oma-access-token',minimumScope:requiredOmaScope(id.split(' ')[0]!,id.slice(id.indexOf(' ')+1))},{kind:'trusted-local',loopbackOnly:true}]}},response:keyTemplateWriteResponse(id,base.response),secrets:{inputFields:[],outputFields:['description','message']},sideEffect:'mutation',pagination:{mode:'none',parameters:[]},streaming:{mode:'json',framing:'application/json'},confirmation:{required:true,reason:'The write changes a reusable key policy. Backup is best effort and its completion is not proven.'},retry:{allowed:false,maxAttempts:1,statusCodes:[]},reconciliation:null,mutationSafety:{preflight,reconciliation:{kind:'unknown'},settlement:{responseComplete:{statusCodes:[]},definiteRejection:null}}};
}

/** Compare an acknowledged mutation with a separate item read. Never dispatch or retry. */
export function observeKeyTemplateWrite(input:{operationId:string;targetId?:unknown;requestBody?:unknown;writeStatus:number;writeBody:unknown;before:unknown;readStatus:number;readBody:unknown}):'observed'|'conflict-observed'|'unknown' {
 const record=(v:unknown):Record<string,unknown>|undefined=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:undefined;
 const templateOf=(v:unknown)=>record(record(v)?.template);
 const identity=(v:Record<string,unknown>|undefined):v is Record<string,unknown>&{id:string;revision:number;name:string;policy:Record<string,unknown>}=>!!v&&typeof v.id==='string'&&v.id.length>0&&v.id.length<=200&&typeof v.name==='string'&&v.name.length<=200&&Number.isSafeInteger(v.revision)&&Number(v.revision)>0&&!!record(v.policy);
 const equivalent=(a:Record<string,unknown>,b:Record<string,unknown>):boolean=>{
  try{return a.id===b.id&&a.revision===b.revision&&a.name===b.name&&canonicalizeTemplatePolicy(a.policy)===canonicalizeTemplatePolicy(b.policy);}catch{return false;}
 };
 try {
 const before=templateOf(input.before),written=templateOf(input.writeBody),after=templateOf(input.readBody),body=record(input.writeBody),request=record(input.requestBody);
 if(input.operationId==='POST /api/key-templates') {
  if(input.writeStatus!==201||input.readStatus!==200||!identity(written)||!identity(after)||!request||typeof request.name!=='string'||!record(request.policy)||Object.keys(request).some(k=>!['name','policy'].includes(k))||written.name!==request.name||canonicalizeTemplatePolicy(written.policy)!==canonicalizeTemplatePolicy(request.policy)||written.revision!==1||!equivalent(written,after)||!Array.isArray(input.before)||input.before.some(id=>typeof id!=='string'||id===written.id))return 'unknown';
  return 'observed';
 }
 if(typeof input.targetId!=='string'||!identity(before)||before.id!==input.targetId)return 'unknown';
 if(input.operationId==='PATCH /api/key-templates/{id}') {
  if(!request||!Number.isSafeInteger(request.revision)||Number(request.revision)<1||Object.keys(request).some(k=>!['revision','name','policy'].includes(k)))return 'unknown';
  if(input.writeStatus===409&&body?.code==='REVISION_CONFLICT'&&Number(request.revision)<before.revision&&input.readStatus===200&&identity(after)&&equivalent(before,after))return 'conflict-observed';
  if(input.writeStatus===200&&request.revision===before.revision&&identity(written)&&written.id===before.id&&written.revision===before.revision+1&&written.name===(request.name??before.name)&&canonicalizeTemplatePolicy(written.policy)===canonicalizeTemplatePolicy(request.policy??before.policy)&&input.readStatus===200&&identity(after)&&equivalent(written,after))return 'observed';
  return 'unknown';
 }
 if(input.operationId==='DELETE /api/key-templates/{id}'&&input.writeStatus===200&&body?.success===true&&input.readStatus===404&&record(input.readBody)?.code==='TEMPLATE_NOT_FOUND')return 'observed';
 return 'unknown';
 } catch { return 'unknown'; }
}

function canonicalizeTemplatePolicy(value:unknown):string {
 const canonical=(item:unknown,depth:number):unknown=>{
  if(depth>24)throw Error('policy depth');
  if(item===null||typeof item==='boolean'||typeof item==='string')return item;
  if(typeof item==='number'&&Number.isFinite(item))return item;
  if(Array.isArray(item))return item.map(v=>canonical(v,depth+1));
  if(!item||typeof item!=='object')throw Error('invalid policy');
  const obj=item as Record<string,unknown>,result:Record<string,unknown>={};
  for(const key of Object.keys(obj).sort()){if(['__proto__','constructor','prototype'].includes(key))throw Error('unsafe policy');result[key]=canonical(obj[key],depth+1);}
  return result;
 };
 return JSON.stringify(canonical(value,0));
}
