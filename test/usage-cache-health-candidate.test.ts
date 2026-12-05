import {afterAll,expect,test} from 'bun:test';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {canonicalizeJson,getOperation,projectResponse} from '../src/admin/registry.ts';
import {operationContractTemplate,operationEvidenceBinding,outcomeArtifactPath,testCaseSourceHash,testOutcomeHash} from '../scripts/generate-contracts.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
import {USAGE_CACHE_HEALTH_ID,usageCacheHealthContract,usageCacheHealthIdentity,projectUsageCacheHealth} from '../src/admin/source-usage-cache-health.ts';
import {USAGE_CACHE_HEALTH_INGRESS,USAGE_CACHE_HEALTH_NATIVE,validateUsageCacheHealthReferences,validateUsageCacheHealthResearch} from '../scripts/usage-cache-health-evidence.ts';
let observed:unknown;
const contract=()=>usageCacheHealthContract(USAGE_CACHE_HEALTH_ID,operationContractTemplate(USAGE_CACHE_HEALTH_ID) as unknown as OperationSourceContract);
afterAll(()=>{if(!observed)return;const id=USAGE_CACHE_HEALTH_ID,testId='test/usage-cache-health-candidate.test.ts',caseSha256=testCaseSourceHash(testId),c=contract(),binding=operationEvidenceBinding(id,c),artifact=outcomeArtifactPath(id);mkdirSync(resolve(artifact,'..'),{recursive:true,mode:0o700});writeFileSync(resolve(artifact),`${canonicalizeJson({operationId:id,testId,caseSha256,binding,observation:observed})}\n`,{mode:0o600});testOutcomeHash(id,testId,caseSha256,binding,c,artifact);const effect={artifact:`provenance/qualification/usage-cache-health-native-${USAGE_CACHE_HEALTH_NATIVE}.json`,sha256:USAGE_CACHE_HEALTH_NATIVE},ingress={artifact:`provenance/qualification/ingress-${USAGE_CACHE_HEALTH_INGRESS}.json`,sha256:USAGE_CACHE_HEALTH_INGRESS};validateUsageCacheHealthReferences(effect,ingress,id,binding,artifact,process.cwd());expect(()=>validateUsageCacheHealthReferences(effect,{...ingress,sha256:'0'.repeat(64)},id,binding,artifact,process.cwd())).toThrow();});
test('source-bound native SQLite and stock gateway observations support a useful closed summary',()=>{
 validateUsageCacheHealthResearch(process.cwd());const n=JSON.parse(readFileSync(`provenance/qualification/usage-cache-health-native-${USAGE_CACHE_HEALTH_NATIVE}.json`,'utf8')),base=getOperation(USAGE_CACHE_HEALTH_ID)!,descriptor={...base,...contract()},identity=usageCacheHealthIdentity(USAGE_CACHE_HEALTH_ID)!,source={operationId:USAGE_CACHE_HEALTH_ID,sha256:identity[0],gitBlobSha:identity[1]};
 const cold=n.observations[0].cases.default.projection,warm=n.observations[1].cases.default.projection;expect(projectUsageCacheHealth(source,cold)).toEqual(warm);expect(projectResponse(descriptor,{...cold,byModel:[{model:'fixture-private-model'}],since:'fixture-private-time'})).toEqual(warm);observed={before:cold,after:warm,result:{status:200,body:warm}};
});
