import {expect,test} from 'bun:test';
import {getOperation,projectResponse} from '../src/admin/registry.ts';
import {operationContractTemplate,operationEvidenceBinding} from '../scripts/generate-contracts.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
import {QUOTA_GROUPS_ID,quotaGroupsContract,quotaGroupsIdentity,projectQuotaGroups} from '../src/admin/source-quota-groups.ts';
test('quota groups projection is source-bound and removes unreviewed fields',()=>{
 const id=QUOTA_GROUPS_ID,identity=quotaGroupsIdentity(id)!,source={operationId:id,sha256:identity[0],gitBlobSha:identity[1]},input={groups:[{id:'one',name:'Group',createdAt:'date',token:'fixture-private'}]},expected={groups:[{id:'one',name:'Group',createdAt:'date'}]};expect(projectQuotaGroups(source,input)).toEqual(expected);expect(()=>projectQuotaGroups({...source,sha256:'0'.repeat(64)},input)).toThrow();expect(()=>projectQuotaGroups(source,{groups:[{id:'one'}]})).toThrow();const base=getOperation(id)!,contract=quotaGroupsContract(id,base);expect(projectResponse({...base,...contract},input)).toEqual(expected);
});

test('quota groups contract is fixed to the reviewed input and retry behavior',()=>{const c=quotaGroupsContract(QUOTA_GROUPS_ID,operationContractTemplate(QUOTA_GROUPS_ID) as unknown as OperationSourceContract);expect(()=>operationEvidenceBinding(QUOTA_GROUPS_ID,c)).not.toThrow();expect(()=>operationEvidenceBinding(QUOTA_GROUPS_ID,{...c,retry:{allowed:true,maxAttempts:2,statusCodes:[500]}})).toThrow();expect(()=>quotaGroupsContract('GET /api/quota/groups/other',c)).toThrow();});
