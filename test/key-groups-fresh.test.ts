import {expect,test} from 'bun:test';
import {verifyFreshKeyGroups} from '../scripts/key-groups-fresh.ts';
test('fresh key-group verification rejects incomplete cohorts before replay',()=>{
 expect(verifyFreshKeyGroups([],process.cwd())).toBe(0);
 expect(()=>verifyFreshKeyGroups([{operationId:'GET /api/keys/groups',status:'verified'}],process.cwd())).toThrow('Incomplete key-group qualification');
});
