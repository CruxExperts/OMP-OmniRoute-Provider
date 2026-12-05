import {expect,test} from 'bun:test';
import {operationContractTemplate,operationEvidenceBinding,outcomeArtifactPath,validateHealthIngressEvidence} from '../scripts/generate-contracts.ts';
import {evalReadContract} from '../src/admin/source-eval-contracts.ts';
import {EVAL_READ_IDENTITIES} from '../src/admin/source-eval-reads.ts';
import {EVAL_READ_NATIVE,EVAL_READ_INGRESS,validateEvalReadResearch,validateEvalReadReferences} from '../scripts/eval-read-evidence.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
test('native, fault and isolated stock receipts bind each evaluation route and reject substitutions',()=>{
 expect(()=>validateEvalReadResearch(process.cwd())).not.toThrow();
 for(const id of Object.keys(EVAL_READ_IDENTITIES)){const contract=evalReadContract(id,operationContractTemplate(id) as unknown as OperationSourceContract),binding=operationEvidenceBinding(id,contract),effect={artifact:`provenance/qualification/eval-read-native-${EVAL_READ_NATIVE}.json`,sha256:EVAL_READ_NATIVE},ingress={artifact:`provenance/qualification/ingress-${EVAL_READ_INGRESS}.json`,sha256:EVAL_READ_INGRESS},outcome=outcomeArtifactPath(id);expect(()=>validateEvalReadReferences(effect,ingress,id,binding,outcome,process.cwd())).not.toThrow();expect(()=>validateHealthIngressEvidence(ingress,binding,id,[],{contract,directOutcomePath:outcome,nativeReference:effect})).not.toThrow();expect(()=>validateEvalReadReferences({...effect,sha256:'0'.repeat(64)},ingress,id,binding,outcome,process.cwd())).toThrow();expect(()=>validateEvalReadReferences(effect,ingress,id,{...binding,sideEffect:'read'},outcome,process.cwd())).toThrow();}
});
