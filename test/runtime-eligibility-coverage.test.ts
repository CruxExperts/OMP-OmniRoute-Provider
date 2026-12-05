import {expect,test} from 'bun:test';
import {mkdirSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createEligibilityIndex,parseRuntimeEligibilityRecords} from '../src/admin/eligibility.ts';
import {assertProviderCoverage,getOperationRegistry} from '../src/admin/registry.ts';
import {validateStagedRuntimeEligibility} from '../scripts/verify-contracts.ts';
import {PROVIDER_INFERENCE_ROUTES,providerInferenceRoute} from '../src/inference-routes.ts';

const document=JSON.parse(readFileSync(new URL('../contracts/release-eligibility.json',import.meta.url),'utf8'));
const inventory=JSON.parse(readFileSync(new URL('../contracts/operations.json',import.meta.url),'utf8'));
const ids=(rows:readonly {operationId:string}[])=>rows.map(row=>row.operationId).sort();
const adminInventory=inventory.operations.filter((x:{coverage:{status:string;adapterId:string|null}})=>x.coverage.status==='invokable'&&x.coverage.adapterId!==null);
const providerInventory=inventory.operations.filter((x:{coverage:{status:string;execution?:unknown}})=>x.coverage.status==='invokable'&&x.coverage.execution!==undefined);
test('the normal runtime admits every release record and every registered admin adapter',()=>{
 const index=createEligibilityIndex(),registry=getOperationRegistry();expect([...index.keys()].sort()).toEqual(ids(document.operations));expect(registry.size).toBe(adminInventory.length);expect(ids(registry.listOperations().map(adapter=>adapter.descriptor))).toEqual(ids(adminInventory));
 for(const record of document.operations){expect(index.get(record.operationId)?.status).toBe('verified');const operation=registry.getOperation(record.operationId);expect(operation?.coverage.status).toBe('invokable');if(operation?.coverage.execution){assertProviderCoverage(operation.operationId,operation.method,operation.pathTemplate,operation.coverage);expect(registry.lookup(operation.operationId)).toBeUndefined();}else expect(registry.lookup(record.operationId)).toBeDefined();}
 expect(ids(providerInventory)).toEqual(ids(PROVIDER_INFERENCE_ROUTES));
 for(const route of PROVIDER_INFERENCE_ROUTES){expect(providerInferenceRoute(route.operationId)).toEqual(route);const operation=registry.getOperation(route.operationId)!;expect(operation.coverage.execution).toMatchObject({kind:'provider',providerId:'omniroute',...route});}
});
test('the staged runtime parser rejects wrong receipt families and duplicates',()=>{
 const prefixes=['teams-read-native','eval-read-native','db-inventory-native','key-groups-native','usage-reporting-native','usage-cache-health-native'];
 expect(ids(parseRuntimeEligibilityRecords(document.operations))).toEqual(ids(document.operations));
 for(const prefix of prefixes){const source=document.operations.find((r:{effectEvidence?:{artifact:string}})=>r.effectEvidence?.artifact.includes(`/${prefix}-`));expect(source).toBeDefined();const good=structuredClone(source);expect(parseRuntimeEligibilityRecords([good])).toHaveLength(1);const bad=structuredClone(source);bad.effectEvidence.artifact=`provenance/qualification/deprecated-provider-sweep-${bad.effectEvidence.sha256}.json`;expect(()=>parseRuntimeEligibilityRecords([bad])).toThrow(`Runtime eligibility record rejected: ${bad.operationId}`);expect(()=>validateStagedRuntimeEligibility({operations:[bad]})).toThrow(`Runtime eligibility record rejected: ${bad.operationId}`);}
 expect(()=>parseRuntimeEligibilityRecords([document.operations[0],document.operations[0]])).toThrow('Duplicate runtime eligibility record');
});

test.skipIf(process.env.RUN_PACKED_RUNTIME !== '1')('packed runtime loads the same verified eligibility and provider coverage',()=>{
 const state=resolve(process.cwd(),'.agents/state/runtime-eligibility-tests');mkdirSync(state,{recursive:true,mode:0o700});const dir=mkdtempSync(resolve(state,'pack-'));
 try{const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!/^npm_config_/i.test(key)&&key!=='NODE_OPTIONS'));const output=JSON.parse(execFileSync('npm',['pack','--json','--ignore-scripts','--pack-destination',dir],{cwd:process.cwd(),env,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:120000}));const filename=output[0]?.filename;expect(typeof filename).toBe('string');expect(filename).toBe(filename.split('/').at(-1));execFileSync('tar',['-xzf',resolve(dir,filename),'-C',dir],{stdio:'ignore',timeout:120000});const script=`import {createEligibilityIndex} from './src/admin/eligibility.ts';import {getOperationRegistry,assertProviderCoverage} from './src/admin/registry.ts';import {PROVIDER_INFERENCE_ROUTES} from './src/inference-routes.ts';const expected=${JSON.stringify({eligibility:ids(document.operations),admin:ids(adminInventory),provider:ids(providerInventory)})},index=createEligibilityIndex(),registry=getOperationRegistry(),ids=items=>items.map(x=>x.operationId).sort(),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);if(!same([...index.keys()].sort(),expected.eligibility)||!same(ids(registry.listOperations().map(x=>x.descriptor)),expected.admin)||!same(ids(PROVIDER_INFERENCE_ROUTES),expected.provider))throw Error('packed runtime coverage mismatch');for(const route of PROVIDER_INFERENCE_ROUTES){const operation=registry.getOperation(route.operationId);if(!operation)throw Error('missing provider');assertProviderCoverage(operation.operationId,operation.method,operation.pathTemplate,operation.coverage)}console.log('verified');`;const result=execFileSync(process.execPath,['-e',script],{cwd:resolve(dir,'package'),encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:30000});expect(result.trim()).toBe('verified');}finally{rmSync(dir,{recursive:true,force:true});}
},120000);
