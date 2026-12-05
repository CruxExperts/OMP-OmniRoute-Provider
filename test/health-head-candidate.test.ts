import { afterAll, expect, test } from 'bun:test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { canonicalizeJson, getOperation, projectResponse } from '../src/admin/registry.ts';
import { HEALTH_HEAD_ID, healthHeadContract } from '../src/admin/source-health-head.ts';
import type { OperationSourceContract } from '../src/admin/eligibility.ts';
import { operationContractTemplate, operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from '../scripts/generate-contracts.ts';
import { loadPinnedModule } from './fixtures/pinned-handler.fixture.ts';
let observation: unknown;
const contract = () => healthHeadContract(operationContractTemplate(HEALTH_HEAD_ID) as unknown as OperationSourceContract);
afterAll(() => {
 if (!observation) return;
 const testId='test/health-head-candidate.test.ts', caseSha256=testCaseSourceHash(testId), value=contract(), binding=operationEvidenceBinding(HEALTH_HEAD_ID,value), artifact=outcomeArtifactPath(HEALTH_HEAD_ID);
 mkdirSync(resolve(artifact,'..'),{recursive:true,mode:0o700});writeFileSync(resolve(artifact),`${canonicalizeJson({operationId:HEALTH_HEAD_ID,testId,caseSha256,binding,observation})}\n`,{mode:0o600});
 testOutcomeHash(HEALTH_HEAD_ID,testId,caseSha256,binding,value,artifact);
});
test('pinned model-health HEAD returns a bodyless 200 without invoking GET dependencies',async()=>{
 let calls=0;const uncalled=new Proxy({}, {get:()=>()=>{calls++;throw Error('unexpected health dependency call');}});
 const route=loadPinnedModule('src/app/api/v1/models/health/route.ts',name=>name==='next/server'?{NextResponse:Response}:uncalled);
 const response=await (route.HEAD as ()=>Promise<Response>)();expect(response.status).toBe(200);expect(response.body).toBeNull();expect(response.headers.get('content-type')).toBe('application/json');expect(calls).toBe(0);
 const base=getOperation(HEALTH_HEAD_ID)!;const candidate={...base,...contract(),coverage:{status:'invokable' as const,adapterId:'typed.fixture.health-head',reason:null}};
 expect(projectResponse(candidate,undefined)).toBeUndefined();expect(()=>projectResponse(candidate,{unexpected:true})).toThrow();
 observation={before:{dependencyCalls:0},after:{dependencyCalls:calls},result:{status:response.status,body:null}};
});
