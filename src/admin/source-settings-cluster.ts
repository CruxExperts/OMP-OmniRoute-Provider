/** Bounded, source-reviewed settings mutations. */
import type {OperationSourceContract} from './eligibility.ts';
import type {JsonSchema} from './registry.ts';
export const SETTINGS_CLUSTER_IDENTITIES:Readonly<Record<string,readonly [string,string,string]>>={
  "PUT /api/settings/auto-disable-accounts": [
    "38329005afbc8fd8dc573ba8b33b5a2dd6c229a7db939837d34805647632edf9",
    "ccb3a4294b945105f2090494dc76c823f10a445d",
    "src/app/api/settings/auto-disable-accounts/route.ts"
  ],
  "PUT /api/settings/background-degradation": [
    "cd06809c2aadd96d54f72386c7bc1fc69bcd05adf6318e0fee9e5e02064856d0",
    "87744edd98977f9e0fc5561555af675440bf7e66",
    "src/app/api/settings/background-degradation/route.ts"
  ],
  "PUT /api/settings/cli-versions": [
    "5588a47f67c3c3ab25d9000554124007917f56077f2e4310dabf2a2412562796",
    "62260fe1b5d3fc4ebdce9905cc871c3b651982d9",
    "src/app/api/settings/cli-versions/route.ts"
  ],
  "PUT /api/settings/memory": [
    "d5d9731a711cc78685b8c0c4431514913151d803e5e50a7bdd6601c328800921",
    "6bf0df0a907fee397ea9c8603919ca62cf40d684",
    "src/app/api/settings/memory/route.ts"
  ],
  "PUT /api/settings/payload-rules": [
    "08e631a81f9dd1a9e74381eba9f83fb2710f1a8e213df206b6ca26741332c53d",
    "7a632e7e6a614aa54afb17ac4d89009acf905638",
    "src/app/api/settings/payload-rules/route.ts"
  ],
  "PUT /api/settings/qdrant": [
    "bc6a33a334e7ff69a37b8e0c1942a94e013b6a7e904303c31b893a031ba341ce",
    "33f4f78e006e831416cbcc4ece2cf4e42d634e80",
    "src/app/api/settings/qdrant/route.ts"
  ],
  "PUT /api/settings/quota-store": [
    "a7500d4f5db927e99f76947fb769d8423f6a98842d8cb01eb1b076f7d6171072",
    "f05ee8c4fd3fc025bac545a193e0a32b13ab3ac1",
    "src/app/api/settings/quota-store/route.ts"
  ],
  "PUT /api/settings/system-prompt": [
    "d5e611980c0edfcc2420e113c91f71bfd2205b68def868f2037bf08bd420ca65",
    "01c958effbae7fd063e6293212c190ba1d93168e",
    "src/app/api/settings/system-prompt/route.ts"
  ],
  "PUT /api/settings/task-routing": [
    "12f9666924b15d7df470e5d711ae487cbf828cef6a7b57219867093fcd9e84ec",
    "0b06c033f62f8259240c787ebc7d165703912aa0",
    "src/app/api/settings/task-routing/route.ts"
  ],
  "PUT /api/settings/thinking-budget": [
    "378b59313fd91f35dde8246420458aefd032896d98ace3d3a6169c388cd04450",
    "485ea732473f6ae0d2600d92bf1fe574fb65230d",
    "src/app/api/settings/thinking-budget/route.ts"
  ],
  "PUT /api/settings/model-aliases": [
    "6f87808a8c6affc3ca33d656665f7662e8deecb554f98d0be3ae3d2b92c02a83",
    "3477f012ccc3af29b389da8798cc673a09c87213",
    "src/app/api/settings/model-aliases/route.ts"
  ],
  "POST /api/settings/model-aliases": [
    "6f87808a8c6affc3ca33d656665f7662e8deecb554f98d0be3ae3d2b92c02a83",
    "3477f012ccc3af29b389da8798cc673a09c87213",
    "src/app/api/settings/model-aliases/route.ts"
  ],
  "GET /api/settings/model-aliases": [
    "6f87808a8c6affc3ca33d656665f7662e8deecb554f98d0be3ae3d2b92c02a83",
    "3477f012ccc3af29b389da8798cc673a09c87213",
    "src/app/api/settings/model-aliases/route.ts"
  ]
};
export const settingsClusterIdentity=(id:string)=>Object.hasOwn(SETTINGS_CLUSTER_IDENTITIES,id)?SETTINGS_CLUSTER_IDENTITIES[id]:undefined;
const bool={type:'boolean' as const},ver={type:'string' as const,pattern:'^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$'},name={type:'string' as const,minLength:1,maxLength:128,pattern:'^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}$'};
const objectSchema=(properties:Record<string,JsonSchema>,required:string[])=>({type:'object' as const,properties,required,additionalProperties:false});
export function settingsClusterRequest(id:string){
 const route=id.split('/').at(-1),method=id.split(' ')[0];if(!settingsClusterIdentity(id))throw Error('unreviewed settings');if(method==='GET')return null;
 if(route==='auto-disable-accounts'||route==='background-degradation'||route==='memory'||route==='qdrant'||route==='task-routing')return objectSchema({enabled:bool},['enabled']);
 if(route==='cli-versions')return objectSchema({claude:ver},['claude']);
 if(route==='system-prompt')return objectSchema({enabled:bool,prefixPrompt:{type:'string',maxLength:10000},suffixPrompt:{type:'string',maxLength:10000}},['enabled','prefixPrompt','suffixPrompt']);
 if(route==='payload-rules'){
  const model=objectSchema({name:{type:'string',minLength:1,maxLength:128},protocol:{type:'string',minLength:1,maxLength:64}},['name']);
  const models={type:'array' as const,items:model,minItems:1,maxItems:16},scalar={type:['string','number','boolean','null'],maxLength:1024};
  const mutation=objectSchema({models,params:{type:'object',minProperties:1,maxProperties:32,additionalProperties:scalar}},['models','params']);
  const filter=objectSchema({models,params:{type:'array',items:{type:'string',minLength:1,maxLength:128},minItems:1,maxItems:32}},['models','params']);
  return objectSchema({default:{type:'array',items:mutation,maxItems:100},override:{type:'array',items:mutation,maxItems:100},filter:{type:'array',items:filter,maxItems:100},defaultRaw:{type:'array',items:mutation,maxItems:100}},['default','override','filter','defaultRaw']);
 }
 if(route==='quota-store')return objectSchema({driver:{type:'string' as const,enum:['sqlite']}},['driver']);
 if(route==='thinking-budget')return objectSchema({mode:{type:'string' as const,enum:['auto','custom']}},['mode']);
 if(route==='model-aliases'&&method==='PUT')return objectSchema({aliases:{type:'object' as const,maxProperties:100,additionalProperties:name}},['aliases']);
 if(route==='model-aliases'&&method==='POST')return objectSchema({from:name,to:name},['from','to']);throw Error('unreviewed settings request');
}
function safeId(v:unknown):v is string{return typeof v==='string'&&v.length<=128&&/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(v)&&!v.includes('..')&&!/(?:^|\/)(?:sk-|oma_|gh[pousr]_|github_pat_|akia)/i.test(v)}
export function assertSettingsClusterRequest(id:string,value:unknown){
 if(!settingsClusterIdentity(id))throw Error('unreviewed settings');if(id.startsWith('GET ')){if(value!==undefined)throw Error('invalid settings');return;}
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid settings');const x=value as Record<string,unknown>,keys=Object.keys(x),route=id.split('/').at(-1),fields=(...names:string[])=>keys.length===names.length&&names.every(k=>Object.hasOwn(x,k));let valid=false;
 if(['auto-disable-accounts','background-degradation','memory','qdrant','task-routing'].includes(route??''))valid=fields('enabled')&&typeof x.enabled==='boolean';
 else if(route==='cli-versions')valid=fields('claude')&&typeof x.claude==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/.test(x.claude);
 else if(route==='system-prompt')valid=fields('enabled','prefixPrompt','suffixPrompt')&&typeof x.enabled==='boolean'&&typeof x.prefixPrompt==='string'&&x.prefixPrompt.length<=10000&&typeof x.suffixPrompt==='string'&&x.suffixPrompt.length<=10000;
 else if(route==='payload-rules'){
  const exact=(v:unknown,allowed:string[],required:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>allowed.includes(k))&&required.every(k=>Object.hasOwn(v,k));
  const text=(v:unknown,max:number)=>typeof v==='string'&&v.length>0&&v.length<=max&&v.trim()===v&&!/[\u0000-\u001f\u007f]/.test(v);
  const models=(v:unknown)=>Array.isArray(v)&&v.length>0&&v.length<=16&&v.every(m=>exact(m,['name','protocol'],['name'])&&text(m.name,128)&&(!Object.hasOwn(m,'protocol')||text(m.protocol,64)));
  const field=(v:unknown)=>text(v,128)&&/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(v as string)&&(v as string).split('.').every(part=>!['__proto__','prototype','constructor'].includes(part)&&(!/^\d+$/.test(part)||Number(part)<=1000));
  const rule=(v:unknown,filter:boolean,raw:boolean)=>{if(!exact(v,['models','params'],['models','params']))return false;const r=v as Record<string,unknown>;if(!models(r.models))return false;if(filter)return Array.isArray(r.params)&&r.params.length>0&&r.params.length<=32&&r.params.every(field);if(!r.params||typeof r.params!=='object'||Array.isArray(r.params))return false;const entries=Object.entries(r.params);return entries.length>0&&entries.length<=32&&entries.every(([k,v])=>{if(!field(k))return false;if(v===null||typeof v==='boolean')return true;if(typeof v==='number')return Number.isFinite(v);if(typeof v!=='string'||v.length>1024)return false;if(!raw)return true;try{const parsed:unknown=JSON.parse(v);return parsed===null||typeof parsed==='boolean'||typeof parsed==='string'||(typeof parsed==='number'&&Number.isFinite(parsed));}catch{return true}});};
  valid=fields('default','override','filter','defaultRaw')&&['default','override','filter','defaultRaw'].every(k=>Array.isArray(x[k])&&(x[k] as unknown[]).length<=100&&(x[k] as unknown[]).every(v=>rule(v,k==='filter',k==='defaultRaw')));
 }
 else if(route==='quota-store')valid=fields('driver')&&x.driver==='sqlite';
 else if(route==='thinking-budget')valid=fields('mode')&&(x.mode==='auto'||x.mode==='custom');
 else if(route==='model-aliases'&&id.startsWith('PUT ')){const a=x.aliases;valid=fields('aliases')&&!!a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length<=100&&Object.entries(a).every(([k,v])=>safeId(k)&&safeId(v));}
 else if(route==='model-aliases'&&id.startsWith('POST '))valid=fields('from','to')&&safeId(x.from)&&safeId(x.to);
 if(!valid)throw Error('invalid settings');
}
function record(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('invalid settings');return v as Record<string,unknown>}
const finite=(v:unknown,allowed:string[])=>{if(typeof v!=='string'||!allowed.includes(v))throw Error('invalid setting');return v};
export function projectSettingsCluster(identity:{operationId:string;sha256:string;gitBlobSha:string},body:unknown):Record<string,unknown>{const expected=settingsClusterIdentity(identity.operationId);if(!expected||expected[0]!==identity.sha256||expected[1]!==identity.gitBlobSha)throw Error('unreviewed settings');const x=record(body),route=identity.operationId.split('/').at(-1);
 if(route==='model-aliases'){const entries=Array.isArray(x.aliases)?x.aliases.map(v=>{const r=record(v);return [r.from,r.to] as [unknown,unknown]}):Object.entries(record(x.custom));if(entries.length>1000)throw Error('invalid aliases');const aliases=entries.filter(([a,b])=>safeId(a)&&safeId(b)).map(([from,to])=>({from,to}));const prior=x.omittedCount??0;if(!Number.isSafeInteger(prior)||Number(prior)<0||Number(prior)>1000)throw Error('invalid aliases');return {aliases,omittedCount:entries.length-aliases.length+Number(prior)};}
 if(route==='thinking-budget')return {mode:finite(x.mode,['passthrough','auto','custom','adaptive'])};
 if(route==='quota-store')return {driver:finite(x.driver,['sqlite','redis']),redisUrlConfigured:typeof x.redisUrlConfigured==='boolean'?x.redisUrlConfigured:(()=>{throw Error('invalid setting')})()};
 if(route==='cli-versions'){if(!Array.isArray(x.items)||x.items.length!==2)throw Error('invalid versions');return {items:x.items.map(v=>{const a=record(v);return {key:finite(a.key,['claude','codex']),overrideConfigured:typeof a.overrideConfigured==='boolean'?a.overrideConfigured:typeof a.version==='string'};})};}
 if(route==='payload-rules'){const count=(k:string)=>{const v=x[k];if(Array.isArray(v)){if(v.length>1000)throw Error('invalid rules');return v.length}const n=x[k+'Count'];if(typeof n!=='number'||!Number.isInteger(n)||n<0||n>1000)throw Error('invalid rules');return n};return {defaultCount:count('default'),overrideCount:count('override'),filterCount:count('filter'),defaultRawCount:count('defaultRaw')};}
 if(typeof x.enabled!=='boolean')throw Error('invalid enabled');return {enabled:x.enabled};
}
export function settingsClusterContract(id:string,base:OperationSourceContract):OperationSourceContract{
 const identity=settingsClusterIdentity(id);if(!identity)throw Error('unreviewed settings');const requestSchema=settingsClusterRequest(id),route=id.split('/').at(-1);let schema:JsonSchema;
 if(route==='model-aliases')schema=objectSchema({aliases:{type:'array',maxItems:1000,items:objectSchema({from:name,to:name},['from','to'])},omittedCount:{type:'integer',minimum:0,maximum:1000}},['aliases','omittedCount']);
 else if(route==='thinking-budget')schema=objectSchema({mode:{type:'string',enum:['passthrough','auto','custom','adaptive']}},['mode']);
 else if(route==='quota-store')schema=objectSchema({driver:{type:'string',enum:['sqlite','redis']},redisUrlConfigured:bool},['driver','redisUrlConfigured']);
 else if(route==='cli-versions')schema=objectSchema({items:{type:'array',minItems:2,maxItems:2,items:objectSchema({key:{type:'string',enum:['claude','codex']},overrideConfigured:bool},['key','overrideConfigured'])}},['items']);
 else if(route==='payload-rules'){const n={type:'integer',minimum:0,maximum:1000};schema=objectSchema({defaultCount:n,overrideCount:n,filterCount:n,defaultRawCount:n},['defaultCount','overrideCount','filterCount','defaultRawCount']);}
 else schema=objectSchema({enabled:bool},['enabled']);
 const variants=[{statusCode:'200',content:[{mediaType:'application/json',schema,sourceFile:identity[2]}],headers:{},sourceFiles:[identity[2]]},...['400','500'].filter(v=>v!=='400'||requestSchema!==null).map(statusCode=>({statusCode,content:[{mediaType:'application/json',schema:null,sourceFile:identity[2]}],headers:{},sourceFiles:[identity[2]]})),...['401','403','503'].map(statusCode=>({statusCode,content:[{mediaType:'application/json',schema:null,sourceFile:'src/server/authz/pipeline.ts'}],headers:{}}))];
 return {...base,request:{...base.request,pathSchema:{type:'object',properties:{},additionalProperties:false},pathParameters:[],querySchema:{type:'object',properties:{},additionalProperties:false},parameters:[],body:requestSchema?{required:true,mediaType:'application/json',schema:requestSchema,contentVariants:[{mediaType:'application/json',schema:requestSchema}]}:null},auth:{domain:'management',specificationAlternatives:base.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'management',localOnly:false,handlerGuard:['memory','qdrant'].includes(route??'')?'isAuthenticated':'requireManagementAuth',bootstrap:'none',alternatives:[{kind:'dashboard-session'}]}},response:{statusCodes:variants.map(v=>v.statusCode),mediaType:'application/json',schema,variants},secrets:{inputFields:route==='system-prompt'?['prefixPrompt','suffixPrompt']:route==='payload-rules'?['default','override','filter','defaultRaw']:[],outputFields:[]},sideEffect:requestSchema?'mutation':'lifecycle',pagination:{mode:'none',parameters:[]},streaming:{mode:'json',framing:'application/json'},confirmation:{required:true,reason:route==='payload-rules'?'Replaces all four stored payload-rule arrays with the supplied complete configuration; empty arrays clear rules.':route==='system-prompt'?'Replaces the complete stored system-prompt configuration; empty prompt fields clear their text.':route==='thinking-budget'?'Replaces stored thinking settings and resets unspecified runtime values to defaults.':route==='model-aliases'&&id.startsWith('PUT ')?'Replaces all custom model aliases; failure can still change in-memory aliases.':route==='qdrant'?'Changes Qdrant and the selected vector store; a failure can leave state uncertain.':route==='quota-store'?'Replaces quota-store settings with SQLite and clears any stored Redis URL.':'Settings can change persistent and in-memory state; failures can occur after a runtime change.'},retry:{allowed:false,maxAttempts:1,statusCodes:[]},reconciliation:null,mutationSafety:{preflight:{kind:'not-applicable',sourceReason:'A response cannot independently settle every runtime and storage effect.'},reconciliation:{kind:'unknown'},settlement:{responseComplete:{statusCodes:[]},definiteRejection:null}}};
}
