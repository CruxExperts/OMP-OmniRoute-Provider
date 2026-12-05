import {expect,test} from 'bun:test';
import {operationContractTemplate,operationEvidenceBinding,outcomeArtifactPath,validateHealthIngressEvidence} from '../scripts/generate-contracts.ts';
import {dbInventoryContract} from '../src/admin/source-db-inventory-contracts.ts';
import {DB_INVENTORY_IDENTITIES} from '../src/admin/source-db-inventory-reads.ts';
import {DB_INVENTORY_NATIVE,DB_INVENTORY_INGRESS,validateDbInventoryResearch,validateDbInventoryReferences} from '../scripts/db-inventory-evidence.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
test('native, fault and isolated stock receipts bind each inventory route and reject substitutions',()=>{
 expect(()=>validateDbInventoryResearch(process.cwd())).not.toThrow();
 for(const id of Object.keys(DB_INVENTORY_IDENTITIES)){const contract=dbInventoryContract(id,operationContractTemplate(id) as unknown as OperationSourceContract),binding=operationEvidenceBinding(id,contract),effect={artifact:`provenance/qualification/db-inventory-native-${DB_INVENTORY_NATIVE}.json`,sha256:DB_INVENTORY_NATIVE},ingress={artifact:`provenance/qualification/ingress-${DB_INVENTORY_INGRESS}.json`,sha256:DB_INVENTORY_INGRESS},outcome=outcomeArtifactPath(id);expect(()=>validateDbInventoryReferences(effect,ingress,id,binding,outcome,process.cwd())).not.toThrow();expect(()=>validateHealthIngressEvidence(ingress,binding,id,[],{contract,directOutcomePath:outcome,nativeReference:effect})).not.toThrow();expect(()=>validateDbInventoryReferences({...effect,sha256:'0'.repeat(64)},ingress,id,binding,outcome,process.cwd())).toThrow();expect(()=>validateDbInventoryReferences(effect,ingress,id,{...binding,sideEffect:'read'},outcome,process.cwd())).toThrow();}
});
