/** Held CLI file mutations. A success response does not settle best-effort effects. */
import type {OperationSourceContract} from './eligibility.ts';
import {validateEndpoint} from '../config.ts';
import {cliSettingsIdentity} from './source-cli-settings-reads.ts';
export const CLI_MUTATION_NAMES=['cline','codewhale','crush','deepseek-tui','forge','jcode','kilo','openclaw','smelt'] as const;
export const CLI_MUTATION_IDS=CLI_MUTATION_NAMES.flatMap(name=>['POST','DELETE'].map(method=>`${method} /api/cli-tools/${name}-settings`));
export function cliMutationIdentity(id:string){if(!CLI_MUTATION_IDS.includes(id))return undefined;return cliSettingsIdentity(`GET ${id.slice(id.indexOf(' ')+1)}`);}
/** A selected stored key may only be paired with the current trusted gateway. */
export function assertCliMutationDestination(endpoint:string,body:unknown):void{
 try{
  if(!body||typeof body!=='object'||Array.isArray(body))throw Error();
  const b=body as Record<string,unknown>;if(Object.keys(b).some(k=>!['baseUrl','model','keyId'].includes(k))||typeof b.baseUrl!=='string'||typeof b.model!=='string'||!b.model.trim()||typeof b.keyId!=='string'||!b.keyId.trim())throw Error();
  const trusted=validateEndpoint(endpoint),selected=validateEndpoint(b.baseUrl);if(trusted!==selected)throw Error();
  const active=new URL(endpoint),candidate=new URL(b.baseUrl),canonical=new URL(trusted);const prefix=canonical.pathname.replace(/\/$/,'');
  if(active.pathname.replace(/\/$/,'')!==prefix||![prefix||'/',`${prefix}/v1`].includes(candidate.pathname.replace(/\/$/,'')||'/'))throw Error();
 }catch{throw Error('CLI configuration destination is not the active trusted gateway');}
}
/** Project no file paths, diagnostics, raw credentials or configuration contents. */
export function projectCliMutation(identity:{operationId:string;sha256:string;gitBlobSha:string},value:unknown):{success:true}{
 const pin=cliMutationIdentity(identity.operationId);if(!pin||pin[0]!==identity.sha256||pin[1]!==identity.gitBlobSha)throw Error('unreviewed CLI mutation source');
 if(!value||typeof value!=='object'||Array.isArray(value)||(value as Record<string,unknown>).success!==true)throw Error('invalid CLI mutation response');return {success:true};
}
export function cliMutationContract(id:string,base:OperationSourceContract):OperationSourceContract{
 if(!cliMutationIdentity(id))throw Error('unreviewed CLI mutation');const post=id.startsWith('POST ');
 const schema={type:'object' as const,properties:{success:{const:true}},required:['success'],additionalProperties:false};
 const payload={type:'object' as const,properties:{baseUrl:{type:'string' as const,minLength:1,maxLength:2048},model:{type:'string' as const,minLength:1,maxLength:512},keyId:{type:'string' as const,minLength:1,maxLength:256}},required:['baseUrl','model','keyId'],additionalProperties:false};
 const variants=base.response.variants.map(v=>v.statusCode==='200'?{...v,content:[{mediaType:'application/json',schema,sourceFile:`src/app${id.slice(id.indexOf(' ')+1)}/route.ts`}]}:v);if(!variants.some(v=>v.statusCode==='200'))throw Error('missing success response');
 return {...base,request:{...base.request,pathSchema:{type:'object',properties:{},additionalProperties:false},pathParameters:[],querySchema:{type:'object',properties:{},additionalProperties:false},parameters:[],body:post?{required:true,mediaType:'application/json',schema:payload,contentVariants:[{mediaType:'application/json',schema:payload}]}:null},auth:{domain:'management',specificationAlternatives:base.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'management',localOnly:true,handlerGuard:'requireManagementAuth',bootstrap:'none',alternatives:[{kind:'dashboard-session'}]}},response:{...base.response,mediaType:'application/json',schema,variants},secrets:{inputFields:[],outputFields:[]},sideEffect:post?'mutation':'destructive',pagination:{mode:'none',parameters:[]},streaming:{mode:'json',framing:'application/json'},confirmation:{required:true,reason:'This changes local CLI configuration and may create backups.'},retry:{allowed:false,maxAttempts:1,statusCodes:[]},reconciliation:null,mutationSafety:{preflight:{kind:'not-applicable',sourceReason:'No single status read settles file, backup, key selection and best-effort database effects.'},reconciliation:{kind:'unknown'},settlement:{responseComplete:{statusCodes:[]},definiteRejection:null}}};
}
