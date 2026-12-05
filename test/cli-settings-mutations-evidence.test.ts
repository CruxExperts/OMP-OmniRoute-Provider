import {expect,test} from 'bun:test';
import {validateCliMutationResearch} from '../scripts/cli-settings-mutations-evidence.ts';
test('paired CLI mutation evidence binds isolated source and stock observations',()=>{expect(validateCliMutationResearch(process.cwd())).toEqual({operations:18,status:'held'});});
