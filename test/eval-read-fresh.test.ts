import {expect,test} from 'bun:test';
import {verifyFreshEvalRead} from '../scripts/eval-read-fresh.ts';
import {EVAL_READ_IDENTITIES} from '../src/admin/source-eval-reads.ts';
test('fresh evaluation gate rejects incomplete and duplicate cohorts before replay',()=>{const ids=Object.keys(EVAL_READ_IDENTITIES);expect(verifyFreshEvalRead([],process.cwd())).toBe(0);expect(()=>verifyFreshEvalRead([{operationId:ids[0],status:'verified'}],process.cwd())).toThrow('Incomplete');expect(()=>verifyFreshEvalRead([...ids.map(operationId=>({operationId,status:'verified'})),{operationId:ids[0],status:'verified'}],process.cwd())).toThrow('Incomplete');});
