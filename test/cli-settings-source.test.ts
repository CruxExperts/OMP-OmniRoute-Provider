import {afterAll,expect,test} from 'bun:test';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {createCliSettingsHarness,stableObservationJson} from './fixtures/cli-settings/route-harness.ts';
import {projectCliSettings} from '../src/admin/source-cli-settings-reads.ts';
const sourceRoot=process.env.CLI_SETTINGS_SOURCE_ROOT;
const observations:Record<string,unknown>={};
afterAll(()=>{if(Object.keys(observations).length!==13)return;const dir=resolve('.agents/state/cli-settings-cohort');mkdirSync(dir,{recursive:true,mode:0o700});writeFileSync(resolve(dir,'observations.json'),`${stableObservationJson({classification:'research-only-not-qualification',boundary:'Pinned route, CLI guard and config reader; synthetic management auth, runtime, OMP credential and JSON-subset YAML parser; files confined to disposable homes. No image, real auth, real installation or general YAML claim.',inputSha256:Object.fromEntries(['src/admin/source-cli-settings-reads.ts','test/cli-settings-source.test.ts','test/fixtures/cli-settings/route-harness.ts','package.json','bun.lock'].map(path=>[path,createHash('sha256').update(readFileSync(path)).digest('hex')])),guardSha256:'b891b8933256a5ad01d9c7b54ee8a366479adadcaa41e9b486784a270d91e010',readerSha256:'d72eb584ffdb91311d43266b1f145f1062661c86c5d84759f9a5062e251138b4',jsoncSha256:'2e26b8c3caa9e6244fd0071ca6f50943b307e84d16b3c11ba3a6b5e785980be8',droidHelperSha256:'b0ef17893b5756702a155add02c1dfc29e73186caba2a04b1ba05df5005292aa',cases:observations})}\n`,{mode:0o600});});
const cases:ReadonlyArray<readonly [string,string]>=[
 ['claude',JSON.stringify({env:{ANTHROPIC_BASE_URL:'http://fixture-private',ANTHROPIC_API_KEY:'fixture-private-token'}})],
 ['cline',JSON.stringify({actModeApiProvider:'openai',openAiBaseUrl:'http://127.0.0.1:1234',apiKey:'fixture-private-token'})],
 ['droid',JSON.stringify({customModels:[{id:'custom:OmniRoute-0',apiKey:'fixture-private-token'}]})],
 ['kilo',JSON.stringify({omniroute:{baseUrl:'http://127.0.0.1:1234',apiKey:'fixture-private-token'}})],
 ['openclaw',JSON.stringify({models:{providers:{omniroute:{apiKey:'fixture-private-token'}}}})],
 ['codewhale','# managed by OmniRoute\napi_key = "fixture-private-token"'],
 ['codex','[model_providers.omniroute]\napi_key = "fixture-private-token"'],
 ['crush',JSON.stringify({providers:{omniroute:{type:'openai-compat',base_url:'http://fixture-private',api_key:'fixture-private-token'}}})],
 ['deepseek-tui','# managed by OmniRoute\napi_key = "fixture-private-token"'],
 ['forge','# managed by OmniRoute\napi_key = "fixture-private-token"'],
 ['jcode','# >>> managed by OmniRoute (jcode provider profile) >>>\napi_key = "fixture-private-token"'],
 ['smelt',JSON.stringify({baseUrl:'http://fixture-private',_managedBy:'omniroute',apiKey:'fixture-private-token'})],
 ['omp',''],
];
for(const [name,seed] of cases)test.skipIf(!sourceRoot)(`${name} pinned handler: denied, absent, seeded and fault states`,async()=>{
 const f=createCliSettingsHarness(name,sourceRoot!);try{
  const identity={operationId:f.id,sha256:f.identity[0],gitBlobSha:f.identity[1]},start=f.counts();const denied=await f.request(false);expect(denied.status).toBe(401);expect(f.counts().reads).toBe(start.reads);expect(f.counts().runtimeCalls).toBe(start.runtimeCalls);expect(f.counts().backendCalls).toBe(start.backendCalls);
  f.setRuntime(false,false);const noInstallReads=f.counts().reads;const unavailable=await f.request(true);expect(unavailable.status).toBe(200);expect(projectCliSettings(identity,unavailable.body)).toEqual({installed:false,runnable:name==='omp'?null:false,configured:null});
  if(name!=='omp'){expect(f.counts().reads).toBe(noInstallReads);f.setRuntime(true,false);const beforeUnrunnable=f.counts().reads;const unrunnable=await f.request(true);expect(unrunnable.status).toBe(200);expect(projectCliSettings(identity,unrunnable.body)).toEqual({installed:true,runnable:false,configured:null});expect(f.counts().reads).toBe(beforeUnrunnable);}
  f.setRuntime(true,true);const empty=await f.request(true);expect(empty.status).toBe(200);expect(projectCliSettings(identity,empty.body)).toEqual({installed:true,runnable:name==='omp'?null:true,configured:['claude','cline','droid','kilo','openclaw','omp'].includes(name)?null:false});
  if(name==='codewhale'){f.seedLegacy('# managed by OmniRoute\n');const legacy=await f.request(true);expect(projectCliSettings(identity,legacy.body).configured).toBe(true);}
  if(name==='omp')f.seedOmp({providers:{omniroute:{baseUrl:'http://fixture-private',apiKey:'fixture-private-token'}}},{modelRoles:{default:'omniroute/fixture-private-model'}});else f.seed(seed);
  const configured=await f.request(true);expect(configured.status).toBe(200);const projection=projectCliSettings(identity,configured.body);expect(projection).toEqual({installed:true,runnable:name==='omp'?null:true,configured:true});expect(JSON.stringify(projection)).not.toContain('fixture-private');expect(JSON.stringify(projection)).not.toContain(f.home);
  if(name==='omp'){f.seedOmpMalformed();const masked=await f.request(true);expect(masked.status).toBe(200);expect(projectCliSettings(identity,masked.body).configured).toBe(null);f.setFailure(true,false);const ioFailure=await f.request(true);expect(ioFailure.status).toBe(500);}
  f.setFailure(name!=='omp',name==='omp');const failed=await f.request(true);const masksIO=['claude','cline','droid','kilo','openclaw'].includes(name);expect(failed.status).toBe(masksIO?200:500);if(masksIO)expect(projectCliSettings(identity,failed.body).configured).toBe(null);
  observations[f.id]={sourceSha256:f.identity[0],sourceGitBlobSha:f.identity[1],denied:401,uninstalled:projectCliSettings(identity,unavailable.body),empty:projectCliSettings(identity,empty.body),seeded:projection,failureStatus:failed.status,...(name==='omp'?{malformedConfigMasked:true,ioFailureStatus:500}:{}),...(name==='codewhale'?{legacyFallback:true}:{})};
 }finally{f.close();}
});
