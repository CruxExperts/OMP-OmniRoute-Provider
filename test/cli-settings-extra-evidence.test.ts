import {expect,test} from 'bun:test';
import {validateCliExtraResearch} from '../scripts/cli-settings-extra-evidence.ts';
import {validateCliMutationResearch} from '../scripts/cli-settings-mutations-evidence.ts';
test('independent extra and prior mutation receipts remain bound',()=>{
 expect(validateCliExtraResearch(process.cwd())).toEqual({operations:6,status:'held'});
 expect(validateCliMutationResearch(process.cwd())).toEqual({operations:18,status:'held'});
});
