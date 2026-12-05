import { operationContractTemplate } from '../../scripts/generate-contracts.ts';
import type { OperationSourceContract } from '../../src/admin/eligibility.ts';
import { getOperation, type OperationDescriptor } from '../../src/admin/registry.ts';
import { gamificationReadContract as contract } from '../../src/admin/source-gamification-contracts.ts';
export type GamificationRead = 'anomalies' | 'badges' | 'badges/earned' | 'level' | 'leaderboard';
export function gamificationReadContract(name:GamificationRead):OperationSourceContract {
 const id=`GET /api/gamification/${name}`;return contract(id,operationContractTemplate(id) as unknown as OperationSourceContract);
}
export function gamificationReadDescriptor(name:GamificationRead):OperationDescriptor {
 const id=`GET /api/gamification/${name}`,original=getOperation(id);if(!original)throw Error(`Missing operation: ${id}`);
 return {...original,...gamificationReadContract(name)};
}
