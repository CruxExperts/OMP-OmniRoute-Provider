import {expect,test} from 'bun:test';
import {projectV1Catalog,V1_CATALOG_IDENTITIES} from '../src/admin/source-v1-catalog-reads.ts';
for(const [id,[sha256,gitBlobSha]] of Object.entries(V1_CATALOG_IDENTITIES))test(`${id} returns a bounded source-bound projection`,()=>{
 const identity={operationId:id,sha256,gitBlobSha};
 const head=id.startsWith('HEAD '),single=id==='GET /api/v1/models/{model}'||id==='GET /api/v1/models/query';
 const body=head?undefined:single?{object:'model',id:'private-fixture-model',apiKey:'private-fixture-token'}:{object:'list',data:[{id:'private-fixture-model',apiKey:'private-fixture-token'}]};
 expect(projectV1Catalog(identity,body)).toEqual(head?undefined:single?{found:true}:{modelCount:1});
 expect(()=>projectV1Catalog({...identity,sha256:'0'.repeat(64)},body)).toThrow();
 if(!head)expect(()=>projectV1Catalog(identity,{})).toThrow();
});

test('candidate contracts retain the source auth and enforce lifecycle settlement', async()=>{
 const {getOperation,getOperationRegistry,OperationRegistry}=await import('../src/admin/registry.ts');
 const emptyRegistry=new OperationRegistry(undefined,{records:[]});
 const {v1CatalogContract}=await import('../src/admin/source-v1-catalog-contracts.ts');
 const {operationRequiresEffectEvidence,operationRequiresIngressEvidence}=await import('../src/admin/eligibility.ts');
 for(const id of Object.keys(V1_CATALOG_IDENTITIES)){
  expect(emptyRegistry.getEligibility(id).status).toBe('unavailable');
  if(['GET /api/v1/models','GET /api/v1/models/query','POST /api/v1/models/query','GET /api/v1/models/{model}'].includes(id))expect(getOperationRegistry().getEligibility(id).status).toBe('unavailable');
  expect(operationRequiresEffectEvidence(id)).toBe(true);expect(operationRequiresIngressEvidence(id)).toBe(true);
  const base=getOperation(id);expect(base).toBeDefined();const identity=V1_CATALOG_IDENTITIES[id]!;expect(base!.source).toMatchObject({sha256:identity[0],gitBlobSha:identity[1]});const contract=v1CatalogContract(id,base!);
  if(id.startsWith('HEAD ')||['GET /api/v1/embeddings','GET /api/v1/multimodal-embeddings','GET /api/v1/images/generations','GET /api/v1/music/generations','GET /api/v1/videos/generations'].includes(id)){expect(contract.auth.domain).toBe('runtime');expect(contract.auth.sourcePolicy.status).toBe('qualified');}else expect(contract.auth).toEqual(base!.auth);expect(contract.sideEffect).toBe('lifecycle');
  expect(contract.retry.allowed).toBe(false);expect(contract.mutationSafety?.reconciliation.kind).toBe('unknown');
 }
});

test('normal response projection applies the candidate catalog contract', async()=>{
 const {getOperation,projectResponse}=await import('../src/admin/registry.ts');
 const {v1CatalogContract}=await import('../src/admin/source-v1-catalog-contracts.ts');
 for(const id of Object.keys(V1_CATALOG_IDENTITIES)){
  if(id.startsWith('HEAD '))continue;
  const base=getOperation(id)!;const contract=v1CatalogContract(id,base);
  const descriptor={...base,...contract};
  const single=id==='GET /api/v1/models/query'||id==='GET /api/v1/models/{model}';
  const input=single?{object:'model',id:'fixture-private-id'}:{object:'list',data:[{id:'fixture-private-id',apiKey:'fixture-private-secret'}]};
  expect(projectResponse(descriptor,input)).toEqual(single?{found:true}:{modelCount:1});
 }
});
