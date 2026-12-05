import {expect,test} from 'bun:test';
import {verifyFreshOmpMutations} from '../scripts/omp-mutations-fresh.ts';
import {OMP_MUTATION_IDS} from '../src/admin/source-omp-mutations.ts';
test('fresh replay rejects incomplete or duplicated siblings before dispatch',()=>{
 expect(verifyFreshOmpMutations([],process.cwd())).toBe(0);
 expect(()=>verifyFreshOmpMutations([{operationId:OMP_MUTATION_IDS[0],status:'verified'}],process.cwd())).toThrow();
 expect(()=>verifyFreshOmpMutations(Array.from({length:2},()=>({operationId:OMP_MUTATION_IDS[0],status:'verified'})),process.cwd())).toThrow();
});
