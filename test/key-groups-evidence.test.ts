import { operationRequiresIngressEvidence } from '../src/admin/eligibility.ts';
import {expect,test} from 'bun:test';
import {operationContractTemplate,operationEvidenceBinding,outcomeArtifactPath,validateHealthIngressEvidence} from '../scripts/generate-contracts.ts';
import {keyGroupReadContract} from '../src/admin/source-key-groups-contracts.ts';
import {KEY_GROUP_READ_IDENTITIES} from '../src/admin/source-key-groups-reads.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
import {KEY_GROUP_NATIVE,KEY_GROUP_INGRESS,validateKeyGroupsResearch,validateKeyGroupsReferences} from '../scripts/key-groups-evidence.ts';
test('retained native, storage-fault and isolated stock observations bind the exact inputs',()=>{
 expect(()=>validateKeyGroupsResearch(process.cwd())).not.toThrow();
 for(const id of Object.keys(KEY_GROUP_READ_IDENTITIES)){
  const contract=keyGroupReadContract(id,operationContractTemplate(id) as unknown as OperationSourceContract),binding=operationEvidenceBinding(id,contract),effect={artifact:`provenance/qualification/key-groups-native-${KEY_GROUP_NATIVE}.json`,sha256:KEY_GROUP_NATIVE},ingress={artifact:`provenance/qualification/ingress-${KEY_GROUP_INGRESS}.json`,sha256:KEY_GROUP_INGRESS};
  expect(()=>validateKeyGroupsReferences(effect,ingress,id,binding,outcomeArtifactPath(id),process.cwd())).not.toThrow();
  expect(()=>validateHealthIngressEvidence(ingress,binding,id,[],{contract,directOutcomePath:outcomeArtifactPath(id),nativeReference:effect})).not.toThrow();
  expect(()=>validateHealthIngressEvidence({...ingress,sha256:'0'.repeat(64)},binding,id,[],{contract,directOutcomePath:outcomeArtifactPath(id),nativeReference:effect})).toThrow();
  expect(()=>validateKeyGroupsReferences({...effect,sha256:'0'.repeat(64)},ingress,id,binding,outcomeArtifactPath(id),process.cwd())).toThrow();
  expect(()=>validateKeyGroupsReferences(effect,ingress,id,{...binding,sideEffect:'read'},outcomeArtifactPath(id),process.cwd())).toThrow();
  expect(()=>validateKeyGroupsReferences(effect,ingress,id,binding,'../unowned.json',process.cwd())).toThrow();
 }
});

test('every key-group read requires its independently observed HTTP result', () => {
  for (const id of Object.keys(KEY_GROUP_READ_IDENTITIES)) {
    expect(operationRequiresIngressEvidence(id)).toBe(true);
  }
  expect(operationRequiresIngressEvidence('GET /api/keys/groups/unregistered')).toBe(false);
});
