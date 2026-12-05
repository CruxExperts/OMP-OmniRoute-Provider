/** Assemble reviewed family candidates into a private, held qualification candidate. */
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { PROVIDER_INFERENCE_ROUTES } from '../src/inference-routes.ts';
import { CLI_MASKED_IDS } from '../src/admin/source-cli-masked.ts';
import { CLI_SEVEN_IDS } from '../src/admin/source-cli-seven.ts';
import { CLI_MASKED_SOURCE, CLI_MASKED_INGRESS, validateCliMaskedReferences } from './cli-masked-evidence.ts';
import { CLI_SEVEN_SOURCE, CLI_SEVEN_INGRESS, validateCliSevenReferences } from './cli-seven-evidence.ts';
import { CLI_OMP_INGRESS_SHA256, validateCliOmpReferences } from './cli-settings-omp-evidence.ts';
import { CLI_SETTINGS_SOURCE_SHA256 } from './cli-settings-evidence.ts';
import { OMP_SETTINGS_ID } from '../src/admin/source-omp-settings.ts';
import { HEALTH_HEAD_ID } from '../src/admin/source-health-head.ts';
import { SERVICE_STATUS_IDENTITIES } from '../src/admin/source-service-status.ts';
import { SERVICE_TOGGLE_IDENTITIES } from '../src/admin/source-service-toggles.ts';
import { SPECIALTY_FIVE_IDS } from '../src/admin/source-specialty-five.ts';
import { COMBO_EXPORT_ID } from '../src/admin/source-combo-export.ts';
import { HEALTH_HEAD_NATIVE, HEALTH_HEAD_INGRESS, validateHealthHeadReferences } from './health-head-evidence.ts';
import { SERVICE_STATUS_NATIVE, SERVICE_STATUS_INGRESS, validateServiceStatusReferences } from './service-status-evidence.ts';
import { SERVICE_TOGGLES_NATIVE, SERVICE_TOGGLES_INGRESS, validateServiceTogglesReferences } from './service-toggles-evidence.ts';
import { SPECIALTY_FIVE_NATIVE, SPECIALTY_FIVE_INGRESS, validateSpecialtyFiveReferences } from './specialty-five-evidence.ts';
import { V1_CATALOG_NATIVE } from './v1-catalog-evidence.ts';
import { V1_HEAD_IDS, V1_HEAD_INGRESS, validateV1HeadReferences } from './v1-catalog-head-evidence.ts';
import { COMBO_EXPORT_NATIVE, COMBO_EXPORT_INGRESS, COMBO_EXPORT_FAILURE, validateComboExportReferences } from './combo-export-evidence.ts';
import { validateComboProjectionResearch } from './combo-projection-evidence.ts';
import { KEY_TEMPLATE_IDENTITIES, supportedKeyTemplateIdentity } from '../src/admin/source-key-templates.ts';
import { SQLITE_READ_IDENTITIES } from '../src/admin/source-sqlite-settings-usage-reads.ts';
import { GAMIFICATION_READ_IDENTITIES } from '../src/admin/source-gamification-reads.ts';
import { KEY_TEMPLATE_NATIVE_SHA256, KEY_TEMPLATE_INGRESS_SHA256, validateKeyTemplateReferences } from './key-template-evidence.ts';
import { SQLITE_NATIVE_SHA256, SQLITE_INGRESS_SHA256, SQLITE_FAULT_SHA256, validateSqliteReadReferences, validateSqliteReadBinding } from './sqlite-read-evidence.ts';
import { GAMIFICATION_NATIVE_SHA256, GAMIFICATION_INGRESS_SHA256, GAMIFICATION_FAULT_SHA256, validateGamificationReadReferences } from './gamification-read-evidence.ts';
import { discoveryCatalogIdentity } from '../src/admin/source-discovery-catalog-contracts.ts';
import { SETTINGS_STORE_IDENTITIES } from '../src/admin/source-settings-store-reads.ts';
import { DISCOVERY_NATIVE_SHA256, DISCOVERY_INGRESS_SHA256, DISCOVERY_FAULT_SHA256, validateDiscoveryReferences } from './discovery-evidence.ts';
import { SETTINGS_STORE_NATIVE_SHA256, SETTINGS_STORE_INGRESS_SHA256, SETTINGS_STORE_FAULT_SHA256, validateSettingsStoreReferences } from './settings-store-evidence.ts';
import { SETTINGS_READ_IDENTITIES } from '../src/admin/source-settings-read.ts';
import { MANAGEMENT_CONFIG_IDENTITIES } from '../src/admin/source-management-config.ts';
import { STORED_USAGE_IDENTITIES } from '../src/admin/source-stored-usage.ts';
import { validateSettingsReadNativeEvidence, validateStoredUsageDirectNativeEvidence } from './settings-read-native-evidence.ts';
import { validateManagementReadNativeEvidence } from './management-read-native-evidence.ts';
import { COMPRESSION_CONFIG_IDENTITIES } from '../src/admin/source-compression-config.ts';
import { USAGE_MODELS_IDENTITIES } from '../src/admin/source-usage-models.ts';
import { validateCompressionConfigNativeEvidence, validateCompressionConfigHttpEvidence, validateUsageModelsNativeEvidence } from './settings-read-native-evidence.ts';
import { validateUsageImageComposite } from './usage-models-image-evidence.ts';
import { VSCODE_IDS, VSCODE_NATIVE, VSCODE_INGRESS, VSCODE_FAULT, VSCODE_HTTP, VSCODE_CONTROLLER, validateVscodeReferences } from './vscode-catalog-evidence.ts';
import { canonicalJson, createTestCaseSourceHasher, operationEvidenceBinding, outcomeArtifactPath, testOutcomeHash, validateAcpNativeEvidence, validateHealthIngressEvidence } from './generate-contracts.ts';

const root = realpathSync(resolve(import.meta.dir, '..'));
const state = resolve(root, '.agents/state');
const signer = 'AF7968466B5B39C5E928FEFE716342D3EFBA5522';
const hash = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
const same = (a: unknown, b: unknown) => canonicalJson(a as never) === canonicalJson(b as never);
function need(value: unknown, message: string): asserts value { if (!value) throw new Error(`candidate assembly: ${message}`); }
function object(value: unknown): Record<string, any> { need(value && typeof value === 'object' && !Array.isArray(value), 'invalid object'); return value as Record<string, any>; }
function file(path: string, limit = 32_000_000): Buffer {
  need(isAbsolute(path), 'absolute file path required');
  const info = lstatSync(path);
  need(info.isFile() && !info.isSymbolicLink() && realpathSync(path) === path && info.size <= limit, `invalid file: ${path}`);
  return readFileSync(path);
}
function privatePath(path: string): void {
  const rel = relative(state, path);
  need(isAbsolute(path) && rel && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel), 'path must be under private state');
}
function git(...args: string[]): string { return execFileSync('git', args, { cwd: root, encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024 }); }
function signed(revision: string): void {
  const result = spawnSync('git', ['verify-commit', '--raw', revision], { cwd: root, encoding: 'utf8', timeout: 120_000 });
  const signatures = [...(result.stderr ?? '').matchAll(/^\[GNUPG:\] VALIDSIG ([A-F0-9]{40})\b/gm)];
  need(result.status === 0 && signatures.length === 1 && signatures[0]![1] === signer, 'invalid commit signature');
}

/** Validate the direct run and exact expected operation/pass-name pairs before reading results. */
export function validateRun(log: string, filesText: string, tested: string, expectedFiles: readonly string[], requiredPasses: readonly {name:string; testId:string}[], allowedSkips: readonly string[]): void {
  const files = filesText.trim().split('\n');
  need(files.length === expectedFiles.length && new Set(files).size === files.length && files.every(x => expectedFiles.includes(x)), 'direct test list mismatch');
  const headers = new Set([...log.matchAll(/^(test\/[^\s]+\.test\.ts):$/gm)].map(match => match[1]!));
  need(log.startsWith(`Source ${tested} files ${files.length}\n`) && headers.size === files.length && files.every(x => headers.has(x)), 'direct test headers mismatch');
  need(/(?:^|\n)\s*0 fail\s*(?:\n|$)/.test(log) && !/(?:^|\n)\s*[1-9]\d* (?:fail|errors?)\s*(?:\n|$)/.test(log)
    && new RegExp(`Ran \\d+ tests across ${files.length} files\\.`).test(log) && !/^\(fail\) /m.test(log), 'direct test run incomplete or failed');
  for (const match of log.matchAll(/^\(skip\) (.+)$/gm)) need(allowedSkips.includes(match[1]!.trim()), `unexpected skip: ${match[1]}`);
  const requiredByFile = new Map<string, Set<string>>();
  for (const {testId, name} of requiredPasses) {
    need(name.length > 0 && !/[\r\n]/.test(name) && headers.has(testId), 'invalid required case');
    const names = requiredByFile.get(testId) ?? new Set<string>();
    names.add(name);
    requiredByFile.set(testId, names);
  }
  const pending = new Map([...requiredByFile].map(([file, names]) => [file, new Set(names)]));
  let required: Set<string> | undefined;
  let remaining: Set<string> | undefined;
  for (const line of log.split('\n')) {
    const header = /^(test\/[^\s]+\.test\.ts):$/.exec(line);
    if (header) {
      required = requiredByFile.get(header[1]!);
      remaining = pending.get(header[1]!);
      continue;
    }
    if (!required?.size) continue;
    const result = /^\((pass|skip)\) (.+)$/.exec(line);
    if (!result) continue;
    const label = result[2]!;
    const name = required.has(label) ? label : label.replace(/ \[\d+(?:\.\d+)?(?:ns|[µμu]s|ms|s)\]$/, '');
    if (!required.has(name)) continue;
    need(result[1] === 'pass', `required case skipped: ${name}`);
    remaining!.delete(name);
  }
  for (const [testId, names] of pending) {
    for (const name of names) throw new Error(`candidate assembly: required case did not pass in ${testId}: ${name}`);
  }
}

type EvidenceRef = { artifact: string; sha256: string };
type Replacement = { operationId: string; oldEffect: EvidenceRef; oldIngress: EvidenceRef; newEffect: EvidenceRef; newIngress: EvidenceRef };
type FamilyReplacement = Replacement & { oldTest: Record<string, any>; newTest: Record<string, any> };
const cliCurrent = [
 {ids: CLI_MASKED_IDS, effect: {artifact: `provenance/qualification/cli-masked-source-${CLI_MASKED_SOURCE}.json`, sha256: CLI_MASKED_SOURCE}, ingress: {artifact: `provenance/qualification/ingress-${CLI_MASKED_INGRESS}.json`, sha256: CLI_MASKED_INGRESS}},
 {ids: CLI_SEVEN_IDS, effect: {artifact: `provenance/qualification/cli-seven-source-${CLI_SEVEN_SOURCE}.json`, sha256: CLI_SEVEN_SOURCE}, ingress: {artifact: `provenance/qualification/ingress-${CLI_SEVEN_INGRESS}.json`, sha256: CLI_SEVEN_INGRESS}},
 {ids: [OMP_SETTINGS_ID], effect: {artifact: `provenance/qualification/cli-settings-source-${CLI_SETTINGS_SOURCE_SHA256}.json`, sha256: CLI_SETTINGS_SOURCE_SHA256}, ingress: {artifact: `provenance/qualification/ingress-${CLI_OMP_INGRESS_SHA256}.json`, sha256: CLI_OMP_INGRESS_SHA256}},
];
function exactKeys(value: Record<string, any>, keys: readonly string[]): void {
  need(same(Object.keys(value).sort(), [...keys].sort()), 'unexpected replacement fields');
}
function staleCliIds(baseline: readonly Record<string,any>[], current: readonly {ids:readonly string[];effect:EvidenceRef;ingress:EvidenceRef}[]): string[] {
 const required:string[]=[];
 for(const group of current){const rows=group.ids.map(id=>{const matches=baseline.filter(row=>row.operationId===id);need(matches.length===1,`replacement baseline missing: ${id}`);return matches[0]!;});const stale=rows.map(row=>!same(row.effectEvidence,group.effect)||!same(row.ingressEvidence,group.ingress));need(stale.every(x=>x===stale[0]),'inconsistent CLI baseline family');if(stale[0])required.push(...group.ids);}
 return required;
}
export function requireCurrentCliEvidence(baseline: readonly Record<string,any>[], value: unknown, current: readonly {ids:readonly string[];effect:EvidenceRef;ingress:EvidenceRef}[]=cliCurrent): void {
 need(value !== undefined || staleCliIds(baseline,current).length===0,'stale CLI evidence requires replacements');
}
/** Bind every stale CLI group to signed source inputs, observations and direct cases. */
export function validateCliReplacements(value: unknown, baseline: readonly Record<string, any>[], readEvidence: (ref: EvidenceRef, old: boolean) => Buffer, validateOwner: (row: Record<string, any>, replacement: FamilyReplacement) => void, readInput: (path:string,old:boolean)=>Buffer, current: readonly {ids:readonly string[];effect:EvidenceRef;ingress:EvidenceRef}[]=cliCurrent): Map<string, FamilyReplacement> {
 const input=object(value);exactKeys(input,['previousRevision','sourceRevision','operations']);need(typeof input.previousRevision==='string'&&/^[a-f0-9]{40}$/.test(input.previousRevision)&&typeof input.sourceRevision==='string'&&/^[a-f0-9]{40}$/.test(input.sourceRevision)&&Array.isArray(input.operations),'invalid replacement manifest');
 const required=staleCliIds(baseline,current);
 const mappings=input.operations.map((x:unknown)=>object(x));need(mappings.length===required.length&&new Set(mappings.map((x:Record<string,any>)=>x.operationId)).size===required.length&&required.every(id=>mappings.some((x:Record<string,any>)=>x.operationId===id)),'replacement operation set mismatch');
 const result=new Map<string,FamilyReplacement>(),groupRefs=new Map<string,unknown>(),checked=new Set<string>();
 const read=(ref:EvidenceRef,old:boolean)=>{const r=object(ref);exactKeys(r,['artifact','sha256']);need(typeof r.artifact==='string'&&/^provenance\/qualification\/[A-Za-z0-9-]+\.json$/.test(r.artifact)&&typeof r.sha256==='string'&&/^[a-f0-9]{64}$/.test(r.sha256),'invalid replacement reference');const bytes=readEvidence(ref,old);need(hash(bytes)===r.sha256,'replacement digest mismatch');return object(JSON.parse(bytes.toString()));};
 for(const item of mappings){
  exactKeys(item,['operationId','oldEffect','oldIngress','newEffect','newIngress','oldTest','newTest']);const id=item.operationId as string,rows=baseline.filter(row=>row.operationId===id);need(rows.length===1,`replacement baseline missing: ${id}`);const row=rows[0]!;
  need(same(item.oldEffect,row.effectEvidence)&&same(item.oldIngress,row.ingressEvidence)&&same(item.oldTest,row.test)&&!same(item.oldEffect,item.newEffect)&&!same(item.oldIngress,item.newIngress),`replacement baseline mismatch: ${id}`);
  const test=object(item.newTest);exactKeys(test,['id','caseSha256','outcomeSha256','observedOutcome']);need(test.id===row.test.id&&/^[a-f0-9]{64}$/.test(test.caseSha256)&&/^[a-f0-9]{64}$/.test(test.outcomeSha256)&&/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(test.observedOutcome),'invalid CLI test binding');
  const kind=id===OMP_SETTINGS_ID?'cli-settings-omp':CLI_MASKED_IDS.includes(id as typeof CLI_MASKED_IDS[number])?'cli-masked':'cli-seven';const refs=[item.oldEffect,item.oldIngress,item.newEffect,item.newIngress];if(groupRefs.has(kind))need(same(groupRefs.get(kind),refs),'inconsistent replacement group');else groupRefs.set(kind,refs);
  if(!checked.has(kind)){
   const oldSource=read(item.oldEffect,true),newSource=read(item.newEffect,false),oldIngress=read(item.oldIngress,true),newIngress=read(item.newIngress,false);
   need(oldSource.classification==='research-only-not-qualification'&&newSource.classification===oldSource.classification,'invalid CLI source');
   const {inputSha256:oi,...oldRest}=oldSource,{inputSha256:ni,...newRest}=newSource,oldInputs=object(oi),newInputs=object(ni);need(same(oldRest,newRest),'CLI source observations changed');
   const oldKeys=Object.keys(oldInputs).sort(),newKeys=Object.keys(newInputs).sort(),migration=kind!=='cli-settings-omp'&&!same(oldKeys,newKeys);
   if(migration){const testPath=`test/${kind}-source.test.ts`,common=['src/admin/source-cli-settings-reads.ts','test/fixtures/cli-settings/route-harness.ts',testPath];need(same(oldKeys,[...common,'src/admin/source-cli-settings-contracts.ts','src/admin/registry.ts'].sort())&&same(newKeys,[...common].sort()),'unexpected CLI migration input closure');}
   else need(same(oldKeys,newKeys),'CLI input closure changed');
   for(const [inputs,old] of [[oldInputs,true],[newInputs,false]] as const)for(const name of Object.keys(inputs)){need(!isAbsolute(name)&&!name.includes('\\')&&name.split('/').every(x=>x&&x!=='.'&&x!=='..')&&typeof inputs[name]==='string'&&/^[a-f0-9]{64}$/.test(inputs[name]),'invalid CLI input');need(hash(readInput(name,old))===inputs[name],`CLI signed input mismatch: ${name}`);}
   if(migration){const testPath=`test/${kind}-source.test.ts`;need(oldInputs[testPath]!==newInputs[testPath]&&oldInputs['src/admin/source-cli-settings-reads.ts']===newInputs['src/admin/source-cli-settings-reads.ts']&&oldInputs['test/fixtures/cli-settings/route-harness.ts']===newInputs['test/fixtures/cli-settings/route-harness.ts'],'invalid CLI family migration');}
   else {const allowed=kind==='cli-settings-omp'?'package.json':'src/admin/registry.ts',changed=oldKeys.filter(name=>oldInputs[name]!==newInputs[name]);need(changed.length===1&&changed[0]===allowed,'unexpected CLI input changed');}
   if(kind==='cli-settings-omp'){
    for(const envelope of [oldIngress,newIngress]){exactKeys(envelope,['schemaVersion','classification','profile','controller','result']);need(envelope.schemaVersion===1&&envelope.classification==='research-only-not-qualification'&&envelope.profile===kind,'invalid OMP ingress');}
    const oldController=read(oldIngress.controller,true),newController=read(newIngress.controller,false),oldResult=read(oldIngress.result,true),newResult=read(newIngress.result,false);
    need(oldController.nativeCapsuleSha256===item.oldEffect.sha256&&newController.nativeCapsuleSha256===item.newEffect.sha256&&oldController.resultSha256===oldIngress.result.sha256&&newController.resultSha256===newIngress.result.sha256&&same(oldResult,newResult),'OMP stock observations changed');
    for(const controller of [oldController,newController])for(const key of ['nativeCapsuleSha256','groupSha256','driverSha256','producerSha256'])delete controller[key];need(same(oldController,newController),'OMP controller changed');
   }else{const ids=kind==='cli-masked'?CLI_MASKED_IDS:CLI_SEVEN_IDS;for(const [receipt,effect] of [[oldIngress,item.oldEffect],[newIngress,item.newEffect]] as const)need(receipt.schemaVersion===1&&receipt.classification==='research-only-not-qualification'&&receipt.profile===kind&&same(receipt.operations,ids)&&receipt.sourceSha256===effect.sha256&&typeof receipt.httpSha256==='string'&&/^[a-f0-9]{64}$/.test(receipt.httpSha256),'CLI ingress mismatch');need(oldIngress.httpSha256===newIngress.httpSha256,'CLI HTTP result changed');}
   checked.add(kind);
  }
  validateOwner(row,item as FamilyReplacement);result.set(id,item as FamilyReplacement);
 }
 return result;
}

const familySpecs = [
  { name: 'health-head', ids: [HEALTH_HEAD_ID], native: HEALTH_HEAD_NATIVE, ingress: HEALTH_HEAD_INGRESS },
  { name: 'service-status', ids: Object.keys(SERVICE_STATUS_IDENTITIES), native: SERVICE_STATUS_NATIVE, ingress: SERVICE_STATUS_INGRESS },
  { name: 'service-toggles', ids: Object.keys(SERVICE_TOGGLE_IDENTITIES), native: SERVICE_TOGGLES_NATIVE, ingress: SERVICE_TOGGLES_INGRESS },
  { name: 'specialty-five', ids: [...SPECIALTY_FIVE_IDS], native: SPECIALTY_FIVE_NATIVE, ingress: SPECIALTY_FIVE_INGRESS },
  { name: 'v1-catalog', ids: [...V1_HEAD_IDS], native: V1_CATALOG_NATIVE, ingress: V1_HEAD_INGRESS },
  { name: 'combo-export', ids: [COMBO_EXPORT_ID], native: COMBO_EXPORT_NATIVE, ingress: COMBO_EXPORT_INGRESS },
  { name: 'key-template', ids: Object.keys(KEY_TEMPLATE_IDENTITIES).filter(id => supportedKeyTemplateIdentity(id)), native: KEY_TEMPLATE_NATIVE_SHA256, ingress: KEY_TEMPLATE_INGRESS_SHA256 },
  { name: 'sqlite-read', ids: Object.keys(SQLITE_READ_IDENTITIES), native: SQLITE_NATIVE_SHA256, ingress: SQLITE_INGRESS_SHA256 },
  { name: 'gamification-read', ids: Object.keys(GAMIFICATION_READ_IDENTITIES), native: GAMIFICATION_NATIVE_SHA256, ingress: GAMIFICATION_INGRESS_SHA256 },
  { name: 'discovery', ids: ['GET /api/pricing/models','GET /api/provider-models'], native: DISCOVERY_NATIVE_SHA256, ingress: DISCOVERY_INGRESS_SHA256 },
  { name: 'settings-store', ids: Object.keys(SETTINGS_STORE_IDENTITIES), native: SETTINGS_STORE_NATIVE_SHA256, ingress: SETTINGS_STORE_INGRESS_SHA256 },
] as const;

function staleFamilySpecs(baseline: readonly Record<string, any>[]) {
  return familySpecs.filter(spec => {
    const rows = spec.ids.map(id => baseline.filter(row => row.operationId === id));
    need(rows.every(group => group.length <= 1), 'duplicate family baseline operation');
    const present = rows.filter(group => group.length === 1).length;
    if (!present) return false;
    need(present === spec.ids.length, 'partial family baseline');
    return rows.some(([row]) => !same(row!.effectEvidence,{artifact:`provenance/qualification/${spec.name}-native-${spec.native}.json`,sha256:spec.native})
      || !same(row!.ingressEvidence,{artifact:`provenance/qualification/ingress-${spec.ingress}.json`,sha256:spec.ingress}));
  });
}

const effectOnlySpecs = [
  { name:'settings-read-native', ids:Object.keys(SETTINGS_READ_IDENTITIES), sha:'10d119a8c22f3ebd3301448aeac822417bf50b6ab5e393cdf9563e256f7c60b0' },
  { name:'management-read-native', ids:Object.keys(MANAGEMENT_CONFIG_IDENTITIES), sha:'9c929b4736f1103ef887d7d78d5190e870d4a3836ac60cd4c8183fda0dfa68f8' },
  { name:'stored-usage-direct-native', ids:Object.keys(STORED_USAGE_IDENTITIES), sha:'20875cb787316742b23723b3d18ffa3bb9e2426c8d75d2883ff26427ec80655c' },
] as const;
type EffectOnlyReplacement = { operationId:string; oldEffect:EvidenceRef; newEffect:EvidenceRef; oldTest:Record<string,any>; newTest:Record<string,any> };
function staleEffectOnlySpecs(baseline:readonly Record<string,any>[]) {
  return effectOnlySpecs.filter(spec=>{
    const rows=spec.ids.map(id=>baseline.filter(row=>row.operationId===id));
    need(rows.every(group=>group.length<=1),'duplicate effect-only baseline operation');
    const present=rows.filter(group=>group.length===1).length;
    if(!present)return false;
    need(present===spec.ids.length,'partial effect-only baseline');
    return rows.some(([row])=>!same(row!.effectEvidence,{artifact:`provenance/qualification/${spec.name}-${spec.sha}.json`,sha256:spec.sha}));
  });
}
/** Rebind complete stale native families without touching their independent ingress. */
export function validateEffectOnlyReplacements(value:unknown, baseline:readonly Record<string,any>[], readEvidence:(ref:EvidenceRef,old:boolean)=>Buffer, validateOwner:(row:Record<string,any>,receipt:unknown)=>void):Map<string,EffectOnlyReplacement> {
  const input=object(value);exactKeys(input,['sourceRevision','operations']);
  need(typeof input.sourceRevision==='string' && /^[a-f0-9]{40}$/.test(input.sourceRevision) && Array.isArray(input.operations),'invalid effect-only manifest');
  const specs=staleEffectOnlySpecs(baseline), ids=specs.flatMap(spec=>spec.ids), mappings=input.operations.map((x:unknown)=>object(x));
  need(ids.length>0 && mappings.length===ids.length && new Set(mappings.map((x:Record<string,any>)=>x.operationId)).size===ids.length && ids.every(id=>mappings.some((x:Record<string,any>)=>x.operationId===id)),'incomplete effect-only replacement set');
  const result=new Map<string,EffectOnlyReplacement>(), checked=new Set<string>(), refs=new Map<string,unknown>();
  for(const item of mappings){
    exactKeys(item,['operationId','oldEffect','newEffect','oldTest','newTest']);
    const spec=specs.find(x=>x.ids.includes(item.operationId)),row=baseline.find(x=>x.operationId===item.operationId);
    need(spec && row,'unexpected effect-only operation');
    for(const key of ['oldEffect','newEffect'] as const){const ref=object(item[key]);exactKeys(ref,['artifact','sha256']);need(typeof ref.sha256==='string' && /^[a-f0-9]{64}$/.test(ref.sha256) && ref.artifact===`provenance/qualification/${spec.name}-${ref.sha256}.json`,'invalid effect-only reference');}
    need(same(item.oldEffect,row.effectEvidence) && same(item.oldTest,row.test) && same(item.newEffect,{artifact:`provenance/qualification/${spec.name}-${spec.sha}.json`,sha256:spec.sha}) && !same(item.oldEffect,item.newEffect),'effect-only reference mismatch');
    const freshTest=object(item.newTest);exactKeys(freshTest,['id','caseSha256','outcomeSha256','observedOutcome']);
    need(freshTest.id===row.test.id && /^[a-f0-9]{64}$/.test(freshTest.caseSha256) && /^[a-f0-9]{64}$/.test(freshTest.outcomeSha256) && /^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(freshTest.observedOutcome),'invalid effect-only test binding');
    if(refs.has(spec.name))need(same(refs.get(spec.name),item.oldEffect),'inconsistent effect-only family');else refs.set(spec.name,item.oldEffect);
    const bytes=readEvidence(item.newEffect,false);need(hash(bytes)===item.newEffect.sha256,'effect-only digest mismatch');const fresh=object(JSON.parse(bytes.toString()));
    if(!checked.has(spec.name)){
      const before=readEvidence(item.oldEffect,true);need(hash(before)===item.oldEffect.sha256,'effect-only digest mismatch');const previous=object(JSON.parse(before.toString()));
      const {inputSha256:oi,...a}=previous,{inputSha256:ni,...b}=fresh,oldInputs=object(oi),newInputs=object(ni);
      need(same(a,b) && same(Object.keys(oldInputs).sort(),Object.keys(newInputs).sort()) && Object.hasOwn(oldInputs,WORKFLOW_INPUT) && oldInputs[WORKFLOW_INPUT]!==newInputs[WORKFLOW_INPUT] && Object.keys(oldInputs).every(key=>typeof oldInputs[key]==='string' && /^[a-f0-9]{64}$/.test(oldInputs[key]) && typeof newInputs[key]==='string' && /^[a-f0-9]{64}$/.test(newInputs[key]) && (key===WORKFLOW_INPUT || oldInputs[key]===newInputs[key])),'effect-only observations or inputs changed');
      checked.add(spec.name);
    }
    validateOwner(row,fresh);result.set(item.operationId,item as EffectOnlyReplacement);
  }
  return result;
}

const additionalSpecs=[
 {name:'compression-config-native',ids:Object.keys(COMPRESSION_CONFIG_IDENTITIES),native:'8b3a73ff6139338c7437ca8d022eff26ff06e06962463628381891dde069d55e',ingress:'e0eb48c481ab63e94d9e5ade945e669fc6563773c35a8da2a7e915ae80b2adcb'},
 {name:'usage-models-direct-native',ids:Object.keys(USAGE_MODELS_IDENTITIES),native:'b396c30521352764747ec87d4ba6d6f1270cd919f14480536304544ff55ca42b',ingress:'0a0838fbe8f68cec749061d38c8a1dbdf18e55957bd1149f3f6493f947e1c804'},
 {name:'vscode-catalog-native',ids:VSCODE_IDS,native:VSCODE_NATIVE,ingress:VSCODE_INGRESS},
] as const;
function staleAdditionalSpecs(baseline:readonly Record<string,any>[]) {
 return additionalSpecs.filter(spec=>{const rows=spec.ids.map(id=>baseline.filter(row=>row.operationId===id));need(rows.every(x=>x.length<=1),'duplicate additional family operation');const count=rows.filter(x=>x.length===1).length;if(!count)return false;need(count===spec.ids.length,'partial additional family');return rows.some(([row])=>!same(row!.effectEvidence,{artifact:`provenance/qualification/${spec.name}-${spec.native}.json`,sha256:spec.native}) || !same(row!.ingressEvidence,{artifact:`provenance/qualification/ingress-${spec.ingress}.json`,sha256:spec.ingress}));});
}
/** Compare workflow-bound observations; only the four named unrelated VSCode traffic counters may drift. */
export function sameAdditionalSource(previous:unknown,fresh:unknown,vscode=false):boolean {
 if(same(previous,fresh))return true;
 const a=structuredClone(object(previous)),b=structuredClone(object(fresh)),oi=object(a.inputSha256),ni=object(b.inputSha256);delete a.inputSha256;delete b.inputSha256;
 if(!same(Object.keys(oi).sort(),Object.keys(ni).sort()) || !Object.hasOwn(oi,WORKFLOW_INPUT) || oi[WORKFLOW_INPUT]===ni[WORKFLOW_INPUT] || !Object.keys(oi).every(k=>typeof oi[k]==='string' && /^[a-f0-9]{64}$/.test(oi[k]) && typeof ni[k]==='string' && /^[a-f0-9]{64}$/.test(ni[k]) && (k===WORKFLOW_INPUT || oi[k]===ni[k])))return false;
 if(vscode){
  need(Array.isArray(a.observations)&&Array.isArray(b.observations)&&a.observations.length===2&&b.observations.length===2,'invalid vscode phases');
  for(const name of ['models_get','provider_get','normal_show','raw_root'])for(const obs of [a.observations,b.observations]){const cold=object(obs[0]);need(cold.phase==='cold','invalid vscode cold phase');const item=object(object(cold.cases)[name]);need(Number.isSafeInteger(item.changes)&&item.changes>=0&&item.changes<=4&&Array.isArray(item.changedTables)&&item.changedTables.every((x:unknown)=>x==='proxy_payload_traffic')&&new Set(item.changedTables).size===item.changedTables.length&&(item.changes>0)===(item.changedTables.length>0),'invalid vscode traffic attribution');delete item.changes;delete item.changedTables;}
 }
 return same(a,b);
}
export function validateAdditionalReplacements(value:unknown,baseline:readonly Record<string,any>[],readEvidence:(ref:EvidenceRef,old:boolean)=>Buffer,validateOwner:(row:Record<string,any>,item:FamilyReplacement)=>void):Map<string,FamilyReplacement> {
 const input=object(value);exactKeys(input,['sourceRevision','operations']);need(typeof input.sourceRevision==='string'&&/^[a-f0-9]{40}$/.test(input.sourceRevision)&&Array.isArray(input.operations),'invalid additional manifest');
 const specs=staleAdditionalSpecs(baseline),ids=specs.flatMap(x=>x.ids),items=input.operations.map((x:unknown)=>object(x));need(ids.length>0&&items.length===ids.length&&new Set(items.map((x:Record<string,any>)=>x.operationId)).size===ids.length&&ids.every(id=>items.some((x:Record<string,any>)=>x.operationId===id)),'incomplete additional family set');
 const result=new Map<string,FamilyReplacement>(),checked=new Set<string>(),refs=new Map<string,unknown>();
 const read=(ref:EvidenceRef,old:boolean)=>{const r=object(ref);exactKeys(r,['artifact','sha256']);need(typeof r.sha256==='string'&&/^[a-f0-9]{64}$/.test(r.sha256)&&typeof r.artifact==='string'&&/^provenance\/qualification\/[A-Za-z0-9-]+\.json$/.test(r.artifact),'invalid additional reference');const bytes=readEvidence(ref,old);need(hash(bytes)===ref.sha256,'additional digest mismatch');return object(JSON.parse(bytes.toString()));};
 const ref=(prefix:string,sha:string)=>({artifact:`provenance/qualification/${prefix}-${sha}.json`,sha256:sha});
 for(const item of items){exactKeys(item,['operationId','oldEffect','oldIngress','newEffect','newIngress','oldTest','newTest']);const spec=specs.find(x=>x.ids.includes(item.operationId)),row=baseline.find(x=>x.operationId===item.operationId);need(spec&&row,'unexpected additional operation');
  need(same(item.oldEffect,row.effectEvidence)&&same(item.oldIngress,row.ingressEvidence)&&same(item.oldTest,row.test)&&same(item.newEffect,ref(spec.name,spec.native))&&same(item.newIngress,ref('ingress',spec.ingress)),'additional reference mismatch');
  const t=object(item.newTest);exactKeys(t,['id','caseSha256','outcomeSha256','observedOutcome']);need(t.id===row.test.id&&/^[a-f0-9]{64}$/.test(t.caseSha256)&&/^[a-f0-9]{64}$/.test(t.outcomeSha256)&&/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(t.observedOutcome),'invalid additional test');
  const group=[item.oldEffect,item.oldIngress,item.newEffect,item.newIngress];if(refs.has(spec.name))need(same(refs.get(spec.name),group),'inconsistent additional references');else refs.set(spec.name,group);
  if(!checked.has(spec.name)){
   const old=read(item.oldEffect,true),fresh=read(item.newEffect,false);need(sameAdditionalSource(old,fresh,spec.name==='vscode-catalog-native'),'additional native observations or inputs changed');
   const a=read(item.oldIngress,true),b=read(item.newIngress,false);
   if(spec.name==='compression-config-native')need(sameAdditionalSource(a,b),'compression HTTP observations or inputs changed');
   else if(spec.name==='usage-models-direct-native'){
    need(a.schemaVersion===1&&b.schemaVersion===1&&a.profile==='usage-models'&&b.profile==='usage-models'&&a.classification===b.classification&&same(a.result,b.result),'usage image observations changed');
    const oldFault=read(a.failure,true),newFault=read(b.failure,false);need(sameAdditionalSource(oldFault,newFault),'usage fault changed');
    const oldController=read(a.controller,true),newController=read(b.controller,false);need(oldController.nativeCapsuleSha256===item.oldEffect.sha256&&newController.nativeCapsuleSha256===item.newEffect.sha256&&oldController.resultSha256===a.result.sha256&&newController.resultSha256===b.result.sha256,'usage controller mismatch');
    for(const c of [oldController,newController])for(const k of ['nativeCapsuleSha256','driverSha256','producerSha256'])delete c[k];need(same(oldController,newController),'usage controller behavior changed');read(a.result,true);read(b.result,false);
   } else {
    need(a.nativeSha256===item.oldEffect.sha256&&b.nativeSha256===item.newEffect.sha256&&b.faultSha256===VSCODE_FAULT&&b.stockSha256===VSCODE_HTTP&&b.controllerSha256===VSCODE_CONTROLLER,'vscode envelope mismatch');
    const oldFault=read(ref('vscode-catalog-fault',a.faultSha256),true),newFault=read(ref('vscode-catalog-fault',b.faultSha256),false);need(sameAdditionalSource(oldFault,newFault),'vscode fault changed');
    const oldStock=read(ref('vscode-catalog-http',a.stockSha256),true),newStock=read(ref('vscode-catalog-http',b.stockSha256),false);
    for(const key of ['vscodeProof','visibility','seedChecks'])need(same(oldStock[key],newStock[key]),`vscode stock ${key} changed`);
    for(const name of ['normal_models','normal_alias','raw_models','raw_alias'])need(same(oldStock.cases[name],newStock.cases[name]),'vscode stock cases changed');
    for(const name of ['normal','normal_alias','raw','raw_alias'])need(same(oldStock.storageFault[name],newStock.storageFault[name]),'vscode stock fault changed');
    const oc=read(ref('vscode-catalog-controller',a.controllerSha256),true),nc=read(ref('vscode-catalog-controller',b.controllerSha256),false);need(oc.nativeCapsuleSha256===item.oldEffect.sha256&&nc.nativeCapsuleSha256===item.newEffect.sha256&&oc.resultSha256===a.stockSha256&&nc.resultSha256===b.stockSha256,'vscode controller mismatch');
   }
   checked.add(spec.name);
  }
  validateOwner(row,item as FamilyReplacement);result.set(item.operationId,item as FamilyReplacement);
 }
 return result;
}

/** Ignore only bounded asynchronous telemetry attribution; retain all other observations. */
function normalizeTelemetry(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeTelemetry);
  if (!value || typeof value !== 'object') return value;
  const source = value as Record<string, unknown>, copy: Record<string, unknown> = {};
  if ('changes' in source || 'changedTables' in source) {
    need(Number.isSafeInteger(source.changes) && Number(source.changes) >= 0 && Array.isArray(source.changedTables)
      && source.changedTables.every(table => table === 'proxy_payload_traffic'), 'invalid telemetry attribution');
  }
  for (const [key, item] of Object.entries(source)) if (key !== 'changes' && key !== 'changedTables') copy[key] = normalizeTelemetry(item);
  return copy;
}

/** Only the cold catalogue's bounded asynchronous traffic count may differ. */
export function sameDiscoveryObservations(previous: unknown, fresh: unknown): boolean {
  if (same(previous,fresh)) return true;
  need(Array.isArray(previous) && Array.isArray(fresh) && previous.length === 2 && fresh.length === 2, 'invalid discovery phases');
  const oldCopy=structuredClone(previous), newCopy=structuredClone(fresh);
  const oldPhase=object(oldCopy[0]),newPhase=object(newCopy[0]);
  need(oldPhase.phase==='cold' && newPhase.phase==='cold', 'invalid discovery cold phase');
  const oldCatalog=object(object(oldPhase.cases).catalog),newCatalog=object(object(newPhase.cases).catalog);
  for(const row of [oldCatalog,newCatalog]) need(Number.isSafeInteger(row.changes) && row.changes >= 0 && row.changes <= 7
    && same(row.changedTables,['proxy_payload_traffic']), 'invalid discovery traffic attribution');
  delete oldCatalog.changes;delete newCatalog.changes;
  return same(oldCopy,newCopy);
}

/** Bind all admitted dependent families to their owning modules and signed observations. */
export function validateFamilyEvidenceReplacements(value: unknown, baseline: readonly Record<string, any>[], readEvidence: (ref: EvidenceRef, old: boolean) => Buffer, validateOwner: (row: Record<string, any>, replacement: FamilyReplacement) => void): Map<string, FamilyReplacement> {
  const input = object(value); exactKeys(input, ['sourceRevision', 'operations']);
  need(typeof input.sourceRevision === 'string' && /^[a-f0-9]{40}$/.test(input.sourceRevision) && Array.isArray(input.operations), 'invalid family replacement manifest');
  const ids = staleFamilySpecs(baseline).flatMap(spec => [...spec.ids]), mappings = input.operations.map((item: unknown) => object(item));
  need(ids.length > 0, 'no stale family requires replacement');
  need(mappings.length === ids.length && new Set(mappings.map((item: Record<string, any>) => item.operationId)).size === ids.length && ids.every(id => mappings.some((item: Record<string, any>) => item.operationId === id)), 'incomplete family replacement set');
  const result = new Map<string, FamilyReplacement>(), checked = new Set<string>(), groupRefs = new Map<string, unknown>();
  const read = (ref: EvidenceRef, old: boolean) => { const bytes = readEvidence(ref, old); need(hash(bytes) === ref.sha256, 'family evidence digest mismatch'); return object(JSON.parse(bytes.toString())); };
  for (const item of mappings) {
    exactKeys(item, ['operationId', 'oldEffect', 'oldIngress', 'newEffect', 'newIngress', 'oldTest', 'newTest']);
    const id = item.operationId as string, spec = familySpecs.find(family => (family.ids as readonly string[]).includes(id));
    need(spec, 'unexpected family operation');
    const rows = baseline.filter(row => row.operationId === id); need(rows.length === 1, `family baseline missing: ${id}`); const row = rows[0]!;
    for (const key of ['oldEffect', 'oldIngress', 'newEffect', 'newIngress'] as const) {
      const ref = object(item[key]); exactKeys(ref, ['artifact', 'sha256']);
      need(typeof ref.sha256 === 'string' && /^[a-f0-9]{64}$/.test(ref.sha256) && typeof ref.artifact === 'string' && /^provenance\/qualification\/[A-Za-z0-9-]+\.json$/.test(ref.artifact), 'invalid family reference');
    }
    need(same(item.oldEffect, row.effectEvidence) && same(item.oldIngress, row.ingressEvidence) && same(item.oldTest, row.test), `family baseline mismatch: ${id}`);
    need(same(item.newEffect, {artifact:`provenance/qualification/${spec.name}-native-${spec.native}.json`,sha256:spec.native})
      && same(item.newIngress, {artifact:`provenance/qualification/ingress-${spec.ingress}.json`,sha256:spec.ingress})
      && (!same(item.oldEffect,item.newEffect) || !same(item.oldIngress,item.newIngress)), `unowned family replacement: ${id}`);
    const refs = [item.oldEffect,item.oldIngress,item.newEffect,item.newIngress];
    if (groupRefs.has(spec.name)) need(same(groupRefs.get(spec.name),refs), 'inconsistent family references'); else groupRefs.set(spec.name,refs);
    const freshTest = object(item.newTest); exactKeys(freshTest, ['id','caseSha256','outcomeSha256','observedOutcome']);
    need(freshTest.id === row.test.id && /^[a-f0-9]{64}$/.test(freshTest.caseSha256) && /^[a-f0-9]{64}$/.test(freshTest.outcomeSha256)
      && /^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(freshTest.observedOutcome), `invalid family test binding: ${id}`);
    if (!checked.has(spec.name)) {
      const previous = read(item.oldEffect, true), fresh = read(item.newEffect, false), oldInputs = object(previous.inputSha256), newInputs = object(fresh.inputSha256);
      need(same(Object.keys(oldInputs).sort(), Object.keys(newInputs).sort()) && Object.hasOwn(oldInputs, WORKFLOW_INPUT)
        && (same(item.oldEffect,item.newEffect) ? same(oldInputs,newInputs) : oldInputs[WORKFLOW_INPUT] !== newInputs[WORKFLOW_INPUT]), 'family input closure mismatch');
      for (const key of Object.keys(oldInputs)) need(typeof oldInputs[key] === 'string' && /^[a-f0-9]{64}$/.test(oldInputs[key]) && typeof newInputs[key] === 'string' && /^[a-f0-9]{64}$/.test(newInputs[key]) && (key === WORKFLOW_INPUT || oldInputs[key] === newInputs[key]), `family input changed: ${key}`);
      const {inputSha256:_old, observations:oldObs, ...oldRest} = previous, {inputSha256:_new, observations:newObs, ...newRest} = fresh;
      need(same(oldRest,newRest) && (spec.name === 'discovery' ? sameDiscoveryObservations(oldObs,newObs)
        : same(spec.name === 'specialty-five' || spec.name === 'v1-catalog' ? normalizeTelemetry(oldObs) : oldObs, spec.name === 'specialty-five' || spec.name === 'v1-catalog' ? normalizeTelemetry(newObs) : newObs)), 'family observations changed');
      const oldIngress = read(item.oldIngress, true), newIngress = read(item.newIngress, false);
      const typed = ['key-template','sqlite-read','gamification-read','discovery','settings-store'].includes(spec.name);
      if (!typed) need(oldIngress.nativeSha256 === item.oldEffect.sha256 && newIngress.nativeSha256 === item.newEffect.sha256, 'family ingress native mismatch');
      if (typed) {
        const profile = spec.name === 'key-template' ? 'key-templates' : spec.name === 'sqlite-read' ? 'sqlite-read-projections' : spec.name === 'discovery' ? 'discovery-models' : spec.name;
        const controllerPrefix = spec.name === 'key-template' ? 'key-template-image-controller' : spec.name === 'sqlite-read' ? 'sqlite-read-http-controller' : spec.name === 'discovery' ? 'discovery-http-controller' : `${spec.name}-controller`;
        const resultPrefix = spec.name === 'key-template' ? 'key-template-image-result' : spec.name === 'sqlite-read' ? 'sqlite-read-http-result' : spec.name === 'discovery' ? 'discovery-http-result' : `${spec.name}-http`;
        const faultPrefix = spec.name === 'sqlite-read' ? 'sqlite-read-native-failure' : spec.name === 'discovery' ? 'discovery-fault' : `${spec.name}-failure`;
        const reference = (value: unknown, prefix: string): EvidenceRef => {
          const ref = object(value); exactKeys(ref,['artifact','sha256']);
          need(typeof ref.sha256 === 'string' && /^[a-f0-9]{64}$/.test(ref.sha256) && ref.artifact === `provenance/qualification/${prefix}-${ref.sha256}.json`, 'invalid typed family reference');
          return ref as EvidenceRef;
        };
        const shape = spec.name === 'key-template' ? ['schemaVersion','classification','profile','controller','result'] : ['schemaVersion','classification','profile','controller','result','fault'];
        for (const envelope of [oldIngress,newIngress]) { exactKeys(envelope,shape); need(envelope.schemaVersion === 1 && envelope.classification === 'research-only-not-qualification' && envelope.profile === profile, 'invalid family envelope'); }
        const oldController = read(reference(oldIngress.controller,controllerPrefix),true), newController = read(reference(newIngress.controller,controllerPrefix),false);
        need(oldController.nativeCapsuleSha256 === item.oldEffect.sha256 && newController.nativeCapsuleSha256 === item.newEffect.sha256, 'family controller native mismatch');
        const oldResult = reference(oldIngress.result,resultPrefix), newResult = reference(newIngress.result,resultPrefix);
        need(oldController.resultSha256 === oldResult.sha256 && newController.resultSha256 === newResult.sha256
          && same(oldResult,newResult) && same(read(oldResult,true),read(newResult,false)), 'family stock observations changed');
        const oldControllerStable = structuredClone(oldController), newControllerStable = structuredClone(newController);
        for (const controller of [oldControllerStable,newControllerStable]) for (const key of ['nativeCapsuleSha256','driverSha256','producerSha256','groupSha256']) delete controller[key];
        need(same(oldControllerStable,newControllerStable), 'family controller behavior changed');
        if (spec.name !== 'key-template') {
          const oldFault = reference(oldIngress.fault,faultPrefix), newFault = reference(newIngress.fault,faultPrefix);
          const expectedFault = spec.name === 'sqlite-read' ? SQLITE_FAULT_SHA256 : spec.name === 'gamification-read' ? GAMIFICATION_FAULT_SHA256 : spec.name === 'discovery' ? DISCOVERY_FAULT_SHA256 : SETTINGS_STORE_FAULT_SHA256;
          need(newFault.sha256 === expectedFault, 'unowned family fault reference');
          const oldValue = read(oldFault,true), newValue = read(newFault,false), {inputSha256:oi, ...oldRest} = oldValue, {inputSha256:ni, ...newRest} = newValue;
          const oldFaultInputs = object(oi), newFaultInputs = object(ni);
          need(same(oldRest,newRest) && same(Object.keys(oldFaultInputs).sort(),Object.keys(newFaultInputs).sort()) && Object.hasOwn(oldFaultInputs,WORKFLOW_INPUT)
            && (same(oldFault,newFault) ? same(oldFaultInputs,newFaultInputs) : oldFaultInputs[WORKFLOW_INPUT] !== newFaultInputs[WORKFLOW_INPUT])
            && Object.keys(oldFaultInputs).every(key => key === WORKFLOW_INPUT || oldFaultInputs[key] === newFaultInputs[key]), 'family fault observations or inputs changed');
        }
      }
      for (const ingress of [oldIngress, newIngress]) {
        if (['health-head', 'service-status', 'service-toggles'].includes(spec.name)) {
          const digest = spec.name === 'health-head' ? ingress.stockControllerSha256 : ingress.controllerSha256;
          need(typeof digest === 'string' && /^[a-f0-9]{64}$/.test(digest), 'missing family controller binding');
        }
      }
      const a = structuredClone(oldIngress), b = structuredClone(newIngress);
      for (const receipt of [a, b]) {
        delete receipt.nativeSha256;
        delete receipt.controllerSha256;
        delete receipt.stockControllerSha256;
        if (typed) { delete receipt.controller; delete receipt.fault; }
      }
      if (spec.name === 'combo-export') {
        need(typeof oldIngress.failureSha256 === 'string' && /^[a-f0-9]{64}$/.test(oldIngress.failureSha256) && newIngress.failureSha256 === COMBO_EXPORT_FAILURE, 'combo failure binding mismatch');
        const oldFailure = read({artifact:`provenance/qualification/combo-export-failure-${oldIngress.failureSha256}.json`,sha256:oldIngress.failureSha256}, true);
        const newFailure = read({artifact:`provenance/qualification/combo-export-failure-${COMBO_EXPORT_FAILURE}.json`,sha256:COMBO_EXPORT_FAILURE}, false);
        const {inputSha256:oldFailureInputs, ...oldFailureRest} = oldFailure, {inputSha256:newFailureInputs, ...newFailureRest} = newFailure;
        const oi = object(oldFailureInputs), ni = object(newFailureInputs);
        need(same(oldFailureRest,newFailureRest) && same(Object.keys(oi).sort(),Object.keys(ni).sort()) && Object.hasOwn(oi,WORKFLOW_INPUT)
          && (oldIngress.failureSha256 === COMBO_EXPORT_FAILURE ? same(oi,ni) : oi[WORKFLOW_INPUT] !== ni[WORKFLOW_INPUT])
          && Object.keys(oi).every(key => key === WORKFLOW_INPUT || oi[key] === ni[key]), 'combo failure observations or inputs changed');
        delete a.failureSha256; delete b.failureSha256;
      }
      need(same(a,b), 'family ingress observations changed'); checked.add(spec.name);
    }
    validateOwner(row, item as FamilyReplacement); result.set(id, item as FamilyReplacement);
  }
  return result;
}

/** A mapping cannot substitute the direct outcome computed by the current run. */
export function validateFamilyFreshTest(replacement: {newTest: unknown}, computed: unknown, id: string): void {
  need(same(replacement.newTest, computed), `family fresh test mismatch: ${id}`);
}

export function requireCurrentFamilyEvidence(baseline: readonly Record<string, any>[], replacement: unknown): void {
  const outdated = staleFamilySpecs(baseline);
  need(!outdated.length || replacement !== undefined, 'outdated family evidence requires complete replacements');
}

/** Verify shared producer inputs once per distinct signed receipt in this pass. */
export function checkCandidateLifecycles(
  rows: readonly Record<string, any>[],
  readReceipt: (ref: EvidenceRef) => Buffer,
  readInput: (name: string) => Buffer,
): void {
  const checked = new Map<string, string>();
  for (const row of rows) {
    if (!row.lifecycleEvidence) continue;
    const ref = object(row.lifecycleEvidence);
    need(typeof ref.artifact === 'string' && typeof ref.sha256 === 'string', 'invalid lifecycle reference');
    if (checked.has(ref.artifact)) {
      need(checked.get(ref.artifact) === ref.sha256, 'conflicting lifecycle references');
      continue;
    }
    const receipt = object(JSON.parse(readReceipt({artifact: ref.artifact, sha256: ref.sha256}).toString()));
    for (const [name, digest] of Object.entries(object(receipt.inputSha256))) {
      need(typeof digest === 'string' && /^[a-f0-9]{64}$/.test(digest) && !isAbsolute(name) && !name.includes('\\') && name.split('/').every(x => x && x !== '.' && x !== '..'), 'unsafe lifecycle input');
      need(hash(readInput(name)) === digest, `lifecycle input changed: ${name}`);
    }
    checked.set(ref.artifact, ref.sha256);
  }
}

const CORE_RECEIPT_NAMES = ['core-lifecycle', 'a2a-lifecycle', 'csrf-lifecycle', 'combo-lifecycle', 'concurrency-lifecycle', 'deprecated-provider-sweep'] as const;
const WORKFLOW_INPUT = '.github/workflows/qualification.yml';
type CoreCapture = { old: EvidenceRef; newPath: string; newSha256: string; bindings: { operationId: string; field: string }[] };

/** Join only complete, observed core captures whose signed input closure changed solely in the workflow. */
export function validateCoreCaptures(value: unknown, baseline: readonly Record<string, any>[], readOld: (ref: EvidenceRef) => Buffer, readNew: (path: string) => Buffer, readInput: (path: string, old: boolean) => Buffer) {
  const manifest = object(value); exactKeys(manifest, ['previousRevision', 'captures']);
  need(typeof manifest.previousRevision === 'string' && /^[a-f0-9]{40}$/.test(manifest.previousRevision) && Array.isArray(manifest.captures) && manifest.captures.length === CORE_RECEIPT_NAMES.length, 'invalid core capture manifest');
  const seen = new Set<string>(), result = new Map<string, {ref: EvidenceRef; bytes: Buffer; path: string}>();
  for (const raw of manifest.captures) {
    const entry = object(raw) as CoreCapture; exactKeys(entry, ['old', 'newPath', 'newSha256', 'bindings']);
    const old = object(entry.old); exactKeys(old, ['artifact', 'sha256']);
    need(typeof old.artifact === 'string' && typeof old.sha256 === 'string' && /^[a-f0-9]{64}$/.test(old.sha256), 'invalid core old reference');
    const prefix = CORE_RECEIPT_NAMES.find(name => old.artifact === `provenance/qualification/${name}-${old.sha256}.json`);
    need(prefix && !seen.has(prefix), 'unexpected or duplicate core capture'); seen.add(prefix);
    need(typeof entry.newPath === 'string' && isAbsolute(entry.newPath) && typeof entry.newSha256 === 'string' && /^[a-f0-9]{64}$/.test(entry.newSha256) && Array.isArray(entry.bindings), 'invalid core capture');
    const expected: {operationId:string;field:string}[] = [];
    for (const row of baseline) for (const [field, ref] of Object.entries(row)) {
      if (!field.endsWith('Evidence') || !ref || typeof ref !== 'object' || Array.isArray(ref)) continue;
      if (String((ref as Record<string, unknown>).artifact).startsWith(`provenance/qualification/${prefix}-`)) {
        need(same(ref, old), 'unexpected core artifact');
        expected.push({operationId: row.operationId, field});
      }
    }
    const key = (x: {operationId:string;field:string}) => `${x.operationId}\0${x.field}`;
    need(expected.length > 0 && entry.bindings.every(x => x && typeof x.operationId === 'string' && typeof x.field === 'string' && Object.keys(x).sort().join(',') === 'field,operationId') && same(entry.bindings.map(key).sort(), expected.map(key).sort()), 'core capture bindings mismatch');
    const oldBytes = readOld(old as EvidenceRef), newBytes = readNew(entry.newPath);
    need(hash(oldBytes) === old.sha256 && hash(newBytes) === entry.newSha256 && old.sha256 !== entry.newSha256, 'core capture digest mismatch');
    const previous = object(JSON.parse(oldBytes.toString())), fresh = object(JSON.parse(newBytes.toString()));
    const oldInputs = object(previous.inputSha256), newInputs = object(fresh.inputSha256);
    const {inputSha256: _old, ...oldRest} = previous, {inputSha256: _fresh, ...newRest} = fresh;
    need(same(oldRest, newRest) && same(Object.keys(oldInputs).sort(), Object.keys(newInputs).sort()) && Object.hasOwn(oldInputs, WORKFLOW_INPUT), 'core capture observations or input closure changed');
    for (const name of Object.keys(oldInputs)) {
      need(!isAbsolute(name) && !name.includes('\\') && name.split('/').every(x => x && x !== '.' && x !== '..') && typeof oldInputs[name] === 'string' && /^[a-f0-9]{64}$/.test(oldInputs[name]) && typeof newInputs[name] === 'string' && /^[a-f0-9]{64}$/.test(newInputs[name]), 'unsafe core capture input');
      need(hash(readInput(name, true)) === oldInputs[name] && hash(readInput(name, false)) === newInputs[name], `core capture input mismatch: ${name}`);
      need(name === WORKFLOW_INPUT || oldInputs[name] === newInputs[name], `core capture unrelated input changed: ${name}`);
    }
    need(oldInputs[WORKFLOW_INPUT] !== newInputs[WORKFLOW_INPUT], 'core workflow input did not change');
    result.set(old.artifact, {ref: {artifact: `provenance/qualification/${prefix}-${entry.newSha256}.json`, sha256: entry.newSha256}, bytes: newBytes, path: entry.newPath});
  }
  need(seen.size === CORE_RECEIPT_NAMES.length, 'incomplete core capture set');
  return result;
}

const INGRESS_PROFILES = ['api-preflight', 'local-pricing-defaults', 'management-config-reads', 'public-lifecycle', 'public-readiness', 'settings-local-reads', 'settings-thinking-budget', 'stored-usage', 'default'] as const;

/** Compare exact retained/captured ingress coverage; the owning validator checks every new binding. */
export function validateIngressCaptures(value: unknown, baseline: readonly Record<string, any>[], readOld: (ref: EvidenceRef) => Buffer, readNew: (path: string) => Buffer, readInput: (name: string, old: boolean) => Buffer, validate: (row: Record<string, any>, ref: EvidenceRef, bytes: Buffer) => void) {
  const manifest = object(value); exactKeys(manifest, ['previousRevision', 'captures']);
  need(typeof manifest.previousRevision === 'string' && /^[a-f0-9]{40}$/.test(manifest.previousRevision) && Array.isArray(manifest.captures) && manifest.captures.length === INGRESS_PROFILES.length, 'invalid ingress capture manifest');
  const result = new Map<string, {ref: EvidenceRef; bytes: Buffer; path: string}>(), seen = new Set<string>();
  const oldCache = new Map<string, Buffer>(), activeProfiles = new Map<string, string>(), oldDigests = new Map<string, string>();
  for (const row of baseline) {
    if (!row.ingressEvidence) continue;
    const ref = object(row.ingressEvidence);
    need(typeof ref.artifact === 'string' && typeof ref.sha256 === 'string', 'invalid ingress baseline reference');
    if (oldCache.has(ref.artifact)) need(oldDigests.get(ref.artifact) === ref.sha256, 'conflicting ingress baseline references');
    else {
      const bytes = readOld(ref as EvidenceRef);
      need(hash(bytes) === ref.sha256, 'ingress baseline digest mismatch');
      oldCache.set(ref.artifact, bytes); oldDigests.set(ref.artifact, ref.sha256);
      const receipt = object(JSON.parse(bytes.toString()));
      const profile = receipt.producer === 'ingress-cohort' ? receipt.profile : receipt.inputs && typeof receipt.inputs === 'object' && !Array.isArray(receipt.inputs) && receipt.inputs.sha256 ? 'default' : undefined;
      if (typeof profile === 'string' && INGRESS_PROFILES.includes(profile as typeof INGRESS_PROFILES[number])) {
        need(!activeProfiles.has(profile), 'ambiguous ingress baseline producer');
        activeProfiles.set(profile, ref.artifact);
      }
    }
  }
  need(activeProfiles.size === INGRESS_PROFILES.length, 'incomplete ingress baseline producer set');
  for (const raw of manifest.captures) {
    const entry = object(raw) as CoreCapture; exactKeys(entry, ['old', 'newPath', 'newSha256', 'bindings']);
    const old = object(entry.old); exactKeys(old, ['artifact', 'sha256']);
    need(typeof old.sha256 === 'string' && /^[a-f0-9]{64}$/.test(old.sha256) && old.artifact === `provenance/qualification/ingress-${old.sha256}.json` && typeof entry.newPath === 'string' && isAbsolute(entry.newPath) && /^[a-f0-9]{64}$/.test(entry.newSha256) && Array.isArray(entry.bindings), 'invalid ingress capture');
    need(!result.has(old.artifact), 'duplicate ingress capture');
    const previousBytes = oldCache.get(old.artifact);
    need(previousBytes, 'ingress old artifact is not active');
    const bytes = readNew(entry.newPath);
    need(hash(previousBytes) === old.sha256 && hash(bytes) === entry.newSha256 && old.sha256 !== entry.newSha256, 'ingress capture digest mismatch');
    const previous = object(JSON.parse(previousBytes.toString())), fresh = object(JSON.parse(bytes.toString()));
    const profile = previous.producer === 'ingress-cohort' ? previous.profile : 'default';
    need(typeof profile === 'string' && INGRESS_PROFILES.includes(profile as typeof INGRESS_PROFILES[number]) && !seen.has(profile) && (profile === 'default' ? fresh.producer === undefined : fresh.producer === 'ingress-cohort' && fresh.profile === profile), 'unexpected ingress producer');
    need(activeProfiles.get(profile) === old.artifact, 'ingress producer baseline mismatch');
    seen.add(profile);
    const matching = baseline.filter(row => row.ingressEvidence && same(row.ingressEvidence, old));
    const expected = matching.map(row => ({operationId: row.operationId, field: 'ingressEvidence'}));
    const key = (item: {operationId:string;field:string}) => `${item.operationId}\0${item.field}`;
    need(expected.length > 0 && entry.bindings.every(item => item && typeof item.operationId === 'string' && item.field === 'ingressEvidence' && Object.keys(item).sort().join(',') === 'field,operationId') && same(entry.bindings.map(key).sort(), expected.map(key).sort()), 'ingress capture bindings mismatch');
    const oldOriginal = object(profile === 'default' ? object(previous.inputs).sha256 : previous.inputs);
    const newOriginal = object(profile === 'default' ? object(fresh.inputs).sha256 : fresh.inputs);
    need(same(Object.keys(oldOriginal).sort(), Object.keys(newOriginal).sort()) && Object.hasOwn(oldOriginal, WORKFLOW_INPUT), 'ingress input closure changed');
    for (const name of Object.keys(oldOriginal)) {
      need(!isAbsolute(name) && !name.includes('\\') && name.split('/').every(part => part && part !== '.' && part !== '..') && typeof oldOriginal[name] === 'string' && /^[a-f0-9]{64}$/.test(oldOriginal[name]) && typeof newOriginal[name] === 'string' && /^[a-f0-9]{64}$/.test(newOriginal[name]), 'unsafe ingress input');
      need(hash(readInput(name, true)) === oldOriginal[name] && hash(readInput(name, false)) === newOriginal[name], `ingress input mismatch: ${name}`);
      need(name === WORKFLOW_INPUT || oldOriginal[name] === newOriginal[name], `ingress unrelated input changed: ${name}`);
    }
    need(oldOriginal[WORKFLOW_INPUT] !== newOriginal[WORKFLOW_INPUT], 'ingress workflow input did not change');
    const oldCopy = structuredClone(previous), newCopy = structuredClone(fresh);
    const oldMap = object(profile === 'default' ? object(oldCopy.inputs).sha256 : oldCopy.inputs), newMap = object(profile === 'default' ? object(newCopy.inputs).sha256 : newCopy.inputs);
    delete oldMap[WORKFLOW_INPUT]; delete newMap[WORKFLOW_INPUT];
    if (profile !== 'default') {
      const oldStage = object(object(oldCopy.export).inputs), newStage = object(object(newCopy.export).inputs);
      need(oldStage[WORKFLOW_INPUT] === oldOriginal[WORKFLOW_INPUT] && newStage[WORKFLOW_INPUT] === newOriginal[WORKFLOW_INPUT], 'ingress staged workflow mismatch');
      delete oldStage[WORKFLOW_INPUT]; delete newStage[WORKFLOW_INPUT];
    } else {
      need(Array.isArray(oldCopy.health) && Array.isArray(newCopy.health) && oldCopy.health.length === 2 && newCopy.health.length === 2, 'invalid ingress health timestamps');
      for (let i = 0; i < 2; i++) {
        const before = object(oldCopy.health[i]), after = object(newCopy.health[i]);
        need(typeof before.timestamp === 'string' && typeof after.timestamp === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(before.timestamp) && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(after.timestamp), 'invalid ingress timestamp');
        delete before.timestamp; delete after.timestamp;
      }
    }
    need(same(oldCopy, newCopy), 'ingress observations or staged inputs changed');
    const ref = {artifact: `provenance/qualification/ingress-${entry.newSha256}.json`, sha256: entry.newSha256};
    for (const row of matching) validate(row, ref, bytes);
    result.set(old.artifact, {ref, bytes, path: entry.newPath});
  }
  need(seen.size === INGRESS_PROFILES.length, 'incomplete ingress capture set');
  return result;
}

/** Check a family before its rows lose their enclosing evidence scope. */
export function validateFamilyCandidate(value: unknown, revision: string, inventoryHash: string) {
  const candidate = object(value);
  need(candidate.status === 'held-not-production-qualification' && candidate.baselineRevision === revision
    && candidate.baselineEligibilitySha256 === inventoryHash && Array.isArray(candidate.operations), 'invalid builder result');
  need(!Object.hasOwn(candidate, 'coverageScope'), 'scoped research cannot be assembled as complete operation coverage');
  return candidate;
}

export function validateAssemblyToolChanges(paths: string[]): void {
  const allowed = new Set(['scripts/assemble-qualification-candidate.ts', 'test/assemble-qualification-candidate.test.ts']);
  need(paths.every(path => allowed.has(path)), 'changes after evidence collection must be confined to the assembler and its tests');
}

export function readBuiltProviderProof(directory: string, row: Record<string, any>): Buffer {
  const ref = object(row.executionEvidence);
  need(/^[a-f0-9]{64}$/.test(ref.sha256) && ref.artifact === `provenance/qualification/provider-inference-${ref.sha256}.json`, 'invalid provider proof reference');
  const bytes = file(resolve(directory, ref.artifact));
  const proof = object(JSON.parse(bytes.toString()));
  need(hash(bytes) === ref.sha256 && proof.kind === 'provider-inference' && proof.operationId === row.operationId
    && same(proof.test, row.test), 'builder provider proof mismatch');
  return bytes;
}

/** Only the new direct test and the verifier dispatch file may differ on this refresh path. */
export function validateProviderProofRefresh(previous: Record<string, any>, next: Record<string, any>, verifierDigest: string): void {
  const {test: oldTest, fixtureInputs: oldInputs, ...oldBody} = previous;
  const {test: nextTest, fixtureInputs: nextInputs, ...newBody} = next;
  const dispatch = 'scripts/verify-qualification.ts';
  need(oldBody.kind === 'provider-inference' && same(oldBody, newBody), 'provider observations or runtime changed');
  need(oldTest.id === nextTest.id && oldTest.outcomeSha256 === nextTest.outcomeSha256, 'provider direct outcome changed');
  need(typeof oldInputs[dispatch] === 'string' && nextInputs[dispatch] === verifierDigest
    && same({...oldInputs, [dispatch]: verifierDigest}, nextInputs), 'provider fixture inputs changed');
}

/** Existing root evidence must be an ordinary matching file, including its ancestors. */
export function validateExistingProviderProof(path: string, proof: Buffer): void {
  need(isAbsolute(path) && realpathSync(dirname(path)) === dirname(path), 'invalid proof parent');
  const info = lstatSync(path, {throwIfNoEntry: false});
  if (info !== undefined) need(file(path).equals(proof), 'conflicting builder proof');
}

/** Produce only a private candidate; normal release gates still own acceptance. */
export function assemble(manifestPath: string, output: string): void {
  privatePath(manifestPath); privatePath(output);
  need(realpathSync(resolve(output, '..')) === resolve(output, '..') && !existsSync(output), 'output must be fresh');
  const manifestBytes = file(manifestPath), m = object(JSON.parse(manifestBytes.toString()));
  need(m.schemaVersion === 1 && /^[a-f0-9]{40}$/.test(m.baselineRevision) && /^[a-f0-9]{40}$/.test(m.testedRevision)
    && /^[a-f0-9]{40}$/.test(m.evidenceRevision) && /^[a-f0-9]{64}$/.test(m.acpSha256) && m.exitCode === 0, 'invalid run manifest');
  need(Array.isArray(m.newOperations) && m.newOperations.length > 0 && Array.isArray(m.builders) && m.builders.length > 0 && Array.isArray(m.allowedSkips), 'missing batch inputs');
  const wanted = m.newOperations.map((v: unknown) => object(v));
  need(wanted.every((x: any) => typeof x.operationId === 'string' && x.operationId.length && typeof x.passName === 'string' && x.passName.length)
    && new Set(wanted.map((x: any) => x.operationId)).size === wanted.length && new Set(wanted.map((x: any) => x.passName)).size === wanted.length
    && m.allowedSkips.every((x: unknown) => typeof x === 'string' && x.length), 'invalid batch identities');
  for (const path of [m.log, m.files, ...m.builders]) { need(typeof path === 'string', 'invalid input path'); privatePath(path); }
  const logBytes = file(m.log), filesBytes = file(m.files);
  need(hash(logBytes) === m.logSha256 && hash(filesBytes) === m.filesSha256, 'run input digest mismatch');
  const assemblyRevision = git('rev-parse', 'HEAD').trim();
  need(git('status', '--porcelain', '--untracked-files=all').trim() === '', 'assembly source must be clean');
  if (assemblyRevision !== m.evidenceRevision) {
    signed(assemblyRevision);
    git('merge-base', '--is-ancestor', m.evidenceRevision, assemblyRevision);
    validateAssemblyToolChanges(git('diff', '--name-only', '--no-renames', m.evidenceRevision, assemblyRevision).trim().split('\n').filter(Boolean));
  }
  for (const revision of [m.baselineRevision, m.testedRevision, m.evidenceRevision]) signed(revision);
  git('merge-base', '--is-ancestor', m.baselineRevision, m.testedRevision);
  git('merge-base', '--is-ancestor', m.testedRevision, m.evidenceRevision);
  const acpPath = `provenance/qualification/native-acp-${m.acpSha256}.json`;
  const changes = git('diff', '--name-only', m.testedRevision, m.evidenceRevision).trim().split('\n');
  need(changes.length === 1 && changes[0] === acpPath, 'post-run changes must contain only the signed ACP proof');
  const proofBytes = file(resolve(root, acpPath));
  need(hash(proofBytes) === m.acpSha256 && Buffer.from(git('show', `${m.evidenceRevision}:${acpPath}`)).equals(proofBytes)
    && object(JSON.parse(proofBytes.toString())).sourceRevision === m.testedRevision, 'ACP proof identity mismatch');
  const baselineBytes = Buffer.from(git('show', `${m.baselineRevision}:contracts/release-eligibility.json`));
  need(file(resolve(root, 'contracts/release-eligibility.json')).equals(baselineBytes), 'baseline inventory changed');
  const inventory = object(JSON.parse(baselineBytes.toString()));
  need(Array.isArray(inventory.operations) && inventory.operations.length > 0, 'empty baseline');
  const baseline = inventory.operations.map(object), baselineIds = baseline.map(x => x.operationId);
  need(new Set(baselineIds).size === baseline.length && wanted.every((x: any) => !baselineIds.includes(x.operationId)), 'operation collision');
  const inventoryHash = hash(baselineBytes);
  const builders = m.builders.map((path: string) => ({
    path,
    candidate: validateFamilyCandidate(JSON.parse(file(path).toString()), m.evidenceRevision, inventoryHash),
  }));
  const builtRows = builders.flatMap((x: any) => x.candidate.operations.map((row: unknown) => ({
    row: object(row), parent: resolve(x.path, '..'), refresh: x.candidate.refreshProviderEvidence === true
  })));
  const additions = builtRows.filter((entry: any) => !entry.refresh);
  const providerRefresh = new Map<string, Record<string, any>>();
  for (const {row, parent, refresh} of builtRows) {
    if (!refresh) continue;
    const id = row.operationId;
    const retained = baseline.find(entry => entry.operationId === id);
    need(retained && !providerRefresh.has(id) && PROVIDER_INFERENCE_ROUTES.some(route => route.operationId === id), 'invalid provider refresh operation');
    const {test: priorTest, executionEvidence: oldRef, ...oldRow} = retained;
    const {test: newTest, executionEvidence: newRef, ...newRow} = row;
    need(same(oldRow, newRow) && priorTest.id === newTest.id, 'provider contract changed during proof refresh');
    const prev = file(resolve(root, oldRef.artifact));
    need(hash(prev) === oldRef.sha256 && prev.equals(Buffer.from(git('show', `${m.baselineRevision}:${oldRef.artifact}`))), 'provider baseline proof mismatch');
    const oldProof = object(JSON.parse(prev.toString()));
    need(same(oldProof.test, priorTest), 'provider baseline test mismatch');
    const next = readBuiltProviderProof(parent, row);
    validateProviderProofRefresh(oldProof, object(JSON.parse(next.toString())), hash(file(resolve(root, 'scripts/verify-qualification.ts'))));
    providerRefresh.set(id, {test: newTest, ref: newRef});
  }
  need(!providerRefresh.size || providerRefresh.size === PROVIDER_INFERENCE_ROUTES.length, 'partial provider refresh group');
  const providerProofs = new Map<string, Buffer>();
  for (const {row, parent} of builtRows) {
    if (!row.executionEvidence || row.test?.id !== 'test/provider-inference-candidates.test.ts') continue;
    const proof = readBuiltProviderProof(parent, row);
    const name = row.executionEvidence.artifact;
    need(!providerProofs.has(name), 'duplicate builder proof');
    validateExistingProviderProof(resolve(root, name), proof);
    providerProofs.set(name, proof);
  }
  const newIds = additions.map((x: any) => x.row.operationId);
  need(newIds.length === wanted.length && new Set(newIds).size === newIds.length && wanted.every((x: any) => newIds.includes(x.operationId)), 'builder operation set mismatch');
  const tests = new Set<string>([...baseline.map(x => object(x.test).id), ...additions.map((x: any) => object(x.row.test).id)]);
  validateRun(logBytes.toString(), filesBytes.toString(), m.testedRevision, [...tests], wanted.map((x: any) => ({name:x.passName, testId:object(additions.find((entry: any) => entry.row.operationId === x.operationId).row.test).id})), m.allowedSkips);
  const hasher = createTestCaseSourceHasher(), caseHashes = new Map<string, string>();
  for (const id of tests) { const digest = hasher.hash(id); need(digest === hasher.hash(id, m.testedRevision), `test source changed: ${id}`); caseHashes.set(id, digest); }
  requireCurrentFamilyEvidence(baseline,m.familyEvidenceReplacements);
  requireCurrentCliEvidence(baseline,m.evidenceReplacements);
  let replacements = new Map<string, FamilyReplacement>();
  if (m.evidenceReplacements !== undefined) {
    const replacement = object(m.evidenceReplacements); const sourceRevision = replacement.sourceRevision, previousRevision = replacement.previousRevision;
    need(typeof previousRevision === 'string' && /^[a-f0-9]{40}$/.test(previousRevision), 'invalid CLI previous revision');
    signed(previousRevision); git('merge-base', '--is-ancestor', previousRevision, m.baselineRevision);
    need(typeof sourceRevision === 'string' && /^[a-f0-9]{40}$/.test(sourceRevision), 'invalid replacement source revision');
    signed(sourceRevision); git('merge-base', '--is-ancestor', m.baselineRevision, sourceRevision); git('merge-base', '--is-ancestor', sourceRevision, m.testedRevision);
    const readEvidence = (ref: EvidenceRef, old: boolean): Buffer => {
      const bytes = file(resolve(root, ref.artifact));
      need(hash(bytes) === ref.sha256 && Buffer.from(git('show', `${old ? m.baselineRevision : sourceRevision}:${ref.artifact}`)).equals(bytes), `replacement evidence mismatch: ${ref.artifact}`);
      return bytes;
    };
    replacements = validateCliReplacements(replacement, baseline, readEvidence, (row, item) => {
      const binding = operationEvidenceBinding(row.operationId, row.contract);
      if (CLI_MASKED_IDS.includes(row.operationId as typeof CLI_MASKED_IDS[number])) validateCliMaskedReferences(item.newEffect, item.newIngress, row.operationId, binding, root);
      else if (CLI_SEVEN_IDS.includes(row.operationId as typeof CLI_SEVEN_IDS[number])) validateCliSevenReferences(item.newEffect, item.newIngress, row.operationId, binding, root);
      else validateCliOmpReferences(item.newEffect,item.newIngress,row.operationId,binding,root);
    }, (name,old)=>execFileSync('git',['show',`${old ? previousRevision : sourceRevision}:${name}`],{cwd:root,maxBuffer:64*1024*1024}));
  }
  let familyReplacements = new Map<string, FamilyReplacement>();
  if (m.familyEvidenceReplacements !== undefined) {
    const replacement = object(m.familyEvidenceReplacements), sourceRevision = replacement.sourceRevision;
    need(typeof sourceRevision === 'string' && /^[a-f0-9]{40}$/.test(sourceRevision), 'invalid family source revision');
    signed(sourceRevision); git('merge-base', '--is-ancestor', m.baselineRevision, sourceRevision); git('merge-base', '--is-ancestor', sourceRevision, m.testedRevision);
    const readEvidence = (ref: EvidenceRef, old: boolean): Buffer => {
      const bytes = file(resolve(root, ref.artifact));
      need(hash(bytes) === ref.sha256 && Buffer.from(git('show', `${old ? m.baselineRevision : sourceRevision}:${ref.artifact}`)).equals(bytes), `family evidence mismatch: ${ref.artifact}`);
      return bytes;
    };
    familyReplacements = validateFamilyEvidenceReplacements(replacement, baseline, readEvidence, (row, item) => {
      need(!replacements.has(row.operationId), 'overlapping family replacement');
      const id = row.operationId, binding = operationEvidenceBinding(id, row.contract), path = outcomeArtifactPath(id);
      if (id === HEALTH_HEAD_ID) validateHealthHeadReferences(item.newEffect, item.newIngress, id, binding, path, root);
      else if (Object.hasOwn(SERVICE_STATUS_IDENTITIES, id)) validateServiceStatusReferences(item.newEffect, item.newIngress, id, binding, path, root);
      else if (Object.hasOwn(SERVICE_TOGGLE_IDENTITIES, id)) validateServiceTogglesReferences(item.newEffect, item.newIngress, id, binding, path, root);
      else if ((SPECIALTY_FIVE_IDS as readonly string[]).includes(id)) validateSpecialtyFiveReferences(item.newEffect, item.newIngress, id, binding, path, root);
      else if ((V1_HEAD_IDS as readonly string[]).includes(id)) validateV1HeadReferences(item.newEffect, item.newIngress, id, binding, path, root);
      else if (id === COMBO_EXPORT_ID) { validateComboExportReferences(item.newEffect, item.newIngress, id, binding, path, root); validateComboProjectionResearch(root); }
      else if (supportedKeyTemplateIdentity(id)) validateKeyTemplateReferences(item.newEffect, item.newIngress, id, binding, path, root);
      else if (Object.hasOwn(SQLITE_READ_IDENTITIES,id)) { validateSqliteReadBinding(id,binding); validateSqliteReadReferences(item.newEffect,item.newIngress); }
      else if (Object.hasOwn(GAMIFICATION_READ_IDENTITIES,id)) validateGamificationReadReferences(item.newEffect,item.newIngress,id,binding,path,root);
      else if (discoveryCatalogIdentity(id)) validateDiscoveryReferences(item.newEffect,item.newIngress,id,binding,root);
      else if (Object.hasOwn(SETTINGS_STORE_IDENTITIES,id)) validateSettingsStoreReferences(item.newEffect,item.newIngress,id,binding,path,root);
      else throw new Error(`candidate assembly: unowned family operation: ${id}`);
    });
  }
  let effectOnlyReplacements = new Map<string, EffectOnlyReplacement>();
  need(!staleEffectOnlySpecs(baseline).length || m.effectOnlyReplacements !== undefined, 'outdated effect-only evidence requires replacements');
  if (m.effectOnlyReplacements !== undefined) {
    const replacement=object(m.effectOnlyReplacements), sourceRevision=replacement.sourceRevision;
    need(typeof sourceRevision==='string' && /^[a-f0-9]{40}$/.test(sourceRevision),'invalid effect-only source revision');
    signed(sourceRevision);git('merge-base','--is-ancestor',m.baselineRevision,sourceRevision);git('merge-base','--is-ancestor',sourceRevision,m.testedRevision);
    effectOnlyReplacements=validateEffectOnlyReplacements(replacement,baseline,(ref,old)=>{
      const bytes=file(resolve(root,ref.artifact));need(Buffer.from(git('show',`${old ? m.baselineRevision : sourceRevision}:${ref.artifact}`)).equals(bytes),'effect-only receipt not signed');return bytes;
    },(row,receipt)=>{
      const id=row.operationId,binding=operationEvidenceBinding(id,row.contract);
      if(Object.hasOwn(SETTINGS_READ_IDENTITIES,id))validateSettingsReadNativeEvidence(receipt,binding,id,root);
      else if(Object.hasOwn(MANAGEMENT_CONFIG_IDENTITIES,id))validateManagementReadNativeEvidence(receipt,binding,id,root);
      else validateStoredUsageDirectNativeEvidence(receipt,binding,id,root);
    });
  }
  let additionalReplacements=new Map<string,FamilyReplacement>();
  need(!staleAdditionalSpecs(baseline).length || m.additionalReplacements!==undefined,'outdated additional family requires replacement');
  if(m.additionalReplacements!==undefined){const replacement=object(m.additionalReplacements),sourceRevision=replacement.sourceRevision;need(typeof sourceRevision==='string'&&/^[a-f0-9]{40}$/.test(sourceRevision),'invalid additional source revision');signed(sourceRevision);git('merge-base','--is-ancestor',m.baselineRevision,sourceRevision);git('merge-base','--is-ancestor',sourceRevision,m.testedRevision);
   additionalReplacements=validateAdditionalReplacements(replacement,baseline,(ref,old)=>{const bytes=file(resolve(root,ref.artifact));need(Buffer.from(git('show',`${old?m.baselineRevision:sourceRevision}:${ref.artifact}`)).equals(bytes),'additional receipt not signed');return bytes;},(row,item)=>{const id=row.operationId,binding=operationEvidenceBinding(id,row.contract),path=outcomeArtifactPath(id),native=JSON.parse(file(resolve(root,item.newEffect.artifact)).toString()),ingress=JSON.parse(file(resolve(root,item.newIngress.artifact)).toString());
    if(Object.hasOwn(COMPRESSION_CONFIG_IDENTITIES,id)){validateCompressionConfigNativeEvidence(native,binding,id,root);validateCompressionConfigHttpEvidence(ingress,binding,id,root);}
    else if(Object.hasOwn(USAGE_MODELS_IDENTITIES,id)){validateUsageModelsNativeEvidence(native,binding,id,root);validateUsageImageComposite(ingress,binding,id,root,row.contract,path,item.newEffect);}
    else validateVscodeReferences(item.newEffect,item.newIngress,id,binding,path,root);
   });
  }
  let coreCaptures = new Map<string, {ref: EvidenceRef; bytes: Buffer; path: string}>();
  if (m.coreCaptures !== undefined) {
    const captureManifest = object(m.coreCaptures), previousRevision = captureManifest.previousRevision;
    need(typeof previousRevision === 'string' && /^[a-f0-9]{40}$/.test(previousRevision), 'invalid core previous revision');
    signed(previousRevision); git('merge-base', '--is-ancestor', previousRevision, m.evidenceRevision);
    const coreInputs = new Map<string, Buffer>();
    coreCaptures = validateCoreCaptures(captureManifest, baseline,
      ref => {
        const bytes = file(resolve(root, ref.artifact));
        need(Buffer.from(git('show', `${m.baselineRevision}:${ref.artifact}`)).equals(bytes), 'core old receipt not in baseline');
        return bytes;
      },
      path => { privatePath(path); return file(path); },
      (name, old) => {
        const revision = old ? previousRevision : m.evidenceRevision;
        const key = `${revision}:${name}`;
        if (coreInputs.has(key)) return coreInputs.get(key)!;
        const bytes = execFileSync('git', ['show', `${revision}:${name}`], {cwd: root, timeout: 120_000, maxBuffer: 64 * 1024 * 1024});
        if (!old) need(file(resolve(root, name), 64_000_000).equals(bytes), `core current input differs: ${name}`);
        coreInputs.set(key, bytes);
        return bytes;
      });
  }
  let ingressCaptures = new Map<string, {ref: EvidenceRef; bytes: Buffer; path: string}>();
  if (m.ingressCaptures !== undefined) {
    const captureManifest = object(m.ingressCaptures), previousRevision = captureManifest.previousRevision;
    need(typeof previousRevision === 'string' && /^[a-f0-9]{40}$/.test(previousRevision), 'invalid ingress previous revision');
    signed(previousRevision); git('merge-base', '--is-ancestor', previousRevision, m.evidenceRevision);
    const inputs = new Map<string, Buffer>();
    ingressCaptures = validateIngressCaptures(captureManifest, baseline,
      ref => { const bytes = file(resolve(root, ref.artifact)); need(Buffer.from(git('show', `${m.baselineRevision}:${ref.artifact}`)).equals(bytes), 'ingress old receipt not in baseline'); return bytes; },
      path => {
        const inRoot = relative(state, path), siblingRoot = resolve(root, '..'), inSibling = relative(siblingRoot, path);
        const contained = (rel: string) => Boolean(rel) && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
        need(isAbsolute(path) && (contained(inRoot) || (siblingRoot.includes(`${sep}.agents${sep}state${sep}`) && contained(inSibling))), 'ingress capture must be in private state');
        return file(path, 2 * 1024 * 1024);
      },
      (name, old) => {
        const revision = old ? previousRevision : m.evidenceRevision, key = `${revision}:${name}`;
        if (inputs.has(key)) return inputs.get(key)!;
        const bytes = execFileSync('git', ['show', key], {cwd: root, timeout: 120_000, maxBuffer: 64 * 1024 * 1024});
        if (!old) need(file(resolve(root, name), 64_000_000).equals(bytes), `ingress current input differs: ${name}`);
        inputs.set(key, bytes); return bytes;
      },
      (row, ref, bytes) => validateHealthIngressEvidence(ref, operationEvidenceBinding(row.operationId, row.contract), row.operationId, [], undefined, bytes));
  }
  const cases = new Map<string, Buffer>();
  let acpBindings = 0;
  function checkedReference(value: unknown, baselineOnly: boolean): Buffer {
    const ref = object(value), path = ref.artifact;
    need(typeof path === 'string' && /^provenance\/qualification\/[A-Za-z0-9-]+\.json$/.test(path) && /^[a-f0-9]{64}$/.test(ref.sha256), 'invalid evidence reference');
    const built = baselineOnly ? undefined : providerProofs.get(path);
    const bytes = built ?? file(resolve(root, path));
    need(hash(bytes) === ref.sha256 && (!baselineOnly || Buffer.from(git('show', `${m.baselineRevision}:${path}`)).equals(bytes)), `evidence mismatch: ${path}`);
    return bytes;
  }
  const sourceRows = [...baseline, ...additions.map((entry: {row: Record<string, any>}) => entry.row)].map(row => {
    const copy = structuredClone(row);
    if (copy.lifecycleEvidence && coreCaptures.has(copy.lifecycleEvidence.artifact)) copy.lifecycleEvidence = coreCaptures.get(copy.lifecycleEvidence.artifact)!.ref;
    return copy;
  });
  const checkLifecycleInputs = () => checkCandidateLifecycles(
    sourceRows, ref => {
      const capture = [...coreCaptures.values()].find(value => same(value.ref, ref));
      return capture ? capture.bytes : checkedReference(ref, true);
    }, name => file(resolve(root, name), 64_000_000),
  );
  checkLifecycleInputs();
  function bind(row: Record<string, any>, old: boolean, caseDirectory?: string): Record<string, any> {
    const id = row.operationId, test = object(row.test), binding = operationEvidenceBinding(id, row.contract);
    const { handlerSha256, handlerGitBlobSha, sideEffectSha256: _effect, ...rest } = binding;
    need(row.status === 'verified' && same(rest, row.binding) && row.source.sha256 === handlerSha256 && row.source.gitBlobSha === handlerGitBlobSha, `source binding changed: ${id}`);
    const currentCase = caseHashes.get(test.id); need(currentCase, `missing case: ${id}`);
    const freshPath = outcomeArtifactPath(id), fresh = file(resolve(root, freshPath));
    const freshRecord = object(JSON.parse(fresh.toString()));
    if (old) {
      const previous = file(resolve(root, test.observedOutcome));
      const oldMatch = /^provenance\/qualification\/([a-f0-9]{64})\.json$/.exec(test.observedOutcome);
      need(oldMatch && hash(canonicalJson(JSON.parse(previous.toString()))) === oldMatch[1] && Buffer.from(git('show', `${m.baselineRevision}:${test.observedOutcome}`)).equals(previous)
        && testOutcomeHash(id, test.id, test.caseSha256, binding, row.contract, test.observedOutcome) === test.outcomeSha256
        && same(object(JSON.parse(previous.toString())).observation, freshRecord.observation), `historical observation mismatch: ${id}`);
    } else {
      const name = basename(test.observedOutcome); need(/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(test.observedOutcome) && caseDirectory, 'invalid builder case');
      const built = file(resolve(caseDirectory, name));
      need(hash(canonicalJson(JSON.parse(built.toString()))) === name.slice(0, -5) && same(JSON.parse(built.toString()), freshRecord)
        && test.caseSha256 === currentCase, `builder case mismatch: ${id}`);
    }
    const currentOutcome = testOutcomeHash(id, test.id, currentCase, binding, row.contract, freshPath);
    const familyReplacement = old ? familyReplacements.get(id) : undefined;
    const effectReplacement = old ? effectOnlyReplacements.get(id) : undefined;
    const additionalReplacement = old ? additionalReplacements.get(id) : undefined;
    if (!familyReplacement && !effectReplacement && !additionalReplacement && !(old && replacements.has(id))) need(currentOutcome === test.outcomeSha256, `fresh outcome mismatch: ${id}`);
    const digest = hash(canonicalJson(freshRecord as never)); cases.set(digest, fresh);
    const updated = structuredClone(row); updated.test = { id: test.id, caseSha256: currentCase, outcomeSha256: currentOutcome, observedOutcome: `provenance/qualification/${digest}.json` };
    const provider = providerRefresh.get(id);
    if (provider) {
      need(old && same(updated.test, provider.test), 'provider refresh test differs from direct run');
      updated.executionEvidence = provider.ref;
    }
    if (familyReplacement) validateFamilyFreshTest(familyReplacement, updated.test, id);
    if (effectReplacement) validateFamilyFreshTest(effectReplacement, updated.test, id);
    if (additionalReplacement) validateFamilyFreshTest(additionalReplacement, updated.test, id);
    for (const [field, value] of Object.entries(row)) {
      if (!field.endsWith('Evidence') || !value || typeof value !== 'object' || Array.isArray(value)) continue;
      const artifact = String((value as Record<string, unknown>).artifact);
      const capture = coreCaptures.get(artifact) ?? (old && field === 'ingressEvidence' ? ingressCaptures.get(artifact) : undefined);
      if (capture) updated[field] = capture.ref;
    }
    const replacement = old ? replacements.get(id) : undefined;
    if (replacement) { validateFamilyFreshTest(replacement, updated.test, id); updated.effectEvidence = replacement.newEffect; updated.ingressEvidence = replacement.newIngress; }
    if (familyReplacement) { updated.effectEvidence = familyReplacement.newEffect; updated.ingressEvidence = familyReplacement.newIngress; }
    if (effectReplacement) { need(!familyReplacement && !replacement, 'overlapping effect replacement'); updated.effectEvidence = effectReplacement.newEffect; }
    if (additionalReplacement) { need(!familyReplacement && !effectReplacement && !replacement, 'overlapping additional replacement'); updated.effectEvidence=additionalReplacement.newEffect;updated.ingressEvidence=additionalReplacement.newIngress; }
    for (const [field, value] of Object.entries(row)) {
      if (field === 'lifecycleEvidence' || !field.endsWith('Evidence') || !value || typeof value !== 'object' || Array.isArray(value) || !('artifact' in value)) continue;
      checkedReference(value, old);
      if (field === 'nativeEvidence' && String(object(value).artifact).startsWith('provenance/qualification/native-acp-')) {
        need(old, 'new ACP operation requires its owning gate');
        updated[field] = { artifact: acpPath, sha256: m.acpSha256 }; validateAcpNativeEvidence(updated[field], binding); acpBindings++;
      }
    }
    return updated;
  }
  const rows = baseline.map(row => bind(row, true));
  for (const item of additions) rows.push(bind(item.row, false, resolve(item.parent, 'cases')));
  checkLifecycleInputs();
  need(acpBindings === 1 && cases.size === rows.length, 'ACP or case count mismatch');
  for (const capture of coreCaptures.values()) need(file(capture.path).equals(capture.bytes), 'core capture changed during assembly');
  for (const capture of ingressCaptures.values()) need(file(capture.path, 2 * 1024 * 1024).equals(capture.bytes), 'ingress capture changed during assembly');
  need(file(m.log).equals(logBytes) && file(m.files).equals(filesBytes) && file(manifestPath).equals(manifestBytes) && git('rev-parse', 'HEAD').trim() === assemblyRevision, 'inputs changed during assembly');
  mkdirSync(output, { mode: 0o700 }); mkdirSync(resolve(output, 'cases'), { mode: 0o700 });
  for (const [digest, bytes] of cases) writeFileSync(resolve(output, 'cases', `${digest}.json`), bytes, { mode: 0o600, flag: 'wx' });
  if (coreCaptures.size || ingressCaptures.size || providerProofs.size) {
    mkdirSync(resolve(output, 'evidence'), {mode: 0o700});
    for (const [name, bytes] of providerProofs) writeFileSync(resolve(output, 'evidence', basename(name)), bytes, {mode: 0o600, flag: 'wx'});
    for (const capture of [...coreCaptures.values(), ...ingressCaptures.values()]) writeFileSync(resolve(output, 'evidence', basename(capture.ref.artifact)), capture.bytes, {mode: 0o600, flag: 'wx'});
  }
  writeFileSync(resolve(output, 'candidate.json'), `${JSON.stringify({ ...inventory, operations: rows }, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
  writeFileSync(resolve(output, 'audit.json'), `${JSON.stringify({ status: 'held-not-production-qualification', assemblyRevision, builderProviderProofs: providerProofs.size, refreshedProviderProofs: providerRefresh.size, baselineRevision: m.baselineRevision, testedRevision: m.testedRevision, evidenceRevision: m.evidenceRevision, acpSha256: m.acpSha256, baselineOperations: baseline.length, newOperations: additions.length, testFiles: tests.size, manifestSha256: hash(manifestBytes), ...(m.evidenceReplacements === undefined ? {} : { replacementSourceRevision: m.evidenceReplacements.sourceRevision, replacementOperations: replacements.size }), ...(m.familyEvidenceReplacements === undefined ? {} : { familyReplacementSourceRevision: m.familyEvidenceReplacements.sourceRevision, familyReplacementOperations: familyReplacements.size }), ...(m.effectOnlyReplacements === undefined ? {} : { effectOnlySourceRevision: m.effectOnlyReplacements.sourceRevision, effectOnlyOperations: effectOnlyReplacements.size }), ...(m.additionalReplacements === undefined ? {} : { additionalSourceRevision: m.additionalReplacements.sourceRevision, additionalOperations: additionalReplacements.size }), ...(m.ingressCaptures === undefined ? {} : { ingressPreviousRevision: m.ingressCaptures.previousRevision, ingressCaptureCount: ingressCaptures.size }), pending: ['existing generator verification', 'fresh source and platform qualification'] }, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
  console.log(JSON.stringify({ status: 'held', baselineOperations: baseline.length, newOperations: additions.length, caseFiles: cases.size }));
}
if (import.meta.main) {
  need(process.argv.length === 4 && process.argv[2] && process.argv[3], 'usage: bun scripts/assemble-qualification-candidate.ts ABSOLUTE_MANIFEST ABSOLUTE_FRESH_OUTPUT');
  assemble(process.argv[2], process.argv[3]);
}
