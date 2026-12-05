import {afterAll,expect,test} from 'bun:test';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {V1_CATALOG_NATIVE,V1_CATALOG_HTTP,V1_CATALOG_CONTROLLER,V1_CATALOG_AUTH_RESULT,V1_CATALOG_AUTH_CONTROLLER,validateV1CatalogResearch} from '../scripts/v1-catalog-evidence.ts';
const temp=mkdtempSync(resolve(tmpdir(),'v1-catalog-evidence-'));afterAll(()=>rmSync(temp,{recursive:true,force:true}));
test('grouped catalog evidence binds its native source and stock image results',()=>{
 expect(()=>validateV1CatalogResearch(process.cwd())).not.toThrow();
 const decl=JSON.parse(readFileSync('test/pinned-ingress.test.ts.inputs.json','utf8'));
 const paths=['test/pinned-ingress.test.ts','test/pinned-ingress.test.ts.inputs.json',...decl.files,'test/fixtures/v1-catalog-native/lifecycle.mjs','src/admin/source-v1-catalog-reads.ts','test/fixtures/ingress-cohorts/sqlite-read-v1-catalog/http-driver.mjs','test/fixtures/ingress-cohorts/sqlite-read-v1-catalog-auth/http-driver.mjs',`provenance/qualification/v1-catalog-auth-result-${V1_CATALOG_AUTH_RESULT}.json`,`provenance/qualification/v1-catalog-auth-controller-${V1_CATALOG_AUTH_CONTROLLER}.json`,`provenance/qualification/v1-catalog-native-${V1_CATALOG_NATIVE}.json`,`provenance/qualification/v1-catalog-http-${V1_CATALOG_HTTP}.json`,`provenance/qualification/v1-catalog-controller-${V1_CATALOG_CONTROLLER}.json`];
 for(const p of paths){const out=resolve(temp,p);mkdirSync(resolve(out,'..'),{recursive:true});writeFileSync(out,readFileSync(p));}
 expect(()=>validateV1CatalogResearch(temp)).not.toThrow();
 const native=resolve(temp,'test/fixtures/v1-catalog-native/lifecycle.mjs');writeFileSync(native,'altered');expect(()=>validateV1CatalogResearch(temp)).toThrow();writeFileSync(native,readFileSync('test/fixtures/v1-catalog-native/lifecycle.mjs'));
 const driver=resolve(temp,'test/fixtures/ingress-cohorts/sqlite-read-v1-catalog/http-driver.mjs');writeFileSync(driver,'altered');expect(()=>validateV1CatalogResearch(temp)).toThrow();writeFileSync(driver,readFileSync('test/fixtures/ingress-cohorts/sqlite-read-v1-catalog/http-driver.mjs'));
 const authDriver=resolve(temp,'test/fixtures/ingress-cohorts/sqlite-read-v1-catalog-auth/http-driver.mjs');writeFileSync(authDriver,'altered');expect(()=>validateV1CatalogResearch(temp)).toThrow();
});
