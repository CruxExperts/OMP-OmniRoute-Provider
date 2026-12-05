import {expect,test} from 'bun:test';
import {verifyFreshProviderInference} from '../scripts/provider-inference-fresh.ts';

test('non-provider subsets do not require host, image or archive inputs',()=>{
 const names=['PROVIDER_INFERENCE_ARCHIVE','PROVIDER_OMP_1943','PROVIDER_OMP_1944','PROVIDER_INFERENCE_OUTPUT_DIR','PINNED_INGRESS_PODMAN'];
 const saved=Object.fromEntries(names.map(name=>[name,process.env[name]]));
 try{for(const name of names)delete process.env[name];expect(verifyFreshProviderInference([],process.cwd())).toBe(0);expect(verifyFreshProviderInference([{operationId:'GET /api/health'}],process.cwd())).toBe(0);expect(()=>verifyFreshProviderInference([{operationId:'POST /api/v1/responses',status:'unavailable'}],process.cwd())).toThrow();}
 finally{for(const name of names){const value=saved[name];if(value===undefined)delete process.env[name];else process.env[name]=value;}}
});
