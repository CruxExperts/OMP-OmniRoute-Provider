import {afterAll,expect,test} from 'bun:test';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {canonicalizeJson,getOperation,projectResponse} from '../src/admin/registry.ts';
import {operationContractTemplate,operationEvidenceBinding,outcomeArtifactPath,testCaseSourceHash,testOutcomeHash,validateHealthIngressEvidence} from '../scripts/generate-contracts.ts';
import {v1CatalogContract} from '../src/admin/source-v1-catalog-contracts.ts';
import {V1_HEAD_IDS,V1_HEAD_INGRESS,validateV1CatalogHeadResearch,validateV1HeadReferences} from '../scripts/v1-catalog-head-evidence.ts';
import {V1_CATALOG_NATIVE} from '../scripts/v1-catalog-evidence.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
import {catalogFixtureSourceRoot,catalogHarness} from './fixtures/v1-catalog/route-harness.ts';
import {fixtureRegistry} from './fixtures/admin-qualification.fixture.ts';
const root = catalogFixtureSourceRoot();
const observations=new Map<string,unknown>();
const contract=(id:string)=>v1CatalogContract(id,operationContractTemplate(id) as unknown as OperationSourceContract);
afterAll(()=>{
 if(observations.size!==V1_HEAD_IDS.length)return;
 const testId='test/v1-catalog-head-candidates.test.ts',caseSha256=testCaseSourceHash(testId);
 for(const id of V1_HEAD_IDS){const c=contract(id),binding=operationEvidenceBinding(id,c),artifact=outcomeArtifactPath(id);mkdirSync(resolve(artifact,'..'),{recursive:true,mode:0o700});writeFileSync(resolve(artifact),`${canonicalizeJson({operationId:id,testId,caseSha256,binding,observation:observations.get(id)})}\n`,{mode:0o600});testOutcomeHash(id,testId,caseSha256,binding,c,artifact);const effect={artifact:`provenance/qualification/v1-catalog-native-${V1_CATALOG_NATIVE}.json`,sha256:V1_CATALOG_NATIVE},ingress={artifact:`provenance/qualification/ingress-${V1_HEAD_INGRESS}.json`,sha256:V1_HEAD_INGRESS};validateV1HeadReferences(effect,ingress,id,binding,artifact,process.cwd());validateHealthIngressEvidence(ingress,binding,id,[],{contract:c,directOutcomePath:artifact,nativeReference:effect});expect(()=>validateV1HeadReferences(effect,{...ingress,sha256:'0'.repeat(64)},id,binding,artifact,process.cwd())).toThrow();}
});
for(const [id,route] of [[V1_HEAD_IDS[0],'models/route.ts'],[V1_HEAD_IDS[1],'models/query/route.ts'],[V1_HEAD_IDS[2],'models/[...model]/route.ts']] as const)test.skipIf(!root)(`${id} returns empty 200 without a catalog call`,async()=>{
 validateV1CatalogHeadResearch(process.cwd());const fixture=catalogHarness(root!),handler=fixture.load(route),before=fixture.calls(),response=await handler.HEAD();
 expect(response.status).toBe(200);expect(response.headers.get('content-type')).toBe('application/json');expect(response.body).toBeNull();expect(await response.text()).toBe('');expect(fixture.calls()).toBe(before);
 const base=getOperation(id)!;const candidate={...base,...contract(id),coverage:{status:'invokable' as const,adapterId:'typed.fixture.v1-head',reason:null}};expect(projectResponse(candidate,undefined)).toBeUndefined();expect(()=>projectResponse(candidate,{secret:'fixture-private'})).toThrow();
 const adapter=fixtureRegistry([candidate]).require(id);expect(adapter.project(undefined)).toBeUndefined();expect(()=>adapter.project({fixture:'unexpected'})).toThrow();
 observations.set(id,{before:{catalogCalls:before},after:{catalogCalls:fixture.calls()},result:{status:response.status,body:null}});
});
