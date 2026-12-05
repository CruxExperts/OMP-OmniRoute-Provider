import { requiredOmaScope } from './authorization-policy.ts';
import type { OperationSourceContract } from './eligibility.ts';
import { gamificationReadIdentity } from './source-gamification-reads.ts';

/** Confirmation remains required for cold initialization and badge seeding. */
export function gamificationReadContract(id:string,base:OperationSourceContract):OperationSourceContract {
 if(!gamificationReadIdentity(id))throw Error('unreviewed gamification read');
 const number={type:'integer' as const,minimum:0,maximum:4294967295};
 const properties=id.endsWith('/level')?{totalXp:number,currentLevel:number,currentStreak:number,longestStreak:number}:{count:number};
 const schema={type:'object' as const,properties,required:Object.keys(properties),additionalProperties:false};
 return {...base,auth:{domain:'management',specificationAlternatives:base.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'management',localOnly:false,handlerGuard:'requireManagementAuth',bootstrap:'none',alternatives:[{kind:'management-api-key',anyOf:['manage','admin']},{kind:'dashboard-session'},{kind:'auth-disabled',when:'central-and-handler-auth-not-required'},{kind:'oma-access-token',minimumScope:requiredOmaScope('GET',id.slice(4))},{kind:'trusted-local',loopbackOnly:true}]}},response:{...base.response,schema},secrets:{inputFields:[],outputFields:[]},sideEffect:'lifecycle',pagination:{mode:'none',parameters:[]},streaming:{mode:'json',framing:'application/json'},confirmation:{required:true,reason:id.endsWith('/badges')?'A cold read initializes the database and may seed built-in badges.':'A cold read can initialize the database.'},retry:{allowed:false,maxAttempts:1,statusCodes:[]},reconciliation:null,mutationSafety:{preflight:{kind:'not-applicable',sourceReason:'No independent read settles initialization or badge seeding.'},reconciliation:{kind:'unknown'},settlement:{responseComplete:{statusCodes:[]},definiteRejection:null}}};
}
