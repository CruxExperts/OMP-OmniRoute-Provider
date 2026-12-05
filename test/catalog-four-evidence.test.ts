import {expect,test} from 'bun:test';
import {validateCatalogFourResearch} from '../scripts/catalog-four-evidence.ts';
test('retained catalog captures bind their source, isolated stock, auth and fault observations',()=>{
 expect(()=>validateCatalogFourResearch(process.cwd())).not.toThrow();
});
