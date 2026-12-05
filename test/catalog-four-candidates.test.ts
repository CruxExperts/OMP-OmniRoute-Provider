import {afterAll,expect,test} from 'bun:test';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {operationContractTemplate,operationEvidenceBinding,outcomeArtifactPath,testCaseSourceHash,testOutcomeHash} from '../scripts/generate-contracts.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
import {CATALOG_FOUR_INGRESS,CATALOG_FOUR_NATIVE,validateCatalogFourReferences} from '../scripts/catalog-four-evidence.ts';
import {getOperation,projectResponse} from '../src/admin/registry.ts';
import {CATALOG_FOUR_IDS,catalogFourContract} from '../src/admin/source-catalog-four.ts';
import {catalogFixtureSourceRoot,catalogHarness} from './fixtures/v1-catalog/route-harness.ts';
const root=catalogFixtureSourceRoot(),seen=new Map<string,unknown>();
afterAll(()=>{if(seen.size!==CATALOG_FOUR_IDS.length)return;const testId='test/catalog-four-candidates.test.ts',caseSha256=testCaseSourceHash(testId);
 for(const id of CATALOG_FOUR_IDS){const contract=catalogFourContract(id,operationContractTemplate(id) as unknown as OperationSourceContract),binding=operationEvidenceBinding(id,contract),artifact=outcomeArtifactPath(id);mkdirSync(resolve(artifact,'..'),{recursive:true,mode:0o700});writeFileSync(resolve(artifact),`${canonicalizeJson({operationId:id,testId,caseSha256,binding,observation:seen.get(id)})}\n`,{mode:0o600});testOutcomeHash(id,testId,caseSha256,binding,contract,artifact);const effect={artifact:`provenance/qualification/catalog-four-fault-native-${CATALOG_FOUR_NATIVE}.json`,sha256:CATALOG_FOUR_NATIVE},ingress={artifact:`provenance/qualification/ingress-${CATALOG_FOUR_INGRESS}.json`,sha256:CATALOG_FOUR_INGRESS};validateCatalogFourReferences(effect,ingress,id,binding,artifact,process.cwd());expect(()=>validateCatalogFourReferences(effect,{...ingress,sha256:'0'.repeat(64)},id,binding,artifact,process.cwd())).toThrow();}
});
for(const id of CATALOG_FOUR_IDS)test.skipIf(!root)(`${id} uses its pinned handler and bounded projection`,async()=>{
 const h=catalogHarness(root!),isPost=id.startsWith('POST '),query=id.endsWith('/query'),detail=id.endsWith('/{model}');
 const route=h.load(detail?'models/[...model]/route.ts':query?'models/query/route.ts':'models/route.ts');
 if(query&&!isPost)h.addQueryModel();
 const url=detail?'/api/v1/models/fixture/chat':id.slice(id.indexOf(' ')+1),request=new Request('http://fixture.invalid'+url,{method:isPost?'POST':'GET',headers:{authorization:'Bearer fixture-key'},...(isPost?{body:JSON.stringify({kind:'image',limit:1})}:{})});
 const invoke=()=>detail?route.GET(request.clone(),{params:Promise.resolve({model:['fixture','chat']})}):route[isPost?'POST':'GET'](request.clone());const response=await invoke(),repeated=await invoke();
 expect(response.status).toBe(200);const body=await response.json(),base=getOperation(id)!,descriptor={...base,...catalogFourContract(id,base)};
 const projected=detail||query&&!isPost?{found:true}:{modelCount:isPost?1:5};expect(projectResponse(descriptor,body)).toEqual(projected);expect(repeated.status).toBe(200);expect(projectResponse(descriptor,await repeated.json())).toEqual(projected);seen.set(id,{before:projected,after:projected,result:{status:200,body:projected}});
 expect(descriptor.auth.domain).toBe('runtime');expect(descriptor.confirmation.required).toBe(true);expect(descriptor.retry.allowed).toBe(false);
});
