import {expect,test} from 'bun:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const digests={native:'f45eeb789036313e22141d55ec2fcd8aea283cf4dba6d93f6ecf4497c7a2dd83',http:'5b91ba75556b0a0017b92a9f948a7802d204cecafba17e3ad52ebe8bfd1c9e1d',controller:'70445344aae1dcb0e8a4b2c3309b80757f3a3001a525cbdc8e1ee4af5cee0e4e'} as const;
const hash=(v:Buffer)=>createHash('sha256').update(v).digest('hex');
const load=(kind:keyof typeof digests)=>{const bytes=readFileSync(`provenance/qualification/catalog-four-${kind}-${digests[kind]}.json`);expect(hash(bytes)).toBe(digests[kind]);return JSON.parse(bytes.toString());};

test('matched catalog research binds source, isolated image and bounded cases',()=>{
 const native=load('native'),http=load('http'),controller=load('controller');
 expect(native.status).toBe('research-observed');expect(native.qualification).toBe(false);
 expect(native.inputSha256['test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs']).toBe(hash(readFileSync('test/fixtures/catalog-four-native/lifecycle.mjs')));
 expect(native.sourceIdentity.sourceArchiveSha256).toBe('263fc515823b2e99e7694e4ae5294ce4c284da774ce8471061744cff7fffbca0');
 expect(native.sourceIdentity.sourceFilesSha256).toMatchObject({'src/app/api/v1/models/route.ts':'11e62a01a72590e18354e8629024961e707a9ec2a83ea096804f7b0a74b5bf30','src/app/api/v1/models/query/route.ts':'d0801096e8529715341d5c497f7338e8fe153bcacbdcfa6763479d824c37d82b','src/app/api/v1/models/[...model]/route.ts':'de9bcb8b9e7677c73d303d4ae8e5a490aeea1f746455088367827b2b52bb7f03'});
 expect(controller).toMatchObject({profile:'sqlite-read',group:'catalog-four',manifest:'sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32',network:'none',readonlyRoot:true,readonlyBind:true,uid:1000,removed:true,freshData:true,completed:true,nativeCapsuleSha256:digests.native,resultSha256:digests.http});
 expect(controller.driverSha256).toBe(hash(readFileSync('test/fixtures/ingress-cohorts/sqlite-read-catalog-four/http-driver.mjs')));
 expect(http).toMatchObject({classification:'research-only-not-qualification',stage:'complete',seedCounts:{synthetic_models:4}});
 const expected={models_get:{status:200,projection:{modelCount:4,expectedPresent:true}},query_get:{status:404,projection:{}},query_post:{status:200,projection:{modelCount:1,expectedPresent:true}},model_get:{status:200,projection:{found:true}},model_missing:{status:404,projection:{}}};
 expect(Object.keys(http.cases).sort()).toEqual(Object.keys(expected).sort());
 for(const [name,observation] of Object.entries(expected)){
  expect(http.cases[name]).toMatchObject({first:observation,warm:observation,nativeMatched:true});
  for(const phase of native.observations){expect(phase.cases[name].first).toMatchObject(observation);expect(phase.cases[name].warm).toMatchObject(observation);}
 }
});
