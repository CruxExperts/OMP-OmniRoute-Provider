/** Closed, source-bound status projections. Runtime version checks may use network or spawn npm. */
import type {OperationSourceContract} from './eligibility.ts';
export const SERVICE_STATUS_IDENTITIES: Readonly<Record<string,readonly [string,string]>> = {
  "GET /api/services/bifrost/status": [
    "2017c628c3aafd0dbb0fc5ebb079723a2ce23350685eb3b74a4911cca5363aba",
    "dd974b3911fb867fedd7a474322038e57f8ec2b7"
  ],
  "GET /api/services/cliproxy/status": [
    "bf7a54a48b5b08b81d166bde1f1ad228591fd295a38806ab7a64cba8f05d4fab",
    "81aefe613864d5992ba823008cb93f0221b2a0b4"
  ],
  "GET /api/services/dario/status": [
    "a6de537eb8a990c76539467d614f6790eedea8f21d4905469c84346bee4f6cf4",
    "188312618c6b4ad3de7128ffef81ecb9f6b00a2f"
  ],
  "GET /api/services/llmlingua/status": [
    "56d1ef56dcd384dcb47833991cc104c76a1134b58af378e752ff6582d5f3fd3e",
    "8c537dddbac816ed53bb6866861cc14186a89f04"
  ],
  "GET /api/services/mux/status": [
    "ee26322a3b4dddd2be38336076dc0e9edf74fbba152472451f35511800dbce4c",
    "14f5b9b6613e988875f732e3bf47668af35915dd"
  ],
  "GET /api/services/openwa/status": [
    "6ae9313f40c9ffa7191e1aafd7b24b9b58414b3e186608cc514276efa727bd8d",
    "3ef584c8976c21600cf2a88cb8449a43ac0bde45"
  ],
  "GET /api/services/singbox/status": [
    "9d9139dbd395589cbc2d7480f348145d5a97b64e13c1f28b68708c17041a0f1c",
    "ab4a28a94b9997c55bb8bc4aace7bbb1fb4d396e"
  ]
};
export const serviceStatusIdentity=(id:string)=>Object.hasOwn(SERVICE_STATUS_IDENTITIES,id)?SERVICE_STATUS_IDENTITIES[id]:undefined;
export function projectServiceStatus(identity:{operationId:string;sha256:string;gitBlobSha:string},body:unknown){
 const expected=serviceStatusIdentity(identity.operationId);if(!expected||expected[0]!==identity.sha256||expected[1]!==identity.gitBlobSha)throw Error('unreviewed service status');
 if(!body||typeof body!=='object'||Array.isArray(body))throw Error('invalid service status');
 const row=body as Record<string,unknown>,states=['unknown','not_installed','stopped','starting','running','stopping','error'],health=['unknown','healthy','unhealthy'];
 if(typeof row.state!=='string'||!states.includes(row.state)||typeof row.health!=='string'||!health.includes(row.health)||typeof row.autoStart!=='boolean'||typeof row.autoRestartAdopted!=='boolean'||typeof row.adopted!=='boolean'||typeof row.updateAvailable!=='boolean')throw Error('invalid service status');
 return {state:row.state,health:row.health,autoStart:row.autoStart,autoRestartAdopted:row.autoRestartAdopted,adopted:row.adopted,updateAvailable:row.updateAvailable};
}
export function serviceStatusContract(id:string,base:OperationSourceContract):OperationSourceContract{
 if(!serviceStatusIdentity(id))throw Error('unreviewed service status');
 const schema={type:'object' as const,properties:{state:{type:'string' as const,enum:['unknown','not_installed','stopped','starting','running','stopping','error']},health:{type:'string' as const,enum:['unknown','healthy','unhealthy']},autoStart:{type:'boolean' as const},autoRestartAdopted:{type:'boolean' as const},adopted:{type:'boolean' as const},updateAvailable:{type:'boolean' as const}},required:['state','health','autoStart','autoRestartAdopted','adopted','updateAvailable'],additionalProperties:false};
 const source=`src/app${id.slice(4)}/route.ts`,variants=[{statusCode:'200',content:[{mediaType:'application/json',schema,sourceFile:source}],headers:{},sourceFiles:[source]},...['500'].map(statusCode=>({statusCode,content:[{mediaType:'application/json',schema:null,sourceFile:source}],headers:{},sourceFiles:[source]})),...['401','403','503'].map(statusCode=>({statusCode,content:[{mediaType:'application/json',schema:null,sourceFile:'src/server/authz/pipeline.ts'}],headers:{}}))];
 return {...base,request:{...base.request,pathSchema:{type:'object',properties:{},additionalProperties:false},pathParameters:[],querySchema:{type:'object',properties:{},additionalProperties:false},parameters:[],body:null},auth:{domain:'management',specificationAlternatives:base.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'management',localOnly:id!=='GET /api/services/cliproxy/status',handlerGuard:'none',bootstrap:'none',alternatives:[{kind:'dashboard-session'}]}},response:{statusCodes:variants.map(v=>v.statusCode),mediaType:'application/json',schema,variants},secrets:{inputFields:[],outputFields:[]},sideEffect:'lifecycle',pagination:{mode:'none',parameters:[]},streaming:{mode:'json',framing:'application/json'},confirmation:{required:true,reason:'Status can initialize local storage and check versions; checks may run npm or use network and can take time.'},retry:{allowed:false,maxAttempts:1,statusCodes:[]},reconciliation:null,mutationSafety:{preflight:{kind:'not-applicable',sourceReason:'No independent read settles initialization or version probes.'},reconciliation:{kind:'unknown'},settlement:{responseComplete:{statusCodes:[]},definiteRejection:null}}};
}
