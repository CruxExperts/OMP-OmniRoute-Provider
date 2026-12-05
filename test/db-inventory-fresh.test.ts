import {expect,test} from 'bun:test';
import {verifyFreshDbInventory} from '../scripts/db-inventory-fresh.ts';
import {DB_INVENTORY_IDENTITIES} from '../src/admin/source-db-inventory-reads.ts';
test('fresh inventory gate rejects incomplete and duplicate cohorts before replay',()=>{const ids=Object.keys(DB_INVENTORY_IDENTITIES);expect(verifyFreshDbInventory([],process.cwd())).toBe(0);expect(()=>verifyFreshDbInventory([{operationId:ids[0],status:'verified'}],process.cwd())).toThrow('Incomplete');expect(()=>verifyFreshDbInventory([...ids.map(operationId=>({operationId,status:'verified'})),{operationId:ids[0],status:'verified'}],process.cwd())).toThrow('Incomplete');});
