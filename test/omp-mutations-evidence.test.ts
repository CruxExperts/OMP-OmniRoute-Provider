import {expect,test} from 'bun:test';
import {validateOmpMutationResearch} from '../scripts/omp-mutations-evidence.ts';
test('paired OMP mutation receipt includes partial writes and recovery',()=>{expect(validateOmpMutationResearch(process.cwd())).toEqual({operations:2,status:'held'});});
