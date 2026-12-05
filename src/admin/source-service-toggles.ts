/** Exact pinned service setting operations. These do not start services. */
import type { OperationSourceContract } from './eligibility.ts';
export const SERVICE_TOGGLE_IDENTITIES: Readonly<Record<string,readonly [string,string]>> = {
  "POST /api/services/9router/auto-restart-adopted": [
    "e472234f85418f44381e10988c8b5e293369512ff6172fae70f8b449324ff3f3",
    "65b82ff9d40d49afec2c6bc705fa322887521586"
  ],
  "POST /api/services/9router/auto-start": [
    "6c12c9c3b262e263a727fbd916626a8313956aff780121c99f4474b60b614736",
    "f423ee173e1d00a8ea95f0903b320a873ba6c543"
  ],
  "POST /api/services/bifrost/auto-restart-adopted": [
    "8be28cabc57acf8973288b7eca82024441fe5f52cb4af66d1b40c9517725928a",
    "8ac28e7763989884bfefc0f35b408f30e7ac37db"
  ],
  "POST /api/services/bifrost/auto-start": [
    "a81cf0e82ab17bde519beb3aea962d66e6576976b1bf812886639b875ee8e17a",
    "3123f6cb1392084663f95ccc44a3d6263f6d87a6"
  ],
  "POST /api/services/cliproxy/auto-restart-adopted": [
    "5c437cf92bc3cae858c978fe104f6a13ad0b4ac5113f58127e8f1fef856ff064",
    "9ebbbe39decfd5493078c768dd75e1f1c05eb4d7"
  ],
  "POST /api/services/cliproxy/auto-start": [
    "a00ca53df462868e9b5bf60152b39e7d995d3ae3504864be5486bd563e087701",
    "3656352e3b0f6b1c843a3c2f598c974189d64b7a"
  ],
  "POST /api/services/dario/auto-restart-adopted": [
    "cd78f25e71599707afec7df4554299facbe28ba44db01c354d24d8e0629e7412",
    "b1d90b54b10c8444769684d3e7975d072c52d17a"
  ],
  "POST /api/services/dario/auto-start": [
    "5bec98b68945e1870455fda9ca9af92d06493c45554485c185bc70972a6fe3c9",
    "7a4b575e13f7fdb17c09fd2ea62756b4a7afdf28"
  ],
  "POST /api/services/llmlingua/auto-restart-adopted": [
    "7ed3381b476f6262ff595fbf93e82873b3c482e292c6487d1328712f8d60e396",
    "6336da50c2a76197648aca86207c4ce88d320f99"
  ],
  "POST /api/services/llmlingua/auto-start": [
    "00fae226db43415469d757d0130b3e5b1e5bc686f1e58900f83e94a02f4690cf",
    "b5b969b9804cdbda4d1cd060d948e2900bdf14fd"
  ],
  "POST /api/services/mux/auto-restart-adopted": [
    "4cc1c58295e9f45774e5f718cadd8a7d9ec6b9f1ca5a209fb2e3215d6ef794f9",
    "8c78e3f57088a5b24b3b2e4452a3f2832be1736e"
  ],
  "POST /api/services/mux/auto-start": [
    "3d26258202b3f9eb91819ba84272e3114a5250439dadd81172a97d1cc2546fa0",
    "1feb460178b3ebeb765b5da85c1f6e0bd7ccecf3"
  ],
  "POST /api/services/openwa/auto-restart-adopted": [
    "dd080f2283bbab80cc3792221de0cf8c361c7d0ed77de0ad8ecbe0e30cc0cd81",
    "cb605a9ebc7b6bd684dba893101eb0c0aae3d926"
  ],
  "POST /api/services/openwa/auto-start": [
    "1106bebd74ae339423034a8060b6beb18b88736b0f975e39580f57cd861588ed",
    "1c7a51dee547d1fdf38fdaab269c2bb6b0c37e9b"
  ],
  "POST /api/services/singbox/auto-restart-adopted": [
    "dfa3077f6b9aa7a775d1fc063cd85f3e504342e685637179b5444c067d1c2ece",
    "b12d8c75e5cae47b3536216578c58ab3c6044db5"
  ],
  "POST /api/services/singbox/auto-start": [
    "47d667fc5996db43aef31756f079b01936978435bec412ac4e7225d5cd06d87e",
    "c5d8ab5af9f4c19f552783dc5d31ffb58dcef357"
  ]
};
export const serviceToggleIdentity=(id:string)=>Object.hasOwn(SERVICE_TOGGLE_IDENTITIES,id)?SERVICE_TOGGLE_IDENTITIES[id]:undefined;
export function serviceToggleResponse(id:string):OperationSourceContract['response'] {
 if(!serviceToggleIdentity(id))throw Error('unreviewed service setting');
 const source=`src/app${id.slice(5)}/route.ts`;
 const variants=[{statusCode:'204',body:'empty' as const,content:[],headers:{},sourceFiles:[source]},
  ...['400','500'].map(statusCode=>({statusCode,content:[{mediaType:'application/json',schema:null,sourceFile:source}],headers:{},sourceFiles:[source]})),
  ...['401','403','503'].map(statusCode=>({statusCode,content:[{mediaType:'application/json',schema:null,sourceFile:'src/server/authz/pipeline.ts'}],headers:{}}))];
 return {statusCodes:variants.map(v=>v.statusCode),mediaType:null,schema:null,variants};
}
export function serviceToggleContract(id:string,base:OperationSourceContract):OperationSourceContract {
 if(!serviceToggleIdentity(id))throw Error('unreviewed service setting');
 const schema={type:'object' as const,properties:{enabled:{type:'boolean' as const}},required:['enabled'],additionalProperties:false};
 return {...base,request:{...base.request,body:{required:true,mediaType:'application/json',schema,contentVariants:[{mediaType:'application/json',schema}]}},
  auth:{domain:'management',specificationAlternatives:base.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'management',localOnly:false,handlerGuard:'none',bootstrap:'none',alternatives:[{kind:'dashboard-session'}]}},
  response:serviceToggleResponse(id),secrets:{inputFields:[],outputFields:[]},sideEffect:'mutation',pagination:{mode:'none',parameters:[]},streaming:{mode:'json',framing:'empty'},
  confirmation:{required:true,reason:'Changes a service setting; a 204 can also mean the service row was absent.'},retry:{allowed:false,maxAttempts:1,statusCodes:[]},reconciliation:null,
  mutationSafety:{preflight:{kind:'not-applicable',sourceReason:'No qualified read can settle whether the service row exists or was changed.'},reconciliation:{kind:'unknown'},settlement:{responseComplete:{statusCodes:[]},definiteRejection:null}}};
}
