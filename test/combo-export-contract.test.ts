import {expect,test} from 'bun:test';
import {operationContractTemplate} from '../scripts/generate-contracts.ts';
import {getOperation,projectResponse} from '../src/admin/registry.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
import {COMBO_EXPORT_BLOB,COMBO_EXPORT_ID,COMBO_EXPORT_SHA256,comboExportContract} from '../src/admin/source-combo-export.ts';
import {fixtureRegistry} from './fixtures/admin-qualification.fixture.ts';

test('pinned export contract projects useful portable fields while dropping credentials and local identifiers',()=>{
 const base=getOperation(COMBO_EXPORT_ID)!;expect(base.source).toMatchObject({sha256:COMBO_EXPORT_SHA256,gitBlobSha:COMBO_EXPORT_BLOB});
 const contract=comboExportContract(operationContractTemplate(COMBO_EXPORT_ID) as unknown as OperationSourceContract);
 const descriptor={...base,...contract,mediaType:{request:null,response:'application/json'},coverage:{status:'invokable' as const,adapterId:'typed.fixture.combo-export',reason:null}};
 const body={_meta:{version:'omniroute-combos-v1',exportedAt:'2026-01-01T00:00:00.000Z'},combos:[{name:'fixture-visible',models:[{kind:'model',model:'fixture/chat',id:'fixture-local-id',connectionId:'fixture-local-ref'}],config:{apiKey:'fixture-private-marker',timeoutMs:5000}}]};
 const projected=projectResponse(descriptor,body);expect(projected).toMatchObject({_meta:{version:'omniroute-combos-v1'},combos:[{name:'fixture-visible',models:[{model:'fixture/chat'}],config:{timeoutMs:5000}}]});expect(JSON.stringify(projected)).not.toContain('fixture-private-marker');expect(JSON.stringify(projected)).not.toContain('fixture-local-ref');expect(JSON.stringify(projected)).not.toContain('fixture-local-id');
 const adapter=fixtureRegistry([descriptor]).require(COMBO_EXPORT_ID);expect(adapter.project(body)).toEqual(projected);expect(contract.sideEffect).toBe('lifecycle');expect(contract.confirmation.required).toBe(true);expect(contract.retry.allowed).toBe(false);expect(contract.mutationSafety?.reconciliation.kind).toBe('unknown');
});
