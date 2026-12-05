import {afterAll, expect, test} from 'bun:test';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {CLI_SETTINGS_SOURCE_SHA256,CLI_SETTINGS_CONTROLLER_SHA256,CLI_SETTINGS_HTTP_SHA256} from '../scripts/cli-settings-evidence.ts';
import {CLI_OMP_RESULT_SHA256,CLI_OMP_CONTROLLER_SHA256,validateCliOmpResearch} from '../scripts/cli-settings-omp-evidence.ts';
const temp=mkdtempSync(resolve(tmpdir(),'cli-omp-evidence-'));
afterAll(()=>rmSync(temp,{recursive:true,force:true}));
test('stock OMP research binds its exact source, driver, group and isolated result',()=>{
 expect(()=>validateCliOmpResearch(process.cwd())).not.toThrow();
 const source=JSON.parse(readFileSync(`provenance/qualification/cli-settings-source-${CLI_SETTINGS_SOURCE_SHA256}.json`,'utf8'));
 const names=[...Object.keys(source.inputSha256),`provenance/qualification/cli-settings-source-${CLI_SETTINGS_SOURCE_SHA256}.json`,`provenance/qualification/cli-settings-controller-${CLI_SETTINGS_CONTROLLER_SHA256}.json`,`provenance/qualification/cli-settings-http-${CLI_SETTINGS_HTTP_SHA256}.json`,`provenance/qualification/cli-settings-omp-controller-${CLI_OMP_CONTROLLER_SHA256}.json`,`provenance/qualification/cli-settings-omp-result-${CLI_OMP_RESULT_SHA256}.json`,'test/fixtures/official-image/sqlite-read-profiles.json','test/fixtures/official-image/sqlite-read-groups/cli-settings.json','test/fixtures/official-image/sqlite-read-groups/cli-settings-omp.json','test/fixtures/ingress-cohorts/sqlite-read-cli-settings/http-driver.mjs','test/fixtures/ingress-cohorts/sqlite-read-cli-settings-omp/http-driver.mjs','scripts/official-image-ingress.py'];
 for(const name of names){const target=resolve(temp,name);mkdirSync(resolve(target,'..'),{recursive:true});writeFileSync(target,readFileSync(name));}
 expect(()=>validateCliOmpResearch(temp)).not.toThrow();
 const result=resolve(temp,`provenance/qualification/cli-settings-omp-result-${CLI_OMP_RESULT_SHA256}.json`);
 writeFileSync(result,'{}');expect(()=>validateCliOmpResearch(temp)).toThrow();writeFileSync(result,readFileSync(`provenance/qualification/cli-settings-omp-result-${CLI_OMP_RESULT_SHA256}.json`));
 const driver=resolve(temp,'test/fixtures/ingress-cohorts/sqlite-read-cli-settings-omp/http-driver.mjs');writeFileSync(driver,'altered');expect(()=>validateCliOmpResearch(temp)).toThrow();
});
