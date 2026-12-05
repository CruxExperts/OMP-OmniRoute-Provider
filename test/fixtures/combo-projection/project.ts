/** Use the production response projector; retain only synthetic fixture facts. */
import {projectResponse,type OperationDescriptor} from '../../../src/admin/registry.ts';
export function projectionFacts(body:unknown,descriptor:OperationDescriptor){
 const projected=projectResponse(descriptor,body) as { _meta?:{version?:unknown};combos?:Array<{name?:unknown;models?:unknown[]}>};
 if(!projected||projected._meta?.version!=='omniroute-combos-v1'||!Array.isArray(projected.combos)||projected.combos.length!==1)throw Error('projection shape');
 const combo=projected.combos[0];if(!combo||combo.name!=='fixture-visible'||!Array.isArray(combo.models))throw Error('projection combo');
 const raw=JSON.stringify(projected),models=JSON.stringify(combo.models);
 return {versionMatched:true,comboCount:projected.combos.length,modelCount:combo.models.length,freePresent:models.includes('fixture-free:free'),paidPresent:models.includes('fixture-paid'),privateDataAbsent:!raw.includes('fixture-private-marker')&&!raw.includes('fixture-hidden')&&!raw.includes('fixture-local-ref')};
}
