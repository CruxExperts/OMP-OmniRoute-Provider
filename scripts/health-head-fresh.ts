/** Fresh stock replay is selected only when health HEAD has an eligibility entry. */
import { HEALTH_HEAD_ID } from '../src/admin/source-health-head.ts';
import { operationEvidenceBinding } from './generate-contracts.ts';
import { validateHealthHeadReferences } from './health-head-evidence.ts';
import { replayHeldBodyless } from '../test/fixtures/held-bodyless/stock/fresh.ts';
function object(value:unknown):Record<string,any>{if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid health HEAD entry');return value as Record<string,any>;}
export function verifyFreshHealthHead(entries:readonly unknown[],root:string):number {
 const selected=entries.map(object).filter(row=>row.operationId===HEALTH_HEAD_ID);
 if(!selected.length)return 0;
 if(selected.length!==1||selected[0]!.status!=='verified')throw Error('Invalid health HEAD entry');
 const row=selected[0]!,binding=operationEvidenceBinding(HEALTH_HEAD_ID,row.contract);
 validateHealthHeadReferences(row.effectEvidence,row.ingressEvidence,HEALTH_HEAD_ID,binding,object(row.test).observedOutcome,root);
 if(replayHeldBodyless(root,'current-health')!==2)throw Error('Invalid health HEAD stock replay');return 1;
}
