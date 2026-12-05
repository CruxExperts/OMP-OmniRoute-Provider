import {expect,test} from 'bun:test';
import {verifyFreshCliExtras} from '../scripts/cli-settings-extra-fresh.ts';
import {CLI_EXTRA_IDS} from '../src/admin/source-cli-settings-extra.ts';
test('fresh replay rejects incomplete or duplicated siblings before dispatch',()=>{
 expect(verifyFreshCliExtras([],process.cwd())).toBe(0);
 expect(()=>verifyFreshCliExtras([{operationId:CLI_EXTRA_IDS[0],status:'verified'}],process.cwd())).toThrow();
 expect(()=>verifyFreshCliExtras(Array.from({length:6},()=>({operationId:CLI_EXTRA_IDS[0],status:'verified'})),process.cwd())).toThrow();
});
