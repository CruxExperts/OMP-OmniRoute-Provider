/** Destination is checked before the active inference credential is accessed. */
import {validateEndpoint} from '../config.ts';
import type {DiscoveryBinding} from '../health.ts';
import {OMP_ROLES} from './source-omp-mutations.ts';
export function assertOmpMutationBody(endpoint:string,body:unknown):asserts body is {baseUrl:string;roles?:Record<string,string|null>}{
 try{
  if(!body||typeof body!=='object'||Array.isArray(body))throw Error();const b=body as Record<string,unknown>;
  if(Object.keys(b).some(k=>!['baseUrl','roles'].includes(k))||typeof b.baseUrl!=='string')throw Error();
  const trusted=validateEndpoint(endpoint),selected=validateEndpoint(b.baseUrl);if(trusted!==selected)throw Error();const active=new URL(endpoint),candidate=new URL(b.baseUrl),canonical=new URL(trusted),prefix=canonical.pathname.replace(/\/$/,'');
  if(active.pathname.replace(/\/$/,'')!==prefix||![prefix||'/',`${prefix}/v1`].includes(candidate.pathname.replace(/\/$/,'')||'/'))throw Error();
  if(b.roles!==undefined){if(!b.roles||typeof b.roles!=='object'||Array.isArray(b.roles))throw Error();for(const [role,value] of Object.entries(b.roles)){if(!OMP_ROLES.includes(role as typeof OMP_ROLES[number])||!(value===null||(typeof value==='string'&&value.length<=256&&!/[\u0000-\u001f\u007f]/.test(value))))throw Error();}}
 }catch{throw Error('invalid OMP configuration destination or roles');}
}
export function prepareOmpMutation(endpoint:string,body:unknown,resolveBinding:()=>DiscoveryBinding|undefined,resolveSignal:()=>AbortSignal|undefined){
 assertOmpMutationBody(endpoint,body);const binding=resolveBinding(),signal=resolveSignal();if(!binding||binding.endpoint!==endpoint||typeof binding.credential!=='string'||!binding.credential.trim()||!signal||signal.aborted)throw Error('active inference credential is unavailable');
 const isCurrent=()=>resolveBinding()===binding&&resolveSignal()===signal&&!signal.aborted;
 return {body:{...body,apiKey:binding.credential},signal,isCurrent};
}
