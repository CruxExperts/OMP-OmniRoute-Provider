import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { validateUsageImageController, validateUsageImageRegistry, validateUsageImageResearch, validateUsageImageEvidence, validateUsageImageComposite, validateUsagePortableController } from '../scripts/usage-models-image-evidence.ts';
import { operationContractTemplate, operationEvidenceBinding } from '../scripts/generate-contracts.ts';
import { usageModelsContract } from '../src/admin/source-usage-models.ts';

// Real research bytes are private and must be supplied explicitly; never a package fixture or eligibility record.
const research=process.env.USAGE_IMAGE_RESEARCH_ROOT;
test.skipIf(!research)('stock-image evidence binds registry, controller record, direct and native witnesses', () => {
 const get=(name:string)=>readFileSync(resolve(research!,name));
 const digests=['2c4c755a54f8ce5341bc1856580b71f47a0f16a9afab4a55f84d540810631f68','2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32','a99152c0821536db0332b06de9253af8fb92e13d7f499f013c03e672302fb70a','6f5c9b642cab9a5cb34759aca264738a4adb7d6f9a6339c4426f09b0e3f58ea8'];
 const registry=digests.map(d=>get(`registry-${d}.json`)) as [Buffer,Buffer,Buffer,Buffer];
 expect(()=>validateUsageImageRegistry(...registry)).not.toThrow();
 expect(()=>validateUsageImageRegistry(registry[0],registry[1],registry[2],Buffer.from('{}'))).toThrow('registry bytes changed');
 const resultBytes=get('podman/usage-v2/result.json'),nativeBytes=get('usage-profile-v2/native.json'),driver=get('usage-profile-v2/probe.mjs'),controller=JSON.parse(get('podman/usage-v2/controller.json').toString());
 const controllerInput={controller,resultBytes,nativeBytes,driver,observer:get('podman/observe-case.py'),launcher:get('podman/run-usage-witness')};
 expect(()=>validateUsageImageController(controllerInput)).not.toThrow();
 expect(()=>validateUsageImageController({...controllerInput,controller:{...controller,network:'host'}})).toThrow('controller isolation');
 expect(()=>validateUsageImageController({...controllerInput,resultBytes:Buffer.from('{}')})).toThrow('controller input binding');
 expect(()=>validateUsagePortableController({controller,driver,nativeBytes,resultBytes,producer:controllerInput.launcher})).toThrow('portable controller record');
 const result=JSON.parse(resultBytes.toString()),native=JSON.parse(nativeBytes.toString());
 for(const operationId of ['GET /api/usage/local-summary','GET /api/settings/banked-reset-auto/history','GET /api/models/new']){
  const contract=usageModelsContract(operationId,operationContractTemplate(operationId) as never),binding=operationEvidenceBinding(operationId,contract),input={result,native,driver,binding,contract,operationId,root:process.cwd()};
  expect(()=>validateUsageImageComposite({schemaVersion:1,classification:'research-only-not-qualification',profile:'usage-models'},binding,operationId,process.cwd(),contract,'missing',{})).toThrow('composite identity');
  expect(validateUsageImageResearch(input)).toEqual({classification:'research-only',controllerBindingVerified:false,controlledFailuresVerified:false,modelEvidence:'listed',finalSessionRowCountsUnchanged:true});
  expect(validateUsageImageEvidence({index:registry[0],image:registry[1],attestation:registry[2],statement:registry[3],controllerBytes:get('podman/usage-v2/controller.json'),resultBytes,nativeBytes,driver,observer:controllerInput.observer,launcher:controllerInput.launcher,binding,contract,operationId,root:process.cwd()}).classification).toBe('research-only');
  const wrong=structuredClone(result);wrong.statuses.roles.unscoped[0]=200;
  expect(()=>validateUsageImageResearch({...input,result:wrong})).toThrow('role cases');
  const old=structuredClone(result);old.checks.syntheticModelSelectable=true;delete old.checks.syntheticModelListed;
  expect(()=>validateUsageImageResearch({...input,result:old})).toThrow('probe limitations');
  expect(()=>validateUsageImageResearch({...input,driver:get('usage-profile/probe.mjs')})).toThrow('unknown probe bytes');
 }
});

test('usage image controller binds the staged driver to the refreshed native receipt', async () => {
 const {usageImageInputs}=await import('../scripts/usage-image-stage.ts');
 const root=process.cwd(), base='provenance/qualification/';
 const read=(name:string)=>readFileSync(resolve(root,base+name+'.json'));
 const nativeSha='b396c30521352764747ec87d4ba6d6f1270cd919f14480536304544ff55ca42b';
 const nativeBytes=read('usage-models-direct-native-'+nativeSha);
 const resultBytes=read('usage-image-result-90153f08f1eebfa2593ceaebd1550e734c1bb8679a9b7e2c07abe390c6e7648f');
 const controller=JSON.parse(read('usage-image-controller-412e41cb4903586939c098677d044af8df6946829d7c91307e84f5e910cfc1cf').toString());
 const inputs={...usageImageInputs(root,nativeSha),controller,resultBytes,nativeBytes};
 expect(()=>validateUsagePortableController(inputs)).not.toThrow();
 const old=usageImageInputs(root,'31e8b219ac9a44850f1e2d4f04550a6619f99cc724e51e32a880dff846867fba');
 expect(()=>validateUsagePortableController({...inputs,...old})).toThrow('portable producer binding');
 expect(()=>usageImageInputs(root,'0'.repeat(64))).toThrow('Unknown usage native receipt');
});
