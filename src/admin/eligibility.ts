import {vscodeViewIdentity} from './source-vscode-views.ts';
import {managementProxyIdentity} from './source-management-proxy-contracts.ts';
import {quotaPreviewIdentity} from './source-quota-preview.ts';
import {quotaPoolListLogIdentity} from './source-quota-pool-list-log.ts';
import {quotaSchedulesIdentity} from './source-quota-schedules.ts';
import {quotaPoolDetailIdentity} from './source-quota-pool-details.ts';
import {quotaKeyModelsIdentity} from './source-quota-key-models.ts';
import {quotaPlanIdentity} from './source-quota-plans.ts';
import {quotaGroupsIdentity} from './source-quota-groups.ts';
import {teamsReadIdentity} from './source-teams-read.ts';
import {evalReadIdentity} from './source-eval-contracts.ts';
import {dbInventoryIdentity} from './source-db-inventory-contracts.ts';
import { keyGroupReadIdentity } from './source-key-groups-contracts.ts';
import {usageReportingIdentity} from './source-usage-reporting.ts';
import {usageCacheHealthIdentity} from './source-usage-cache-health.ts';
import { providerInferenceRoute } from "../inference-routes.ts";
import {ompMutationIdentity} from './source-omp-mutations.ts';
import { settingsClusterIdentity } from './source-settings-cluster.ts';
import { compressionComboIdentity } from './source-compression-combos.ts';
import { serviceStatusIdentity } from './source-service-status.ts';
import { serviceToggleIdentity } from './source-service-toggles.ts';
import {cliExtraIdentity} from './source-cli-settings-extra.ts';
import {cliMutationIdentity} from './source-cli-settings-mutations.ts';
import { HEALTH_HEAD_ID } from './source-health-head.ts';
import {cliMaskedIdentity} from './source-cli-masked.ts';
import {cliSevenIdentity} from './source-cli-seven.ts';
import { COMBO_EXPORT_ID } from './source-combo-export.ts';
import { vscodeCatalogIdentity } from './source-vscode-catalog.ts';

import { specialtyFiveIdentity } from './source-specialty-five.ts';
import { catalogFourIdentity } from './source-catalog-four.ts';
import { v1CatalogIdentity } from './source-v1-catalog-contracts.ts';
import { cliSettingsIdentity } from './source-cli-settings-reads.ts';
import { ompSettingsIdentity } from './source-omp-settings.ts';
import { settingsStoreIdentity } from './source-settings-store-contracts.ts';
import { sqliteReadIdentity } from "./source-sqlite-settings-usage-contracts.ts";
import { discoveryCatalogIdentity } from "./source-discovery-catalog-contracts.ts";
import { gamificationReadIdentity } from "./source-gamification-reads.ts";
import { usageModelsIdentity } from "./source-usage-models.ts";
import { compressionConfigIdentity } from "./source-compression-config.ts";
import { supportedKeyTemplateIdentity } from "./source-key-templates.ts";
import { storedUsageIdentity } from "./source-stored-usage.ts";
import { managementConfigIdentity } from "./source-management-config.ts";
import { settingsReadIdentity } from "./source-settings-read.ts";
import { preflightOperation } from "./preflight-operations.ts";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { AdminSideEffect } from "./types.ts";
import type { OperationDescriptor } from "./registry.ts";

export type ReleaseEligibilityStatus = "verified" | "unavailable";
export interface OperationEligibilitySource {
  readonly file: string;
  readonly sha256: string;
  readonly gitBlobSha: string;
}
export interface OperationEligibilityEvidence { readonly kind: string; readonly detail: string }
export interface QualificationSourceDerivation { readonly record: string; readonly sha256: string }
export interface OperationContractBinding {
  readonly requestSchemaSha256: string;
  readonly authSha256: string;
  readonly sideEffect: AdminSideEffect;
  readonly responseProjectionSha256: string;
  readonly operationSemanticsSha256: string;
  readonly routeImportsSha256: string;
  readonly frameworkContextSha256: string;
  readonly mutationSafetySha256: string;
  readonly sourceDerivation?: QualificationSourceDerivation;
  readonly effectiveTreeSha256?: string;
  readonly databaseInitializationRequired?: true;
}
export interface OperationEvidenceBinding extends OperationContractBinding {
  readonly handlerSha256: string;
  readonly handlerGitBlobSha: string;
  readonly sideEffectSha256: string;
}
export interface OperationQualificationTest {
  readonly id: string;
  readonly caseSha256: string;
  readonly outcomeSha256: string;
}
export interface OperationQualificationReceipt {
  readonly releaseCommit: string;
  readonly binding: OperationEvidenceBinding;
  readonly test: OperationQualificationTest;
  readonly ingressSha256?: string;
  readonly lifecycleSha256?: string;
  readonly effectSha256?: string;
  readonly nativeEvidenceSha256?: string;
  readonly a2aEvidenceSha256?: string;
  readonly executionSha256?: string;
}
export type OperationSourceContract = Pick<OperationDescriptor,
  "request" | "auth" | "response" | "secrets" | "sideEffect" | "pagination" | "streaming" | "confirmation" | "retry" | "reconciliation"> &
  Partial<Pick<OperationDescriptor, "mutationSafety">>;

/** Runtime keeps a compact proof view, not a second copy of every source contract. */
export interface OperationEligibilityRecord {
  readonly operationId: string;
  readonly status: ReleaseEligibilityStatus;
  readonly reason: string;
  readonly source?: OperationEligibilitySource;
  readonly evidence?: readonly OperationEligibilityEvidence[];
  readonly binding?: OperationContractBinding;
  readonly test?: OperationQualificationTest;
  readonly ingressSha256?: string;
  readonly lifecycleSha256?: string;
  readonly effectSha256?: string;
  readonly nativeEvidenceSha256?: string;
  readonly a2aEvidenceSha256?: string;
  readonly executionSha256?: string;
}
interface EligibilityDocument {
  readonly releaseCommit?: string;
  readonly default: { readonly status: "unavailable"; readonly reason: string };
  readonly operations: readonly OperationEligibilityRecord[];
}
export interface EligibilityOptions { readonly records?: readonly OperationEligibilityRecord[] }
export interface EligibilityVerification {
  readonly source: OperationEligibilitySource;
  readonly qualification: OperationQualificationReceipt | undefined;
  readonly binding: OperationEvidenceBinding | undefined;
}

const DEFAULT_REASON = "No exact pinned-source and observed behavior evidence is recorded for this operation in the release eligibility contract.";
const CONTRACT_FIELDS = ["request", "auth", "response", "secrets", "sideEffect", "pagination", "streaming", "confirmation", "retry", "reconciliation", "mutationSafety"] as const;
const HASH_FIELDS = ["requestSchemaSha256", "authSha256", "responseProjectionSha256", "operationSemanticsSha256", "routeImportsSha256", "frameworkContextSha256", "mutationSafetySha256"] as const;
export const FAMILY_INGRESS_OPERATIONS: readonly string[] = Object.freeze([
  "DELETE /api/combos/metrics", "DELETE /api/combos/{id}", "DELETE /api/fallback/chains",
  "DELETE /api/model-capability-overrides", "DELETE /api/providers",
  "DELETE /api/providers/{id}/interception-rules", "DELETE /api/providers/{id}/param-filters",
  "GET /api/combos", "GET /api/combos/{id}", "GET /api/combos/auto", "GET /api/combos/builder/options",
  "GET /api/combos/export", "GET /api/combos/metrics", "GET /api/fallback/chains",
  "GET /api/model-capability-overrides", "GET /api/provider-nodes", "GET /api/providers",
  "GET /api/providers/deprecated",
  "GET /api/providers/{id}/cc-alias", "GET /api/providers/{id}/interception-rules", "GET /api/providers/{id}/param-filters",
  "GET /api/keys", "GET /api/keys/{id}", "GET /api/models", "GET /api/settings/proxies/assignments",
  "GET /api/settings", "GET /api/settings/proxies", "GET /api/settings/cc-discovery-metrics", "GET /api/settings/reasoning-routing-rules",
  "PATCH /api/combos/{id}", "PATCH /api/model-capability-overrides", "PATCH /api/providers",
  "POST /api/combos", "POST /api/combos/duplicate", "POST /api/combos/import", "POST /api/combos/reorder",
  "POST /api/combos/test", "POST /api/fallback/chains", "POST /api/provider-nodes", "POST /api/providers",
  "PUT /api/combos/{id}", "PUT /api/providers/{id}/cc-alias", "PUT /api/providers/{id}/interception-rules", "PUT /api/providers/{id}/param-filters",
]);
const FAMILY_INGRESS_SET: ReadonlySet<string> = new Set(FAMILY_INGRESS_OPERATIONS);

/** Operations whose qualification must carry an independently verified effect receipt. */
export function operationRequiresEffectEvidence(operationId: string): boolean {
  return quotaPreviewIdentity(operationId) !== undefined || quotaPoolListLogIdentity(operationId) !== undefined || quotaSchedulesIdentity(operationId) !== undefined || quotaPoolDetailIdentity(operationId) !== undefined || quotaKeyModelsIdentity(operationId) !== undefined || quotaPlanIdentity(operationId) !== undefined || quotaGroupsIdentity(operationId) !== undefined || managementProxyIdentity(operationId) !== undefined || vscodeViewIdentity(operationId) !== undefined || teamsReadIdentity(operationId) !== undefined || evalReadIdentity(operationId) !== undefined || dbInventoryIdentity(operationId) !== undefined || keyGroupReadIdentity(operationId) !== undefined || usageCacheHealthIdentity(operationId) !== undefined || usageReportingIdentity(operationId) !== undefined || ompMutationIdentity(operationId) !== undefined || settingsClusterIdentity(operationId) !== undefined || compressionComboIdentity(operationId) !== undefined || serviceStatusIdentity(operationId) !== undefined || serviceToggleIdentity(operationId) !== undefined || cliExtraIdentity(operationId) !== undefined || cliMutationIdentity(operationId) !== undefined || operationId === HEALTH_HEAD_ID || vscodeCatalogIdentity(operationId) !== undefined || cliMaskedIdentity(operationId) !== undefined || cliSevenIdentity(operationId) !== undefined || operationId === COMBO_EXPORT_ID || ompSettingsIdentity(operationId) !== undefined || discoveryCatalogIdentity(operationId) !== undefined || v1CatalogIdentity(operationId) !== undefined || settingsStoreIdentity(operationId) !== undefined || supportedKeyTemplateIdentity(operationId) !== undefined || gamificationReadIdentity(operationId) !== undefined || sqliteReadIdentity(operationId) !== undefined || usageModelsIdentity(operationId) !== undefined || compressionConfigIdentity(operationId) !== undefined || storedUsageIdentity(operationId) !== undefined || managementConfigIdentity(operationId) !== undefined || settingsReadIdentity(operationId) !== undefined
    || operationId === "GET /api/providers/deprecated" || operationId === "GET /api/auth/csrf" || operationId === "GET /api/admin/concurrency"
    || operationId === "GET /api/combos/metrics" || operationId === "DELETE /api/combos/metrics";
}
export function operationRequiresIngressEvidence(operationId: string): boolean {
  return quotaPreviewIdentity(operationId) !== undefined || quotaPoolListLogIdentity(operationId) !== undefined || quotaSchedulesIdentity(operationId) !== undefined || quotaPoolDetailIdentity(operationId) !== undefined || quotaKeyModelsIdentity(operationId) !== undefined || quotaPlanIdentity(operationId) !== undefined || quotaGroupsIdentity(operationId) !== undefined || managementProxyIdentity(operationId) !== undefined || vscodeViewIdentity(operationId) !== undefined || teamsReadIdentity(operationId) !== undefined || evalReadIdentity(operationId) !== undefined || dbInventoryIdentity(operationId) !== undefined || keyGroupReadIdentity(operationId) !== undefined || usageReportingIdentity(operationId) !== undefined || usageCacheHealthIdentity(operationId) !== undefined || ompMutationIdentity(operationId) !== undefined || settingsClusterIdentity(operationId) !== undefined || compressionComboIdentity(operationId) !== undefined || serviceStatusIdentity(operationId) !== undefined || serviceToggleIdentity(operationId) !== undefined || cliExtraIdentity(operationId) !== undefined || cliMutationIdentity(operationId) !== undefined || operationId === HEALTH_HEAD_ID || vscodeCatalogIdentity(operationId) !== undefined || cliMaskedIdentity(operationId) !== undefined || cliSevenIdentity(operationId) !== undefined || operationId === COMBO_EXPORT_ID || ompSettingsIdentity(operationId) !== undefined || discoveryCatalogIdentity(operationId) !== undefined || v1CatalogIdentity(operationId) !== undefined || settingsStoreIdentity(operationId) !== undefined || supportedKeyTemplateIdentity(operationId) !== undefined || gamificationReadIdentity(operationId) !== undefined || sqliteReadIdentity(operationId) !== undefined || usageModelsIdentity(operationId) !== undefined || compressionConfigIdentity(operationId) !== undefined || storedUsageIdentity(operationId) !== undefined || managementConfigIdentity(operationId) !== undefined || settingsReadIdentity(operationId) !== undefined || preflightOperation(operationId) !== undefined || operationId === "GET /api/pricing/defaults" || operationId === "GET /healthz" || operationId === "HEAD /healthz" || operationId === "GET /readyz" || operationId === "HEAD /readyz" || FAMILY_INGRESS_SET.has(operationId) || operationId === "OPTIONS /api/gamification/anomalies" || operationId === "GET /livez" || operationId === "HEAD /livez"
    || operationId === "GET /api/health" || operationId === "GET /api/health/degradation"
    || operationId === "GET /api/health/ping" || operationId === "GET /api/settings/cache-metrics" || operationId === "DELETE /api/settings/cache-metrics"
    || operationId === "GET /api/a2a/tasks/history" || operationId === "GET /api/admin/proxy-pool-visibility" || operationId === "GET /api/admin/concurrency"
    || operationId === "GET /api/analytics/auto-routing" || operationId === "GET /api/analytics/compression" || operationId === "GET /api/analytics/diversity"
    || operationId === "GET /api/acp/agents" || operationId === "GET /api/auth/csrf" || operationId === "GET /api/auth/status" || operationId === "GET /api/auth/mfa/status" || operationId === "GET /api/auth/sso/config" || operationId === "GET /api/settings/require-login" || operationId === "GET /api/a2a/status"
    || operationId === "GET /.well-known/agent-card.json" || operationId === "GET /.well-known/agent.json"
    || /^GET \/api\/agent-skills(?:\/\{id\}|\/coverage)?$/.test(operationId)
    || /^(GET|POST|PUT|DELETE) \/api\/model-combo-mappings(?:\/\{id\})?$/.test(operationId);
}
let document: EligibilityDocument | undefined;
function unavailable(operationId: string, reason = DEFAULT_REASON): OperationEligibilityRecord { return { operationId, status: "unavailable", reason }; }
function record(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null && !Array.isArray(value); }
function sha(value: unknown, length: number): value is string { return typeof value === "string" && new RegExp(`^[a-f0-9]{${length}}$`).test(value); }
function validDerivation(value: unknown): value is QualificationSourceDerivation {
  return record(value) && Object.keys(value).sort().join(",") === "record,sha256"
    && value.record === "provenance/derivations/omniroute-3.8.54-startup/manifest.json" && sha(value.sha256, 64);
}
function freeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
function parseRecord(value: unknown): OperationEligibilityRecord | undefined {
  if (!record(value) || typeof value.operationId !== "string" || !value.operationId || value.status !== "verified" || typeof value.reason !== "string" || !value.reason) return undefined;
  // Source candidates cannot become eligible before independent native and hosted owners exist.
  if (cliSettingsIdentity(value.operationId) && !ompSettingsIdentity(value.operationId) && !cliSevenIdentity(value.operationId) && !cliMaskedIdentity(value.operationId)) return undefined;
  if (value.operationId === 'DELETE /api/key-templates/{id}') return undefined;
  const source = value.source;
  const contract = value.contract;
  const binding = value.binding;
  const test = value.test;
  const evidence = value.evidence;
  if (!record(source) || typeof source.file !== "string" || !sha(source.sha256, 64) || !sha(source.gitBlobSha, 40)) return undefined;
  if (!record(contract) || Object.keys(contract).length !== CONTRACT_FIELDS.length || CONTRACT_FIELDS.some(key => !Object.hasOwn(contract, key))) return undefined;
  const derived = binding && record(binding) && binding.sourceDerivation !== undefined;
  const databaseRequired = record(binding) && binding.databaseInitializationRequired === true;
  if (!record(binding) || Object.keys(binding).length !== HASH_FIELDS.length + 1 + (derived ? 2 : 0) + (databaseRequired ? 1 : 0) || HASH_FIELDS.some(key => !sha(binding[key], 64))
    || !["read", "mutation", "secret", "lifecycle", "destructive"].includes(String(binding.sideEffect))) return undefined;
  if (derived && (!validDerivation(binding.sourceDerivation) || !sha(binding.effectiveTreeSha256, 64))) return undefined;
  if (!record(test) || typeof test.id !== "string" || !/^test\/(?!.*(?:^|\/)\.\.(?:\/|$))[^\\]+$/.test(test.id) || !sha(test.caseSha256, 64) || !sha(test.outcomeSha256, 64)) return undefined;
  if (typeof test.observedOutcome !== "string" || !/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(test.observedOutcome)) return undefined;
  const ingress = value.ingressEvidence;
  if (operationRequiresIngressEvidence(value.operationId)) {
    if (!record(ingress) || !sha(ingress.sha256, 64) || ingress.artifact !== `provenance/qualification/ingress-${ingress.sha256}.json`) return undefined;
  } else if (ingress !== undefined) return undefined;
  const lifecycle = value.lifecycleEvidence;
  if ((value.operationId === "GET /api/combos/metrics" || value.operationId === "DELETE /api/combos/metrics") && !databaseRequired) return undefined;
  if (databaseRequired) {
    if (!derived || !record(lifecycle) || Object.keys(lifecycle).sort().join(",") !== "artifact,sha256" || !sha(lifecycle.sha256, 64)
      || lifecycle.artifact !== `provenance/qualification/core-lifecycle-${lifecycle.sha256}.json`) return undefined;
  } else if (lifecycle !== undefined) return undefined;
  const effect = value.effectEvidence;
  if (operationRequiresEffectEvidence(value.operationId)) {
    const vscodeView = vscodeViewIdentity(value.operationId);
    const staticVersion = vscodeView !== undefined && value.operationId.endsWith("/api/version");
    const prefix = quotaPreviewIdentity(value.operationId) ? "quota-preview-native" : quotaPoolListLogIdentity(value.operationId) ? "quota-read-variants-native" : (quotaSchedulesIdentity(value.operationId) || quotaPoolDetailIdentity(value.operationId) || quotaKeyModelsIdentity(value.operationId) || quotaPlanIdentity(value.operationId) || quotaGroupsIdentity(value.operationId)) ? "quota-read-native" : vscodeView ? "vscode-catalog-native" : managementProxyIdentity(value.operationId) ? "management-proxy-native" : teamsReadIdentity(value.operationId) ? "teams-read-native" : evalReadIdentity(value.operationId) ? "eval-read-native" : dbInventoryIdentity(value.operationId) ? "db-inventory-native" : keyGroupReadIdentity(value.operationId) ? "key-groups-native" : usageReportingIdentity(value.operationId) ? "usage-reporting-native" : usageCacheHealthIdentity(value.operationId) ? "usage-cache-health-native" : ompMutationIdentity(value.operationId) ? "omp-mutations-native" : settingsClusterIdentity(value.operationId) ? "settings-cluster-native" : compressionComboIdentity(value.operationId) ? "compression-combos-native" : serviceStatusIdentity(value.operationId) ? "service-status-native" : serviceToggleIdentity(value.operationId) ? "service-toggles-native" : cliExtraIdentity(value.operationId) ? "cli-settings-extra-native" : cliMutationIdentity(value.operationId) ? "cli-settings-mutations-native" : value.operationId === HEALTH_HEAD_ID ? "health-head-native" : vscodeCatalogIdentity(value.operationId) ? "vscode-catalog-native" : cliMaskedIdentity(value.operationId) ? "cli-masked-source" : cliSevenIdentity(value.operationId) ? "cli-seven-source" : value.operationId === COMBO_EXPORT_ID ? "combo-export-native" : ompSettingsIdentity(value.operationId) ? "cli-settings-source" : discoveryCatalogIdentity(value.operationId) ? "discovery-native" : specialtyFiveIdentity(value.operationId) ? "specialty-five-native" : catalogFourIdentity(value.operationId) ? "catalog-four-fault-native" : v1CatalogIdentity(value.operationId) ? "v1-catalog-native" : settingsStoreIdentity(value.operationId) ? "settings-store-native" : supportedKeyTemplateIdentity(value.operationId) ? "key-template-native" : gamificationReadIdentity(value.operationId) ? "gamification-read-native" : sqliteReadIdentity(value.operationId) ? "sqlite-read-native" : usageModelsIdentity(value.operationId) ? "usage-models-direct-native" : compressionConfigIdentity(value.operationId) ? "compression-config-native" : storedUsageIdentity(value.operationId) ? "stored-usage-direct-native" : managementConfigIdentity(value.operationId) ? "management-read-native" : settingsReadIdentity(value.operationId) ? "settings-read-native" : value.operationId === "GET /api/auth/csrf" ? "csrf-lifecycle" : value.operationId === "GET /api/admin/concurrency" ? "concurrency-lifecycle" : value.operationId.endsWith(" /api/combos/metrics") ? "combo-lifecycle" : "deprecated-provider-sweep";
    if (databaseRequired === staticVersion || !record(effect) || Object.keys(effect).sort().join(",") !== "artifact,sha256" || !sha(effect.sha256, 64)
      || effect.artifact !== `provenance/qualification/${prefix}-${effect.sha256}.json`) return undefined;
  } else if (effect !== undefined) return undefined;
  const native = value.nativeEvidence;
  if (value.operationId === "GET /api/acp/agents") {
    if (!databaseRequired || !record(native) || Object.keys(native).sort().join(",") !== "artifact,sha256" || !sha(native.sha256, 64)
      || native.artifact !== `provenance/qualification/native-acp-${native.sha256}.json`) return undefined;
  } else if (native !== undefined) return undefined;
  const a2a = value.a2aEvidence;
  if (value.operationId === "GET /api/a2a/status") {
    if (!databaseRequired || !record(a2a) || Object.keys(a2a).sort().join(",") !== "artifact,sha256" || !sha(a2a.sha256, 64)
      || a2a.artifact !== `provenance/qualification/a2a-lifecycle-${a2a.sha256}.json`) return undefined;
  } else if (a2a !== undefined) return undefined;
  const execution = value.executionEvidence;
  if (providerInferenceRoute(value.operationId)) {
    if (!record(execution) || Object.keys(execution).sort().join(",") !== "artifact,sha256" || !sha(execution.sha256, 64)
      || execution.artifact !== `provenance/qualification/provider-inference-${execution.sha256}.json`) return undefined;
  } else if (execution !== undefined) return undefined;
  if (!Array.isArray(evidence) || evidence.length === 0 || evidence.some(item => !record(item) || typeof item.kind !== "string" || !item.kind || typeof item.detail !== "string" || !item.detail)) return undefined;
  return freeze({ operationId: value.operationId, status: "verified", reason: value.reason,
    source: { file: source.file, sha256: source.sha256, gitBlobSha: source.gitBlobSha },
    binding: { ...Object.fromEntries(HASH_FIELDS.map(key => [key, binding[key]])), sideEffect: binding.sideEffect,
      ...(derived ? { sourceDerivation: binding.sourceDerivation, effectiveTreeSha256: binding.effectiveTreeSha256 } : {}),
      ...(databaseRequired ? { databaseInitializationRequired: true } : {}) } as unknown as OperationContractBinding,
    test: { id: test.id, caseSha256: test.caseSha256, outcomeSha256: test.outcomeSha256 },
    ...(record(ingress) ? { ingressSha256: ingress.sha256 as string } : {}),
    ...(record(lifecycle) ? { lifecycleSha256: lifecycle.sha256 as string } : {}),
    ...(record(effect) ? { effectSha256: effect.sha256 as string } : {}),
    ...(record(native) ? { nativeEvidenceSha256: native.sha256 as string } : {}),
    ...(record(a2a) ? { a2aEvidenceSha256: a2a.sha256 as string } : {}),
    ...(record(execution) ? { executionSha256: execution.sha256 as string } : {}),
    evidence: evidence.map(item => ({ kind: String(item.kind), detail: String(item.detail) })) });
}
/** Parse staged records using the same strict checks as the runtime document. */
export function parseRuntimeEligibilityRecords(value: unknown): readonly OperationEligibilityRecord[] {
  if (!Array.isArray(value)) throw new Error("Runtime eligibility records must be an array");
  const parsed: OperationEligibilityRecord[] = [], seen = new Set<string>();
  for (const entry of value) {
    const item = parseRecord(entry);
    if (!item) throw new Error(`Runtime eligibility record rejected: ${record(entry) && typeof entry.operationId === "string" ? entry.operationId : "invalid operation"}`);
    if (seen.has(item.operationId)) throw new Error(`Duplicate runtime eligibility record: ${item.operationId}`);
    seen.add(item.operationId);
    parsed.push(item);
  }
  return parsed;
}
function loadDocument(): EligibilityDocument {
  try {
    const parsed: unknown = JSON.parse(readFileSync(resolve(import.meta.dir, "../../contracts/release-eligibility.json"), "utf8"));
    if (!record(parsed) || parsed.schemaVersion !== 3 || parsed.recordKind !== "omniroute-release-eligibility" || !record(parsed.release) || !sha(parsed.release.commit, 40)
      || !record(parsed.default) || parsed.default.status !== "unavailable" || typeof parsed.default.reason !== "string" || !parsed.default.reason || !Array.isArray(parsed.operations)) throw new Error("invalid eligibility document");
    const operations = parseRuntimeEligibilityRecords(parsed.operations);
    const pin: unknown = JSON.parse(readFileSync(resolve(import.meta.dir, "../../provenance/upstreams.json"), "utf8"));
    if (!record(pin) || !Array.isArray(pin.upstreams)) throw new Error("invalid upstream source configuration");
    const upstream: unknown = pin.upstreams.find((entry: unknown) => record(entry) && entry.id === "omniroute");
    if (!record(upstream)) throw new Error("missing upstream source configuration");
    const configured = upstream.qualification_source;
    if (configured !== undefined) {
      if (!record(configured) || Object.keys(configured).sort().join(",") !== "kind,record,sha256" || configured.kind !== "signed-derivation"
        || !validDerivation({ record: configured.record, sha256: configured.sha256 }) || !validDerivation(parsed.sourceDerivation)
        || configured.record !== parsed.sourceDerivation.record || configured.sha256 !== parsed.sourceDerivation.sha256 || !sha(parsed.effectiveTreeSha256, 64)) throw new Error("eligibility source derivation mismatch");
    } else if (parsed.sourceDerivation !== undefined || parsed.effectiveTreeSha256 !== undefined) throw new Error("unexpected eligibility derivation");
    if (parsed.operations.some((entry: unknown) => !record(entry) || !record(entry.binding)
      || JSON.stringify(entry.binding.sourceDerivation ?? null) !== JSON.stringify(parsed.sourceDerivation ?? null)
      || entry.binding.effectiveTreeSha256 !== parsed.effectiveTreeSha256)) throw new Error("operation source derivation mismatch");
    return freeze({ releaseCommit: parsed.release.commit, default: { status: "unavailable", reason: parsed.default.reason }, operations: operations as OperationEligibilityRecord[] });
  } catch { return freeze({ default: { status: "unavailable", reason: DEFAULT_REASON }, operations: [] }); }
}
function currentDocument(): EligibilityDocument { return document ??= loadDocument(); }
export function createEligibilityIndex(options: EligibilityOptions = {}): ReadonlyMap<string, OperationEligibilityRecord> {
  const records = options.records ?? currentDocument().operations;
  const index = new Map<string, OperationEligibilityRecord>();
  for (const item of records) {
    if (!item.operationId) continue;
    if (index.has(item.operationId)) { index.set(item.operationId, unavailable(item.operationId, "Eligibility contract contains duplicate records for this operation.")); continue; }
    index.set(item.operationId, options.records === undefined ? item : freeze(structuredClone(item)));
  }
  return index;
}
export function eligibilityFor(operationId: string, index: ReadonlyMap<string, OperationEligibilityRecord>): OperationEligibilityRecord {
  return index.get(operationId) ?? unavailable(operationId, currentDocument().default.reason);
}
export function isVerifiedEligibility(item: OperationEligibilityRecord, expected: EligibilityVerification): boolean {
  const { source, qualification, binding } = expected;
  if (item.status !== "verified" || !qualification || !binding || !item.binding || !item.test || !item.evidence?.length
    || !sha(qualification.releaseCommit, 40) || qualification.releaseCommit !== currentDocument().releaseCommit
    || item.source?.file !== source.file || item.source.sha256 !== source.sha256 || item.source.gitBlobSha !== source.gitBlobSha
    || qualification.binding.handlerSha256 !== source.sha256 || qualification.binding.handlerGitBlobSha !== source.gitBlobSha
    || item.test.id !== qualification.test.id || item.test.caseSha256 !== qualification.test.caseSha256 || item.test.outcomeSha256 !== qualification.test.outcomeSha256
    || !sha(item.test.caseSha256, 64) || !sha(item.test.outcomeSha256, 64)) return false;
  if (operationRequiresIngressEvidence(item.operationId)) {
    if (!sha(item.ingressSha256, 64) || item.ingressSha256 !== qualification.ingressSha256) return false;
  } else if (item.ingressSha256 !== undefined || qualification.ingressSha256 !== undefined) return false;
  if ((item.operationId === "GET /api/combos/metrics" || item.operationId === "DELETE /api/combos/metrics") && binding.databaseInitializationRequired !== true) return false;
  if (binding.databaseInitializationRequired === true) {
    if (item.binding.databaseInitializationRequired !== true || qualification.binding.databaseInitializationRequired !== true
      || !binding.sourceDerivation || !sha(item.lifecycleSha256, 64) || item.lifecycleSha256 !== qualification.lifecycleSha256) return false;
  } else if (binding.databaseInitializationRequired !== undefined || item.binding.databaseInitializationRequired !== undefined
    || qualification.binding.databaseInitializationRequired !== undefined || item.lifecycleSha256 !== undefined || qualification.lifecycleSha256 !== undefined) return false;
  if (operationRequiresEffectEvidence(item.operationId)) {
    if (!sha(item.effectSha256, 64) || item.effectSha256 !== qualification.effectSha256) return false;
  } else if (item.effectSha256 !== undefined || qualification.effectSha256 !== undefined) return false;
  if (item.operationId === "GET /api/acp/agents") {
    if (!binding.databaseInitializationRequired || !sha(item.nativeEvidenceSha256, 64) || item.nativeEvidenceSha256 !== qualification.nativeEvidenceSha256) return false;
  } else if (item.nativeEvidenceSha256 !== undefined || qualification.nativeEvidenceSha256 !== undefined) return false;
  if (item.operationId === "GET /api/a2a/status") {
    if (!binding.databaseInitializationRequired || !sha(item.a2aEvidenceSha256, 64) || item.a2aEvidenceSha256 !== qualification.a2aEvidenceSha256) return false;
  } else if (item.a2aEvidenceSha256 !== undefined || qualification.a2aEvidenceSha256 !== undefined) return false;
  if (providerInferenceRoute(item.operationId)) {
    if (!sha(item.executionSha256, 64) || item.executionSha256 !== qualification.executionSha256) return false;
  } else if (item.executionSha256 !== undefined || qualification.executionSha256 !== undefined) return false;
  if (binding.sideEffect === "unknown" || item.binding.sideEffect !== binding.sideEffect) return false;
  for (const key of HASH_FIELDS) if (!sha(binding[key], 64) || item.binding[key] !== binding[key] || qualification.binding[key] !== binding[key]) return false;
  for (const candidate of [item.binding, qualification.binding]) {
    if (binding.sourceDerivation === undefined) {
      if (candidate.sourceDerivation !== undefined || candidate.effectiveTreeSha256 !== undefined) return false;
    } else if (!validDerivation(binding.sourceDerivation) || !validDerivation(candidate.sourceDerivation)
      || candidate.sourceDerivation.record !== binding.sourceDerivation.record || candidate.sourceDerivation.sha256 !== binding.sourceDerivation.sha256
      || !sha(binding.effectiveTreeSha256, 64) || candidate.effectiveTreeSha256 !== binding.effectiveTreeSha256) return false;
  }
  return qualification.binding.sideEffect === binding.sideEffect && qualification.binding.sideEffectSha256 === binding.sideEffectSha256;
}
