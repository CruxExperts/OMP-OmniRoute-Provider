/** Prospective contracts remain held until independent stock and runtime evidence is accepted. */
import type {OperationSourceContract} from './eligibility.ts';
import {cliSettingsIdentity} from './source-cli-settings-reads.ts';
export function cliSettingsContract(id:string,base:OperationSourceContract):OperationSourceContract {
 if(!cliSettingsIdentity(id))throw Error('unreviewed CLI settings read');
 const nullableFlag={type:['boolean','null'] as ('boolean'|'null')[]};
 const schema={type:'object' as const,properties:{installed:{type:'boolean' as const},runnable:nullableFlag,configured:nullableFlag},required:['installed','runnable','configured'],additionalProperties:false};
 const variants=base.response.variants.map(v=>v.statusCode==='200'?{...v,content:[{mediaType:'application/json',schema,sourceFile:`src/app${id.slice(4)}/route.ts`}]}:v);
 if(!variants.some(v=>v.statusCode==='200'))throw Error('CLI settings success status missing');
 return {...base,request:{...base.request,pathSchema:{type:'object',properties:{},additionalProperties:false},pathParameters:[],querySchema:{type:'object',properties:{},additionalProperties:false},parameters:[],body:null},auth:{domain:'management',specificationAlternatives:base.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'management',localOnly:true,handlerGuard:'requireManagementAuth',bootstrap:'none',alternatives:[{kind:'dashboard-session'}]}},response:{...base.response,mediaType:'application/json',schema,variants},secrets:{inputFields:[],outputFields:[]},sideEffect:'lifecycle',pagination:{mode:'none',parameters:[]},streaming:{mode:'json',framing:'application/json'},confirmation:{required:true,reason:'The status read can probe a local executable or initialize local state.'},retry:{allowed:false,maxAttempts:1,statusCodes:[]},reconciliation:null,mutationSafety:{preflight:{kind:'not-applicable',sourceReason:'There is no independent read that settles runtime probing or initialization.'},reconciliation:{kind:'unknown'},settlement:{responseComplete:{statusCodes:[]},definiteRejection:null}}};
}
