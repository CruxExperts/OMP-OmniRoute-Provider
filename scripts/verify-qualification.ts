import {verifyFreshManagementProxy} from './management-proxy-fresh.ts';
import {verifyFreshQuotaRead} from './quota-groups-fresh.ts';
import {verifyFreshTeamsRead} from './teams-read-fresh.ts';
import {verifyFreshEvalRead} from './eval-read-fresh.ts';
import {verifyFreshDbInventory} from './db-inventory-fresh.ts';
import { verifyFreshKeyGroups } from './key-groups-fresh.ts';
import {verifyFreshUsageReporting} from './usage-reporting-fresh.ts';
import {verifyFreshUsageCacheHealth} from './usage-cache-health-fresh.ts';
import {verifyFreshProviderInference} from './provider-inference-fresh.ts';
import {verifyFreshOmpMutations} from './omp-mutations-fresh.ts';
import { verifyFreshSettingsCluster } from './settings-cluster-fresh.ts';
import { verifyFreshCompressionCombos } from './compression-combos-fresh.ts';
import { verifyFreshServiceStatus } from './service-status-fresh.ts';
import { verifyFreshServiceToggles } from './service-toggles-fresh.ts';
import {verifyFreshCliExtras} from './cli-settings-extra-fresh.ts';
import {verifyFreshCliMutations} from './cli-settings-mutations-fresh.ts';
import { verifyFreshHealthHead } from './health-head-fresh.ts';
import {verifyFreshCliMasked} from './cli-masked-fresh.ts';
import {verifyFreshCliSeven} from './cli-seven-fresh.ts';
import { verifyFreshComboExport } from './combo-export-fresh.ts';
import { verifyFreshVscodeCatalog } from './vscode-catalog-fresh.ts';
import { verifyFreshVscodeViews } from './vscode-views-fresh.ts';

import { verifyFreshSpecialtyFive } from './specialty-five-fresh.ts';
import { verifyFreshCatalogFour } from './catalog-four-fresh.ts';
import { verifyFreshV1CatalogHeads } from './v1-catalog-head-fresh.ts';
import { verifyFreshKeyTemplates } from './key-template-fresh.ts';
import { verifyFreshSettingsStore } from "./settings-store-fresh.ts";
import { verifyFreshGamificationReads } from "./gamification-read-fresh.ts";
import { verifyFreshSqliteReads } from "./sqlite-read-fresh.ts";
import { verifyFreshDiscovery } from './discovery-fresh.ts';
import { verifyFreshCliOmp } from './cli-settings-omp-fresh.ts';
import { verifyFreshManagementReadNative } from "./management-read-native-verify.ts";
import { verifyFreshSettingsReadNative, verifyFreshStoredUsageDirect, verifyFreshCompressionConfig, verifyFreshUsageModels } from "./settings-read-native-verify.ts";
import { verifyFreshIngressCohorts } from "./ingress-cohort-verify.ts";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createTestCaseSourceHasher, operationEvidenceBinding, outcomeArtifactPath, testOutcomeHash } from "./generate-contracts.ts";

const root = resolve(import.meta.dir, "..");
type RecordValue = Record<string, unknown>;
const record = (value: unknown): RecordValue => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid qualification record");
  return value as RecordValue;
};
type QualificationBinding = ReturnType<typeof operationEvidenceBinding>;
type FreshVerifier = (entries: readonly unknown[], root: string) => unknown;
export interface QualificationChecks {
  sourceHash(testId: string): string;
  binding(operationId: string, contract: unknown): QualificationBinding;
  outcome(operationId: string, testId: string, caseSha256: string, binding: QualificationBinding, contract: unknown, path: string): string;
  outcomePath(operationId: string): string;
  freshVerifiers: readonly FreshVerifier[];
}
export type QualificationResult = { verifiedOperations: number } | { mode: 'development-subset'; operationIds: string[]; checkedOperations: number };

/** Accept only explicit repeated operation arguments; no arguments retain release behavior. */
export function parseQualificationArgs(args: readonly string[]): string[] | undefined {
  if (args.length === 0) return undefined;
  const operations: string[] = [];
  for (let index = 0; index < args.length; index += 2) {
    const id = args[index + 1];
    if (args[index] !== '--operation' || !id || id.trim() !== id || !id.trim() || id.startsWith('--')) throw new Error('Usage: verify-qualification.ts [--operation "METHOD /path" ...]');
    if (operations.includes(id)) throw new Error(`Duplicate operation: ${id}`);
    operations.push(id);
  }
  return operations;
}

function checkedEntries(values: readonly unknown[], operationIds: readonly string[] | undefined, checks: QualificationChecks): RecordValue[] {
  let entries = values.map(record);
  if (operationIds !== undefined) {
    if (!operationIds.length || new Set(operationIds).size !== operationIds.length || operationIds.some(id => !id || id.trim() !== id)) throw new Error('Invalid or duplicate operation selection');
    const selected = new Map<string, RecordValue>();
    for (const entry of entries) {
      if (typeof entry.operationId !== 'string') throw new Error('Invalid qualification record');
      if (!operationIds.includes(entry.operationId)) continue;
      if (selected.has(entry.operationId)) throw new Error(`Ambiguous operation: ${entry.operationId}`);
      selected.set(entry.operationId, entry);
    }
    entries = operationIds.map(id => {
      const entry = selected.get(id);
      if (!entry) throw new Error(`Unknown qualified operation: ${id}`);
      return entry;
    });
  }
  for (const entry of entries) {
    if (entry.status !== 'verified' || typeof entry.operationId !== 'string') throw new Error('Invalid qualified operation identity');
    const test = record(entry.test);
    if (typeof test.id !== 'string' || typeof test.observedOutcome !== 'string' || !/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(test.observedOutcome)) throw new Error('Qualification must reference reviewed content-addressed evidence');
    const binding = checks.binding(entry.operationId, entry.contract);
    const currentCase = checks.sourceHash(test.id);
    if (test.caseSha256 !== currentCase) throw new Error(`Qualification test source changed: ${entry.operationId}`);
    const referenceOutcome = checks.outcome(entry.operationId, test.id, currentCase, binding, entry.contract, test.observedOutcome);
    if (referenceOutcome !== test.outcomeSha256) throw new Error(`Reviewed outcome digest changed: ${entry.operationId}`);
    const freshOutcome = checks.outcome(entry.operationId, test.id, currentCase, binding, entry.contract, checks.outcomePath(entry.operationId));
    if (freshOutcome !== referenceOutcome) throw new Error(`Fresh outcome differs from reviewed qualification: ${entry.operationId}`);
  }
  return entries;
}

export function checkQualificationInputs(values: readonly unknown[], operationIds: readonly string[] | undefined, checks: QualificationChecks) {
  return { mode: 'input-check' as const, checkedOperations: checkedEntries(values, operationIds, checks).length };
}

/** Run the same evidence checks and owning fresh verifiers on the selected records. */
export function verifyQualificationRecords(values: readonly unknown[], operationIds: readonly string[] | undefined, checks: QualificationChecks, sourceRoot: string): QualificationResult {
  const entries = checkedEntries(values, operationIds, checks);
  for (const verify of checks.freshVerifiers) verify(entries, sourceRoot);
  return operationIds === undefined ? { verifiedOperations: entries.length } : { mode: 'development-subset', operationIds: [...operationIds], checkedOperations: entries.length };
}

/** Compare freshly executed outcomes with reviewed, content-addressed reference evidence. */
function loadQualificationInputs() {
  const eligibility = record(JSON.parse(readFileSync(resolve(root, 'contracts/release-eligibility.json'), 'utf8')));
  if (!Array.isArray(eligibility.operations)) throw new Error('Qualification operation inventory is missing');
  const sourceHasher = createTestCaseSourceHasher();
  const checks: QualificationChecks = {
    sourceHash: id => sourceHasher.hash(id),
    binding: operationEvidenceBinding,
    outcome: testOutcomeHash,
    outcomePath: outcomeArtifactPath,
    freshVerifiers: [verifyFreshQuotaRead, verifyFreshTeamsRead, verifyFreshEvalRead, verifyFreshDbInventory, verifyFreshKeyGroups, verifyFreshUsageReporting, verifyFreshUsageCacheHealth, verifyFreshProviderInference, verifyFreshOmpMutations, verifyFreshSettingsCluster, verifyFreshCompressionCombos, verifyFreshServiceStatus, verifyFreshServiceToggles, verifyFreshCliExtras, verifyFreshCliMutations, verifyFreshVscodeCatalog, verifyFreshManagementProxy, verifyFreshVscodeViews, verifyFreshCliMasked, verifyFreshCliSeven,verifyFreshComboExport, verifyFreshSpecialtyFive, verifyFreshV1CatalogHeads, verifyFreshCatalogFour, verifyFreshHealthHead, verifyFreshIngressCohorts, verifyFreshSettingsReadNative,
      verifyFreshStoredUsageDirect, verifyFreshCompressionConfig, verifyFreshUsageModels, verifyFreshSqliteReads,
      verifyFreshDiscovery, verifyFreshCliOmp, verifyFreshGamificationReads, verifyFreshKeyTemplates,
      verifyFreshSettingsStore, verifyFreshManagementReadNative],
  };
  return { values: eligibility.operations, checks };
}

export function verifyFreshQualification(operationIds?: readonly string[]): QualificationResult {
  const { values, checks } = loadQualificationInputs();
  return verifyQualificationRecords(values, operationIds, checks, root);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args[0] === '--check-inputs') {
    const operationIds = parseQualificationArgs(args.slice(1));
    const { values, checks } = loadQualificationInputs();
    console.log(JSON.stringify(checkQualificationInputs(values, operationIds, checks)));
  } else {
    console.log(JSON.stringify(verifyFreshQualification(parseQualificationArgs(args))));
  }
}
