// The executor regressions run with the direct qualification cases.
import './settings-cluster-executor.test.ts';
import {afterAll,expect,test} from 'bun:test';
import {Database} from 'bun:sqlite';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {canonicalizeJson,getOperation,projectResponse} from '../src/admin/registry.ts';
import {SETTINGS_CLUSTER_IDENTITIES,settingsClusterContract} from '../src/admin/source-settings-cluster.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
import {SETTINGS_CLUSTER_HTTP} from '../scripts/settings-cluster-evidence.ts';
import {operationContractTemplate,operationEvidenceBinding,outcomeArtifactPath,testCaseSourceHash,testOutcomeHash} from '../scripts/generate-contracts.ts';
import {loadPinnedModule} from './fixtures/pinned-handler.fixture.ts';
import {fixtureRegistry} from './fixtures/admin-qualification.fixture.ts';
const cases=JSON.parse(readFileSync('test/fixtures/settings-cluster/cases.json','utf8')) as Array<{id:string;route:string;method:string;body:any;keys:Record<string,unknown>}>,ids=Object.keys(SETTINGS_CLUSTER_IDENTITIES),testId='test/settings-cluster.test.ts',observations=new Map<string,unknown>(),stock=JSON.parse(readFileSync(`provenance/qualification/settings-cluster-result-${SETTINGS_CLUSTER_HTTP}.json`,'utf8'));
const contract=(id:string)=>settingsClusterContract(id,operationContractTemplate(id) as unknown as OperationSourceContract);
afterAll(()=>{if(observations.size!==ids.length)return;const caseSha256=testCaseSourceHash(testId);for(const id of ids){const value=contract(id),binding=operationEvidenceBinding(id,value),artifact=outcomeArtifactPath(id);mkdirSync(resolve(artifact,'..'),{recursive:true,mode:0o700});writeFileSync(resolve(artifact),`${canonicalizeJson({operationId:id,testId,caseSha256,binding,observation:observations.get(id)})}\n`,{mode:0o600});testOutcomeHash(id,testId,caseSha256,binding,value,artifact);}});
for(const c of cases)test(`${c.id} applies the bounded request and projects the source result`,async()=>{
 const db=new Database(':memory:');db.exec('CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)');let fail=false,globalConfig:any={enabled:false,mode:'auto',stats:{},default:[],override:[],filter:[],defaultRaw:[]},versions:any={},aliases:Record<string,string>={};
 if(c.method==='GET')aliases={'fixture-other':'fixture-target','fixture-fault':'fixture-target'};
 const getSettings=async()=>Object.fromEntries((db.query('SELECT key,value FROM settings').all() as {key:string;value:string}[]).map(x=>[x.key,JSON.parse(x.value)]));
 const updateSettings=async(values:Record<string,unknown>)=>{if(fail)throw Error('fixture-private-marker');for(const [k,v] of Object.entries(values))db.prepare('INSERT OR REPLACE INTO settings VALUES (?,?)').run(k,JSON.stringify(v));return getSettings()};
 const auth=(r:Request)=>r.headers.get('authorization')==='Bearer fixture-session';const validateBody=(_schema:unknown,body:unknown)=>({data:body});
 const moduleFor=(specifier:string):Record<string,unknown>=>{
  if(specifier==='next/server')return {NextResponse:{json:Response.json}};
  if(specifier==='@/lib/db/settings')return {getSettings,updateSettings};
  if(specifier==='@/lib/api/requireManagementAuth')return {requireManagementAuth:async(r:Request)=>auth(r)?null:Response.json({error:'denied'},{status:401})};
  if(specifier==='@/shared/utils/apiAuth')return {isAuthenticated:async(r:Request)=>auth(r)};
  if(specifier==='@/shared/validation/helpers')return {validateBody,isValidationFailure:()=>false};
  if(specifier==='@/shared/validation/schemas')return Object.fromEntries(['updateAutoDisableAccountsSchema','jsonObjectSchema','resetStatsActionSchema','updateCliVersionSchema','updatePayloadRulesSchema','updateSystemPromptSchema','taskRoutingActionSchema','updateTaskRoutingSchema','updateThinkingBudgetSchema','updateModelAliasesSchema','addModelAliasSchema','removeModelAliasSchema'].map(k=>[k,{}]));
  if(specifier==='@/shared/schemas/memory')return {MemorySettingsExtendedSchema:{}};
  if(specifier==='@/shared/schemas/qdrant')return {QdrantSettingsUpdateSchema:{}};
  if(specifier==='@/shared/schemas/quota')return {QuotaStoreSettingsSchema:{safeParse:(v:unknown)=>v?{success:true,data:v}:{success:false,error:{message:'fixture-invalid'}}}};
  if(specifier==='@/shared/utils/autoDisableBanned')return {normalizeAutoDisableBannedScope:(v:unknown)=>v==='subscription'?'subscription':'all'};
  if(specifier==='@/shared/utils/freeModels')return {isPaidModelTarget:()=>null};
  if(specifier==='@/lib/memory/settings')return {normalizeMemorySettings:(v:any)=>({enabled:v.memoryEnabled??false}),toMemorySettingsUpdates:(v:any)=>({memoryEnabled:v.enabled}),invalidateMemorySettingsCache:()=>{}};
  if(specifier==='@/lib/memory/qdrant')return {getQdrantConfig:()=>({}),normalizeQdrantConfig:(v:any)=>({enabled:v.qdrantEnabled??false,apiKey:null,host:'fixture-private-host',port:1234,collection:'fixture-private',embeddingModel:'fixture-private',quantization:'none'})};
  if(specifier==='@omniroute/open-sse/utils/error.ts'||specifier==='@omniroute/open-sse/utils/error')return {sanitizeErrorMessage:()=> 'fixture-error',buildErrorBody:()=>({error:'fixture-error'})};
  if(specifier==='@/lib/compliance/index')return {logAuditEvent:()=>{},getAuditRequestContext:()=>({})};
  if(specifier==='@/lib/quota/QuotaStore')return {resetQuotaStoreSingleton:()=>{}};
  if(specifier==='@omniroute/open-sse/config/cliVersions.ts')return {CLI_VERSION_KEYS:['claude','codex'],getCliVersionOverrides:()=>versions,setCliVersionOverrides:(v:any)=>(versions=v)};
  if(specifier==='@/shared/constants/claudeCodeClient')return {CLAUDE_CODE_CLIENT_VERSION:'1',getClaudeCodeClientVersion:()=>versions.claude??'1',getClaudeCodeClientVersionSource:()=>versions.claude?'override':'pinned'};
  if(specifier==='@omniroute/open-sse/config/codexClient.ts')return {DEFAULT_CODEX_CLIENT_VERSION:'1',getCodexClientVersion:()=>versions.codex??'1',getCodexAdvertisedVersionSource:()=>versions.codex?'override':'pinned'};
  if(specifier==='@omniroute/open-sse/services/backgroundTaskDetector.ts')return {getBackgroundDegradationConfig:()=>globalConfig,setBackgroundDegradationConfig:(v:any)=>{globalConfig={...globalConfig,...v}},resetStats:()=>{}};
  if(specifier==='@omniroute/open-sse/services/payloadRules.ts')return {getPayloadRulesConfig:async()=>globalConfig,normalizePayloadRulesConfig:(v:any)=>({default:[],override:[],filter:[],defaultRaw:[],...v})};
  if(specifier==='@omniroute/open-sse/services/systemPrompt.ts')return {getSystemPromptConfig:()=>globalConfig,setSystemPromptConfig:(v:any)=>{globalConfig={...globalConfig,...v}}};
  if(specifier==='@omniroute/open-sse/services/taskAwareRouter.ts')return {getTaskRoutingConfig:()=>globalConfig,setTaskRoutingConfig:(v:any)=>{globalConfig={...globalConfig,...v}},resetTaskRoutingStats:()=>{},getDefaultTaskModelMap:()=>({}),getDefaultTaskPatterns:()=>({})};
  if(specifier==='@omniroute/open-sse/services/thinkingBudget.ts')return {ThinkingMode:{},getThinkingBudgetConfig:()=>globalConfig,setThinkingBudgetConfig:(v:any)=>{globalConfig={...globalConfig,...v}}};
  if(specifier==='@omniroute/open-sse/services/modelDeprecation.ts')return {getAllAliases:()=>aliases,getCustomAliases:()=>aliases,getBuiltInAliases:()=>({}),setCustomAliases:(v:Record<string,string>)=>{aliases=v},addCustomAlias:(a:string,b:string)=>{aliases={...aliases,[a]:b}},removeCustomAlias:()=>false};
  throw Error(`unexpected dependency ${specifier}`);
 };
 try{
  const route=loadPinnedModule(SETTINGS_CLUSTER_IDENTITIES[c.id]![2],moduleFor),handler=route[c.method] as (r:Request)=>Promise<Response>,request=(allow:boolean,body?:string)=>new Request(`http://fixture.invalid/api/settings/${c.route}`,{method:c.method,headers:{'content-type':'application/json',...(allow?{authorization:'Bearer fixture-session'}:{})},...(c.method==='GET'?{}:{body:body??''})});
  const denied=await handler(request(false,JSON.stringify(c.body)));expect(denied.status).toBe(401);expect(db.query('SELECT * FROM settings').all()).toHaveLength(0);
  if(c.method!=='GET'){expect((await handler(request(true,'{'))).status).toBe(400);expect(db.query('SELECT * FROM settings').all()).toHaveLength(0)}else await updateSettings({modelAliases:aliases});
  const original=getOperation(c.id)!,sourceContract=contract(c.id),candidate={...original,...sourceContract,mediaType:{request:c.method==='GET'?null:'application/json',response:'application/json'},coverage:{status:'invokable' as const,adapterId:'typed.fixture.settings-cluster',reason:null}},adapter=fixtureRegistry([candidate]).require(c.id);
  if(c.method==='GET')expect(adapter.validate({})).toBeDefined();else{expect(adapter.validate({body:c.body}).body).toEqual(c.body);expect(()=>adapter.validate({body:{...c.body,unexpected:true}})).toThrow()}
  const response=await handler(request(true,JSON.stringify(c.body)));expect(response.status).toBe(200);const result=projectResponse(candidate,await response.json()),label=c.method.toLowerCase()+'_'+c.route.replaceAll('-','_');expect(result).toEqual(stock.cases[label].projection);expect(JSON.stringify(result)).not.toContain('fixture-private');
  {const values=await getSettings();for(const [key,expected] of Object.entries(c.keys)){const [top,...parts]=key.split('.');let v:any=values[top!];if(typeof v==='string'&&parts.length)try{v=JSON.parse(v)}catch{}for(const part of parts)v=v?.[part];expect(v).toEqual(expected)}}
  observations.set(c.id,{before:{synthetic:true},after:{persisted:true},result:{status:response.status,body:result}});
 }finally{db.close()}
});
