import './specialty-five-executor.test.ts';
import {afterAll,expect,test} from 'bun:test';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {canonicalizeJson,getOperation,projectResponse} from '../src/admin/registry.ts';
import {operationContractTemplate,operationEvidenceBinding,outcomeArtifactPath,testCaseSourceHash,testOutcomeHash,validateHealthIngressEvidence} from '../scripts/generate-contracts.ts';
import {v1CatalogContract} from '../src/admin/source-v1-catalog-contracts.ts';
import {SPECIALTY_FIVE_IDS} from '../src/admin/source-specialty-five.ts';
import {SPECIALTY_FIVE_INGRESS,SPECIALTY_FIVE_NATIVE,validateSpecialtyFiveReferences,validateSpecialtyFiveResearch} from '../scripts/specialty-five-evidence.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
import {catalogFixtureSourceRoot,catalogHarness} from './fixtures/v1-catalog/route-harness.ts';
import {fixtureRegistry} from './fixtures/admin-qualification.fixture.ts';
const sourceRoot = catalogFixtureSourceRoot();
const seen=new Map<string,unknown>();
const contract=(id:string)=>v1CatalogContract(id,operationContractTemplate(id) as unknown as OperationSourceContract);
afterAll(()=>{if(seen.size!==SPECIALTY_FIVE_IDS.length)return;const testId='test/specialty-five-candidates.test.ts',caseSha256=testCaseSourceHash(testId);
 for(const id of SPECIALTY_FIVE_IDS){const c=contract(id),binding=operationEvidenceBinding(id,c),artifact=outcomeArtifactPath(id);mkdirSync(resolve(artifact,'..'),{recursive:true,mode:0o700});writeFileSync(resolve(artifact),`${canonicalizeJson({operationId:id,testId,caseSha256,binding,observation:seen.get(id)})}\n`,{mode:0o600});testOutcomeHash(id,testId,caseSha256,binding,c,artifact);const effect={artifact:`provenance/qualification/specialty-five-native-${SPECIALTY_FIVE_NATIVE}.json`,sha256:SPECIALTY_FIVE_NATIVE},ingress={artifact:`provenance/qualification/ingress-${SPECIALTY_FIVE_INGRESS}.json`,sha256:SPECIALTY_FIVE_INGRESS};validateSpecialtyFiveReferences(effect,ingress,id,binding,artifact,process.cwd());validateHealthIngressEvidence(ingress,binding,id,[],{contract:c,directOutcomePath:artifact,nativeReference:effect});expect(()=>validateSpecialtyFiveReferences(effect,{...ingress,sha256:'0'.repeat(64)},id,binding,artifact,process.cwd())).toThrow();}
});
for(const [id,route] of [[SPECIALTY_FIVE_IDS[0],'embeddings'],[SPECIALTY_FIVE_IDS[1],'multimodal-embeddings'],[SPECIALTY_FIVE_IDS[2],'images/generations'],[SPECIALTY_FIVE_IDS[3],'music/generations'],[SPECIALTY_FIVE_IDS[4],'videos/generations']] as const)test.skipIf(!sourceRoot)(`${id} executes its pinned route and closed projection`,async()=>{
 validateSpecialtyFiveResearch(process.cwd());const h=catalogHarness(sourceRoot!),handler=h.load(route+'/route.ts'),response=await handler.GET(new Request('http://fixture.invalid/api/v1/'+route,{headers:{authorization:'Bearer fixture-key'}}));expect(response.status).toBe(200);const body=await response.json();
 const base=getOperation(id)!;const descriptor={...base,...contract(id),coverage:{status:'invokable' as const,adapterId:'typed.fixture.specialty-five',reason:null}};expect(projectResponse(descriptor,body)).toEqual({modelCount:1});const adapter=fixtureRegistry([descriptor]).require(id);expect(adapter.project(body)).toEqual({modelCount:1});expect(()=>adapter.project({object:'list',data:'invalid'})).toThrow();
 seen.set(id,{before:{modelCount:1},after:{modelCount:1},result:{status:200,body:{modelCount:1}}});
});
