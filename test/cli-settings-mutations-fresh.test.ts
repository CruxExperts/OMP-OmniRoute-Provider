import {expect,test} from 'bun:test';
import {verifyFreshCliMutations} from '../scripts/cli-settings-mutations-fresh.ts';
import {CLI_MUTATION_IDS} from '../src/admin/source-cli-settings-mutations.ts';
test('fresh replay skips absent group and refuses missing or duplicated siblings before dispatch',()=>{
 expect(verifyFreshCliMutations([],process.cwd())).toBe(0);
 expect(()=>verifyFreshCliMutations([{operationId:CLI_MUTATION_IDS[0],status:'verified'}],process.cwd())).toThrow();
 expect(()=>verifyFreshCliMutations(Array.from({length:18},()=>({operationId:CLI_MUTATION_IDS[0],status:'verified'})),process.cwd())).toThrow();
});
