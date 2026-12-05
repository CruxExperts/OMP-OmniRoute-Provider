import {validateManagementProxyReferences} from './management-proxy-evidence.ts';
import {managementProxyContract,managementProxyIdentity} from '../src/admin/source-management-proxy-contracts.ts';
import {validateQuotaPreviewReferences} from './quota-preview-evidence.ts';
import {quotaPreviewIdentity,quotaPreviewContract} from '../src/admin/source-quota-preview.ts';
import {validateQuotaListLogReferences} from './quota-pool-list-log-evidence.ts';
import {quotaPoolListLogIdentity,quotaPoolListLogContract} from '../src/admin/source-quota-pool-list-log.ts';
import {validateQuotaSchedulesReferences} from './quota-schedules-evidence.ts';
import {quotaSchedulesIdentity,quotaSchedulesContract} from '../src/admin/source-quota-schedules.ts';
import {validateQuotaPoolDetailsReferences} from './quota-pool-details-evidence.ts';
import {quotaPoolDetailIdentity,quotaPoolDetailContract} from '../src/admin/source-quota-pool-details.ts';
import {validateQuotaKeyModelsReferences} from './quota-key-models-evidence.ts';
import {quotaKeyModelsIdentity,quotaKeyModelsContract} from '../src/admin/source-quota-key-models.ts';
import {validateQuotaPlansReferences} from './quota-plans-evidence.ts';
import {quotaPlanIdentity,quotaPlanContract} from '../src/admin/source-quota-plans.ts';
import {validateQuotaGroupsReferences} from './quota-groups-evidence.ts';
import {quotaGroupsIdentity,quotaGroupsContract} from '../src/admin/source-quota-groups.ts';
import {validateTeamsReadReferences} from './teams-read-evidence.ts';
import {teamsReadContract,teamsReadIdentity} from '../src/admin/source-teams-read.ts';
import {evalReadContract,evalReadIdentity} from '../src/admin/source-eval-contracts.ts';
import {validateEvalReadReferences} from './eval-read-evidence.ts';
import {dbInventoryContract,dbInventoryIdentity} from '../src/admin/source-db-inventory-contracts.ts';
import {validateDbInventoryReferences} from './db-inventory-evidence.ts';
import { validateKeyGroupsReferences } from './key-groups-evidence.ts';
import { keyGroupReadContract, keyGroupReadIdentity } from '../src/admin/source-key-groups-contracts.ts';
import {usageReportingContract,usageReportingIdentity} from '../src/admin/source-usage-reporting.ts';
import {validateUsageReportingReferences} from './usage-reporting-evidence.ts';
import {usageCacheHealthContract,usageCacheHealthIdentity} from '../src/admin/source-usage-cache-health.ts';
import {validateUsageCacheHealthReferences} from './usage-cache-health-evidence.ts';
import { providerInferenceContract } from "../src/admin/source-provider-inference-contract.ts";
import { providerInferenceRoute } from "../src/inference-routes.ts";
import { validateProviderInferenceEvidence } from "./provider-inference-evidence.ts";
import {ompMutationIdentity,ompMutationContract} from '../src/admin/source-omp-mutations.ts';
import {validateOmpMutationReferences} from './omp-mutations-evidence.ts';
import { settingsClusterContract, settingsClusterIdentity } from '../src/admin/source-settings-cluster.ts';
import { validateSettingsClusterReferences } from './settings-cluster-evidence.ts';
import { compressionComboContract, compressionComboIdentity } from '../src/admin/source-compression-combos.ts';
import { validateCompressionCombosReferences } from './compression-combos-evidence.ts';
import { serviceStatusContract, serviceStatusIdentity } from '../src/admin/source-service-status.ts';
import { validateServiceStatusReferences } from './service-status-evidence.ts';
import { validateServiceTogglesReferences } from './service-toggles-evidence.ts';
import {serviceToggleContract, serviceToggleIdentity, serviceToggleResponse} from '../src/admin/source-service-toggles.ts';
import {cliExtraIdentity} from '../src/admin/source-cli-settings-extra.ts';
import {validateCliExtraReferences} from './cli-settings-extra-evidence.ts';
import {cliMutationContract,cliMutationIdentity} from '../src/admin/source-cli-settings-mutations.ts';
import {validateCliMutationReferences} from './cli-settings-mutations-evidence.ts';
import { HEALTH_HEAD_ID, HEALTH_HEAD_SOURCE, healthHeadContract } from '../src/admin/source-health-head.ts';
import { validateHealthHeadReferences } from './health-head-evidence.ts';
import {cliMaskedIdentity} from '../src/admin/source-cli-masked.ts';
import {validateCliMaskedReferences} from './cli-masked-evidence.ts';
import {cliSevenIdentity} from '../src/admin/source-cli-seven.ts';
import {cliSettingsContract} from '../src/admin/source-cli-settings-contracts.ts';
import {validateCliSevenReferences} from './cli-seven-evidence.ts';
import { validateComboProjectionResearch } from './combo-projection-evidence.ts';
import { COMBO_EXPORT_ID, COMBO_EXPORT_SHA256, COMBO_EXPORT_BLOB, comboExportResponse } from '../src/admin/source-combo-export.ts';
import { validateComboExportReferences } from './combo-export-evidence.ts';
import { vscodeCatalogIdentity } from '../src/admin/source-vscode-catalog.ts';
import { vscodeViewIdentity, VSCODE_VIEW_SLUG } from '../src/admin/source-vscode-views.ts';
import { validateVscodeViewReferences } from './vscode-views-evidence.ts';
import { vscodeViewContract } from '../src/admin/source-vscode-views-contracts.ts';
import { vscodeCatalogContract, vscodeCatalogResponse } from '../src/admin/source-vscode-catalog-contracts.ts';
import { validateVscodeReferences } from './vscode-catalog-evidence.ts';

import { specialtyFiveIdentity } from '../src/admin/source-specialty-five.ts';
import { validateSpecialtyFiveReferences } from './specialty-five-evidence.ts';
import { validateCatalogFourReferences } from './catalog-four-evidence.ts';
import { V1_HEAD_IDS, validateV1HeadReferences } from './v1-catalog-head-evidence.ts';
import { catalogFourContract, catalogFourIdentity } from '../src/admin/source-catalog-four.ts';
import { v1CatalogContract, v1CatalogIdentity } from '../src/admin/source-v1-catalog-contracts.ts';
import { cliSettingsIdentity } from '../src/admin/source-cli-settings-reads.ts';
import { ompSettingsIdentity } from '../src/admin/source-omp-settings.ts';
import { ompSettingsContract } from '../src/admin/source-omp-settings-contract.ts';
import { validateCliOmpReferences } from './cli-settings-omp-evidence.ts';
import { validateKeyTemplateReferences } from './key-template-evidence.ts';
import { validateSettingsStoreReferences } from "./settings-store-evidence.ts";
import { validateGamificationReadReferences } from "./gamification-read-evidence.ts";
import { settingsStoreContract, settingsStoreIdentity } from '../src/admin/source-settings-store-contracts.ts';
import { sqliteReadContract, sqliteReadIdentity } from "../src/admin/source-sqlite-settings-usage-contracts.ts";
import { validateSqliteReadBinding, validateSqliteReadReferences } from "./sqlite-read-evidence.ts";
import { discoveryCatalogContract, discoveryCatalogIdentity } from '../src/admin/source-discovery-catalog-contracts.ts';
import { validateDiscoveryReferences } from './discovery-evidence.ts';
import { validateUsageImageComposite } from "./usage-models-image-evidence.ts";
import type { OperationSourceContract } from "../src/admin/eligibility.ts";
import { gamificationReadIdentity } from "../src/admin/source-gamification-reads.ts";
import { gamificationReadContract } from "../src/admin/source-gamification-contracts.ts";
import { usageModelsContract, usageModelsIdentity } from "../src/admin/source-usage-models.ts";
import { compressionConfigContract, compressionConfigIdentity } from "../src/admin/source-compression-config.ts";
import { validateCompressionConfigHttpEvidence, validateCompressionConfigNativeEvidence, validateUsageModelsNativeEvidence } from "./settings-read-native-evidence.ts";
import { keyTemplateIdentity, supportedKeyTemplateIdentity, keyTemplateReadContract, keyTemplateReadResponse, keyTemplateWriteContract, keyTemplateWriteResponse } from "../src/admin/source-key-templates.ts";
import { storedUsageContract, storedUsageIdentity } from "../src/admin/source-stored-usage.ts";
import { managementConfigIdentity } from "../src/admin/source-management-config.ts";
import { validateManagementReadNativeEvidence } from "./management-read-native-evidence.ts";
import { settingsReadIdentity } from "../src/admin/source-settings-read.ts";
import { validateSettingsReadNativeEvidence, validateStoredUsageDirectNativeEvidence } from "./settings-read-native-evidence.ts";
import { preflightResponse } from "./preflight-response.ts";
import { preflightOperation } from "../src/admin/preflight-operations.ts";
import { validatePreflightCohortReceipt } from "./ingress-preflight-evidence.ts";
import { healthzResponse } from "./healthz-response.ts";
import { ingressCohortOwnsOperation, validateIngressCohortReceipt } from "./ingress-cohort-evidence.ts";
import { reviewedOpenApiAnnotation } from "./openapi-annotations.ts";
import { validateOptionsAnomaliesObservation } from "../src/admin/options-ingress.ts";
import { readRouteSources, verifyQualificationSource } from "./route-source-store.ts";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, relative, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import * as ts from "typescript";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { sourceNormalizationBinding, sourceStateViewBinding, sourceRelationViewMatches, sourcePreflightViewMatches, sourceUnpaginatedListProofMatches } from "../src/admin/source-normalization.ts";
import { requiredOmaScope } from "../src/admin/authorization-policy.ts";
import { sourceRequestValidatorBinding } from "../src/admin/source-validation.ts";
import { isSecretOutputField, type SourceOutputIdentity } from "../src/admin/registry.ts";
import { FAMILY_INGRESS_OPERATIONS, operationRequiresEffectEvidence, operationRequiresIngressEvidence } from "../src/admin/eligibility.ts";
import { GITHUB_REPOSITORY } from "../src/identity.ts";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type RecordValue = Record<string, unknown>;
type Method = "DELETE" | "GET" | "HEAD" | "OPTIONS" | "PATCH" | "POST" | "PUT";
const METHODS: readonly Method[] = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"];
const MAX_DEPTH = 24;
// Contract documents wrap schemas in response variants and eligibility records.
// Their representation depth differs from runtime data and schema traversal.
const MAX_DOCUMENT_DEPTH = 64;
const SCHEMA_KEYS = new Set([
  "$ref", "additionalProperties", "allOf", "anyOf", "const", "default", "description", "enum", "example", "examples",
  "exclusiveMaximum", "exclusiveMinimum", "format", "items", "maxItems", "maxLength", "maxProperties", "maximum",
  "minItems", "minLength", "minProperties", "minimum", "nullable", "oneOf", "pattern", "properties", "readOnly",
  "required", "title", "type", "writeOnly", "x-key-role",
]);
const SCHEMA_FORMATS = new Set(["binary", "byte", "date-time", "uri", "uuid"]);

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = resolve(packageRoot, "provenance/route-sources.json");
const eligibilityPath = resolve(packageRoot, "contracts/release-eligibility.json");
const outputPath = resolve(packageRoot, "contracts/operations.json");

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function sortJson(value: Json): Json {
  if (Array.isArray(value)) return value.map(sortJson);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).sort(([left], [right]) => compareText(left, right)).map(([key, child]) => [key, sortJson(child)]));
  }
  return value;
}

export function canonicalJson(value: Json): string {
  return JSON.stringify(sortJson(value));
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireRecord(value: unknown, label: string): RecordValue {
  if (!isRecord(value)) throw new Error(`${label} must be an object`);
  return value;
}

function requireArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array`);
  return value;
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error(`${label} must be a non-empty string`);
  return value;
}
type TestSourceReceipt = { path: string; bytes: number; sha256: string; gitBlobSha: string };
const TEST_SOURCE_EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs", ".json"] as const;

function importSpecifiers(source: ts.SourceFile): string[] {
  const found = new Set<string>();
  const visit = (node: ts.Node): void => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      found.add(node.moduleSpecifier.text);
    }
    if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === "require"))) {
      const argument = node.arguments[0];
      if (!argument || !ts.isStringLiteral(argument)) throw new Error(`dynamic source import is not evidence-bindable in ${source.fileName}`);
      found.add(argument.text);
    }
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
      found.add(node.argument.literal.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return [...found].sort(compareText);
}

function resolveTestModule(specifier: string, fromFile: string): string | undefined {
  let base: string | undefined;
  if (specifier.startsWith(".")) base = resolve(dirname(fromFile), specifier);
  else if (specifier.startsWith("@/")) base = resolve(packageRoot, "src", specifier.slice(2));
  if (!base) return undefined;
  if (base !== packageRoot && !base.startsWith(`${packageRoot}${sep}`)) throw new Error(`test import escapes the package: ${specifier}`);
  const extension = extname(base);
  const candidates = extension
    ? [base, ...TEST_SOURCE_EXTENSIONS.map(candidate => `${base.slice(0, -extension.length)}${candidate}`)]
    : [base, ...TEST_SOURCE_EXTENSIONS.map(candidate => `${base}${candidate}`), ...TEST_SOURCE_EXTENSIONS.filter(candidate => candidate !== ".json").map(candidate => resolve(base!, `index${candidate}`))];
  const found = candidates.find(candidate => existsSync(candidate) && statSync(candidate).isFile());
  if (!found) throw new Error(`unresolved local test import ${specifier} from ${relative(packageRoot, fromFile).split(sep).join("/")}`);
  const absolute = resolve(found);
  if (absolute !== packageRoot && !absolute.startsWith(`${packageRoot}${sep}`)) throw new Error(`test import escapes the package: ${specifier}`);
  return absolute;
}

/** Isolated parse reuse: every call still reads and validates every input byte,
 * resolves imports anew, and reruns any requested historical Git checks. */
export function createTestCaseSourceHasher(): { hash(testId: string, unchangedSince?: string): string; readonly parsedSourceCount: number } {
  const parsedImports = new Map<string, readonly string[]>();
  return {
    hash: (testId, unchangedSince) => testCaseSourceHashWithCache(testId, unchangedSince, parsedImports),
    get parsedSourceCount() { return parsedImports.size; },
  };
}

export function testCaseSourceHash(testId: string, unchangedSince?: string): string {
  return createTestCaseSourceHasher().hash(testId, unchangedSince);
}

function testCaseSourceHashWithCache(testId: string, unchangedSince: string | undefined, parsedImports: Map<string, readonly string[]>): string {
  const entry = resolve(packageRoot, testId);
  const normalized = relative(packageRoot, entry).split(sep).join("/");
  if (normalized !== testId || !testId.startsWith("test/") || !existsSync(entry) || !statSync(entry).isFile()) {
    throw new Error(`test.id must name an existing package-relative test source file: ${testId}`);
  }
  const seen = new Set<string>();
  const parsedSources = new Set<string>();
  const receipts = new Map<string, TestSourceReceipt>();
  const visit = (file: string, followImports = true): void => {
    const absolute = resolve(file);
    if (seen.has(absolute) && (!followImports || parsedSources.has(absolute))) return;
    seen.add(absolute);
    if (followImports) parsedSources.add(absolute);
    const bytes = readFileSync(absolute);
    const path = relative(packageRoot, absolute).split(sep).join("/");
    const gitBlob = createHash("sha1").update(Buffer.concat([Buffer.from(`blob ${bytes.byteLength}\0`), bytes])).digest("hex");
    const digest = createHash("sha256").update(bytes).digest("hex");
    receipts.set(path, {
      path,
      bytes: bytes.byteLength,
      sha256: digest,
      gitBlobSha: gitBlob,
    });
    // Subprocesses and dynamic fixture files are not discoverable from imports.
    const declaration = `${absolute}.inputs.json`;
    if (existsSync(declaration)) {
      const declared: unknown = JSON.parse(readFileSync(declaration, "utf8"));
      if (!isRecord(declared) || declared.schemaVersion !== 1 || Object.keys(declared).sort().join(",") !== "files,schemaVersion"
        || !Array.isArray(declared.files) || declared.files.length === 0 || declared.files.length > 256) {
        throw new Error(`invalid auxiliary evidence declaration for ${path}`);
      }
      visit(declaration);
      const inputs = new Set<string>();
      for (const input of declared.files) {
        if (typeof input !== "string" || input.includes("\\") || input.includes("\0") || input.split("/").some(part => !part || part === "." || part === ".." || part === ".agents" || part === "node_modules" || part === ".git")) {
          throw new Error(`invalid auxiliary evidence path for ${path}`);
        }
        const auxiliary = resolve(packageRoot, input);
        if (relative(packageRoot, auxiliary).split(sep).join("/") !== input || inputs.has(input)
          || !existsSync(auxiliary) || !lstatSync(auxiliary).isFile() || realpathSync(auxiliary) !== auxiliary) {
          throw new Error(`auxiliary evidence input must be a unique repository-contained regular file: ${input}`);
        }
        inputs.add(input);
        visit(auxiliary, false);
      }
    }
    const extension = extname(absolute);
    if (!followImports || extension === ".json" || !TEST_SOURCE_EXTENSIONS.some(candidate => candidate === extension)) return;
    const cacheKey = `${absolute}\0${digest}`;
    let specifiers = parsedImports.get(cacheKey);
    if (!specifiers) {
      const text = bytes.toString("utf8");
      const kind = absolute.endsWith(".tsx") ? ts.ScriptKind.TSX
        : absolute.endsWith(".jsx") ? ts.ScriptKind.JSX
          : [".js", ".jsx", ".mjs", ".cjs"].includes(extension) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
      const parsed = ts.createSourceFile(absolute, text, ts.ScriptTarget.Latest, true, kind);
      const diagnostics = ts.transpileModule(text, {
        compilerOptions: { target: ts.ScriptTarget.Latest },
        fileName: absolute,
        reportDiagnostics: true,
      }).diagnostics ?? [];
      const parseError = diagnostics.find(diagnostic => diagnostic.category === ts.DiagnosticCategory.Error);
      if (parseError) throw new Error(`cannot parse test evidence source ${path}: ${ts.flattenDiagnosticMessageText(parseError.messageText, "\n")}`);
      specifiers = importSpecifiers(parsed);
      parsedImports.set(cacheKey, specifiers);
    }
    for (const specifier of specifiers) {
      const imported = resolveTestModule(specifier, absolute);
      if (imported) visit(imported);
    }
  };
  visit(entry);
  for (const contextFile of ["package.json", "bun.lock", "bun.lockb"]) {
    const absolute = resolve(packageRoot, contextFile);
    if (existsSync(absolute) && statSync(absolute).isFile()) visit(absolute);
  }
  const ordered = [...receipts.values()].sort((left, right) => compareText(left.path, right.path));
  if (unchangedSince !== undefined) {
    if (!/^[a-f0-9]{40}$/.test(unchangedSince)) throw new Error("invalid test source revision");
    const files = ordered.map(receipt => receipt.path);
    const options = { cwd: packageRoot, encoding: "utf8" as const, timeout: 120_000, maxBuffer: 1024 * 1024 };
    if (execFileSync("git", ["log", "--format=%H", `${unchangedSince}..HEAD`, "--", ...files], options).trim()) throw new Error("test source changed after native run");
    execFileSync("git", ["diff", "--quiet", unchangedSince, "--", ...files], options);
  }
  return sha256(canonicalJson(toJson(ordered, `test source closure ${testId}`)));
}

export function outcomeArtifactPath(operationId: string): string {
  return `.agents/state/omp-provider-release/qualification-observations/${sha256(operationId)}.json`;
}

export function testOutcomeHash(
  operationId: string,
  testId: string,
  caseSha256: string,
  binding: OperationEvidenceBinding,
  reviewedContract: unknown,
  artifactPath: string,
): string {
  const reviewed = requireRecord(reviewedContract, `${operationId}.reviewed contract`);
  assertKeys(reviewed, `${operationId}.reviewed contract`, OPERATION_CONTRACT_FIELDS);
  if (operationId === "GET /api/admin/concurrency") {
    assertConcurrencySourceBinding();
    validateConcurrencyContract(reviewed);
  }
  const secrets = requireRecord(reviewed.secrets, `${operationId}.reviewed contract.secrets`);
  assertKeys(secrets, `${operationId}.reviewed contract.secrets`, ["inputFields", "outputFields"]);
  stringList(secrets.inputFields, `${operationId}.reviewed contract.secrets.inputFields`);
  const outputSecretFields = stringList(secrets.outputFields, `${operationId}.reviewed contract.secrets.outputFields`);
  const reviewedContractJson = toJson(contractFromOperation(reviewed), `${operationId}.reviewed contract`);
  if (sha256(canonicalJson(reviewedContractJson)) !== binding.operationSemanticsSha256) {
    throw new Error(`reviewed contract does not match the operation evidence binding: ${operationId}`);
  }

  const expectedPath = outcomeArtifactPath(operationId);
  const publicMatch = /^provenance\/qualification\/([a-f0-9]{64})\.json$/.exec(artifactPath);
  if (artifactPath !== expectedPath && !publicMatch) throw new Error(`observed outcome artifact path is not bound to ${operationId}`);
  const artifactFile = resolve(packageRoot, artifactPath);
  const info = lstatSync(artifactFile);
  if (!info.isFile() || info.isSymbolicLink() || info.size > 2 * 1024 * 1024
    || !realpathSync(artifactFile).startsWith(`${realpathSync(packageRoot)}${sep}`)) throw new Error(`invalid observed outcome artifact: ${operationId}`);
  const artifact = requireRecord(JSON.parse(readFileSync(artifactFile, "utf8")) as unknown, `${operationId}.observed outcome artifact`);
  if (publicMatch && sha256(canonicalJson(toJson(artifact, `${operationId}.artifact`))) !== publicMatch[1]) throw new Error(`content-addressed qualification artifact digest mismatch: ${operationId}`);
  const artifactKeys = Object.keys(artifact).sort(compareText);
  const expectedKeys = ["binding", "caseSha256", "observation", "operationId", "testId"].sort(compareText);
  if (canonicalJson(toJson(artifactKeys, `${operationId}.artifact keys`)) !== canonicalJson(toJson(expectedKeys, `${operationId}.expected artifact keys`))
    || artifact.operationId !== operationId || artifact.testId !== testId || artifact.caseSha256 !== caseSha256) {
    throw new Error(`observed outcome artifact identity or case binding mismatch: ${operationId}`);
  }
  const actualBinding = requireRecord(artifact.binding, `${operationId}.observed outcome binding`);
  if (canonicalJson(toJson(actualBinding, `${operationId}.observed outcome binding`)) !== canonicalJson(toJson(binding, `${operationId}.expected outcome binding`))) {
    throw new Error(`observed outcome source/contract binding mismatch: ${operationId}`);
  }
  const observation = requireRecord(artifact.observation, `${operationId}.observation`);
  if (canonicalJson(toJson(Object.keys(observation).sort(compareText), `${operationId}.observation keys`))
    !== canonicalJson(toJson(["after", "before", "result"], `${operationId}.expected observation keys`))) {
    throw new Error(`observed outcome must contain semantic before/after/result fields: ${operationId}`);
  }
  const before = toJson(observation.before, `${operationId}.observation.before`, 0, MAX_DEPTH);
  const after = toJson(observation.after, `${operationId}.observation.after`, 0, MAX_DEPTH);
  const result = requireRecord(observation.result, `${operationId}.observation.result`);
  if (canonicalJson(toJson(Object.keys(result).sort(compareText), `${operationId}.result keys`))
    !== canonicalJson(toJson(["body", "status"], `${operationId}.expected result keys`))
    || typeof result.status !== "number" || !Number.isInteger(result.status) || result.status < 100 || result.status > 599
    || !Object.prototype.hasOwnProperty.call(result, "body")) {
    throw new Error(`observed outcome result must contain an HTTP status and body: ${operationId}`);
  }
  const body = toJson(result.body, `${operationId}.observation.result.body`, 0, MAX_DEPTH);
  if ((operationId === "OPTIONS /api/gamification/anomalies" || preflightOperation(operationId) !== undefined)
    && (result.status !== 204 || body !== null || before !== null || after !== null)) {
    throw new Error("OPTIONS anomaly observed outcome must be the empty 204 preflight");
  }
  const stateSecretPaths = outputSecretFields.filter(field => field.includes("."));
  assertNoSecretFields(before, `${operationId}.observation.before`, [], stateSecretPaths);
  assertNoSecretFields(after, `${operationId}.observation.after`, [], stateSecretPaths);
  assertNoSecretFields(body, `${operationId}.observation.result.body`, [], outputSecretFields, { operationId, sha256: binding.handlerSha256, gitBlobSha: binding.handlerGitBlobSha });
  if (binding.sideEffect !== "read" && binding.sideEffect !== "unknown" && (before === null || after === null)) {
    throw new Error(`side-effect evidence requires observed before and after state: ${operationId}`);
  }
  if (cliMutationIdentity(operationId) || cliExtraIdentity(operationId) || ompMutationIdentity(operationId)) {
    if (canonicalJson(before) !== canonicalJson({fixtureSeeded:true}) || canonicalJson(after) !== canonicalJson({effectObserved:true}) || result.status !== 200 || canonicalJson(body) !== canonicalJson({success:true})) throw new Error(`${operationId} CLI mutation outcome mismatch`);
  }
  if (cliSevenIdentity(operationId) || cliMaskedIdentity(operationId)) {
    if (canonicalJson(before) !== canonicalJson({fixtureReady:true}) || canonicalJson(after) !== canonicalJson({fixtureUnchanged:true}) || result.status !== 200 || canonicalJson(body) !== canonicalJson({installed:true,runnable:true,configured:true})) throw new Error(`${operationId} CLI outcome mismatch`);
  }
  if (ompSettingsIdentity(operationId)) {
    if (canonicalJson(before) !== canonicalJson({ whichFixturePresent: true })
      || canonicalJson(after) !== canonicalJson({ whichFixtureUnchanged: true })
      || result.status !== 200 || canonicalJson(body) !== canonicalJson({ detected: true, runnable: null, configured: null })) throw new Error(`${operationId} OMP detection outcome mismatch`);
  }
  if (discoveryCatalogIdentity(operationId)) {
    const expectedBody = operationId === 'GET /api/pricing/models'
      ? { providers: [{ provider: 'fixture', models: [{ id: 'model-a' }] }] }
      : { models: [{ id: 'model-a' }] };
    if (canonicalJson(before) !== canonicalJson({ relevantStateObserved: true })
      || canonicalJson(after) !== canonicalJson({ relevantStateUnchanged: true })
      || result.status !== 200 || canonicalJson(body) !== canonicalJson(expectedBody)) throw new Error(`${operationId} discovery direct outcome mismatch`);
  }
  if (operationId === "GET /api/auth/mfa/status") {
    const expectedState = { rows: 1, unchanged: true };
    const expectedBody = { enabled: true, backupCodesRemaining: 2, recoverySwitchSet: false };
    if (canonicalJson(before) !== canonicalJson(expectedState) || canonicalJson(after) !== canonicalJson(expectedState)
      || result.status !== 200 || canonicalJson(body) !== canonicalJson(expectedBody)) throw new Error("MFA status observed outcome mismatch");
  }
  if (operationId === "GET /api/auth/sso/config") {
    const expectedState = { rows: 7, unchanged: true };
    const expectedBody = { enabled: true, authorityHost: "https://login.example.test", tenantId: "tenant.example", clientId: "fixture-client", audience: "api://fixture-audience", issuer: "https://login.example.test/tenant.example/v2.0", scope: "api://fixture-audience/.default" };
    if (canonicalJson(before) !== canonicalJson(expectedState) || canonicalJson(after) !== canonicalJson(expectedState) || result.status !== 200 || canonicalJson(body) !== canonicalJson(expectedBody)) throw new Error("SSO config observed outcome mismatch");
  }
  if (operationId === "GET /api/settings/require-login") {
    const bodyRecord = requireRecord(body, "require-login outcome body");
    const expectedBefore: Json = [];
    const expectedAfter: Json = [{ key: "requireLogin", value: "true" }, { key: "setupComplete", value: "true" }];
    const fields = ["authenticated", "requireLogin", "hasPassword", "setupComplete", "oidcEnabled", "oidcDisablePasswordLogin", "nodeVersion", "nodeCompatible"];
    if (canonicalJson(before) !== canonicalJson(expectedBefore) || canonicalJson(after) !== canonicalJson(expectedAfter) || result.status !== 200
      || canonicalJson(Object.keys(bodyRecord).sort()) !== canonicalJson(fields.sort()) || bodyRecord.authenticated !== false || bodyRecord.requireLogin !== true || bodyRecord.hasPassword !== true
      || bodyRecord.setupComplete !== true || bodyRecord.oidcEnabled !== false || bodyRecord.oidcDisablePasswordLogin !== false
      || typeof bodyRecord.nodeCompatible !== "boolean" || typeof bodyRecord.nodeVersion !== "string"
      || !/^(?:v[0-9]+\.[0-9]+\.[0-9]+|bun-[0-9]+\.[0-9]+\.[0-9]+ \(Node\.js API [0-9]+\.[0-9]+\.[0-9]+\))$/.test(bodyRecord.nodeVersion)
      || bodyRecord.nodeVersion.length > 100) throw new Error("require-login observed outcome mismatch");
  }
  if (operationId === "GET /api/a2a/status") {
    const counts = { submitted: 0, working: 1, completed: 0, failed: 0, cancelled: 0 };
    const tasks = { counts, total: 1, activeStreams: 1 };
    const expectedBefore = { settingsEnabled: true, settingsReads: 1, cardCalls: 0, tasks };
    const expectedAfter = { settingsEnabled: true, settingsReads: 2, cardCalls: 1, tasks };
    const resultBody = requireRecord(body, "A2A outcome body"), agent = requireRecord(resultBody.agent, "A2A outcome agent");
    if (canonicalJson(before) !== canonicalJson(expectedBefore) || canonicalJson(after) !== canonicalJson(expectedAfter) || result.status !== 200 || resultBody.status !== "ok" || resultBody.online !== true || resultBody.enabled !== true || canonicalJson(toJson(resultBody.tasks, "A2A outcome tasks")) !== canonicalJson(tasks) || agent.name !== "OmniRoute AI Gateway" || typeof agent.version !== "string" || agent.version.length > 128 || canonicalJson(toJson(Object.keys(agent).sort(), "A2A agent fields")) !== canonicalJson(["name", "version"]) || canonicalJson(toJson(resultBody.capabilities, "A2A outcome capabilities")) !== canonicalJson({ streaming: true, pushNotifications: false }) || canonicalJson(toJson(Object.keys(resultBody).sort(), "A2A outcome fields")) !== canonicalJson(["agent", "capabilities", "enabled", "online", "status", "tasks"])) throw new Error("A2A status observed outcome mismatch");
  }
  if (operationId === "GET /api/a2a/tasks/history") {
    const item = (id: string, state: string, skill: string | null, date: string, completedAt: string | null) => ({ id, state, skill, createdAt: date, updatedAt: date, completedAt });
    const expectedBody = { tasks: [item("five", "cancelled", null, "2026-01-05T00:00:00.000Z", null), item("four", "completed", "alpha", "2026-01-04T00:00:00.000Z", "2026-01-04T00:00:00.000Z")], total: 5, limit: 2, offset: 0 };
    if (canonicalJson(before) !== canonicalJson({ rows: 5 }) || canonicalJson(after) !== canonicalJson({ rows: 5 }) || result.status !== 200 || canonicalJson(body) !== canonicalJson(expectedBody)) throw new Error("A2A history observed outcome mismatch");
  }
  if (operationId === "GET /api/admin/proxy-pool-visibility") {
    const first = requireRecord(before, "visibility before"), last = requireRecord(after, "visibility after"), value = requireRecord(body, "visibility body");
    const initial = requireArray(first.members, "visibility initial members"), ranked = requireArray(last.members, "visibility ranked members");
    if (result.status !== 200 || first.total !== 2 || last.total !== 2 || first.rankedBy !== "health" || last.rankedBy !== "health" || initial.length !== 2 || ranked.length !== 2 || requireRecord(initial[0], "initial member").signal !== "position" || requireRecord(ranked[0], "ranked first").signal !== "position" || requireRecord(ranked[1], "ranked second").signal !== "set-aside" || requireRecord(ranked[1], "ranked second").rank !== 2 || canonicalJson(after) !== canonicalJson(toJson(value, "visibility body"))) throw new Error("visibility observed ranking outcome mismatch");
  }
  if (operationId === "GET /api/analytics/auto-routing") {
    const expectedBody = { totalRequests: 5, variantBreakdown: { default: 2, fast: 2, smart: 1 }, topProviders: [{ provider: "alpha", count: 2 }, { provider: "beta", count: 1 }] };
    if (canonicalJson(before) !== canonicalJson({ rows: 8 }) || canonicalJson(after) !== canonicalJson({ rows: 8 }) || result.status !== 200 || canonicalJson(body) !== canonicalJson(expectedBody)) throw new Error("auto-routing analytics observed outcome mismatch");
  }
  if (operationId === "GET /api/analytics/compression") {
    const initial = requireRecord(before, "compression before"), final = requireRecord(after, "compression after"), output = requireRecord(body, "compression body");
    const chart = requireArray(output.last24h, "compression chart");
    if (canonicalJson(before) !== canonicalJson(after) || !Array.isArray(initial.columns) || initial.columns.length !== 28 || canonicalJson(toJson(initial.rows, "compression rows")) !== canonicalJson({ count: 5 }) || canonicalJson(toJson(final.rows, "compression rows")) !== canonicalJson({ count: 5 }) || result.status !== 200 || output.totalRequests !== 4 || output.totalTokensSaved !== 65 || output.totalSkipped !== 1 || output.validationFallbacks !== 4 || chart.length !== 24 || chart.reduce<number>((total, item) => total + Number(requireRecord(item, "compression hour").count), 0) !== 1) throw new Error("compression analytics observed outcome mismatch");
  }
  if (operationId === "GET /api/analytics/diversity") {
    const expected = { score: 0.9182958340544896, totalRequests: 3, providers: { alpha: { count: 2, share: 2 / 3 }, beta: { count: 1, share: 1 / 3 } }, windowSize: 200, ttlMs: 3_600_000 };
    const projected = { score: expected.score, totalRequests: 3, windowSize: 200, ttlMs: 3_600_000 };
    if (canonicalJson(before) !== canonicalJson(expected) || canonicalJson(after) !== canonicalJson(expected) || result.status !== 200 || canonicalJson(body) !== canonicalJson(projected)) throw new Error("diversity observed outcome mismatch");
  }
  if (operationId === "GET /api/combos/metrics" || operationId === "DELETE /api/combos/metrics") {
    const counts = { production: 1, shadow: 1, hidden: 1 };
    const read = operationId.startsWith("GET ");
    const expectedBefore = read ? counts : { selected: counts, other: counts };
    const expectedAfter = read ? counts : { selected: null, other: counts };
    const expectedBody = read ? counts : { success: true, message: "Metrics reset for Probe" };
    if (result.status !== 200 || canonicalJson(before) !== canonicalJson(expectedBefore) || canonicalJson(after) !== canonicalJson(expectedAfter) || canonicalJson(body) !== canonicalJson(expectedBody)) throw new Error(`combo metrics observed outcome mismatch: ${operationId}`);
  }
  if (operationId === "GET /api/auth/csrf") {
    const start = requireRecord(before, "CSRF before"), end = requireRecord(after, "CSRF after");
    assertKeys(start, "CSRF before", ["handlerCalls"]); assertKeys(end, "CSRF after", ["handlerCalls"]);
    if (typeof start.handlerCalls !== "number" || !Number.isSafeInteger(start.handlerCalls) || start.handlerCalls < 0 || end.handlerCalls !== start.handlerCalls + 1 || result.status !== 200 || canonicalJson(body) !== canonicalJson({ issued: true })) throw new Error("CSRF source outcome mismatch");
  }
  if (operationId === "GET /api/admin/concurrency") {
    // This fixture observes real semaphores, but an empty rate manager. It is
    // not independent evidence of a populated Bottleneck or of HTTP ingress.
    const expectedBefore = { rateLimits: 0, comboQueues: 0, semaphores: 0 };
    const expectedAfter = { rateLimits: 0, comboQueues: 1, semaphores: 1 };
    const expectedBody = { rateLimits: {}, comboQueues: {}, semaphores: {} };
    if (canonicalJson(before) !== canonicalJson(expectedBefore) || canonicalJson(after) !== canonicalJson(expectedAfter)
      || result.status !== 200 || canonicalJson(body) !== canonicalJson(expectedBody)) throw new Error("concurrency semaphore fixture outcome mismatch");
  }
  const canonicalObservation = toJson({ before, after, result: { status: result.status, body } }, `${operationId}.observation`);
  return sha256(canonicalJson(canonicalObservation));
}

// Cache only the expensive expected derivation, never the observation being validated.
let healthIngressIdentityCache: { key: string; value: RecordValue } | undefined;

function healthIngressDerivationKey(archive: string, version: string, commit: string, program: string): string {
  const declarationPath = "test/pinned-ingress.test.ts.inputs.json";
  const declaration = requireRecord(JSON.parse(readFileSync(resolve(packageRoot, declarationPath), "utf8")) as unknown, "ingress input declaration");
  if (declaration.schemaVersion !== 1) throw new Error("ingress input declaration mismatch");
  const files = stringList(declaration.files, "ingress input declaration files", true);
  const required = ["scripts/pinned-ingress.py", "test/fixtures/pinned-ingress/alias-map.json", "test/fixtures/pinned-ingress/source-manifest.json", "test/fixtures/pinned-ingress/backend/core.ts", "test/fixtures/pinned-ingress/backend/settings.ts", "test/fixtures/pinned-ingress/extracted/degradation-control.ts"];
  if (new Set(files).size !== files.length || required.some(path => !files.includes(path))) throw new Error("ingress derivation inputs are incomplete or duplicated");
  const aliases = requireArray(requireRecord(JSON.parse(readFileSync(resolve(packageRoot, "test/fixtures/pinned-ingress/alias-map.json"), "utf8")) as unknown, "ingress aliases").aliases, "ingress aliases");
  for (const alias of aliases) {
    const replacement = requireString(requireRecord(alias, "ingress alias").replacement, "ingress alias replacement");
    if (!files.includes(`test/fixtures/pinned-ingress/${replacement}`)) throw new Error("ingress alias replacement is not a declared input");
  }
  const digest = createHash("sha256");
  digest.update(JSON.stringify([version, commit, program]));
  for (const path of [archive, declarationPath, "test/pinned-ingress.test.ts", ...files]) {
    const absolute = resolve(packageRoot, path);
    if (path !== archive && (path.includes("\\") || path.split("/").some(part => !part || part === "." || part === ".." || [".git", ".agents", "node_modules"].includes(part))
      || relative(packageRoot, absolute).split(sep).join("/") !== path || !lstatSync(absolute).isFile() || realpathSync(absolute) !== absolute)) {
      throw new Error(`invalid ingress derivation input: ${path}`);
    }
    const bytes = readFileSync(absolute);
    digest.update(JSON.stringify([path, bytes.length, createHash("sha256").update(bytes).digest("hex")]));
  }
  return digest.digest("hex");
}

/** Recompute the runner's verified source and disposable transformation identities. */
export function expectedHealthIngressIdentities(version: string, commit: string): RecordValue {
  if (!/^\d+\.\d+\.\d+$/.test(version) || !/^[a-f0-9]{40}$/.test(commit)) throw new Error("Invalid pinned ingress source identity");
  const archive = resolve(packageRoot, `.agents/state/omp-provider-release/upstream/omniroute-v${version}-${commit}.tar.gz`);
  const program = `import importlib.util, json, pathlib, sys, tempfile
spec = importlib.util.spec_from_file_location('ingress', sys.argv[1])
m = importlib.util.module_from_spec(spec); exec(compile(pathlib.Path(sys.argv[1]).read_bytes(), sys.argv[1], 'exec'), m.__dict__)
m.SOURCE = pathlib.Path(sys.argv[2]); source, effective_identity = m.approved_source(with_identity=True)
manifest = json.loads((m.FIXTURE / 'source-manifest.json').read_bytes())
with tempfile.TemporaryDirectory() as directory:
 app = pathlib.Path(directory)
 for name in m.READ_CLOSURES: m.put(app, name, source[name])
 closures = m.read_closures(app, manifest)
declaration = m.ping_declaration(source['src/lib/db/core.ts'].decode('utf-8'))
overlays = {name: m.sha(data) for name, data in m.overlay_bytes((m.FIXTURE / 'backend/core.ts').read_bytes(), (m.FIXTURE / 'backend/settings.ts').read_bytes(), declaration).items()}
aliases = json.loads((m.FIXTURE / 'alias-map.json').read_bytes())['aliases']
assert len(aliases) == 6 and len({a['source'] for a in aliases}) == 6
mapping = {}
for a in aliases:
 original = m.sha(source[a['source']]); replacement = m.sha((m.FIXTURE / a['replacement']).read_bytes())
 assert (original == a['sourceSha256']) if a['source'] != 'src/lib/db/core.ts' else True
 assert replacement == a['replacementSha256']
 mapping[a['source']] = {'originalSha256': original, 'replacement': a['replacement'], 'executedSha256': overlays.get(a['replacement'], replacement)}
identities = {name: m.sha(source[name]) for name in set(m.ROUTES) | set(m.POLICY_SOURCES) | set(m.COMBO_METRICS_CLOSURE) | {'src/lib/db/core.ts', 'src/lib/api/requireManagementAuth.ts', 'src/app/api/health/route.ts', 'src/proxy.ts'}}
for name in ('src/app/api/health/degradation/route.ts', 'src/domain/degradation.ts'):
 data = source[name]; executed = b'import "./fixture-control";\\n' + data if name.endswith('/route.ts') else data
 identities[name] = {'originalSha256': m.sha(data), 'executedSha256': m.sha(executed)}
identities['src/app/livez/route.ts'] = {'originalSha256': m.sha(source['src/app/livez/route.ts']), 'executedSha256': m.sha(source['src/app/livez/route.ts'])}
identities[m.REASONING_ROUTE] = {'originalSha256': m.sha(source[m.REASONING_ROUTE]), 'executedSha256': m.sha(source[m.REASONING_ROUTE]), 'wrapperSha256': m.sha(m.REASONING_WRAPPER), 'policySha256': m.sha((m.FIXTURE / 'routes/management.ts').read_bytes())}
identities[m.COMBO_METRICS_ROUTE] = {'originalSha256': m.sha(source[m.COMBO_METRICS_ROUTE]), 'executedSha256': m.sha(source[m.COMBO_METRICS_ROUTE]), 'wrapperSha256': m.sha(m.COMBO_METRICS_WRAPPER), 'policySha256': m.sha((m.FIXTURE / 'routes/management.ts').read_bytes())}
identities[m.REASONING_STORE] = m.sha(source[m.REASONING_STORE])
route, helper, registry = m.deprecated_ingress_source(source[m.DEPRECATED_ROUTE], source[m.DEPRECATED_HELPER], source[m.DEPRECATED_REGISTRY])
identities[m.DEPRECATED_ROUTE] = {'originalSha256': m.sha(source[m.DEPRECATED_ROUTE]), 'executedSha256': m.sha(route), 'wrapperSha256': m.sha(m.REASONING_WRAPPER), 'backendSha256': m.sha(m.DEPRECATED_BACKEND), 'helperOriginalSha256': m.sha(source[m.DEPRECATED_HELPER]), 'helperExecutedSha256': m.sha(helper), 'registryOriginalSha256': m.sha(source[m.DEPRECATED_REGISTRY]), 'registryExecutedSha256': m.sha(registry)}
identities.update({name: m.sha(source[name]) for name in (m.ACP_ROUTE, m.ACP_MANIFEST, m.ACP_PEER_STAMP, *m.ACP_AUTH_SOURCES)})
identities[m.ACP_REGISTRY] = {'originalSha256': m.sha(source[m.ACP_REGISTRY]), 'executedSha256': m.sha(m.acp_registry_bytes(source[m.ACP_REGISTRY])), 'processBoundarySha256': m.sha(m.acp_process_boundary()), 'ownedProbeSha256': m.sha(m.ACP_PROBE)}
identities.update({name: {'originalSha256': m.READ_CLOSURES[name], 'executedSha256': m.sha(data)} for name, data in closures.items()})
auth_graph = m.auth_status_closure(source, closures['src/lib/db/readCache.ts'])
identities[m.AUTH_STATUS] = {'originalSha256': m.sha(source[m.AUTH_STATUS]), 'executedSha256': m.sha(auth_graph[m.AUTH_STATUS])}
mfa_graph = m.mfa_status_closure(source)
identities[m.MFA_STATUS] = {'originalSha256': m.sha(source[m.MFA_STATUS]), 'executedSha256': m.sha(mfa_graph[m.MFA_STATUS])}
sso_graph = m.sso_config_closure(source, closures['src/lib/db/readCache.ts'])
identities[m.SSO_CONFIG] = {'originalSha256': m.sha(source[m.SSO_CONFIG]), 'executedSha256': m.sha(sso_graph[m.SSO_CONFIG])}
login_graph = m.require_login_closure(source, closures['src/lib/db/readCache.ts'], closures['src/lib/db/featureFlags.ts'])
identities[m.REQUIRE_LOGIN] = {'originalSha256': m.sha(source[m.REQUIRE_LOGIN]), 'executedSha256': m.sha(login_graph[m.REQUIRE_LOGIN])}
a2a = source['src/app/api/a2a/status/route.ts']; a2a_graph = m.a2a_status_closure(source, closures['src/lib/db/readCache.ts']); identities['src/app/api/a2a/status/route.ts'] = {'originalSha256': m.sha(a2a), 'executedSha256': m.sha(a2a_graph['src/app/api/a2a/status/route.ts'])}
oidc_graph = m.oidc_closure(source, closures['src/lib/db/readCache.ts'])
for name in (m.OIDC_LOGIN, m.OIDC_CALLBACK): identities[name] = {'originalSha256': m.sha(source[name]), 'executedSha256': m.sha(oidc_graph[name])}
identities[m.CONCURRENCY_ROUTE] = {'originalSha256': m.sha(source[m.CONCURRENCY_ROUTE]), 'executedSha256': m.sha(m.concurrency_route_bytes(source[m.CONCURRENCY_ROUTE])), 'wrapperSha256': m.sha(m.CONCURRENCY_WRAPPER), 'managerBoundarySha256': m.sha(m.CONCURRENCY_MANAGER)}
identities[m.VISIBILITY_ROUTE] = {'originalSha256': m.sha(source[m.VISIBILITY_ROUTE]), 'executedSha256': m.sha(m.visibility_route_bytes(source[m.VISIBILITY_ROUTE])), 'proxiesOriginalSha256': m.sha(source[m.VISIBILITY_PROXIES]), 'proxiesExecutedSha256': m.sha(m.visibility_proxies_bytes(source[m.VISIBILITY_PROXIES]))}
print(json.dumps({'addedSourceSha256': identities, 'a2aStatusClosure': {'sources': {name: m.sha(source[name]) for name in ('src/app/api/a2a/status/route.ts', m.AUTH_SETTINGS, m.AUTH_SHARED)}, 'executed': {name: m.sha(data) for name, data in a2a_graph.items()}}, 'authStatusClosure': {'sources': {name: m.sha(source[name]) for name in (m.AUTH_STATUS, m.AUTH_SESSION, m.AUTH_SETTINGS, m.AUTH_SHARED)}, 'executed': {name: m.sha(data) for name, data in auth_graph.items()}}, 'mfaStatusClosure': {'sources': {name: m.sha(source[name]) for name in (m.MFA_STATUS, m.MFA_DASHBOARD, m.MFA_STORAGE, m.MFA_SUPPORT)}, 'executed': {name: m.sha(data) for name, data in mfa_graph.items()}}, 'ssoConfigClosure': {'sources': {name: m.sha(source[name]) for name in (m.SSO_CONFIG, m.SSO_ENTRA, m.AUTH_SETTINGS, m.AUTH_SHARED)}, 'executed': {name: m.sha(data) for name, data in sso_graph.items()}}, 'requireLoginClosure': {'sources': {name: m.sha(source[name]) for name in (m.REQUIRE_LOGIN, m.LOGIN_FLAGS, m.LOGIN_PASSWORD, m.LOGIN_RUNTIME, m.AUTH_SESSION, m.AUTH_SETTINGS, m.AUTH_SHARED, *m.LOGIN_DEPENDENCIES)}, 'executed': {name: m.sha(data) for name, data in login_graph.items()}}, 'pingDeclarationSha256': m.sha(declaration.encode()), 'sourceOverlaySha256': mapping, 'executedOverlaySha256': overlays, **effective_identity}))`;
  const key = healthIngressDerivationKey(archive, version, commit, program);
  if (healthIngressIdentityCache?.key === key) return structuredClone(healthIngressIdentityCache.value);
  // This generator requires python3 and the prepared pinned archive; fail closed if
  // either is unavailable, or if the derivation cannot complete within its bound.
  const output = execFileSync("python3", ["-c", program, resolve(packageRoot, "scripts/pinned-ingress.py"), archive], { cwd: packageRoot, encoding: "utf8", maxBuffer: 1024 * 1024, timeout: 60_000 });
  if (healthIngressDerivationKey(archive, version, commit, program) !== key) throw new Error("ingress derivation inputs changed during verification");
  const value = requireRecord(JSON.parse(output) as unknown, "expected ingress identities");
  healthIngressIdentityCache = { key, value };
  return structuredClone(value);
}

const FAMILY_POLICY_SOURCES: Readonly<Record<string, string>> = Object.fromEntries(FAMILY_INGRESS_OPERATIONS.map(operationId => [
  operationId, `src/app${operationId.slice(operationId.indexOf(" ") + 1).replace("{id}", "[id]")}/route.ts`,
]));
const REASONING_OPERATION = "GET /api/settings/reasoning-routing-rules";
const REASONING_ROUTE = "src/app/api/settings/reasoning-routing-rules/route.ts";
const REASONING_SHA256 = "8607798ef6ffb9deed566cea0f25e7c9438be8eb090d1196240fab6a4f6d3018";
const REASONING_GIT_BLOB = "fd13070fad4b50034e2019cd1d75058d871f93cf";

/** Validate the retained research export separately from the handler receipt. */
export function validateHealthIngressEvidence(value: unknown, binding: OperationEvidenceBinding, operationId: string = "GET /api/health", specializedStatuses: readonly string[] = [], usageContext?: { contract: OperationSourceContract; directOutcomePath: string; nativeReference: unknown }, suppliedBytes?: Uint8Array): void {
  const label = `${operationId} ingress evidence`;
  const evidence = requireRecord(value, label);
  assertKeys(evidence, label, ["artifact", "sha256"]);
  const path = requireString(evidence.artifact, `${label}.artifact`);
  if (!/^provenance\/qualification\/ingress-[a-f0-9]{64}\.json$/.test(path)
    && path !== ".agents/state/omp-provider-release/qualification-observations/health-ingress.json") {
    throw new Error(`${label} artifact path is invalid`);
  }
  let bytes: Buffer;
  if (suppliedBytes !== undefined) {
    if (!(suppliedBytes instanceof Uint8Array) || suppliedBytes.byteLength > 2 * 1024 * 1024 || !path.startsWith("provenance/")) throw new Error(`${label} artifact is invalid`);
    bytes = Buffer.from(suppliedBytes);
  } else {
    const file = resolve(packageRoot, path);
    const info = lstatSync(file);
    if (!info.isFile() || info.isSymbolicLink() || info.size > 2 * 1024 * 1024
      || !realpathSync(file).startsWith(`${realpathSync(packageRoot)}${sep}`)) throw new Error(`${label} artifact is invalid`);
    bytes = readFileSync(file);
  }
  const digest = createHash("sha256").update(bytes).digest("hex");
  if (evidence.sha256 !== digest || (path.startsWith("provenance/") && path !== `provenance/qualification/ingress-${digest}.json`)) {
    throw new Error(`${label} artifact digest mismatch`);
  }
  const artifact = requireRecord(JSON.parse(bytes.toString("utf8")) as unknown, label);
  if (ompMutationIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status => !['200','500'].includes(status))) throw new Error(`${operationId} requires bounded OMP mutation evidence`);
    validateOmpMutationReferences(usageContext.nativeReference,evidence,operationId,binding,packageRoot);return;
  }
  if (cliExtraIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status => !['200','500'].includes(status))) throw new Error(`${operationId} requires bounded CLI extra evidence`);
    validateCliExtraReferences(usageContext.nativeReference,evidence,operationId,binding,packageRoot);return;
  }
  if (cliMutationIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status => !['200','500'].includes(status))) throw new Error(`${operationId} requires bounded CLI mutation evidence`);
    validateCliMutationReferences(usageContext.nativeReference,evidence,operationId,binding,packageRoot);return;
  }
  if (cliMaskedIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status => !['200','500'].includes(status))) throw new Error(`${operationId} requires bounded masked CLI evidence`);
    validateCliMaskedReferences(usageContext.nativeReference,evidence,operationId,binding,packageRoot);
    return;
  }
  if (cliSevenIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status => !['200','500'].includes(status))) throw new Error(`${operationId} requires bounded CLI evidence`);
    validateCliSevenReferences(usageContext.nativeReference,evidence,operationId,binding,packageRoot);
    return;
  }
  if (ompSettingsIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status => !['200', '500'].includes(status))) throw new Error(`${operationId} requires bounded OMP settings evidence`);
    validateCliOmpReferences(usageContext.nativeReference, evidence, operationId, binding, packageRoot);
    return;
  }
  if (discoveryCatalogIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status => !['200', '500'].includes(status))) throw new Error(`${operationId} requires bounded discovery evidence`);
    validateDiscoveryReferences(usageContext.nativeReference, evidence, operationId, binding, packageRoot);
    return;
  }
  if (operationId === COMBO_EXPORT_ID) {
    if (!usageContext?.nativeReference || !usageContext.directOutcomePath || specializedStatuses.some(status => status !== '200')) throw new Error('combo export evidence context missing');
    validateComboExportReferences(usageContext.nativeReference, evidence, operationId, binding, usageContext.directOutcomePath, packageRoot);
    validateComboProjectionResearch(packageRoot);
    return;
  }
  if (specialtyFiveIdentity(operationId)) {
    if (!usageContext || specializedStatuses.length) throw new Error(`${operationId} requires exact specialty evidence`);
    validateSpecialtyFiveReferences(usageContext.nativeReference, evidence, operationId, binding, usageContext.directOutcomePath, packageRoot);
    return;
  }
  if(vscodeViewIdentity(operationId)){
    if(!usageContext||specializedStatuses.some(status=>status!=='200'))throw new Error(`${operationId} requires exact VS Code view evidence`);
    validateVscodeViewReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);return;
  }
  if(vscodeCatalogIdentity(operationId)){
    if(!usageContext || specializedStatuses.some(status=>status!=='200'))throw new Error(`${operationId} requires exact vscode catalog evidence`);
    validateVscodeReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);return;
  }
  if(settingsClusterIdentity(operationId)){
    if(!usageContext||specializedStatuses.some(status=>!['400','500'].includes(status)))throw new Error(`${operationId} requires settings evidence`);
    validateSettingsClusterReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);return;
  }
  if (compressionComboIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status => !['404','500'].includes(status))) throw new Error(`${operationId} requires exact compression combo evidence`);
    validateCompressionCombosReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);return;
  }
  if (serviceStatusIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status => status !== '500')) throw new Error(`${operationId} requires exact service status evidence`);
    validateServiceStatusReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot); return;
  }
  if (serviceToggleIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status => !['400','500'].includes(status))) throw new Error(`${operationId} requires exact service toggle evidence`);
    validateServiceTogglesReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);
    return;
  }
  if (operationId === HEALTH_HEAD_ID) {
    if (!usageContext || specializedStatuses.length) throw new Error(`${operationId} requires exact health HEAD evidence`);
    validateHealthHeadReferences(usageContext.nativeReference, evidence, operationId, binding, usageContext.directOutcomePath, packageRoot);
    return;
  }
  if (quotaPreviewIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status=>!['200','400','404','500'].includes(status))) throw new Error(`${operationId} requires quota preview evidence`);
    validateQuotaPreviewReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);return;
  }
  if (quotaPoolListLogIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status=>!['200','500'].includes(status))) throw new Error(`${operationId} requires quota list or log evidence`);
    validateQuotaListLogReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);return;
  }
  if (quotaSchedulesIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status=>!['200','404','500'].includes(status))) throw new Error(`${operationId} requires quota schedule evidence`);
    validateQuotaSchedulesReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);return;
  }
  if (quotaPoolDetailIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status=>!['200','404','500'].includes(status))) throw new Error(`${operationId} requires quota pool evidence`);
    validateQuotaPoolDetailsReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);return;
  }
  if (quotaKeyModelsIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status=>!['200','404','500'].includes(status))) throw new Error(`${operationId} requires quota key models evidence`);
    validateQuotaKeyModelsReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);return;
  }
  if (quotaPlanIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status=>!['200','500'].includes(status))) throw new Error(`${operationId} requires quota plan evidence`);
    validateQuotaPlansReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);return;
  }
  if (quotaGroupsIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status=>!['200','500'].includes(status))) throw new Error(`${operationId} requires quota groups evidence`);
    validateQuotaGroupsReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);return;
  }
  if (teamsReadIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status=>!['200','400','404','500'].includes(status))) throw new Error(`${operationId} requires bounded team read evidence`);
    validateTeamsReadReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);return;
  }
  if (usageReportingIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status => !['200','500'].includes(status))) throw new Error(`${operationId} requires bounded usage reporting evidence`);
    validateUsageReportingReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);
    return;
  }
  if (usageCacheHealthIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status => !['200','400','500'].includes(status))) throw new Error(`${operationId} requires bounded cache health evidence`);
    validateUsageCacheHealthReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);
    return;
  }
  if (catalogFourIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status => status !== '200')) throw new Error(`${operationId} requires bounded catalog evidence`);
    validateCatalogFourReferences(usageContext.nativeReference, evidence, operationId, binding, usageContext.directOutcomePath, packageRoot);
    return;
  }
  if (V1_HEAD_IDS.includes(operationId as typeof V1_HEAD_IDS[number])) {
    if (!usageContext || specializedStatuses.length) throw new Error(`${operationId} requires exact bodyless HEAD evidence`);
    validateV1HeadReferences(usageContext.nativeReference, evidence, operationId, binding, usageContext.directOutcomePath, packageRoot);
    return;
  }
  if (supportedKeyTemplateIdentity(operationId)) {
    const observedSuccess = operationId.startsWith('POST ')?'201':'200';
    if (!usageContext || specializedStatuses.some(status => status !== observedSuccess)) throw new Error(`${operationId} requires bounded key-template evidence`);
    validateKeyTemplateReferences(usageContext.nativeReference, evidence, operationId, binding, usageContext.directOutcomePath, packageRoot);
    return;
  }
  if (evalReadIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status => !['200','404','500'].includes(status))) throw new Error(`${operationId} requires bounded evaluation evidence`);
    validateEvalReadReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);
    return;
  }
  if(managementProxyIdentity(operationId)){if(!usageContext||specializedStatuses.some(status=>!['200','400','404','500'].includes(status)))throw new Error(`${operationId} requires proxy evidence`);validateManagementProxyReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);return;}
  if (dbInventoryIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status => !['200','400','404','500'].includes(status))) throw new Error(`${operationId} requires bounded inventory evidence`);
    validateDbInventoryReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);
    return;
  }
  if (keyGroupReadIdentity(operationId)) {
    if (!usageContext || specializedStatuses.some(status => !['200','404','500'].includes(status))) throw new Error(`${operationId} requires bounded key-group evidence`);
    validateKeyGroupsReferences(usageContext.nativeReference,evidence,operationId,binding,usageContext.directOutcomePath,packageRoot);
    return;
  }
  if (settingsStoreIdentity(operationId)) {
    if (!usageContext || specializedStatuses.length) throw new Error(`${operationId} requires bounded settings-store evidence`);
    validateSettingsStoreReferences(usageContext.nativeReference, evidence, operationId, binding, usageContext.directOutcomePath, packageRoot);
    return;
  }
  if (gamificationReadIdentity(operationId)) {
    if (!usageContext || specializedStatuses.length) throw new Error(`${operationId} requires bounded gamification evidence`);
    validateGamificationReadReferences(usageContext.nativeReference, evidence, operationId, binding, usageContext.directOutcomePath, packageRoot);
    return;
  }
  if (sqliteReadIdentity(operationId)) {
    if (!usageContext || specializedStatuses.length) throw new Error(`${operationId} requires SQLite evidence with no unobserved conditional media`);
    validateSqliteReadBinding(operationId, binding);
    validateSqliteReadReferences(usageContext.nativeReference, evidence);
    return;
  }
  if (usageModelsIdentity(operationId)) {
    if (!usageContext) throw new Error(`${operationId} requires image, direct and native evidence context`);
    validateUsageImageComposite(artifact, binding, operationId, packageRoot, usageContext.contract, usageContext.directOutcomePath, usageContext.nativeReference);
    return;
  }
  if (compressionConfigIdentity(operationId)) {
    validateCompressionConfigHttpEvidence(artifact, binding, operationId, packageRoot);
    return;
  }
  if (preflightOperation(operationId)) {
    validatePreflightCohortReceipt(artifact, binding, operationId, packageRoot);
    return;
  }
  if (ingressCohortOwnsOperation(packageRoot, operationId)) {
    validateIngressCohortReceipt(artifact, binding, operationId, packageRoot);
    return;
  }
  const independentlyValidatedMedia = new Set<string>();
  if (specializedStatuses.length) {
    const [method, path] = operationId.split(" ");
    const observed = requireArray(artifact.supportedJsonHttp, `${label}.supportedJsonHttp`);
    const matching = observed.map(item => requireRecord(item, `${label}.supportedJsonHttp item`)).filter(item => item.operationId === operationId);
    if (observed.length !== matching.length || matching.length !== specializedStatuses.length || !method || !path) throw new Error(`${label} conditional media evidence missing or contains unrelated observations`);
    for (const status of specializedStatuses) {
      const matches = matching.filter(item => item.status === Number(status));
      if (matches.length !== 1) throw new Error(`${label} conditional media status mismatch`);
      const item = matches[0]!;
      assertKeys(item, `${label}.supportedJsonHttp item`, ["operationId", "method", "path", "status", "contentType"]);
      if (item.method !== method || item.path !== path || item.contentType !== "application/json") throw new Error(`${label} conditional media observation mismatch`);
    }
  }
  if (artifact.schemaVersion !== 1 || artifact.classification !== "research-only-not-qualification") throw new Error(`${label} classification mismatch`);
  if (artifact.oidcHttp !== undefined) validateOidcResearchObservation(artifact.oidcHttp);
  const source = requireRecord(artifact.source, `${label}.source`);
  const manifest = requireRecord(JSON.parse(readFileSync(resolve(packageRoot, "test/fixtures/pinned-ingress/source-manifest.json"), "utf8")) as unknown, `${label}.manifest`);
  const release = requireRecord(requireRecord(readRouteSources(manifestPath), "route source manifest").release, "manifest.release");
  const added = requireRecord(source.addedSourceSha256, `${label}.source.addedSourceSha256`);
  if (operationId === "OPTIONS /api/gamification/anomalies") {
    if (binding.handlerSha256 !== "58f5c529d88926c443eb2f4ba854d2c0765ffc15d1db95598bb21a1a733f653d"
      || binding.handlerGitBlobSha !== "79c2144be34670f5d6ea5c57a1af6638d791aa8a"
      || added["src/app/api/gamification/anomalies/route.ts"] !== binding.handlerSha256) throw new Error(`${label} OPTIONS source mismatch`);
    validateOptionsAnomaliesObservation(artifact.optionsAnomalies);
  }
  const degradationSource = requireRecord(added["src/app/api/health/degradation/route.ts"], `${label}.degradation source`);
  const livenessSource = (operationId === "GET /livez" || operationId === "HEAD /livez") ? requireRecord(added["src/app/livez/route.ts"], `${label}.liveness source`) : undefined;
  const deprecatedSource = operationId === "GET /api/providers/deprecated" ? requireRecord(added["src/app/api/providers/deprecated/route.ts"], `${label}.deprecated source`) : undefined;
  const reasoningSource = operationId === REASONING_OPERATION ? requireRecord(added[REASONING_ROUTE], `${label}.reasoning source`) : undefined;
  if (reasoningSource !== undefined && (reasoningSource.originalSha256 !== REASONING_SHA256 || reasoningSource.executedSha256 !== REASONING_SHA256
    || binding.handlerSha256 !== REASONING_SHA256 || binding.handlerGitBlobSha !== REASONING_GIT_BLOB)) throw new Error(`${label} reasoning source mismatch`);
  if (operationId === "GET /api/acp/agents" && (added["src/app/api/acp/agents/route.ts"] !== binding.handlerSha256 || binding.handlerSha256 !== "34c9166ef6ce7a90f89f2a0a26301476ac2ee7425b5af50c0de54e656dd911c3" || binding.handlerGitBlobSha !== "1aa6c1a3305aab27f6e011defda696cab62a945e")) throw new Error(`${label} ACP source mismatch`);
  const authSource = operationId === "GET /api/auth/status" ? requireRecord(added["src/app/api/auth/status/route.ts"], `${label}.auth status source`) : undefined;
  if (authSource !== undefined && (authSource.originalSha256 !== binding.handlerSha256 || binding.handlerSha256 !== "fb7c44407ba45fa0cf7464cee27458d866d5ba80283ebfa6d5a1a544f3684ede" || binding.handlerGitBlobSha !== "50f8b6c4b7983ffc191eed84009a9eda9c138d19")) throw new Error(`${label} auth status source mismatch`);
  const mfaSource = operationId === "GET /api/auth/mfa/status" ? requireRecord(added["src/app/api/auth/mfa/status/route.ts"], `${label}.MFA status source`) : undefined;
  if (mfaSource !== undefined && (mfaSource.originalSha256 !== binding.handlerSha256 || binding.handlerSha256 !== "722f9a027e69d1b0179130ea59787a58d468cf649d2e9383cac4b8f3498d5509" || binding.handlerGitBlobSha !== "e6aa48caa7c3c499f9a1d08853b2b50f3b603cd3")) throw new Error(`${label} MFA status source mismatch`);
  const ssoSource = operationId === "GET /api/auth/sso/config" ? requireRecord(added["src/app/api/auth/sso/config/route.ts"], `${label}.SSO config source`) : undefined;
  if (ssoSource !== undefined && (ssoSource.originalSha256 !== binding.handlerSha256 || binding.handlerSha256 !== "16971949ae2e1b8f2de41c4d0c301ee531ff328683ad1f78f67c313306e503bd" || binding.handlerGitBlobSha !== "f31fd0f17a8a8cb89ee70e47689e5b71ff5e5f87")) throw new Error(`${label} SSO source mismatch`);
  const loginSource = operationId === "GET /api/settings/require-login" ? requireRecord(added["src/app/api/settings/require-login/route.ts"], `${label}.login source`) : undefined;
  if (loginSource !== undefined && (loginSource.originalSha256 !== binding.handlerSha256 || binding.handlerSha256 !== "8275bf8dcf185c5cfc93bdd910638b714bcd3252631118742e8cb193bed7308d" || binding.handlerGitBlobSha !== "9e8bbd1eb31e1a8659d90846f87340f7b00c5b3f")) throw new Error(`${label} login source mismatch`);
  const historySource = operationId === "GET /api/a2a/tasks/history" ? added["src/app/api/a2a/tasks/history/route.ts"] : undefined;
  if (operationId === "GET /api/a2a/tasks/history" && (historySource !== "0c35eb4cffe05b36d66d725049e354fd70bab29e2fade1346760bf80c5e85d01" || binding.handlerSha256 !== historySource || binding.handlerGitBlobSha !== "1b93277bd5560075f14b6453458445ea3ade6daa" || added["src/app/api/a2a/_auth.ts"] !== "d0f8d6b85f05818f89095e4568ec6a68a1128799c702b0b71fcfa636f1049276" || added["src/lib/db/a2aTasks.ts"] !== "19dbc63c5513f3dfc9b74534eb9805b8c8274d5391ef631110fe76d1b2b3a838" || added["src/lib/a2a/authenticate.ts"] !== "2e9ce08e52918179a9e3f66d4e08a66b1cfcecb9ce78a9c66b8ebf9ad593e31e")) throw new Error(`${label} history source mismatch`);
  const visibilitySource = operationId === "GET /api/admin/proxy-pool-visibility" ? requireRecord(added["src/app/api/admin/proxy-pool-visibility/route.ts"], `${label}.visibility source`) : undefined;
  const csrfSource = operationId === "GET /api/auth/csrf" ? added["src/app/api/auth/csrf/route.ts"] : undefined;
  if (operationId === "GET /api/auth/csrf" && (csrfSource !== "05ed2a77a15c322bdde3614a80b6057a788f99fcd221d90e2eb7a638561491a5" || binding.handlerSha256 !== csrfSource || binding.handlerGitBlobSha !== "a18026b4474ea4b7259d6ae0accfbc32429fef61")) throw new Error(`${label} CSRF source mismatch`);
  if (operationId === "GET /api/auth/csrf" && (added["src/server/authz/csrf.ts"] !== "40db3c3e0696c4e1c4cd0a32a388cd9c6a9e845c5186863cfe090243debbec78" || added["src/shared/constants/dashboardCsrf.ts"] !== "15abffd3529ec0b63a42360ae44c3afc745038410becea9a2f5b59dd3f02618b")) throw new Error(`${label} CSRF issuer source mismatch`);
  if (operationId === "GET /api/admin/proxy-pool-visibility" && (visibilitySource?.originalSha256 !== "58b6fb4ce329b58d35ff87af440857cf8ec70824b3d62f8c79ebf11ca797f8b8" || binding.handlerSha256 !== visibilitySource.originalSha256 || binding.handlerGitBlobSha !== "dcec8ab22c00d6ecc622313339742117f3bafac4")) throw new Error(`${label} visibility source mismatch`);
  const analyticsSource = operationId === "GET /api/analytics/auto-routing" ? added["src/app/api/analytics/auto-routing/route.ts"] : undefined;
  if (operationId === "GET /api/analytics/auto-routing" && (analyticsSource !== "a29213937ad3210c5edb4a3bf07c4c3bd55d52dca45ff1a76a185e06527ecbf1" || binding.handlerSha256 !== analyticsSource || binding.handlerGitBlobSha !== "27fd7e8350f76a3e1a1429b69344c21ce350d9b5" || added["src/lib/db/usageLogs.ts"] !== "bbd5f8b9f03a7e54ea0ebb83c2061bf1d7cf679b3c276a4d8f948dd87d12d3f0" || added["src/lib/db/logicalCallSql.ts"] !== "5f59112ddcce301c4095635b7ec56456412c75465586371e256235707cf2b617")) throw new Error(`${label} analytics source mismatch`);
  const diversitySource = operationId === "GET /api/analytics/diversity" ? added["src/app/api/analytics/diversity/route.ts"] : undefined;
  if (operationId === "GET /api/analytics/diversity" && (diversitySource !== "5309a9f0b87006e3c613aa494c0364cf93f9c81d5c14bdde23865a858d1ba934" || binding.handlerSha256 !== diversitySource || binding.handlerGitBlobSha !== "15005c7d702621c7eacd93b4b079099a4e1dca65")) throw new Error(`${label} diversity source mismatch`);
  const compressionSource = operationId === "GET /api/analytics/compression" ? added["src/app/api/analytics/compression/route.ts"] : undefined;
  if (operationId === "GET /api/analytics/compression" && (compressionSource !== "4159741eb6a3a6f0529bf290d0ec2287c56ff604af7ffb7a1689f36353c40fd5" || binding.handlerSha256 !== compressionSource || binding.handlerGitBlobSha !== "7006cac6eba75683d773afe1b1a1967607063e0f" || added["src/lib/db/compressionAnalytics.ts"] !== "2989f4d16a331bd20624748a8624dba0065e0e70dee96e6cf3227449e9b28f66" || added["src/lib/db/migrations/038_compression_analytics.sql"] !== "71b7d06e954d2c3733919a395a662adcd1b8bb605a9adb35025c44dc6d71ac2e")) throw new Error(`${label} compression source mismatch`);
  const comboMetricsSource = operationId === "GET /api/combos/metrics" || operationId === "DELETE /api/combos/metrics" ? requireRecord(added["src/app/api/combos/metrics/route.ts"], `${label}.combo metrics source`) : undefined;
  if (comboMetricsSource !== undefined && (comboMetricsSource.originalSha256 !== binding.handlerSha256 || binding.handlerSha256 !== "e4757286e25c18ad075c5b948bb27cf1e7e3fcb2d01d8053c7d893af9a190416" || binding.handlerGitBlobSha !== "9266bfc7ba5444f3b8685775d10ad72210050634" || added["open-sse/services/comboMetrics.ts"] !== "b7a32cffb84acb3708a612ca3475e3f70768c25e8ccaf1fc968e4066ee183a33" || added["open-sse/services/autoCombo/providerDiversity.ts"] !== "cd9ea0e52b1c86c382129d64ee1c309d3b2723dce3b5037388bfb5d4f642ea9b")) throw new Error(`${label} combo metrics source mismatch`);
  const concurrencySource = operationId === "GET /api/admin/concurrency" ? requireRecord(added["src/app/api/admin/concurrency/route.ts"], `${label}.concurrency source`) : undefined;
  if (concurrencySource !== undefined && (concurrencySource.originalSha256 !== binding.handlerSha256 || binding.handlerSha256 !== "d153dfc298841d3971c7ffab84f043386e4afd0902ccd64df874640c22f94a15" || binding.handlerGitBlobSha !== "7fd03e4742e0daecc8bb74f88abba0cd61cee9c9")) throw new Error(`${label} concurrency source mismatch`);
  const cardOperation = operationId === "GET /.well-known/agent-card.json" || operationId === "GET /.well-known/agent.json";
  const specialSource = concurrencySource !== undefined ? concurrencySource.originalSha256 : csrfSource !== undefined ? csrfSource : comboMetricsSource !== undefined ? comboMetricsSource.originalSha256 : diversitySource !== undefined ? diversitySource : compressionSource !== undefined ? compressionSource : analyticsSource !== undefined ? analyticsSource : visibilitySource !== undefined ? visibilitySource.originalSha256 : historySource !== undefined ? historySource : operationId === "GET /api/a2a/status" ? requireRecord(added["src/app/api/a2a/status/route.ts"], `${label}.A2A source`).originalSha256 : loginSource !== undefined ? loginSource.originalSha256 : ssoSource !== undefined ? ssoSource.originalSha256 : mfaSource !== undefined ? mfaSource.originalSha256 : authSource !== undefined ? authSource.originalSha256 : operationId === "GET /api/acp/agents" ? added["src/app/api/acp/agents/route.ts"] : cardOperation ? added[`src/app${operationId.slice(4)}/route.ts`] : operationId === "GET /api/health/ping" ? added["src/app/api/health/ping/route.ts"]
    : operationId === "GET /api/settings/cache-metrics" || operationId === "DELETE /api/settings/cache-metrics" ? added["src/app/api/settings/cache-metrics/route.ts"] : undefined;
  if ((operationId === "GET /api/health/ping" || operationId === "GET /api/settings/cache-metrics" || operationId === "DELETE /api/settings/cache-metrics") && specialSource !== binding.handlerSha256) throw new Error(`${label} source mismatch`);
  if (cardOperation && specialSource !== binding.handlerSha256) throw new Error(`${label} card source mismatch`);
  if (source.commit !== release.commit || source.commit !== manifest.commit || `v${String(source.version)}` !== release.tag
    || source.archiveSha256 !== manifest.archiveSha256 || (deprecatedSource !== undefined ? deprecatedSource.originalSha256 : reasoningSource !== undefined ? reasoningSource.originalSha256 : livenessSource !== undefined ? livenessSource.originalSha256 : specialSource !== undefined ? specialSource : operationId === "OPTIONS /api/gamification/anomalies" ? added["src/app/api/gamification/anomalies/route.ts"] : operationId === "GET /api/health" ? added["src/app/api/health/route.ts"] : operationId === "GET /api/agent-skills" ? added["src/app/api/agent-skills/route.ts"] : operationId === "GET /api/agent-skills/{id}" ? added["src/app/api/agent-skills/[id]/route.ts"] : operationId === "GET /api/agent-skills/coverage" ? added["src/app/api/agent-skills/coverage/route.ts"] : operationId.includes("/api/model-combo-mappings") ? added[operationId.endsWith("{id}") ? "src/app/api/model-combo-mappings/[id]/route.ts" : "src/app/api/model-combo-mappings/route.ts"] : Object.hasOwn(FAMILY_POLICY_SOURCES, operationId) ? added[FAMILY_POLICY_SOURCES[operationId]!] : degradationSource.originalSha256) !== binding.handlerSha256
    || (livenessSource !== undefined && livenessSource.executedSha256 !== binding.handlerSha256)) {
    throw new Error(`${label} source mismatch`);
  }
  const inputs = requireRecord(artifact.inputs, `${label}.inputs`);
  const hashes = requireRecord(inputs.sha256, `${label}.inputs.sha256`);
  const declarationPath = "test/pinned-ingress.test.ts.inputs.json";
  const declaration = requireRecord(JSON.parse(readFileSync(resolve(packageRoot, declarationPath), "utf8")) as unknown, `${label}.declaration`);
  if (declaration.schemaVersion !== 1) throw new Error(`${label} declaration mismatch`);
  const declared = stringList(declaration.files, `${label}.declaration.files`, true);
  const paths = ["test/pinned-ingress.test.ts", declarationPath, ...declared];
  if (new Set(paths).size !== paths.length || Object.keys(hashes).sort(compareText).join("\n") !== [...paths].sort(compareText).join("\n")) {
    throw new Error(`${label} declared inputs mismatch`);
  }
  for (const input of paths) {
    const absolute = resolve(packageRoot, input);
    if (input.includes("\\") || input.split("/").some(part => !part || part === "." || part === ".." || [".git", ".agents", "node_modules"].includes(part))
      || relative(packageRoot, absolute).split(sep).join("/") !== input || !lstatSync(absolute).isFile() || realpathSync(absolute) !== absolute
      || hashes[input] !== createHash("sha256").update(readFileSync(absolute)).digest("hex")) {
      throw new Error(`${label} input drift: ${input}`);
    }
  }
  const runtime = requireRecord(JSON.parse(readFileSync(resolve(packageRoot, "test/fixtures/pinned-ingress/runtime.json"), "utf8")) as unknown, `${label}.runtime`);
  const actualRuntime = requireRecord(inputs.runtime, `${label}.inputs.runtime`);
  if (inputs.nodeSha256 !== runtime.nodeSha256 || actualRuntime.node !== runtime.nodeVersion
    || actualRuntime.next !== "16.4.2" || actualRuntime.react !== "19.2.8" || actualRuntime["react-dom"] !== "19.2.8") {
    throw new Error(`${label} runtime mismatch`);
  }
  const isolation = requireRecord(artifact.isolation, `${label}.isolation`);
  if (["namespacesDistinct", "memoryLimitEnforced", "cpuLimitEnforced", "privateLoopbackOnly", "environmentAllowlisted"].some(key => isolation[key] !== true)) {
    throw new Error(`${label} isolation mismatch`);
  }
  if (cardOperation) {
    const path = operationId.slice(4);
    const rows = requireArray(artifact.wellKnownHttp, `${label}.wellKnownHttp`).filter(row => isRecord(row) && row.path === path);
    const expectedCard = { method: "GET", path, matcher: "not-matched", anonymous: true, status: 200, contentType: "application/json", cacheControl: "public, max-age=3600", routeClass: null, requestId: null, handlerMarker: path.endsWith("agent-card.json") ? "v1" : "legacy", staticSkillCount: 6 };
    if (rows.length !== 1 || canonicalJson(toJson(rows[0], label)) !== canonicalJson(toJson(expectedCard, label))) throw new Error(`${label} card HTTP observation mismatch`);
  }
  const healthRows = requireArray(artifact.health, `${label}.health`).filter(row => isRecord(row) && row.method === "GET" && row.path === "/api/health");
  if (healthRows.length !== 1) throw new Error(`${label} health observation missing or duplicated`);
  const health = requireRecord(healthRows[0], `${label}.health`);
  if (health.status !== 200 || canonicalJson(toJson(health.bodyKeys, label)) !== '["status","timestamp"]'
    || typeof health.timestamp !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(health.timestamp)
    || typeof health.cacheControl !== "string" || !health.cacheControl.split(",").some(part => part.trim() === "no-store")) {
    throw new Error(`${label} health observation mismatch`);
  }
  const publicHealth = requireRecord(artifact.publicHealthHttp, `${label}.publicHealthHttp`);
  const expected = { method: "GET", path: "/api/health", anonymous: true, status: 200, bodyKeys: ["status", "timestamp"], timestampFormatAndRequestWindowValid: true, cacheControl: "no-store, no-cache, must-revalidate", contentType: "application/json", routeClass: "PUBLIC", requestIdUuid: true, drain: { status: 503, code: "SERVICE_UNAVAILABLE", message: "Server is shutting down", requestIdUuid: true, correlationMatchesRequestId: true, retryAfter: "5", contentType: "application/json", routeClass: "PUBLIC", recoveryStatus: 200 }, cors: { configuredAllowedOrigin: "https://allowed.example", allowedOriginEchoed: true, unlistedOriginOmitted: true, credentialsOmitted: true } };
  if (canonicalJson(toJson(publicHealth, label)) !== canonicalJson(toJson(expected, label))) throw new Error(`${label} public HTTP observation mismatch`);
  const authentication = requireArray(artifact.sharedAuthentication, `${label}.sharedAuthentication`);
  for (const [name, bypass] of [["default-bypass-health", "source-default"], ["disabled-bypass-health", "disabled"]] as const) {
    const rows = authentication.filter(row => isRecord(row) && (row.name === name || (isRecord(row.input) && row.input.path === "/api/health" && row.input.bypass === bypass)));
    const expectedCase = { name, input: { method: "GET", path: "/api/health", bypass, credential: "none", requireLogin: true, setupComplete: true }, observed: { status: 200, routeClass: "PUBLIC", successMarkerPresent: true, usageStampObserved: false } };
    if (rows.length !== 1 || canonicalJson(toJson(rows[0], label)) !== canonicalJson(toJson(expectedCase, label))) throw new Error(`${label} authentication observation mismatch: ${name}`);
  }
  if (authentication.some(row => isRecord(row) && isRecord(row.input) && row.input.path === "/api/health" && row.name !== "default-bypass-health" && row.name !== "disabled-bypass-health")) throw new Error(`${label} unexpected health authentication observation`);
  const ipFilter = { enabled: true, mode: "blacklist", configReadObserved: true, forwardedAddressFallback: { deniedStatus: 403, error: "IP blacklisted", recoveryStatus: 200, routeClass: "PUBLIC", requestIdUuid: true, allowedOriginEchoed: true } };
  if (canonicalJson(toJson(artifact.publicHealthIpFilter, label)) !== canonicalJson(toJson(ipFilter, label))) throw new Error(`${label} IP filter observation mismatch`);
  if (operationId === "GET /api/health/ping") {
    const rows = requireArray(artifact.health, `${label}.health`).filter(row => isRecord(row) && row.method === "GET" && row.path === "/api/health/ping");
    if (rows.length !== 1) throw new Error(`${label} ping observation missing or duplicated`);
    const ping = requireRecord(rows[0], `${label}.ping`);
    if (ping.status !== 200 || canonicalJson(toJson(ping.bodyKeys, label)) !== '["latencyMs","status","timestamp"]'
      || typeof ping.timestamp !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(ping.timestamp)
      || typeof ping.latencyMs !== "number" || !Number.isFinite(ping.latencyMs) || ping.latencyMs < 0
      || typeof ping.cacheControl !== "string" || !ping.cacheControl.split(",").some(part => part.trim() === "no-store")) {
      throw new Error(`${label} ping observation mismatch`);
    }
  }
  if (operationId === "GET /api/settings/cache-metrics" || operationId === "DELETE /api/settings/cache-metrics") {
    const method = operationId.slice(0, operationId.indexOf(" "));
    const rows = requireArray(artifact.cacheMetrics, `${label}.cacheMetrics`).filter(row => isRecord(row) && row.method === method && row.path === "/api/settings/cache-metrics");
    const expectedMetrics = { method, path: "/api/settings/cache-metrics", unauthenticatedStatus: 401, invalidTokenStatus: 401, sessionStatus: 200, selectedValues: { totalRequests: 3, requestsWithCacheControl: 2, totalInputTokens: 340, totalCachedTokens: 150, totalCacheCreationTokens: 10, alphaRequests: 2, directCachedTokens: 50 }, usageRowsAfter: 3 };
    if (rows.length !== 1 || canonicalJson(toJson(rows[0], label)) !== canonicalJson(toJson(expectedMetrics, label))) throw new Error(`${label} cache metrics observation mismatch`);
    if (method === "GET" && canonicalJson(toJson(artifact.missingUsageHistory, label)) !== canonicalJson(toJson({ status: 200, totalRequests: 0, totalCachedTokens: null, providerCount: 0 }, label))) throw new Error(`${label} missing usage history observation mismatch`);
  }
  if (operationId === "GET /livez") {
    const response = { status: 200, body: "ok\n", contentType: "text/plain; charset=utf-8", cacheControl: "no-store", contentLength: "3", routeClass: null };
    const expectedLiveness = { method: "GET", path: "/livez", matcher: "not-matched", proxyIdentity: { originalSha256: added["src/proxy.ts"], executedSha256: added["src/proxy.ts"] }, cases: { anonymous: response, invalidCredential: response, session: response } };
    if (!isRecord(artifact.publicLivenessHttp) || canonicalJson(toJson(artifact.publicLivenessHttp, label)) !== canonicalJson(toJson(expectedLiveness, label))) throw new Error(`${label} liveness observation mismatch`);
  }
  if (operationId === "HEAD /livez") {
    const response = { status: 200, body: "", contentType: "text/plain; charset=utf-8", cacheControl: "no-store", contentLength: "3", routeClass: null };
    const expectedLiveness = { method: "HEAD", path: "/livez", matcher: "not-matched", proxyIdentity: { originalSha256: added["src/proxy.ts"], executedSha256: added["src/proxy.ts"] }, cases: { anonymous: response, invalidCredential: response, session: response } };
    if (!isRecord(artifact.publicLivenessHeadHttp) || canonicalJson(toJson(artifact.publicLivenessHeadHttp, label)) !== canonicalJson(toJson(expectedLiveness, label))) throw new Error(`${label} liveness HEAD observation mismatch`);
  }
  if (operationId === "GET /api/health/degradation") {
    const expectedDegradation = { method: "GET", path: "/api/health/degradation", routeClass: "MANAGEMENT", anonymousStatus: 401, invalidCredentialStatus: 401, empty: { status: 200, summary: { full: 0, reduced: 0, minimal: 0, default: 0 } }, populated: { status: 200, summary: { full: 1, reduced: 1, minimal: 0, default: 1 }, levels: ["default", "reduced", "full"] }, summaryTrue: { status: 200, bodyKeys: ["isDegraded", "summary"] }, summaryFalseAndCapitalTrueReturnFullReport: true, recovery: { status: 200, summary: { full: 3, reduced: 0, minimal: 0, default: 0 }, active: false }, handlerFailure: "unobserved" };
    if (canonicalJson(toJson(artifact.degradation, label)) !== canonicalJson(toJson(expectedDegradation, label))) throw new Error(`${label} degradation observation mismatch`);
  }
  if (operationId === "GET /api/agent-skills") {
    const expectedSkills = { method: "GET", path: "/api/agent-skills", routeClass: "MANAGEMENT", anonymousStatus: 401, invalidCredentialStatus: 401, query: "category=config&area=config-codex-cli", authorizedStatus: 200, ids: ["config-codex-cli"] };
    if (canonicalJson(toJson(artifact.agentSkills, label)) !== canonicalJson(toJson(expectedSkills, label))) throw new Error(`${label} agent-skills observation mismatch`);
  }
  if (operationId === "GET /api/agent-skills/{id}" || operationId === "GET /api/agent-skills/coverage") {
    const path = operationId.endsWith("{id}") ? "/api/agent-skills/config-codex-cli" : "/api/agent-skills/coverage";
    const rows = requireArray(artifact.agentSkillsReads, `${label}.agentSkillsReads`).filter(row => isRecord(row) && row.method === "GET" && row.path === path);
    const expectedRead = { method: "GET", path, routeClass: "MANAGEMENT", anonymousStatus: 401, invalidCredentialStatus: 401, authorizedStatus: 200 };
    if (rows.length !== 1 || canonicalJson(toJson(rows[0], label)) !== canonicalJson(toJson(expectedRead, label))) throw new Error(`${label} agent-skills read observation mismatch`);
  }
  if (/^(GET|POST|PUT|DELETE) \/api\/model-combo-mappings(?:\/\{id\})?$/.test(operationId)) {
    const [method, template] = operationId.split(" ");
    const path = template!.replace("{id}", "fixture-id");
    const rows = requireArray(artifact.modelComboMappingPolicy, `${label}.modelComboMappingPolicy`).filter(row => isRecord(row) && row.method === method && row.path === path);
    const expectedPolicy = { method, path, routeClass: "MANAGEMENT", anonymousStatus: 401, invalidCredentialStatus: 401, authorizedStatus: 200 };
    if (rows.length !== 1 || canonicalJson(toJson(rows[0], label)) !== canonicalJson(toJson(expectedPolicy, label))) throw new Error(`${label} mapping policy observation mismatch`);
  }
  if (Object.hasOwn(FAMILY_POLICY_SOURCES, operationId)) {
    const [method, template] = operationId.split(" ");
    const path = template!.replace("{id}", "fixture-id");
    const rows = requireArray(artifact.familyPolicy, `${label}.familyPolicy`).filter(row => isRecord(row) && row.method === method && row.path === path);
    const mutation = method !== "GET";
    const adminRequired = mutation && (path === "/api/providers" || path.startsWith("/api/providers/"));
    const expectedPolicy = { method, path, routeClass: "MANAGEMENT", anonymousStatus: 401, invalidCredentialStatus: 401, authorizedStatus: 200, readScopeStatus: mutation ? 403 : 200, writeScopeStatus: adminRequired ? 403 : 200, adminScopeStatus: 200 };
    if (rows.length !== 1 || canonicalJson(toJson(rows[0], label)) !== canonicalJson(toJson(expectedPolicy, label))) throw new Error(`${label} family policy observation mismatch`);
  }
  if (operationId === "GET /api/providers/deprecated") {
    const http = requireRecord(artifact.deprecatedProviderHttp, `${label}.deprecated HTTP observation`);
    const allowed = requireRecord(http.allowed, `${label}.deprecated HTTP allowed`);
    const body = requireRecord(allowed.body, `${label}.deprecated HTTP body`);
    const groups = requireArray(body.leftovers, `${label}.deprecated HTTP leftovers`);
    const group = requireRecord(groups[0], `${label}.deprecated HTTP group`);
    assertKeys(http, `${label}.deprecated HTTP observation`, ["denied", "invalid", "failure", "allowed"]);
    assertKeys(allowed, `${label}.deprecated HTTP allowed`, ["status", "routeClass", "body"]);
    if (canonicalJson(toJson(http.denied, label)) !== canonicalJson({ status: 401, routeClass: "MANAGEMENT" })
      || canonicalJson(toJson(http.invalid, label)) !== canonicalJson({ status: 401, routeClass: "MANAGEMENT" })
      || !isRecord(http.failure) || Object.keys(http.failure).sort().join(",") !== "privateMarkerPresent,routeClass,status" || !Number.isInteger(http.failure.status) || Number(http.failure.status) < 500 || Number(http.failure.status) > 599 || ![null, "MANAGEMENT"].includes(http.failure.routeClass as string | null) || http.failure.privateMarkerPresent !== false
      || allowed.status !== 200 || allowed.routeClass !== "MANAGEMENT" || groups.length !== 1
      || Object.keys(body).join(",") !== "leftovers" || Object.keys(group).sort().join(",") !== "connectionIds,migrateTo,names,provider,reason"
      || group.provider !== "gemini-cli" || group.migrateTo !== "gemini" || typeof group.reason !== "string"
      || canonicalJson(toJson(group.connectionIds, label)) !== canonicalJson(Array.from({ length: 105 }, (_, i) => `fixture-${i}`))
      || canonicalJson(toJson(group.names, label)) !== canonicalJson(Array.from({ length: 105 }, (_, i) => `name-${i}`))) throw new Error(`${label} deprecated HTTP observation mismatch`);
  }
  if (operationId === REASONING_OPERATION) {
    const expectedReasoning = { method: "GET", path: "/api/settings/reasoning-routing-rules", denied: { status: 401, routeClass: "MANAGEMENT" }, invalid: { status: 401, routeClass: "MANAGEMENT" }, failure: { status: 500, routeClass: "MANAGEMENT", contentType: null, bodyCategory: "empty", privateMarkerPresent: false }, allowed: { status: 200, routeClass: "MANAGEMENT", body: { rules: [] } }, cached: { status: 200, routeClass: "MANAGEMENT", body: { rules: [] } }, sqliteReadCount: 2, sqliteFaultCount: 1 };
    if (!isRecord(artifact.reasoningHttp) || canonicalJson(toJson(artifact.reasoningHttp, label)) !== canonicalJson(toJson(expectedReasoning, label))) throw new Error(`${label} reasoning HTTP observation mismatch`);
  }
  if (operationId === "GET /api/acp/agents") {
    const statuses: Record<string, number> = { anonymous: 401, invalid: 403, session: 200, "key-read": 403, "key-write": 403, "key-admin": 200, "key-manage": 200, "oma-read": 401, "oma-write": 401, "oma-admin": 401 };
    const cases = Object.fromEntries(Object.entries(statuses).map(([name, status]) => [name, { status, routeClass: "MANAGEMENT", owned: status === 200 ? { installed: true, version: "7.8.9" } : null }]));
    const expectedAcp = { cases, unstampedSessionStatus: 403, probeCount: 3, processPlatform: "linux" };
    if (canonicalJson(toJson(artifact.acpAgentsHttp, label)) !== canonicalJson(toJson(expectedAcp, label))) throw new Error(`${label} ACP HTTP observation mismatch`);
  }
  if (operationId === "GET /api/auth/status") {
    const statuses: Record<string, boolean> = { anonymous: false, invalid: false, expired: false, tampered: false, valid: true, cachedRevocation: true, revoked: false, passwordChanged: false, settingsFailure: false };
    const expected = { cases: Object.fromEntries(Object.entries(statuses).map(([name, authenticated]) => [name, { status: 200, routeClass: "PUBLIC", authenticated }])), invalidSettingsReads: 0, onboardingBefore: [], onboardingAfter: [{ key: "requireLogin", value: "true" }, { key: "setupComplete", value: "true" }] };
    if (canonicalJson(toJson(artifact.authStatusHttp, label)) !== canonicalJson(toJson(expected, label))) throw new Error(`${label} auth status HTTP mismatch`);
  }
  if (operationId === "GET /api/admin/concurrency") {
    assertConcurrencySourceBinding();
    const http = requireRecord(artifact.concurrencyHttp, `${label}.concurrency HTTP`);
    assertKeys(http, label, ["auth", "empty", "populated", "unchanged", "failure"]);
    const statuses: Record<string, number> = { anonymous: 401, invalid: 403, inference: 403, writeKey: 403, session: 200, oma: 200, omaWrite: 200, omaAdmin: 200, manage: 200, admin: 200 };
    const auth = requireRecord(http.auth, `${label}.auth`);
    assertKeys(auth, label, Object.keys(statuses));
    const check = (value: unknown, status: number, count: number): void => {
      const row = requireRecord(value, label);
      assertKeys(row, label, ["status", "routeClass", "cacheControl", "contentType", "counts", "shape"]);
      const counts = { rateLimits: count, comboQueues: count, semaphores: count };
      if (row.status !== status || row.routeClass !== "MANAGEMENT" || (status === 200 ? row.cacheControl !== "private, no-store" || row.contentType !== "application/json" || row.shape !== true || canonicalJson(toJson(row.counts, label)) !== canonicalJson(counts) : ![null, "private, no-store"].includes(row.cacheControl as string | null) || ![null, "application/json"].includes(row.contentType as string | null) || row.counts !== null || row.shape !== null)) throw new Error(`${label} concurrency response mismatch`);
    };
    for (const [name, status] of Object.entries(statuses)) check(auth[name], status, 0);
    check(http.empty, 200, 0); check(http.populated, 200, 1);
    const failure = requireRecord(http.failure, `${label}.failure`);
    assertKeys(failure, label, ["status", "routeClass", "cacheControl", "contentType", "json", "privateMarkerPresent"]);
    if (http.unchanged !== true || failure.status !== 500 || failure.routeClass !== "MANAGEMENT" || failure.cacheControl !== null || ![null, "text/plain", "text/plain; charset=utf-8"].includes(failure.contentType as string | null) || failure.json !== false || failure.privateMarkerPresent !== false) throw new Error(`${label} concurrency framework failure mismatch`);
    const closure = requireRecord(artifact.concurrencyHttpClosure, `${label}.concurrency HTTP closure`);
    assertKeys(closure, label, ["sources", "managerExecutedSha256", "pauseOriginalSha256", "pauseExecutedSha256", "package"]);
    const owners = requireRecord(closure.sources, `${label}.concurrency owners`);
    assertKeys(owners, label, ["src/app/api/admin/concurrency/route.ts", "open-sse/services/rateLimitManager.ts", "open-sse/services/rateLimitSemaphore.ts", "open-sse/services/accountSemaphore.ts", "src/lib/api/requireManagementAuth.ts", "src/lib/db/core.ts", "package.json", "open-sse/package.json"]);
    for (const [path, digest] of [["src/app/api/admin/concurrency/route.ts", "d153dfc298841d3971c7ffab84f043386e4afd0902ccd64df874640c22f94a15"], ["open-sse/services/rateLimitManager.ts", "aa0063219f37cdec0ebc7a76c62bfd3ae36fddae7f09424fbda825b2f1e68353"], ["open-sse/services/rateLimitSemaphore.ts", "5a9ec64a646eb205f01e71b60b76af60cc14f3035c9c0d24fdb9b2ebd332bc55"], ["open-sse/services/accountSemaphore.ts", "3b308d0995a4e1deb363e27c41d52a6f0e8d7aee593261618cd1303b1bd25eff"]] as const) if (owners[path] !== digest) throw new Error(`${label} concurrency owner mismatch: ${path}`);
    const dependency = requireRecord(closure.package, `${label}.concurrency package`);
    if (dependency.name !== "bottleneck" || dependency.version !== "2.19.5" || dependency.location !== "node_modules/bottleneck") throw new Error(`${label} concurrency package mismatch`);
    const names = ["PINNED_INGRESS_ARCHIVE", "PINNED_INGRESS_NODE", "PINNED_INGRESS_DEPENDENCIES", "PINNED_INGRESS_BWRAP"] as const;
    const paths = names.map(name => {
      const value = process.env[name];
      if (!value || !value.startsWith("/")) throw new Error(`${label} requires absolute ${name}`);
      return value;
    });
    const program = `import json, pathlib, sys
ns = {'__name__': 'pinned_ingress_expected', '__file__': sys.argv[1]}
exec(compile(pathlib.Path(sys.argv[1]).read_bytes(), sys.argv[1], 'exec'), ns)
print(json.dumps(ns[sys.argv[2]](*(pathlib.Path(p) for p in sys.argv[3:]))))`;
    const invoke = (name: string): unknown => JSON.parse(execFileSync("python3", ["-c", program, resolve(packageRoot, "scripts/pinned-ingress.py"), name, ...paths], { cwd: packageRoot, encoding: "utf8", maxBuffer: 2 * 1024 * 1024, timeout: 900_000 })) as unknown;
    const beforeKey = invoke("expected_core_lifecycle_input_key");
    const current = requireRecord(invoke("expected_concurrency_http"), `${label}.current HTTP`);
    const derive = `import importlib.util, json, pathlib, sys
spec = importlib.util.spec_from_file_location('ingress', sys.argv[1])
m = importlib.util.module_from_spec(spec); exec(compile(pathlib.Path(sys.argv[1]).read_bytes(), sys.argv[1], 'exec'), m.__dict__)
m.SOURCE = pathlib.Path(sys.argv[2]); source, _ = m.approved_source(with_identity=True)
pause = 'open-sse/services/rateLimitManager/bodyRetryPause.ts'
package = next(item for item in json.loads((m.FIXTURE / 'dependencies.json').read_text())['packages'] if item['location'] == 'node_modules/bottleneck')
print(json.dumps({'sources': {name: m.sha(source[name]) for name in m.CONCURRENCY_OWNERS}, 'managerExecutedSha256': m.sha(m.concurrency_manager_bytes(source[m.CONCURRENCY_MANAGER_SOURCE])), 'pauseOriginalSha256': m.sha(source[pause]), 'pauseExecutedSha256': m.sha(m.concurrency_pause_bytes(source[pause])), 'package': package}))`;
    const derived = JSON.parse(execFileSync("python3", ["-c", derive, resolve(packageRoot, "scripts/pinned-ingress.py"), paths[0]!], { cwd: packageRoot, encoding: "utf8", maxBuffer: 2 * 1024 * 1024, timeout: 60_000 })) as unknown;
    if (canonicalJson(toJson(closure, label)) !== canonicalJson(toJson(derived, label))) throw new Error(`${label} transformed concurrency closure mismatch`);
    if (typeof beforeKey !== "string" || !/^[a-f0-9]{64}$/.test(beforeKey) || invoke("expected_core_lifecycle_input_key") !== beforeKey) throw new Error(`${label} HTTP producer inputs changed`);
    assertKeys(current, `${label}.current HTTP`, ["concurrencyHttp", "concurrencyHttpClosure"]);
    if (canonicalJson(toJson(artifact.concurrencyHttp, label)) !== canonicalJson(toJson(current.concurrencyHttp, label)) || canonicalJson(toJson(artifact.concurrencyHttpClosure, label)) !== canonicalJson(toJson(current.concurrencyHttpClosure, label))) throw new Error(`${label} current HTTP mismatch`);
  }
  const expectedIdentities = expectedHealthIngressIdentities(String(source.version), String(source.commit));
  if (operationId === "GET /api/a2a/status") {
    const path = "src/app/api/a2a/status/route.ts";
    const sourceIdentity = requireRecord(added[path], `${label}.A2A source`);
    if (sourceIdentity.originalSha256 !== binding.handlerSha256 || binding.handlerSha256 !== "d230afbd417035cd919d25853cf03e165392f83b1774739b780dd0000c8f6dc2" || binding.handlerGitBlobSha !== "4072255a115bd068918763682203c8f909d986df") throw new Error(`${label} A2A source mismatch`);
    if (canonicalJson(toJson(artifact.a2aStatusClosure, label)) !== canonicalJson(toJson(expectedIdentities.a2aStatusClosure, label))) throw new Error(`${label} A2A closure mismatch`);
    const statuses: Record<string, number> = { anonymous: 401, invalid: 403, session: 200, "key-read": 403, "key-write": 403, "key-admin": 200, "key-manage": 200, "oma-read": 200, "oma-write": 200, "oma-admin": 200 };
    const expected = { matcherMatched: true, cases: Object.fromEntries(Object.entries(statuses).map(([name, status]) => [name, { status, routeClass: "MANAGEMENT", disabled: status === 200 ? true : null }])), enabled: { status: 200, routeClass: "MANAGEMENT", enabled: true, agentName: "OmniRoute AI Gateway", streaming: true, skillCount: 6 }, failure: { status: 500, routeClass: "MANAGEMENT", rawErrorPresent: true } };
    if (canonicalJson(toJson(artifact.a2aStatusHttp, label)) !== canonicalJson(toJson(expected, label))) throw new Error(`${label} A2A HTTP mismatch`);
  }
  if (operationId === "GET /api/auth/status" && canonicalJson(toJson(artifact.authStatusClosure, label)) !== canonicalJson(toJson(expectedIdentities.authStatusClosure, label))) throw new Error(`${label} auth status closure mismatch`);
  if (operationId === "GET /api/auth/sso/config") {
    if (canonicalJson(toJson(artifact.ssoConfigClosure, label)) !== canonicalJson(toJson(expectedIdentities.ssoConfigClosure, label))) throw new Error(`${label} SSO closure mismatch`);
    const enabled = { enabled: true, authorityHost: "https://login.example.test", tenantId: "tenant.example", clientId: "fixture-client", audience: "api://fixture-audience", issuer: "https://login.example.test/tenant.example/v2.0", scope: "api://fixture-audience/.default" };
    const cases = Object.fromEntries(["anonymous", "invalid", "cached", "enabled", "incomplete", "failure"].map(name => [name, { status: 200, routeClass: "PUBLIC", contentType: "application/json", body: name === "enabled" ? enabled : { enabled: false }, privateMarkerPresent: false }]));
    if (canonicalJson(toJson(artifact.ssoConfigHttp, label)) !== canonicalJson(toJson({ cases }, label))) throw new Error(`${label} SSO HTTP mismatch`);
  }
  if (operationId === "GET /api/settings/require-login") {
    if (canonicalJson(toJson(artifact.requireLoginClosure, label)) !== canonicalJson(toJson(expectedIdentities.requireLoginClosure, label))) throw new Error(`${label} login closure mismatch`);
    const base = { authenticated: false, requireLogin: true, hasPassword: true, setupComplete: true, oidcEnabled: false, oidcDisablePasswordLogin: false, nodeVersion: "v24.17.0", nodeCompatible: true };
    const bodies = { anonymous: base, invalid: base, valid: { ...base, authenticated: true }, configured: { ...base, oidcEnabled: true, oidcDisablePasswordLogin: true }, failure: { ...base, settingsUnavailable: true } };
    const cases = Object.fromEntries(Object.entries(bodies).map(([name, body]) => [name, { status: 200, routeClass: "PUBLIC", contentType: "application/json", body, privateMarkerPresent: false }]));
    const expected = { cases, onboardingBefore: [], onboardingAfter: [{ key: "requireLogin", value: "true" }, { key: "setupComplete", value: "true" }] };
    if (canonicalJson(toJson(artifact.requireLoginHttp, label)) !== canonicalJson(toJson(expected, label))) throw new Error(`${label} login HTTP mismatch`);
  }
  if (operationId === "GET /api/a2a/tasks/history") {
    const auth = { anonymous: [401, null], invalid: [403, null], inference: [403, null], session: [200, ["five", "four", "three", "two", "one"]], oma: [200, ["five", "four", "three", "two", "one"]], manage: [200, ["five", "four", "two", "one"]], admin: [200, ["five", "three", "one"]] } as const;
    const pages = [[ ["five", "four"], 5, 2, 0 ], [ ["three", "two"], 5, 2, 2 ], [ ["one"], 5, 2, 4 ], [ [], 5, 2, 8 ], [ ["five", "four", "three", "two", "one"], 5, 500, 0 ], [ ["four"], 1, 100, 0 ]] as const;
    const expected = { auth: Object.fromEntries(Object.entries(auth).map(([name, [status, ids]]) => [name, { status, routeClass: "MANAGEMENT", ids }])), pages: pages.map(([ids, total, limit, offset]) => ({ status: 200, ids, total, limit, offset })), invalid: [400, 400, 400, 400, 400], failure: { status: 500, routeClass: "MANAGEMENT", hasTasks: false } };
    if (canonicalJson(toJson(artifact.a2aHistoryHttp, label)) !== canonicalJson(toJson(expected, label))) throw new Error(`${label} history HTTP mismatch`);
  }
  if (operationId === "GET /api/admin/proxy-pool-visibility") {
    const http = requireRecord(artifact.proxyVisibilityHttp, `${label}.visibility`);
    const statuses: Record<string, number> = { anonymous: 401, invalid: 403, inference: 403, writeKey: 403, session: 200, oma: 200, omaWrite: 200, omaAdmin: 200, manage: 200, admin: 200 };
    const values = { global: [200, 1, "global", false, null], provider: [200, 1, "provider", false, null], account: [200, 1, "account", false, null], combo: [200, 1, "combo", false, null], key: [200, 1, "account", false, null], proxy: [200, 1, null, false, null], unknownProxy: [200, 1, null, true, null], unknownScope: [200, 0, "unknown", null, null], missing: [400, null, null, null, null], missingId: [400, null, null, null, null], pauseMissing: [400, null, null, null, null], pauses: [200, null, null, null, 0], nonOpencode: [200, null, null, null, 0] } as const;
    const cases = Object.fromEntries(Object.entries(values).map(([name, [status, total, scope, opaque, pauses]]) => [name, { status, routeClass: "MANAGEMENT", total, scope, opaque, pauses }]));
    const expected = { auth: Object.fromEntries(Object.entries(statuses).map(([name, status]) => [name, { status, routeClass: "MANAGEMENT" }])), cases, failure: { status: 500, routeClass: "MANAGEMENT" } };
    if (canonicalJson(toJson(http, label)) !== canonicalJson(toJson(expected, label))) throw new Error(`${label} visibility HTTP mismatch`);
  }
  if (operationId === "GET /api/analytics/auto-routing") {
    const body = { totalRequests: 5, variantBreakdown: { default: 2, fast: 2, smart: 1 }, topProviders: [{ provider: "alpha", count: 2 }, { provider: "beta", count: 1 }] };
    const statuses: Record<string, number> = { anonymous: 401, invalid: 403, inference: 403, session: 200, oma: 200, manage: 200, admin: 200 };
    const expected = { auth: Object.fromEntries(Object.entries(statuses).map(([name, status]) => [name, { status, routeClass: "MANAGEMENT", body: status === 200 ? body : null }])), beforeRows: 7, afterRows: 7, failure: { status: 200, routeClass: "MANAGEMENT", body: { totalRequests: 0, variantBreakdown: {}, topProviders: [] } } };
    if (canonicalJson(toJson(artifact.autoRoutingAnalyticsHttp, label)) !== canonicalJson(toJson(expected, label))) throw new Error(`${label} analytics HTTP mismatch`);
  }
  if (operationId === "GET /api/analytics/compression") {
    const statuses: Record<string, number> = { anonymous: 401, invalid: 403, inference: 403, session: 200, oma: 200, manage: 200, admin: 200 };
    const periods = [[1, 30], [1, 30], [1, 30], [2, 50], [3, 60], [4, 65]].map(([totalRequests, totalTokensSaved]) => ({ status: 200, routeClass: "MANAGEMENT", totalRequests, totalTokensSaved, chartLength: 24, chartCount: 1 }));
    const expected = { auth: Object.fromEntries(Object.entries(statuses).map(([name, status]) => [name, { status, routeClass: "MANAGEMENT" }])), beforeColumns: 10, deniedColumns: 10, afterColumns: 28, periods, failure: { status: 500, routeClass: "MANAGEMENT", body: { error: "Internal server error" } } };
    if (canonicalJson(toJson(artifact.compressionAnalyticsHttp, label)) !== canonicalJson(toJson(expected, label))) throw new Error(`${label} compression HTTP mismatch`);
  }
  if (operationId === "GET /api/analytics/diversity") {
    const body = { score: 1, totalRequests: 0, providers: {}, windowSize: 200, ttlMs: 3_600_000 };
    const statuses: Record<string, number> = { anonymous: 401, invalid: 403, inference: 403, session: 200, oma: 200, manage: 200, admin: 200 };
    const expected = { auth: Object.fromEntries(Object.entries(statuses).map(([name, status]) => [name, { status, routeClass: "MANAGEMENT", body: status === 200 ? body : null }])) };
    if (canonicalJson(toJson(artifact.diversityHttp, label)) !== canonicalJson(toJson(expected, label))) throw new Error(`${label} diversity HTTP mismatch`);
  }
  if (operationId === "GET /api/auth/csrf") {
    const http = requireRecord(artifact.csrfHttp, `${label}.CSRF HTTP`); assertKeys(http, label, ["cases"]);
    const cases = requireRecord(http.cases, `${label}.CSRF cases`);
    const statuses: Record<string, number> = { anonymous: 401, invalid: 403, inference: 403, session: 200, session2: 200, manage: 200, admin: 200, oma: 200, omaRead: 403, omaWrite: 403, disabled: 200, missingSecret: 200, backendFailure: 503 };
    assertKeys(cases, label, Object.keys(statuses));
    for (const [name, status] of Object.entries(statuses)) {
      const row = requireRecord(cases[name], `${label}.CSRF ${name}`);
      assertKeys(row, label, ["status", "routeClass", "issued", "hmacBound", "expiryValid", "shapeValid", "sessionDistinct", "noStore", "json", "cookieMutation"]);
      const session = name === "session" || name === "session2";
      if (row.status !== status || row.routeClass !== "MANAGEMENT" || row.cookieMutation !== false || row.sessionDistinct !== (name === "session2" ? true : null) || typeof row.noStore !== "boolean" || typeof row.json !== "boolean" || (status === 200 ? row.noStore !== true || row.json !== true || row.shapeValid !== true || row.issued !== session || row.hmacBound !== (session ? true : null) || row.expiryValid !== (session ? true : null) : [row.issued, row.hmacBound, row.expiryValid, row.shapeValid].some(value => value !== null))) throw new Error(`${label} CSRF HTTP mismatch`);
    }
  }
  if (comboMetricsSource !== undefined) {
    const get: Record<string, number> = { anonymous: 401, invalid: 403, session: 200, "key-read": 403, "key-write": 403, "key-manage": 200, "key-admin": 200, "oma-read": 200, "oma-write": 200, "oma-admin": 200 };
    const states = (visible: boolean, hidden: number) => ({ visible, hidden });
    const zero = Array.from({ length: 4 }, () => states(false, 0));
    const expected = {
      auth: Object.fromEntries(Object.entries({ GET: get, DELETE: { ...get, "oma-read": 403 } }).map(([method, statuses]) => [method, Object.fromEntries(Object.entries(statuses).map(([name, status]) => [name, { status, routeClass: "MANAGEMENT" }]))])),
      hiddenOnlyGetNull: true, hiddenOnlyCount: 1, selectedProduction: 1, selectedShadow: 1, selectedHidden: 1,
      allNames: ["fixture-other", "fixture-selected"], emptyNames: ["fixture-other", "fixture-selected"], prototypeSelected: 1, prototypeInAll: false,
      seededStates: [states(true, 1), states(true, 1), states(false, 1), states(true, 0)], selectedAfterNull: true,
      unrelatedProduction: 1, unrelatedShadow: 1, unrelatedHidden: 1,
      selectedStates: [states(false, 0), states(true, 1), states(false, 1), states(true, 0)], afterEmptyDeleteNames: [], emptyStates: zero, afterGlobalNames: [], globalStates: zero,
    };
    if (canonicalJson(toJson(artifact.comboMetricsHttp, label)) !== canonicalJson(toJson(expected, label))) throw new Error(`${label} combo metrics HTTP mismatch`);
  }
  if (operationId === "GET /api/auth/mfa/status") {
    if (canonicalJson(toJson(artifact.mfaStatusClosure, label)) !== canonicalJson(toJson(expectedIdentities.mfaStatusClosure, label))) throw new Error(`${label} MFA status closure mismatch`);
    const http = requireRecord(artifact.mfaStatusHttp, `${label}.MFA HTTP`);
    assertKeys(http, label, ["cases", "enrolled", "failure"]);
    const cases = requireRecord(http.cases, `${label}.MFA cases`);
    const statuses: Record<string, number> = { anonymous: 401, invalid: 403, session: 200, "key-read": 403, "key-write": 403, "key-admin": 200, "key-manage": 200, "oma-read": 403, "oma-write": 403, "oma-admin": 200 };
    assertKeys(cases, label, Object.keys(statuses));
    for (const [name, status] of Object.entries(statuses)) {
      const item = requireRecord(cases[name], `${label}.MFA ${name}`);
      assertKeys(item, label, ["status", "routeClass", "cacheControl", "contentType", "body"]);
      if (item.status !== status || item.routeClass !== "MANAGEMENT" || (status === 200 && (item.cacheControl !== "no-store" || item.contentType !== "application/json" || canonicalJson(toJson(item.body, label)) !== canonicalJson({ enabled: false, backupCodesRemaining: 0, recoverySwitchSet: false }))) || (status !== 200 && (item.cacheControl !== null || item.contentType !== null || item.body !== null))) throw new Error(`${label} MFA ${name} mismatch`);
    }
    if (canonicalJson(toJson(http.enrolled, label)) !== canonicalJson({ status: 200, routeClass: "MANAGEMENT", cacheControl: "no-store", contentType: "application/json", body: { enabled: true, backupCodesRemaining: 1, recoverySwitchSet: false }, privateMarkerPresent: false, rowUnchanged: true })) throw new Error(`${label} MFA enrolled mismatch`);
    if (canonicalJson(toJson(http.failure, label)) !== canonicalJson({ status: 500, routeClass: "MANAGEMENT", cacheControl: "no-store", privateMarkerPresent: false })) throw new Error(`${label} MFA error mismatch`);
    independentlyValidatedMedia.add(`${operationId}\0${String(requireRecord(http.enrolled, label).status)}\0${String(requireRecord(http.enrolled, label).contentType)}`);
  }
  for (const status of specializedStatuses) if (!independentlyValidatedMedia.has(`${operationId}\0${status}\0application/json`)) throw new Error(`${label} conditional media lacks independently validated HTTP observation`);
  // Older exports used the unwrapped route hash and omitted the reasoning store;
  // they cannot establish reasoning HTTP behavior but remain valid for other routes.
  if (operationId !== REASONING_OPERATION && typeof added[REASONING_ROUTE] === "string" && !Object.hasOwn(added, "src/lib/db/reasoningRoutingRules.ts")) {
    const expectedAdded = requireRecord(expectedIdentities.addedSourceSha256, `${label}.expected added sources`);
    const reasoning = requireRecord(expectedAdded[REASONING_ROUTE], `${label}.expected reasoning source`);
    expectedAdded[REASONING_ROUTE] = reasoning.originalSha256;
    delete expectedAdded["src/lib/db/reasoningRoutingRules.ts"];
  }
  // Historical receipts predate the ACP research inputs; ACP itself never accepts them.
  if (operationId !== "GET /api/acp/agents") {
    const expectedAdded = requireRecord(expectedIdentities.addedSourceSha256, `${label}.expected added sources`);
    for (const name of ["src/app/api/acp/agents/route.ts", "src/lib/acp/registry.ts", "config/cli-tools-manifest.json", "scripts/dev/peer-stamp.mjs", "src/server/authz/routeGuard.ts", "src/shared/utils/apiAuth.ts", "src/server/authz/peerStamp.ts"]) {
      if (!Object.hasOwn(added, name)) delete expectedAdded[name];
    }
  }
  if (operationId !== "GET /api/auth/mfa/status") {
    const expectedAdded = requireRecord(expectedIdentities.addedSourceSha256, `${label}.expected added sources`);
    for (const name of ["src/app/api/auth/mfa/status/route.ts", "src/server/auth/dashboardMfa.ts", "src/lib/db/dashboardMfa.ts", "src/server/auth/mfaRouteSupport.ts"]) {
      if (!Object.hasOwn(added, name)) delete expectedAdded[name];
    }
  }
  if (operationId !== "GET /api/auth/sso/config") {
    const expectedAdded = requireRecord(expectedIdentities.addedSourceSha256, `${label}.expected added sources`);
    for (const name of ["src/app/api/auth/sso/config/route.ts", "src/server/authz/entra/config.ts"]) if (!Object.hasOwn(added, name)) delete expectedAdded[name];
  }
  if (operationId !== "GET /api/settings/require-login") {
    const expectedAdded = requireRecord(expectedIdentities.addedSourceSha256, `${label}.expected added sources`);
    for (const name of ["src/app/api/settings/require-login/route.ts", "src/shared/utils/nodeRuntimeSupport.ts"]) if (!Object.hasOwn(added, name)) delete expectedAdded[name];
  }
  if (operationId !== "GET /api/a2a/status") {
    const expectedAdded = requireRecord(expectedIdentities.addedSourceSha256, `${label}.expected added sources`);
    for (const name of ["src/app/api/a2a/status/route.ts", "src/lib/a2a/taskManager.ts", "src/lib/events/eventBus.ts"]) if (!Object.hasOwn(added, name)) delete expectedAdded[name];
  }
  if (operationId !== "GET /api/a2a/tasks/history") {
    const expectedAdded = requireRecord(expectedIdentities.addedSourceSha256, `${label}.expected added sources`);
    for (const name of ["src/app/api/a2a/tasks/history/route.ts", "src/app/api/a2a/_auth.ts", "src/lib/a2a/authenticate.ts", "src/lib/db/migrations/002_mcp_a2a_tables.sql"]) if (!Object.hasOwn(added, name)) delete expectedAdded[name];
  }
  if (operationId !== "GET /api/a2a/status" && operationId !== "GET /api/a2a/tasks/history" && !Object.hasOwn(added, "src/lib/db/a2aTasks.ts")) {
    delete requireRecord(expectedIdentities.addedSourceSha256, `${label}.expected added sources`)["src/lib/db/a2aTasks.ts"];
  }
  if (operationId !== "GET /api/analytics/auto-routing") {
    const expectedAdded = requireRecord(expectedIdentities.addedSourceSha256, `${label}.expected added sources`);
    for (const name of ["src/app/api/analytics/auto-routing/route.ts", "src/lib/db/usageLogs.ts", "src/lib/db/logicalCallSql.ts"]) if (!Object.hasOwn(added, name)) delete expectedAdded[name];
  }
  if (operationId !== "GET /api/analytics/compression") {
    const expectedAdded = requireRecord(expectedIdentities.addedSourceSha256, `${label}.expected added sources`);
    for (const name of ["src/app/api/analytics/compression/route.ts", "src/lib/db/compressionAnalytics.ts", "src/lib/db/migrations/038_compression_analytics.sql"]) if (!Object.hasOwn(added, name)) delete expectedAdded[name];
  }
  if (operationId !== "GET /api/analytics/diversity" && !Object.hasOwn(added, "src/app/api/analytics/diversity/route.ts")) delete requireRecord(expectedIdentities.addedSourceSha256, `${label}.expected added sources`)["src/app/api/analytics/diversity/route.ts"];
  if (operationId !== "GET /api/auth/csrf") {
    const expectedAdded = requireRecord(expectedIdentities.addedSourceSha256, `${label}.expected added sources`);
    for (const name of ["src/app/api/auth/csrf/route.ts", "src/server/authz/csrf.ts", "src/shared/constants/dashboardCsrf.ts"]) if (!Object.hasOwn(added, name)) delete expectedAdded[name];
  }
  const sourceIdentityHashFields = ["addedSourceSha256", "pingDeclarationSha256"] as const;
  for (const key of ["sourceDerivation", "effectiveTreeSha256"] as const) {
    if (canonicalJson(toJson(source[key] ?? null, label)) !== canonicalJson(toJson(expectedIdentities[key] ?? null, label))) throw new Error(`${label} effective source identity mismatch: ${key}`);
  }
  if (canonicalJson(toJson(source.sourceDerivation ?? null, label)) !== canonicalJson(toJson(binding.sourceDerivation ?? null, label))
    || (binding.sourceDerivation !== undefined && source.effectiveTreeSha256 !== binding.effectiveTreeSha256)) throw new Error(`${label} effective operation binding mismatch`);
  for (const key of sourceIdentityHashFields) {
    if (canonicalJson(toJson(source[key], label)) !== canonicalJson(toJson(expectedIdentities[key], label))) throw new Error(`${label} source identity mismatch: ${key}`);
  }
  const overlayIdentityHashFields = ["sourceOverlaySha256", "executedOverlaySha256"] as const;
  for (const key of overlayIdentityHashFields) {
    if (canonicalJson(toJson(inputs[key], label)) !== canonicalJson(toJson(expectedIdentities[key], label))) throw new Error(`${label} overlay identity mismatch: ${key}`);
  }
}

/** Compare the retained native outcome to a fresh isolated producer run. */
export function validateConcurrencyLifecycleObservation(value: unknown, independent: unknown): void {
  const label = "concurrency lifecycle evidence";
  const artifact = requireRecord(value, label);
  assertKeys(artifact, label, ["status", "qualification", "boundary", "inputSha256", "identity", "cold", "warm"]);
  if (artifact.status !== "research-observed" || artifact.qualification !== false || artifact.boundary !== "Pinned route, manager and semaphores in isolated cold and warm native core processes; no HTTP ingress or provider dispatch.") throw new Error(`${label} classification mismatch`);
  const closure = requireRecord(requireRecord(artifact.identity, `${label}.identity`).concurrencyClosure, `${label}.closure`);
  for (const [path, digest] of [["src/app/api/admin/concurrency/route.ts", "d153dfc298841d3971c7ffab84f043386e4afd0902ccd64df874640c22f94a15"], ["open-sse/services/rateLimitManager.ts", "aa0063219f37cdec0ebc7a76c62bfd3ae36fddae7f09424fbda825b2f1e68353"], ["open-sse/services/rateLimitSemaphore.ts", "5a9ec64a646eb205f01e71b60b76af60cc14f3035c9c0d24fdb9b2ebd332bc55"], ["open-sse/services/accountSemaphore.ts", "3b308d0995a4e1deb363e27c41d52a6f0e8d7aee593261618cd1303b1bd25eff"]] as const) if (closure[path] !== digest) throw new Error(`${label} owner mismatch: ${path}`);
  for (const phase of ["cold", "warm"] as const) {
    const wanted = { databaseExistedBefore: phase === "warm", databaseAfterAuth: true, driver: "node:sqlite", empty: { rateLimits: 0, comboQueues: 0, semaphores: 0 }, populated: { rateLimits: 1, comboQueues: 1, semaphores: 1 }, unchanged: true };
    if (canonicalJson(toJson(artifact[phase], label)) !== canonicalJson(toJson(wanted, label))) throw new Error(`${label} ${phase} mismatch`);
  }
  if (canonicalJson(toJson(artifact, label)) !== canonicalJson(toJson(requireRecord(independent, `${label}.independent`), label))) throw new Error(`${label} independent observation mismatch`);
}

/** In-memory scope only. The producer input key authenticates full input bytes. */
export function createLifecycleIdentityBatch<T>(inputKey: () => string, produce: () => T): { get(): T; finish(): void } {
  let state: "new" | "active" | "closed" = "new";
  let initialKey: string | undefined;
  let expected: T;
  return {
    get() {
      if (state === "closed") throw new Error("lifecycle identity batch is closed");
      if (state === "new") {
        try { initialKey = inputKey(); expected = produce(); state = "active"; }
        catch (error) { state = "closed"; throw error; }
      }
      return expected!;
    },
    finish() {
      if (state === "closed") throw new Error("lifecycle identity batch is closed");
      const prior = state;
      state = "closed";
      if (prior === "active" && inputKey() !== initialKey) throw new Error("core lifecycle evidence producer inputs changed during verification");
    },
  };
}

function createCoreLifecycleIdentityBatch(): { get(): unknown; finish(): void } {
  const label = "core lifecycle evidence";
  const names = ["PINNED_INGRESS_ARCHIVE", "PINNED_INGRESS_NODE", "PINNED_INGRESS_DEPENDENCIES", "PINNED_INGRESS_BWRAP"] as const;
  let initialPaths: string[] | undefined;
  const paths = (): string[] => {
    const current = names.map(name => {
      const path = process.env[name];
      if (!path || !path.startsWith("/")) throw new Error(`${label} requires absolute ${name}`);
      return path;
    });
    if (initialPaths && JSON.stringify(current) !== JSON.stringify(initialPaths)) throw new Error(`${label} producer paths changed during verification`);
    initialPaths ??= current;
    return current;
  };
  const program = `import json, pathlib, sys
ns = {'__name__': 'pinned_ingress_expected', '__file__': sys.argv[1]}
exec(compile(pathlib.Path(sys.argv[1]).read_bytes(), sys.argv[1], 'exec'), ns)
name = sys.argv[2]
print(json.dumps(ns[name](*(pathlib.Path(p) for p in sys.argv[3:]))))`;
  const invoke = (name: string): unknown => JSON.parse(execFileSync("python3", ["-c", program, resolve(packageRoot, "scripts/pinned-ingress.py"), name, ...paths()], { cwd: packageRoot, encoding: "utf8", maxBuffer: 2 * 1024 * 1024, timeout: 900_000 })) as unknown;
  const freezeIdentity = (value: unknown): unknown => {
    if (value && typeof value === "object") {
      for (const child of Object.values(value)) freezeIdentity(child);
      Object.freeze(value);
    }
    return value;
  };
  const batch = createLifecycleIdentityBatch(() => {
    const key = invoke("expected_core_lifecycle_input_key");
    if (typeof key !== "string" || !/^[a-f0-9]{64}$/.test(key)) throw new Error(`${label} invalid producer input key`);
    return sha256(JSON.stringify([key, paths(), program]));
  }, () => freezeIdentity(invoke("expected_core_lifecycle_identities")));
  return { get: () => { paths(); return batch.get(); }, finish: () => { if (initialPaths) paths(); batch.finish(); } };
}

/** Single-entry calls always authenticate inputs before and after validation. */
export function validateCoreLifecycleEvidence(value: unknown, binding: Pick<OperationEvidenceBinding, "sourceDerivation" | "effectiveTreeSha256">, effectValue?: unknown, requireMfa = false, requireSso = false, requireLogin = false, a2aValue?: unknown, requireHistory = false, requireVisibility = false, requireAnalytics = false, requireCompression = false, requireDiversity = false): void {
  const batch = createCoreLifecycleIdentityBatch();
  validateCoreLifecycleEvidenceInBatch(batch, value, binding, effectValue, requireMfa, requireSso, requireLogin, a2aValue, requireHistory, requireVisibility, requireAnalytics, requireCompression, requireDiversity);
  batch.finish();
}

function validateCoreLifecycleEvidenceInBatch(batch: ReturnType<typeof createCoreLifecycleIdentityBatch>, value: unknown, binding: Pick<OperationEvidenceBinding, "sourceDerivation" | "effectiveTreeSha256">, effectValue?: unknown, requireMfa = false, requireSso = false, requireLogin = false, a2aValue?: unknown, requireHistory = false, requireVisibility = false, requireAnalytics = false, requireCompression = false, requireDiversity = false): void {
  const label = "core lifecycle evidence";
  const evidence = requireRecord(value, label);
  assertKeys(evidence, label, ["artifact", "sha256"]);
  const path = requireString(evidence.artifact, `${label}.artifact`);
  if (!/^[a-f0-9]{64}$/.test(String(evidence.sha256)) || path !== `provenance/qualification/core-lifecycle-${String(evidence.sha256)}.json`) throw new Error(`${label} path mismatch`);
  const file = resolve(packageRoot, path);
  const info = lstatSync(file);
  if (!info.isFile() || info.nlink !== 1 || realpathSync(file) !== file || info.size > 2 * 1024 * 1024) throw new Error(`${label} artifact is not a regular unlinked file`);
  const bytes = readFileSync(file);
  if (createHash("sha256").update(bytes).digest("hex") !== evidence.sha256) throw new Error(`${label} digest mismatch`);
  const artifact = requireRecord(JSON.parse(bytes.toString("utf8")) as unknown, label);
  const expected = batch.get();
  validateCoreLifecycleObservation(artifact, binding, expected);
  if (requireMfa) {
    const independent = requireRecord(expected, `${label}.independent`);
    const actual = requireRecord(artifact.mfaStatus, `${label}.mfaStatus`);
    const reference = requireRecord(independent.mfaStatus, `${label}.independent.mfaStatus`);
    assertKeys(actual, `${label}.mfaStatus`, ["cold", "warm"]);
    for (const phase of ["cold", "warm"] as const) {
      const row = requireRecord(actual[phase], `${label}.mfaStatus.${phase}`);
      assertKeys(row, `${label}.mfaStatus.${phase}`, ["databaseExistedBefore", "databaseExistsAfter", "beforeFileCount", "afterFileCount", "enabled", "backupCodesRemaining", "recoverySwitchSet", "mfaRows", "corruptEnabled", "corruptCount", "rowUnchanged"]);
      if (row.databaseExistedBefore !== (phase === "warm") || row.databaseExistsAfter !== true || row.enabled !== false || row.backupCodesRemaining !== 0 || row.recoverySwitchSet !== false || row.mfaRows !== 0 || row.corruptEnabled !== (phase === "warm" ? true : null) || row.corruptCount !== (phase === "warm" ? 1 : null) || row.rowUnchanged !== (phase === "warm" ? true : null) || !Number.isSafeInteger(row.beforeFileCount) || !Number.isSafeInteger(row.afterFileCount) || canonicalJson(toJson(row, label)) !== canonicalJson(toJson(reference[phase], label))) throw new Error(`${label} MFA ${phase} mismatch`);
    }
  }
  if (requireSso) {
    const independent = requireRecord(expected, `${label}.independent`);
    const actual = requireRecord(artifact.ssoConfig, `${label}.ssoConfig`);
    const reference = requireRecord(independent.ssoConfig, `${label}.independent.ssoConfig`);
    const enabled = { enabled: true, authorityHost: "https://login.example.test", tenantId: "tenant.example", clientId: "fixture-client", audience: "api://fixture-audience", issuer: "https://login.example.test/tenant.example/v2.0", scope: "api://fixture-audience/.default" };
    const wanted = { cold: { databaseExistedBefore: false, databaseExistsAfter: true, onboardingBefore: "absent", onboardingPersisted: true, first: { status: 200, body: { enabled: false } }, cached: null, refreshed: null }, warm: { databaseExistedBefore: true, databaseExistsAfter: true, onboardingBefore: "persisted", onboardingPersisted: true, first: { status: 200, body: enabled }, cached: true, refreshed: false } };
    if (canonicalJson(toJson(actual, label)) !== canonicalJson(toJson(wanted, label)) || canonicalJson(toJson(actual, label)) !== canonicalJson(toJson(reference, label))) throw new Error(`${label} SSO lifecycle mismatch`);
  }
  if (requireLogin) {
    const independent = requireRecord(expected, `${label}.independent`);
    const actual = requireRecord(artifact.requireLogin, `${label}.requireLogin`);
    const reference = requireRecord(independent.requireLogin, `${label}.independent.requireLogin`);
    const body = { authenticated: false, requireLogin: true, hasPassword: true, setupComplete: true, oidcEnabled: false, oidcDisablePasswordLogin: false, nodeVersion: "v24.17.0", nodeCompatible: true };
    const wanted = Object.fromEntries(["cold", "warm"].map(phase => [phase, { databaseExistedBefore: phase === "warm", databaseExistsAfter: true, onboardingBefore: phase === "warm" ? "persisted" : "absent", onboardingPersisted: true, status: 200, body }]));
    if (canonicalJson(toJson(actual, label)) !== canonicalJson(toJson(wanted, label)) || canonicalJson(toJson(actual, label)) !== canonicalJson(toJson(reference, label))) throw new Error(`${label} login lifecycle mismatch`);
  }
  if (a2aValue !== undefined) {
    const evidence = requireRecord(a2aValue, "A2A lifecycle evidence");
    assertKeys(evidence, "A2A lifecycle evidence", ["artifact", "sha256"]);
    const digest = requireString(evidence.sha256, "A2A lifecycle digest"), path = requireString(evidence.artifact, "A2A lifecycle artifact");
    if (!/^[a-f0-9]{64}$/.test(digest) || path !== `provenance/qualification/a2a-lifecycle-${digest}.json`) throw new Error("A2A lifecycle artifact path mismatch");
    const file = resolve(packageRoot, path), info = lstatSync(file);
    if (!info.isFile() || info.nlink !== 1 || realpathSync(file) !== file || info.size > 2 * 1024 * 1024) throw new Error("A2A lifecycle artifact invalid");
    const bytes = readFileSync(file);
    if (createHash("sha256").update(bytes).digest("hex") !== digest) throw new Error("A2A lifecycle digest mismatch");
    validateA2aLifecycleObservation(JSON.parse(bytes.toString("utf8")) as unknown, requireRecord(expected, label).a2aLifecycle);
  }
  if (requireHistory) {
    const independent = requireRecord(expected, `${label}.independent`);
    const actual = requireRecord(artifact.a2aHistory, `${label}.a2aHistory`);
    const expectedHistory = Object.fromEntries(["cold", "warm"].map(phase => [phase, { databaseExistedBefore: phase === "warm", databaseExistsAfter: true, status: 200, body: { tasks: [], total: 0, limit: 100, offset: 0 }, rows: 0, onboardingPersisted: true }]));
    if (canonicalJson(toJson(actual, label)) !== canonicalJson(toJson(expectedHistory, label)) || canonicalJson(toJson(actual, label)) !== canonicalJson(toJson(independent.a2aHistory, label))) throw new Error(`${label} history lifecycle mismatch`);
  }
  if (requireVisibility) {
    const independent = requireRecord(expected, `${label}.independent`);
    const actual = requireRecord(artifact.proxyVisibility, `${label}.proxyVisibility`);
    const wanted = Object.fromEntries(["cold", "warm"].map(phase => [phase, { databaseExistedBefore: phase === "warm", databaseExistsAfter: true, initialTotal: phase === "warm" ? 2 : 0, ranked: true, flagDisabled: true, expiredBefore: 1, expiredAfter: 0, activePauseCount: 1 }]));
    if (canonicalJson(toJson(actual, label)) !== canonicalJson(toJson(wanted, label)) || canonicalJson(toJson(actual, label)) !== canonicalJson(toJson(independent.proxyVisibility, label))) throw new Error(`${label} visibility lifecycle mismatch`);
  }
  if (requireAnalytics) {
    const independent = requireRecord(expected, `${label}.independent`);
    const actual = requireRecord(artifact.autoRoutingAnalytics, `${label}.autoRoutingAnalytics`);
    const zero = { totalRequests: 0, variantBreakdown: {}, topProviders: [] };
    const populated = { totalRequests: 1, variantBreakdown: { fast: 1 }, topProviders: [{ provider: "alpha", count: 1 }] };
    const wanted = Object.fromEntries(["cold", "warm"].map(phase => [phase, { databaseExistedBefore: phase === "warm", databaseExistsAfter: true, first: { status: 200, body: phase === "cold" ? zero : populated }, populated: { status: 200, body: populated }, failure: { status: 200, body: zero }, rows: 1 }]));
    if (canonicalJson(toJson(actual, label)) !== canonicalJson(toJson(wanted, label)) || canonicalJson(toJson(actual, label)) !== canonicalJson(toJson(independent.autoRoutingAnalytics, label))) throw new Error(`${label} analytics lifecycle mismatch`);
  }
  if (requireCompression) {
    const independent = requireRecord(expected, `${label}.independent`);
    const actual = requireRecord(artifact.compressionAnalytics, `${label}.compressionAnalytics`);
    const wanted = Object.fromEntries(["cold", "warm"].map(phase => [phase, { databaseExistedBefore: phase === "warm", databaseExistsAfter: true, beforeColumns: phase === "warm" ? 28 : 10, afterColumns: 28, finalColumns: 28, first: { status: 200, totalRequests: phase === "warm" ? 1 : 0, chartLength: 24 }, populated: { status: 200, totalRequests: 1, chartLength: 24 }, rows: 1 }]));
    if (canonicalJson(toJson(actual, label)) !== canonicalJson(toJson(wanted, label)) || canonicalJson(toJson(actual, label)) !== canonicalJson(toJson(independent.compressionAnalytics, label))) throw new Error(`${label} compression lifecycle mismatch`);
  }
  if (requireDiversity) {
    const independent = requireRecord(expected, `${label}.independent`);
    const identity = requireRecord(artifact.identity, `${label}.identity`);
    const closure = requireRecord(identity.diversityClosure, `${label}.diversityClosure`);
    if (closure["src/app/api/analytics/diversity/route.ts"] !== "5309a9f0b87006e3c613aa494c0364cf93f9c81d5c14bdde23865a858d1ba934" || closure["open-sse/services/autoCombo/providerDiversity.ts"] !== "cd9ea0e52b1c86c382129d64ee1c309d3b2723dce3b5037388bfb5d4f642ea9b" || closure["open-sse/services/comboMetrics.ts"] !== "b7a32cffb84acb3708a612ca3475e3f70768c25e8ccaf1fc968e4066ee183a33") throw new Error(`${label} diversity owner source mismatch`);
    const actual = requireRecord(artifact.diversity, `${label}.diversity`);
    const wanted = Object.fromEntries(["cold", "warm"].map(phase => [phase, { databaseExistedBefore: phase === "warm", databaseAfterRoute: phase === "warm", databaseAfterSettings: true, first: 0, populated: 1, unchanged: true }]));
    if (canonicalJson(toJson(actual, label)) !== canonicalJson(toJson(wanted, label)) || canonicalJson(toJson(actual, label)) !== canonicalJson(toJson(independent.diversity, label))) throw new Error(`${label} diversity lifecycle mismatch`);
  }
  if (effectValue !== undefined) {
    const csrf = Array.isArray(effectValue) && effectValue.length === 2 && effectValue[0] === "csrf";
    const comboMetrics = Array.isArray(effectValue) && effectValue.length === 2 && effectValue[0] === "comboMetrics";
    const concurrency = Array.isArray(effectValue) && effectValue.length === 2 && effectValue[0] === "concurrency";
    const effect = requireRecord((csrf || comboMetrics || concurrency) && Array.isArray(effectValue) ? effectValue[1] : effectValue, "effect evidence");
    assertKeys(effect, "deprecated provider effect evidence", ["artifact", "sha256"]);
    const digest = requireString(effect.sha256, "deprecated provider effect digest");
    const path = requireString(effect.artifact, "deprecated provider effect artifact");
    if (!/^[a-f0-9]{64}$/.test(digest) || path !== `provenance/qualification/${csrf ? "csrf-lifecycle" : comboMetrics ? "combo-lifecycle" : concurrency ? "concurrency-lifecycle" : "deprecated-provider-sweep"}-${digest}.json`) throw new Error("effect evidence path mismatch");
    const file = resolve(packageRoot, path);
    const info = lstatSync(file);
    if (!info.isFile() || info.nlink !== 1 || realpathSync(file) !== file || info.size > 2 * 1024 * 1024) throw new Error("deprecated provider effect artifact invalid");
    const bytes = readFileSync(file);
    if (createHash("sha256").update(bytes).digest("hex") !== digest) throw new Error("deprecated provider effect digest mismatch");
    const observed = JSON.parse(bytes.toString("utf8")) as unknown;
    if (csrf) validateAuthCsrfLifecycleObservation(observed, requireRecord(expected, label).csrfLifecycle);
    else if (comboMetrics) validateComboMetricsLifecycleObservation(observed, requireRecord(expected, label).comboLifecycle);
    else if (concurrency) validateConcurrencyLifecycleObservation(observed, requireRecord(expected, label).concurrencyLifecycle);
    else validateDeprecatedProviderSweepObservation(observed, requireRecord(expected, label).deprecatedSweep);
  }
}
/** Validate only the bounded local issuer observation, not endpoint qualification. */
export function validateOidcResearchObservation(value: unknown): void {
  const label = "OIDC local ingress observation";
  const observation = requireRecord(value, label);
  assertKeys(observation, label, ["cases", "configCases"]);
  const config = { loginStatus: 400, loginPublic: true, fixedError: true, noLoginCookies: true, callbackStatus: 307, callbackResult: "not_configured", callbackPublic: true };
  if (canonicalJson(toJson(observation.configCases, label)) !== canonicalJson(toJson({ disabled: config, incomplete: config }, label))) throw new Error(`${label} configuration mismatch`);
  const cases = requireRecord(observation.cases, `${label}.cases`);
  const errors: Record<string, string> = { nonce: "id_token_invalid", "missing-nonce": "id_token_invalid", "token-missing-nonce": "id_token_invalid", signature: "id_token_invalid", issuer: "id_token_invalid", audience: "id_token_invalid", expired: "id_token_invalid", future: "id_token_invalid", subject: "subject_not_allowed", role: "role_not_allowed", "malformed-role": "role_not_allowed", exchange: "token_exchange", "exchange-network": "token_exchange", "bad-json": "token_response", "no-token": "no_id_token", "missing-code": "missing_code", "missing-state": "missing_code", "wrong-state": "invalid_state", rotation: "id_token_invalid", "rotation-recovery": "dashboard", "no-verifier": "dashboard", "discovery-fallback": "dashboard", success: "dashboard", secure: "dashboard", "missing-secret": "server_misconfigured" };
  assertKeys(cases, label, Object.keys(errors));
  for (const [name, result] of Object.entries(errors)) {
    const row = requireRecord(cases[name], `${label}.${name}`);
    assertKeys(row, label, ["loginStatus", "loginPublic", "loginCookiesValid", "stateMatches", "nonceMatches", "challengeMatches", "callbackStatus", "callbackPublic", "result", "stateCleared", "clearCookiesValid", "sessionIssued", "sessionValid", "sessionAttributesValid", "setupComplete", "exchangeCount", "jwksRequests"]);
    const success = ["success", "secure", "rotation-recovery", "no-verifier", "discovery-fallback"].includes(name), early = ["missing-code", "missing-state", "wrong-state"].includes(name);
    const wanted = { loginStatus: 307, loginPublic: true, loginCookiesValid: true, stateMatches: true, nonceMatches: true, challengeMatches: true, callbackStatus: 307, callbackPublic: true, result, stateCleared: !early, clearCookiesValid: success, sessionIssued: success, sessionValid: success, sessionAttributesValid: true, setupComplete: success || name === "missing-secret", exchangeCount: early ? 0 : 1 };
    const { jwksRequests, ...rest } = row;
    if (canonicalJson(toJson(rest, label)) !== canonicalJson(toJson(wanted, label)) || !Number.isInteger(jwksRequests) || Number(jwksRequests) < 0 || Number(jwksRequests) > 1 || (["nonce", "rotation-recovery"].includes(name) && jwksRequests !== 1) || (["rotation", "success"].includes(name) && jwksRequests !== 0)) throw new Error(`${label} ${name} mismatch`);
  }
}
/** Compare native settings lifecycle with a separately executed current producer. */
export function validateOidcLifecycleObservation(value: unknown, independentValue: unknown): void {
  const label = "OIDC native settings observation";
  const actual = requireRecord(value, label), independent = requireRecord(independentValue, `${label}.independent`);
  assertKeys(actual, label, ["status", "qualification", "boundary", "inputSha256", "identity", "cold", "warm"]);
  if (actual.status !== "research-observed" || actual.qualification !== false || canonicalJson(toJson(actual, label)) !== canonicalJson(toJson(independent, label))) throw new Error(`${label} producer mismatch`);
  const identity = requireRecord(actual.identity, `${label}.identity`), closure = requireRecord(identity.oidcClosure, `${label}.closure`);
  if (closure["src/app/api/auth/oidc/login/route.ts"] !== "560cef9fab79b924c12f7adfffedac346431aaebe16a954f811f71da4c5d1ba6" || closure["src/app/api/auth/oidc/callback/route.ts"] !== "5f7b2a82d550b7190b5853f5b2485e8d7ebb32ff5194ff11f036d5fea7874a52") throw new Error(`${label} source mismatch`);
  if (typeof identity.oidcCallbackSelectedSha256 !== "string" || !/^[a-f0-9]{64}$/.test(identity.oidcCallbackSelectedSha256)) throw new Error(`${label} selected source mismatch`);
  for (const phase of ["cold", "warm"] as const) {
    const warm = phase === "warm", expected = { databaseExistedBefore: warm, databaseExistsAfter: true, setupBefore: warm, setupPersisted: true, settingsPersisted: true, callbackStatus: 307, callbackResult: warm ? "dashboard" : "server_misconfigured", sessionIssued: warm };
    if (canonicalJson(toJson(actual[phase], label)) !== canonicalJson(toJson(expected, label))) throw new Error(`${label} ${phase} mismatch`);
  }
}


/** Validate a native A2A outcome only against a separately executed producer. */
export function validateA2aLifecycleObservation(value: unknown, independentValue: unknown): void {
  const label = "A2A lifecycle evidence";
  const actual = requireRecord(value, label), independent = requireRecord(independentValue, `${label}.independent`);
  assertKeys(actual, label, ["status", "qualification", "inputSha256", "identity", "cold", "warm"]);
  if (actual.status !== "research-observed" || actual.qualification !== false || canonicalJson(toJson(actual, label)) !== canonicalJson(toJson(independent, label))) throw new Error(`${label} producer mismatch`);
  for (const phase of ["cold", "warm"] as const) {
    const expected = { databaseExistedBefore: phase === "warm", databaseExistsAfter: true, disabled: true, enabled: true, managerTimerCount: 1, activeTaskObserved: true, expiredTaskPersistedFailed: true, timerPurgedOldHistory: true };
    if (canonicalJson(toJson(actual[phase], label)) !== canonicalJson(toJson(expected, label))) throw new Error(`${label} ${phase} mismatch`);
  }
  const identity = requireRecord(actual.identity, `${label}.identity`);
  const closure = requireRecord(identity.a2aClosure, `${label}.closure`);
  if (closure["src/app/api/a2a/status/route.ts"] !== "d230afbd417035cd919d25853cf03e165392f83b1774739b780dd0000c8f6dc2" || closure["src/lib/a2a/taskManager.ts"] !== "b4fc6379c9cf4b1f3b40e2e9dfae86df77c631014121ed1fa8f87637cb606e4a" || closure["src/lib/db/a2aTasks.ts"] !== "19dbc63c5513f3dfc9b74534eb9805b8c8274d5391ef631110fe76d1b2b3a838") throw new Error(`${label} source closure mismatch`);
}

/** Compare paired metrics observations with the independently rerun native owner. */
export function validateComboMetricsLifecycleObservation(value: unknown, independentValue: unknown): void {
  const label = "combo metrics native lifecycle";
  const actual = requireRecord(value, label), independent = requireRecord(independentValue, `${label}.independent`);
  assertKeys(actual, label, ["status", "qualification", "boundary", "inputSha256", "identity", "cold", "warm"]);
  if (actual.status !== "research-observed" || actual.qualification !== false || canonicalJson(toJson(actual, label)) !== canonicalJson(toJson(independent, label))) throw new Error(`${label} independent producer mismatch`);
  const identity = requireRecord(actual.identity, `${label}.identity`), closure = requireRecord(identity.comboMetricsClosure, `${label}.closure`);
  if (canonicalJson(toJson(closure, label)) !== canonicalJson({ "src/app/api/combos/metrics/route.ts": "e4757286e25c18ad075c5b948bb27cf1e7e3fcb2d01d8053c7d893af9a190416", "open-sse/services/comboMetrics.ts": "b7a32cffb84acb3708a612ca3475e3f70768c25e8ccaf1fc968e4066ee183a33", "open-sse/services/autoCombo/providerDiversity.ts": "cd9ea0e52b1c86c382129d64ee1c309d3b2723dce3b5037388bfb5d4f642ea9b" })) throw new Error(`${label} source mismatch`);
  const cold = requireRecord(actual.cold, `${label}.cold`), warm = requireRecord(actual.warm, `${label}.warm`);
  assertKeys(cold, `${label}.cold`, ["phase", "driver", "observations", "grantAfterDelete", "deletedAbsent", "importedPersisted", "exportSecretAbsent", "metricsLifecycle"]);
  assertKeys(warm, `${label}.warm`, ["phase", "driver", "importedPersisted", "deletedAbsent", "metricsLifecycle"]);
  const operations = requireArray(cold.observations, `${label}.observations`).filter(row => isRecord(row) && (row.operation === "GET /api/combos/metrics" || row.operation === "DELETE /api/combos/metrics"));
  const sequence = ["GET", "GET", "GET", "DELETE", "GET", "GET", "DELETE", "GET"].map(method => ({ operation: `${method} /api/combos/metrics`, status: 200, mediaType: "application/json" }));
  if (canonicalJson(toJson(operations, label)) !== canonicalJson(sequence)) throw new Error(`${label} operation sequence mismatch`);
  const coldMetrics = { hiddenOnlyGetNull: true, hiddenOnlyOwnerCount: 1, selectedProduction: 1, selectedShadow: 1, selectedHidden: 1, allNames: 2, selectedResetAbsent: true, unrelatedProduction: 1, unrelatedShadow: 1, unrelatedHidden: 1, globalResetAbsent: true, restartSeedProduction: 1, restartSeedShadow: 1, restartSeedHidden: 1, cleanupTimerObservable: false };
  const warmMetrics = { freshProcessProductionAndShadowAbsent: true, freshProcessHiddenCount: 0, cleanupTimerObservable: false };
  if (cold.phase !== "cold" || cold.driver !== "node:sqlite" || cold.importedPersisted !== true || cold.deletedAbsent !== true || warm.phase !== "warm" || warm.driver !== "node:sqlite" || warm.importedPersisted !== true || warm.deletedAbsent !== true || canonicalJson(toJson(cold.metricsLifecycle, label)) !== canonicalJson(coldMetrics) || canonicalJson(toJson(warm.metricsLifecycle, label)) !== canonicalJson(warmMetrics)) throw new Error(`${label} lifecycle mismatch`);
}
/** Compare a CSRF native observation with a separately executed producer. */
export function validateAuthCsrfLifecycleObservation(value: unknown, independentValue: unknown): void {
  const label = "CSRF lifecycle evidence";
  const artifact = requireRecord(value, label), independent = requireRecord(independentValue, `${label}.independent`);
  assertKeys(artifact, label, ["status", "qualification", "boundary", "inputSha256", "identity", "cold", "warm"]);
  if (artifact.status !== "research-observed" || artifact.qualification !== false || artifact.boundary !== "Pinned handler and native core in independent cold and warm processes; not central HTTP authorization or operation qualification.") throw new Error(`${label} classification mismatch`);
  const identity = requireRecord(artifact.identity, `${label}.identity`), closure = requireRecord(identity.csrfClosure, `${label}.source closure`);
  if (closure["src/app/api/auth/csrf/route.ts"] !== "05ed2a77a15c322bdde3614a80b6057a788f99fcd221d90e2eb7a638561491a5" || closure["src/server/authz/csrf.ts"] !== "40db3c3e0696c4e1c4cd0a32a388cd9c6a9e845c5186863cfe090243debbec78" || closure["src/shared/constants/dashboardCsrf.ts"] !== "15abffd3529ec0b63a42360ae44c3afc745038410becea9a2f5b59dd3f02618b") throw new Error(`${label} source mismatch`);
  for (const phase of ["cold", "warm"] as const) {
    const result = { status: 200, issued: true, noStore: true, cookieMutation: false };
    const expected = { databaseExistedBefore: phase === "warm", databaseAfterFirst: true, first: result, second: result, firstSettingsUnchanged: phase === "warm" ? true : null, settingsUnchanged: true };
    if (canonicalJson(toJson(artifact[phase], label)) !== canonicalJson(toJson(expected, label))) throw new Error(`${label} ${phase} mismatch`);
  }
  if (canonicalJson(toJson(artifact, label)) !== canonicalJson(toJson(independent, label))) throw new Error(`${label} independent observation mismatch`);
}

/** Compare bounded outcomes against a separately executed native producer. */
export function validateDeprecatedProviderSweepObservation(value: unknown, independentValue: unknown): void {
  const label = "deprecated provider effect observation";
  const observed = requireRecord(value, label);
  const independent = requireRecord(independentValue, `independent ${label}`);
  const keys = ["status", "qualification", "boundary", "inputSha256", "identity", "scenarioArguments", "scenarioEnvironment", "scenarios"];
  assertKeys(observed, label, keys);
  assertKeys(independent, `independent ${label}`, keys);
  for (const field of keys.filter(key => key !== "scenarios")) {
    if (canonicalJson(toJson(observed[field], label)) !== canonicalJson(toJson(independent[field], label))) throw new Error(`${label} ${field} mismatch`);
  }
  const stable = (input: unknown) => requireArray(input, label).map(item => {
    const row = requireRecord(item, label);
    assertKeys(row, label, ["phase", "firstStatus", "secondStatus", "encryptedAfterFirst", "encryptedAfterSecond", "cacheInvalidated", "nativeBackupCalls", "backupCountBefore", "backupCountAfter"]);
    const { nativeBackupCalls: calls, backupCountBefore: before, backupCountAfter: after, ...rest } = row;
    const maxCalls = row.phase === "sweep-success" ? 1 : 0;
    if (!Number.isSafeInteger(calls) || Number(calls) < 0 || Number(calls) > maxCalls
      || !Number.isSafeInteger(before) || Number(before) < 0 || Number(before) > 4096
      || !Number.isSafeInteger(after) || Number(after) < 0 || Number(after) > 4096) throw new Error(`${label} backup observation invalid`);
    return rest;
  });
  if (canonicalJson(toJson(stable(observed.scenarios), label)) !== canonicalJson(toJson(stable(independent.scenarios), label))) throw new Error(`${label} independent outcome mismatch`);
}


/** Validate observations against an independently computed identity. */
export function validateCoreLifecycleObservation(value: unknown, binding: Pick<OperationEvidenceBinding, "sourceDerivation" | "effectiveTreeSha256">, independentValue: unknown): void {
  const label = "core lifecycle evidence";
  const artifact = requireRecord(value, label);
  assertKeys(artifact, label, [...["status", "qualification", "boundary", "inputSha256", "identity", "isolation", "cold", "warm", "authStatus"], ...(artifact.mfaStatus === undefined ? [] : ["mfaStatus"]), ...(artifact.ssoConfig === undefined ? [] : ["ssoConfig"]), ...(artifact.requireLogin === undefined ? [] : ["requireLogin"]), ...(artifact.a2aHistory === undefined ? [] : ["a2aHistory"]), ...(artifact.autoRoutingAnalytics === undefined ? [] : ["autoRoutingAnalytics"]), ...(artifact.proxyVisibility === undefined ? [] : ["proxyVisibility"]), ...(artifact.diversity === undefined ? [] : ["diversity"]), ...(artifact.compressionAnalytics === undefined ? [] : ["compressionAnalytics"])]);
  if (artifact.status !== "research-observed" || artifact.qualification !== false || artifact.boundary !== "Direct pinned core and settings in isolated Node processes; auth uses a separate persistent database and an explicit cookie boundary; no HTTP, authorization, packaged application or operation qualification.") throw new Error(`${label} classification mismatch`);
  const identity = requireRecord(artifact.identity, `${label}.identity`);
  if (!binding.sourceDerivation || !binding.effectiveTreeSha256
    || canonicalJson(toJson(identity.sourceDerivation, label)) !== canonicalJson(toJson(binding.sourceDerivation, label))
    || identity.effectiveTreeSha256 !== binding.effectiveTreeSha256) throw new Error(`${label} effective source mismatch`);
  if (canonicalJson(toJson(identity.runnerArguments, label)) !== canonicalJson(["/runtime/node", "--import", "tsx/esm", "/work/app/src/lib/db/pinnedLifecycleFixture.mjs"])
    || typeof identity.runnerSourceSha256 !== "string" || !/^[a-f0-9]{64}$/.test(identity.runnerSourceSha256)
    || Object.hasOwn(identity, "runnerOutputSha256")) throw new Error(`${label} runner identity mismatch`);
  const isolation = { network: "private-loopback-only", capabilities: "dropped", source: "read-only", processes: "separate-cold-warm", startupRegressions: "passed" };
  if (canonicalJson(toJson(artifact.isolation, label)) !== canonicalJson(toJson(isolation, label))) throw new Error(`${label} isolation mismatch`);
  const expected = requireRecord(independentValue, `${label}.expected`);
  const authStatus = requireRecord(artifact.authStatus, `${label}.authStatus`);
  const independentAuth = requireRecord(expected.authStatus, `${label}.expected.authStatus`);
  assertKeys(authStatus, `${label}.authStatus`, ["cold", "warm"]);
  for (const phase of ["cold", "warm"] as const) {
    const expectedPhase = phase === "cold" ? { invalidRejected: true, validAccepted: true, databaseExistedBefore: false, onboardingBefore: "absent", onboardingAfter: "persisted", invalidNoDatabase: true } : { invalidRejected: true, validAccepted: true, databaseExistedBefore: true, onboardingBefore: "persisted", onboardingAfter: "persisted", cachedRevocation: true, revocationAfterExpiry: true, passwordCutoffAfterExpiry: true };
    if (canonicalJson(toJson(authStatus[phase], label)) !== canonicalJson(toJson(expectedPhase, label)) || canonicalJson(toJson(authStatus[phase], label)) !== canonicalJson(toJson(independentAuth[phase], label))) throw new Error(`${label} auth status ${phase} mismatch`);
  }
  for (const key of ["identity", "inputSha256", "isolation"] as const) {
    if (canonicalJson(toJson(artifact[key], label)) !== canonicalJson(toJson(expected[key], label))) throw new Error(`${label} ${key} mismatch`);
  }
  const phases: RecordValue[] = [];
  for (const phase of ["cold", "warm"] as const) {
    const actual = requireRecord(artifact[phase], `${label}.${phase}`);
    const independent = requireRecord(expected[phase], `${label}.expected.${phase}`);
    assertKeys(actual, `${label}.${phase}`, ["phase", "driver", "ping", "healthWorker", "healthy", "settingsPersisted", "databaseExistedBefore", "runtimeSettingApplied", "hotReloadFailure", "tableCount", "migrationCount", "tableSha256", "migrationSha256"]);
    if (actual.phase !== phase || actual.driver !== "node:sqlite" || actual.ping !== true || actual.healthWorker !== true
      || typeof actual.healthy !== "boolean" || actual.settingsPersisted !== true || actual.databaseExistedBefore !== (phase === "warm") || actual.runtimeSettingApplied !== (phase === "cold") || actual.hotReloadFailure !== false
      || !Number.isSafeInteger(actual.tableCount) || Number(actual.tableCount) <= 0 || !Number.isSafeInteger(actual.migrationCount) || Number(actual.migrationCount) <= 0
      || !/^[a-f0-9]{64}$/.test(String(actual.tableSha256)) || !/^[a-f0-9]{64}$/.test(String(actual.migrationSha256))) throw new Error(`${label} ${phase} observation mismatch`);
    const { healthy: _healthy, ...actualStable } = actual;
    const { healthy: _expectedHealthy, ...expectedStable } = independent;
    if (canonicalJson(toJson(actualStable, label)) !== canonicalJson(toJson(expectedStable, label))) throw new Error(`${label} ${phase} independent observation mismatch`);
    phases.push(actual);
  }
  if (phases[0]!.tableSha256 !== phases[1]!.tableSha256 || phases[0]!.migrationSha256 !== phases[1]!.migrationSha256
    || phases[0]!.tableCount !== phases[1]!.tableCount || phases[0]!.migrationCount !== phases[1]!.migrationCount) throw new Error(`${label} cold/warm state mismatch`);
}

function assertNoSecretFields(value: Json, label: string, parentPath: readonly string[] = [], explicitSecretPaths: readonly string[] = [], identity?: SourceOutputIdentity): void {
  if (Array.isArray(value)) {
    value.forEach((child, index) => assertNoSecretFields(child, `${label}[${index}]`, parentPath, explicitSecretPaths, identity));
  } else if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      if (isSecretOutputField(key, child, parentPath, explicitSecretPaths, identity)) {
        throw new Error(`${label} contains a secret-bearing field name`);
      }
      assertNoSecretFields(child, `${label}.${key}`, [...parentPath, key], explicitSecretPaths, identity);
    }
  }
}


function toJson(value: unknown, label: string, depth = 0, maxDepth = MAX_DOCUMENT_DEPTH): Json {
  if (depth > maxDepth) throw new Error(`${label} exceeds JSON depth ${maxDepth}`);
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (Array.isArray(value)) return value.map((item, index) => toJson(item, `${label}[${index}]`, depth + 1, maxDepth));
  if (isRecord(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, toJson(child, `${label}.${key}`, depth + 1, maxDepth)]));
  }
  throw new Error(`${label} contains a non-JSON value`);
}

/** Convert Next route folders to the exact declared path shape, preserving catch-all segments. */
export function normalizeNextRoutePath(sourceFile: string): string {
  const relative = sourceFile.replace(/^src\/app\//, "").replace(/\/route\.ts$/, "");
  const parts: string[] = [];
  for (const part of relative.split("/")) {
    if (part.startsWith("(") && part.endsWith(")")) continue;
    if (part.startsWith("@")) continue;
    if (part.startsWith("[[...") && part.endsWith("]]")) parts.push(`*${part.slice(5, -2)}`);
    else if (part.startsWith("[...") && part.endsWith("]")) parts.push(`*${part.slice(4, -1)}`);
    else if (part.startsWith("[") && part.endsWith("]")) parts.push(`{${part.slice(1, -1)}}`);
    else parts.push(part);
  }
  return `/${parts.filter(Boolean).join("/")}`;
}


function resolvePointer(root: unknown, ref: string): unknown {
  if (!ref.startsWith("#/") || /(?:^|\/)\.\.(?:\/|$)/.test(ref)) throw new Error(`external or unsafe OpenAPI reference ${ref}`);
  let current = root;
  for (const segment of ref.slice(2).split("/").map(part => part.replace(/~1/g, "/").replace(/~0/g, "~"))) {
    if (!isRecord(current) || !Object.prototype.hasOwnProperty.call(current, segment)) throw new Error(`unresolved local OpenAPI reference ${ref}`);
    current = current[segment];
  }
  return current;
}

function resolveReferences(value: unknown, root: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) throw new Error(`OpenAPI reference expansion exceeds depth ${MAX_DEPTH}`);
  if (Array.isArray(value)) return value.map(item => resolveReferences(item, root, depth + 1));
  if (!isRecord(value)) return value;
  const ref = value.$ref;
  if (ref !== undefined) {
    if (typeof ref !== "string") throw new Error("OpenAPI $ref must be a string");
    const target = requireRecord(resolvePointer(root, ref), `OpenAPI reference ${ref}`);
    return resolveReferences({ ...target, ...Object.fromEntries(Object.entries(value).filter(([key]) => key !== "$ref")) }, root, depth + 1);
  }
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, resolveReferences(child, root, depth + 1)]));
}

function convertSchema(value: unknown, label: string, depth = 0): Json {
  if (depth > MAX_DEPTH) throw new Error(`${label} exceeds schema depth ${MAX_DEPTH}`);
  let schema = requireRecord(value, label);
  if (Object.keys(schema).some(key => !SCHEMA_KEYS.has(key))) {
    const manifest = requireRecord(readRouteSources(manifestPath), "route manifest");
    const release = requireRecord(manifest.release, "manifest.release");
    const source = requireRecord(requireRecord(manifest.inputs, "manifest.inputs").openapi, "manifest.inputs.openapi");
    schema = requireRecord(reviewedOpenApiAnnotation(schema, label, { commit: String(release.commit), sha256: String(source.sha256) }), label);
  }
  for (const key of Object.keys(schema)) {
    if (!SCHEMA_KEYS.has(key)) throw new Error(`unsupported OpenAPI schema keyword ${key} at ${label}`);
  }
  if (schema.$ref !== undefined) throw new Error(`unresolved OpenAPI schema reference at ${label}`);
  if (schema["x-key-role"] !== undefined
    && (schema["x-key-role"] !== "identifier" || schema.type !== "object" || !isRecord(schema.additionalProperties))) {
    throw new Error(`${label}.x-key-role requires an explicitly typed identifier map`);
  }
  const output: Record<string, Json> = {};
  for (const [key, child] of Object.entries(schema)) {
    if (key === "nullable") {
      if (typeof child !== "boolean") throw new Error(`${label}.nullable must be boolean`);
    } else if (key === "properties") {
      const properties = requireRecord(child, `${label}.properties`);
      output.properties = Object.fromEntries(Object.entries(properties).map(([name, childSchema]) => [name, convertSchema(childSchema, `${label}.properties.${name}`, depth + 1)]));
    } else if (key === "items" || key === "additionalProperties") {
      if (key === "additionalProperties" && typeof child === "boolean") output[key] = child;
      else output[key] = convertSchema(child, `${label}.${key}`, depth + 1);
    } else if (key === "oneOf" || key === "anyOf" || key === "allOf") {
      const alternatives = requireArray(child, `${label}.${key}`);
      if (alternatives.length === 0) throw new Error(`${label}.${key} cannot be empty`);
      output[key] = alternatives.map((candidate, index) => convertSchema(candidate, `${label}.${key}[${index}]`, depth + 1));
    } else if (key === "required") {
      const required = requireArray(child, `${label}.required`);
      if (required.some(item => typeof item !== "string")) throw new Error(`${label}.required must contain only strings`);
      if (new Set(required).size !== required.length) throw new Error(`${label}.required contains duplicates`);
      output.required = [...required] as string[];
    } else if (key === "type") {
      const types = Array.isArray(child) ? child : [child];
      if (types.some(type => typeof type !== "string" || !["array", "boolean", "integer", "null", "number", "object", "string"].includes(type))) {
        throw new Error(`${label}.type contains an unsupported JSON Schema type`);
      }
      output.type = Array.isArray(child) ? [...types] as string[] : child as string;
    } else if (key === "format") {
      if (typeof child !== "string" || !SCHEMA_FORMATS.has(child)) throw new Error(`${label}.format uses unsupported serialization ${String(child)}`);
      output.format = child;
    } else if (key === "pattern") {
      if (typeof child !== "string") throw new Error(`${label}.pattern must be a string`);
      try { new RegExp(child); } catch { throw new Error(`${label}.pattern is invalid`); }
      output.pattern = child;
    } else if (key === "exclusiveMinimum" || key === "exclusiveMaximum") {
      if (typeof child === "boolean") {
        if (child) {
          const boundKey = key === "exclusiveMinimum" ? "minimum" : "maximum";
          const bound = schema[boundKey];
          if (typeof bound !== "number" || !Number.isFinite(bound)) throw new Error(`${label}.${key} requires a numeric ${boundKey}`);
          output[key] = bound;
        }
      } else if (typeof child === "number" && Number.isFinite(child)) {
        output[key] = child;
      } else {
        throw new Error(`${label}.${key} must be boolean or finite number`);
      }
    } else if (key !== "nullable") {
      output[key] = toJson(child, `${label}.${key}`, depth + 1);
    }
  }
  if (schema.exclusiveMinimum === true) delete output.minimum;
  if (schema.exclusiveMaximum === true) delete output.maximum;
  if (schema.nullable === true) {
    const rawType = output.type;
    // OpenAPI 3.0 nullable only adds null when a type is explicitly declared.
    if (rawType !== undefined) {
      const types = Array.isArray(rawType) ? rawType : [rawType];
      output.type = types.includes("null") ? types : [...types, "null"];
    }
  }
  if (output.type === "array" && output.items === undefined) throw new Error(`${label} is an array without an item schema`);
  if (Array.isArray(output.type) && output.type.includes("array") && output.items === undefined) throw new Error(`${label} is a nullable array without an item schema`);
  return output;
}


function normalizedParameter(value: unknown, root: unknown, label: string): RecordValue {
  const parameter = requireRecord(resolveReferences(value, root), label);
  if (parameter.content !== undefined) throw new Error(`${label} uses content-based parameter serialization; an operation-specific codec is required`);
  const name = requireString(parameter.name, `${label}.name`);
  const location = requireString(parameter.in, `${label}.in`);
  if (!["cookie", "header", "path", "query"].includes(location)) throw new Error(`${label}.in is unsupported`);

  if (parameter.schema === undefined) throw new Error(`${label} has no schema`);
  const defaultStyle = location === "query" || location === "cookie" ? "form" : "simple";
  const style = parameter.style === undefined ? defaultStyle : requireString(parameter.style, `${label}.style`);
  const supportedStyles: Record<string, readonly string[]> = {
    path: ["simple", "label", "matrix"], query: ["form", "spaceDelimited", "pipeDelimited", "deepObject"],
    header: ["simple"], cookie: ["form"],
  };
  if (!supportedStyles[location]!.includes(style)) throw new Error(`${label} uses unsupported ${location} style ${style}`);
  if (parameter.explode !== undefined && typeof parameter.explode !== "boolean") throw new Error(`${label}.explode must be boolean`);
  if (parameter.allowReserved !== undefined && typeof parameter.allowReserved !== "boolean") throw new Error(`${label}.allowReserved must be boolean`);
  if (parameter.required !== undefined && typeof parameter.required !== "boolean") throw new Error(`${label}.required must be boolean`);
  const schema = convertSchema(parameter.schema, `${label}.schema`);
  return {
    name,
    in: location,
    required: location === "path" ? true : parameter.required === true,
    style,
    explode: parameter.explode === undefined ? style === "form" : parameter.explode,
    allowReserved: parameter.allowReserved === true,
    schema,
    inputAllowed: location === "path" || location === "query",
  };
}

function mergedParameters(spec: RecordValue, root: RecordValue, operationId: string): RecordValue[] {
  const values = new Map<string, RecordValue>();
  for (const [field, label] of [["pathParameters", "path-level"], ["operationParameters", "operation-level"]] as const) {
    for (const [index, value] of requireArray(spec[field], `${operationId}.${field}`).entries()) {
      const parameter = normalizedParameter(value, root, `${operationId} ${label} parameter ${index}`);
      values.set(`${parameter.in}:${parameter.name}`, parameter);
    }
  }
  return [...values.values()];
}
function sourceQueryParameterHints(route: RecordValue, method: Method, operationId: string): RecordValue[] {
  if (operationId !== "GET /api/providers") return [];
  const sourceFile = requireString(route.sourceFile, `${operationId}.sourceFile`);
  if (method !== "GET" || sourceFile !== "src/app/api/providers/route.ts") {
    throw new Error(`source query hint route drift: ${operationId}`);
  }
  const parameter = (name: string, schema: Json): RecordValue => ({
    name,
    in: "query",
    required: false,
    style: "form",
    explode: true,
    allowReserved: false,
    schema,
    inputAllowed: true,
    sourceFile,
  });
  return [
    parameter("provider", { type: "string" }),
    parameter("limit", { type: "integer", minimum: 1 }),
    parameter("offset", { type: "integer", minimum: 0 }),
  ];
}

function sourcePathParameters(route: RecordValue): { name: string; catchAll: boolean; optional: boolean }[] {
  const template = requireString(route.routeTemplate, `${String(route.sourceFile)}.routeTemplate`);
  const file = requireString(route.sourceFile, "route.sourceFile");
  return [...template.matchAll(/\{([^}]+)\}|\*([A-Za-z0-9._~-]+)/g)].map(match => {
    const name = match[1] ?? match[2];
    if (!name) throw new Error(`invalid path parameter in ${file}`);
    const catchAll = match[2] !== undefined;
    return { name, catchAll, optional: catchAll && file.includes(`[[...${name}]]`) };
  });
}
function sourcePathSchemaHint(route: RecordValue, method: Method, name: string): Json | undefined {
  const file = requireString(route.sourceFile, "route.sourceFile");
  const segments = "^(?:[^/]+)(?:/[^/]+)*$";
  const hint = (pattern: string): Json => ({ type: "string", pattern });
  if (name === "path" && file === "src/app/(dashboard)/dashboard/providers/services/[name]/embed/[[...path]]/route.ts") {
    return hint(segments);
  }
  if (name === "path" && file === "src/app/api/cursor-cli/[...path]/route.ts" && ["GET", "POST"].includes(method)) {
    return hint(segments);
  }
  if (name === "model" && file === "src/app/api/v1/models/[...model]/route.ts" && ["GET", "HEAD", "OPTIONS"].includes(method)) {
    return hint(segments);
  }
  if (name === "path" && file === "src/app/api/v1/responses/[...path]/route.ts" && ["POST", "OPTIONS"].includes(method)) {
    return hint(segments);
  }
  if (name === "path" && file === "src/app/api/v1beta/models/[...path]/route.ts") {
    return method === "POST"
      ? hint("^[^/]+(?::generateContent|:streamGenerateContent|/[^/]+:(?:generateContent|streamGenerateContent))$")
      : method === "OPTIONS" ? hint(segments) : undefined;
  }
  if (name === "slug" && file === "src/app/api/v1/vscode/combos/[token]/[[...slug]]/route.ts" && ["GET", "OPTIONS"].includes(method)) {
    return hint(segments);
  }
  if (name === "slug" && file === "src/app/api/v1/vscode/combos/[token]/[[...slug]]/route.ts" && method === "POST") {
    return { type: "string", const: "api/show" };
  }
  if (name === "params" && file === "src/app/api/vnc-session/[...params]/route.ts") {
    if (method === "GET") return hint("^[^/]+(?:/[^/]+)?$");
    if (method === "POST") return hint("^(?:[^/]+/start|[^/]+/[^/]+/(?:harvest|touch))$");
    if (method === "DELETE") return hint("^[^/]+/[^/]+$");
  }
  if (route.classification === "source-justified-non-invokable") return hint(segments);
  if (route.classification === "external") throw new Error(`external catch-all path lacks a source-derived codec: ${file} ${method} ${name}`);
  return undefined;
}
function sourceRequestNormalizations(route: RecordValue, operationId: string): Json[] | undefined {
  if (operationId !== "PATCH /api/providers") return undefined;
  if (route.sourceFile !== "src/app/api/providers/route.ts") throw new Error(`source normalization route drift: ${operationId}`);
  const imports = requireArray(route.resolvedImports, `${operationId}.resolvedImports`).map((path, index) =>
    requireString(path, `${operationId}.resolvedImports[${index}]`));
  if (!imports.includes("src/shared/validation/schemas/provider.ts")) {
    throw new Error(`source normalization schema is outside the pinned handler closure: ${operationId}`);
  }
  return [{ section: "body", path: ["ids"], kind: "trim-string-array" }];
}


function requestBodyFor(spec: RecordValue | null, operationId: string): Json {
  if (!spec || spec.requestBody === undefined) return null;
  const body = requireRecord(spec.requestBody, `${operationId}.requestBody`);
  const content = requireRecord(body.content, `${operationId}.requestBody.content`);
  const variants = Object.entries(content).sort(([left], [right]) => compareText(left, right)).map(([mediaType, media]) => {
    const record = requireRecord(media, `${operationId}.requestBody.content.${mediaType}`);
    return {
      mediaType,
      schema: record.schema === undefined ? null : convertSchema(record.schema, `${operationId}.requestBody.content.${mediaType}.schema`),
    };
  });
  if (variants.length === 0) throw new Error(`${operationId}.requestBody has no content variants`);
  const schemas = variants.map(variant => variant.schema).filter((schema): schema is Json => schema !== null);
  const schema = schemas.length === 0 ? null : schemas.length === 1 ? schemas[0]! : { anyOf: schemas };
  return {
    required: body.required === true,
    mediaType: variants.length === 1 ? variants[0]!.mediaType : null,
    schema,
    contentVariants: variants,
  };
}

type SourceResponseHint = {
  statusCode: string;
  sourceFiles: string[];
  mediaType: string;
  contentSourceFile: string;
  body?: "empty";
  pipelineKind?: "draining" | "ip-deny";
};

type SourceResponseVariant = {
  statusCode: string;
  content: Json[];
  headers: Json;
  body?: "empty";
  sourceFiles?: string[];
};

type CentralIngressContext = {
  authority: "pinned-framework-management-policy";
  frameworkContextSha256: string;
  frameworkSources: string[];
  frameworkSourcesSet: Set<string>;
  frameworkSourcesSha256: string;
  policyResponseStatuses: Set<string>;
  policyResponseLines: Map<string, number>;
  responseSourceLine: number;
  pipelineResponseLines: Map<string, number>;
  optionsPreflightLine: number;
  managementPolicyOperations: number;
  publishedResponseVariants: number;
  responseSourceFile: string;
  policySourceFile: string;
};

const CENTRAL_INGRESS_FILES = [
  "src/proxy.ts",
  "src/server/authz/pipeline.ts",
  "src/server/authz/headers.ts",
  "src/server/authz/classify.ts",
  "src/shared/constants/publicApiRoutes.ts",
  "src/server/authz/policies/management.ts",
  "src/server/authz/context.ts",
].sort(compareText);

function validateCentralIngressContext(manifest: RecordValue, frameworkContextSha256: string): CentralIngressContext {
  const central = requireRecord(manifest.centralIngress, "manifest.centralIngress; refresh the pinned source manifest");
  assertKeys(central, "manifest.centralIngress", [
    "authority", "frameworkContextSha256", "frameworkSources", "frameworkSourcesSha256",
    "classifierSourceFile", "publicRoutePolicySourceFile", "proxyMatcherSourceFile",
    "pipelineSourceFile", "policySourceFile", "policyOutcomeFactorySourceFile",
    "responseSourceFile", "policyResponseStatuses", "policyResponseWitnesses",
    "responseWitness", "pipelineResponseWitnesses", "optionsPreflightWitness", "coverage",
  ]);
  if (central.authority !== "pinned-framework-management-policy"
    || central.frameworkContextSha256 !== frameworkContextSha256
    || central.classifierSourceFile !== "src/server/authz/classify.ts"
    || central.publicRoutePolicySourceFile !== "src/shared/constants/publicApiRoutes.ts"
    || central.proxyMatcherSourceFile !== "src/proxy.ts"
    || central.pipelineSourceFile !== "src/server/authz/pipeline.ts"
    || central.policySourceFile !== "src/server/authz/policies/management.ts"
    || central.policyOutcomeFactorySourceFile !== "src/server/authz/context.ts"
    || central.responseSourceFile !== "src/server/authz/pipeline.ts") {
    throw new Error("manifest.centralIngress does not bind the reviewed pinned framework response owners");
  }

  const framework = requireRecord(manifest.frameworkContext, "manifest.frameworkContext");
  const resolvedFrameworkFiles = new Set(stringList(framework.resolvedFiles, "manifest.frameworkContext.resolvedFiles", true));
  const frameworkSources = stringList(central.frameworkSources, "manifest.centralIngress.frameworkSources", true);
  if (canonicalJson(toJson(frameworkSources, "manifest.centralIngress.frameworkSources"))
    !== canonicalJson(toJson(CENTRAL_INGRESS_FILES, "reviewed central ingress framework sources"))
    || frameworkSources.some(file => !resolvedFrameworkFiles.has(file))) {
    throw new Error("central ingress framework witnesses are not the exact reviewed files in the pinned framework context");
  }

  const sourceFiles = requireArray(requireRecord(manifest.sourceCorpus, "manifest.sourceCorpus").files, "manifest.sourceCorpus.files");
  const corpusByPath = new Map<string, { path: string; sha256: string; gitBlobSha: string }>();
  for (const [index, value] of sourceFiles.entries()) {
    const record = requireRecord(value, `manifest.sourceCorpus.files[${index}]`);
    const path = requireString(record.path, `manifest.sourceCorpus.files[${index}].path`);
    const sha256Value = requireString(record.sha256, `${path}.sha256`);
    const gitBlobSha = requireString(record.gitBlobSha, `${path}.gitBlobSha`);
    if (!/^[a-f0-9]{64}$/.test(sha256Value) || !/^[a-f0-9]{40}$/.test(gitBlobSha) || corpusByPath.has(path)) {
      throw new Error(`source corpus contains an invalid or duplicate central ingress receipt: ${path}`);
    }
    corpusByPath.set(path, { path, sha256: sha256Value, gitBlobSha });
  }
  const centralSourceRecords = CENTRAL_INGRESS_FILES.map(path => {
    const record = corpusByPath.get(path);
    if (!record) throw new Error(`source corpus is missing central ingress witness ${path}`);
    return record;
  });
  const expectedSourcesSha256 = sha256(JSON.stringify(centralSourceRecords));
  const frameworkSourcesSha256 = requireString(central.frameworkSourcesSha256, "manifest.centralIngress.frameworkSourcesSha256");
  if (!/^[a-f0-9]{64}$/.test(frameworkSourcesSha256) || frameworkSourcesSha256 !== expectedSourcesSha256) {
    throw new Error("central ingress framework witness digest differs from the pinned source corpus");
  }

  const policyResponseStatuses = stringList(central.policyResponseStatuses, "manifest.centralIngress.policyResponseStatuses", true);
  const sortedStatuses = [...new Set(policyResponseStatuses)].sort((left, right) => Number(left) - Number(right));
  if (canonicalJson(toJson(policyResponseStatuses, "central ingress policy statuses"))
    !== canonicalJson(toJson(sortedStatuses, "sorted central ingress policy statuses"))
    || policyResponseStatuses.some(status => !/^[45][0-9]{2}$/.test(status))) {
    throw new Error("central ingress policy response statuses are malformed or duplicated");
  }
  const requireLine = (value: unknown, label: string): number => {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
      throw new Error(`${label} must be a positive source line number`);
    }
    return value;
  };
  const policyResponseLines = new Map<string, number>();
  for (const [index, value] of requireArray(central.policyResponseWitnesses, "manifest.centralIngress.policyResponseWitnesses").entries()) {
    const witness = requireRecord(value, `manifest.centralIngress.policyResponseWitnesses[${index}]`);
    assertKeys(witness, `manifest.centralIngress.policyResponseWitnesses[${index}]`, ["statusCode", "sourceFile", "line"]);
    const status = requireString(witness.statusCode, "central ingress policy witness status");
    const sourceFile = requireString(witness.sourceFile, "central ingress policy witness source");
    const line = requireLine(witness.line, "central ingress policy witness line");
    if (sourceFile !== central.policySourceFile || policyResponseLines.has(status)) {
      throw new Error("central ingress policy response witnesses are not uniquely bound to the pinned policy source");
    }
    policyResponseLines.set(status, line);
  }
  if (canonicalJson(toJson([...policyResponseLines.keys()].sort((left, right) => Number(left) - Number(right)), "policy witness statuses"))
    !== canonicalJson(toJson(policyResponseStatuses, "policy response statuses"))) {
    throw new Error("central ingress policy response line witnesses do not cover the exact response statuses");
  }
  const responseWitness = requireRecord(central.responseWitness, "manifest.centralIngress.responseWitness");
  assertKeys(responseWitness, "manifest.centralIngress.responseWitness", ["mediaType", "sourceFile", "line"]);
  if (responseWitness.mediaType !== "application/json" || responseWitness.sourceFile !== central.responseSourceFile) {
    throw new Error("central ingress response owner witness is not the pinned JSON response function");
  }
  const responseSourceLine = requireLine(responseWitness.line, "central ingress response witness line");
  const pipelineResponseLines = new Map<string, number>();
  for (const [index, value] of requireArray(central.pipelineResponseWitnesses, "manifest.centralIngress.pipelineResponseWitnesses").entries()) {
    const witness = requireRecord(value, `pipelineResponseWitnesses[${index}]`);
    assertKeys(witness, `pipelineResponseWitnesses[${index}]`, ["kind", "statusCode", "sourceFile", "line"]);
    const kind = requireString(witness.kind, "pipeline witness kind");
    if (!((kind === "draining" && witness.statusCode === "503") || (kind === "ip-deny" && witness.statusCode === "403"))
      || witness.sourceFile !== central.pipelineSourceFile || pipelineResponseLines.has(kind)) {
      throw new Error("invalid pipeline response witness");
    }
    pipelineResponseLines.set(kind, requireLine(witness.line, "pipeline witness line"));
  }
  if (pipelineResponseLines.size !== 2) throw new Error("pipeline response witnesses are incomplete");
  const optionsPreflightWitness = requireRecord(central.optionsPreflightWitness, "manifest.centralIngress.optionsPreflightWitness");
  assertKeys(optionsPreflightWitness, "manifest.centralIngress.optionsPreflightWitness", ["sourceFile", "line"]);
  if (optionsPreflightWitness.sourceFile !== central.pipelineSourceFile) {
    throw new Error("central ingress preflight witness is not bound to the pinned pipeline");
  }
  const optionsPreflightLine = requireLine(optionsPreflightWitness.line, "central ingress preflight witness line");


  const coverage = requireRecord(central.coverage, "manifest.centralIngress.coverage");
  assertKeys(coverage, "manifest.centralIngress.coverage", [
    "apiOperationsConsidered", "managementPolicyOperations", "publishedResponseVariants", "skippedReasons", "pendingCoverage",
  ]);
  for (const field of ["apiOperationsConsidered", "managementPolicyOperations", "publishedResponseVariants"]) {
    const value = coverage[field];
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
      throw new Error(`manifest.centralIngress.coverage.${field} must be a non-negative integer`);
    }
  }
  for (const [reason, count] of Object.entries(requireRecord(coverage.skippedReasons, "manifest.centralIngress.coverage.skippedReasons"))) {
    if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) {
      throw new Error(`manifest.centralIngress.coverage.skippedReasons.${reason} must be a non-negative integer`);
    }
  }
  const pendingCoverage = requireArray(coverage.pendingCoverage, "manifest.centralIngress.coverage.pendingCoverage");
  const expectedPendingCodes = [
    "head-response-entity",
    "options-preflight-outcome",
    "non-management-policy-outcomes",
    "non-api-proxy-branches",
    "rewritten-client-aliases",
    "request-conditioned-early-exits",
  ];
  const observedPendingCodes = new Set<string>();
  for (const [index, value] of pendingCoverage.entries()) {
    const record = requireRecord(value, `manifest.centralIngress.coverage.pendingCoverage[${index}]`);
    assertKeys(record, `manifest.centralIngress.coverage.pendingCoverage[${index}]`,
      ["code", "qualificationStatus", "publicationStatus", "sourceFiles"], ["line"]);
    const code = requireString(record.code, `pendingCoverage[${index}].code`);
    const sourceWitnesses = stringList(record.sourceFiles, `pendingCoverage[${index}].sourceFiles`);
    if (!expectedPendingCodes.includes(code) || observedPendingCodes.has(code)
      || record.qualificationStatus !== "pending" || record.publicationStatus !== "not-inferred"
      || sourceWitnesses.some(file => !frameworkSources.includes(file))) {
      throw new Error(`central ingress pending coverage record ${code} is malformed or outside its pinned sources`);
    }
    observedPendingCodes.add(code);
    if (code === "options-preflight-outcome") {
      if (requireLine(record.line, `pendingCoverage[${index}].line`) !== optionsPreflightLine
        || !sourceWitnesses.includes("src/server/authz/pipeline.ts")) {
        throw new Error("central ingress OPTIONS pending coverage is not bound to its source line witness");
      }
    } else if (record.line !== undefined) {
      throw new Error(`central ingress pending coverage ${code} has an unexpected source line`);
    }
  }
  if (canonicalJson(toJson([...observedPendingCodes].sort(compareText), "pending coverage codes"))
    !== canonicalJson(toJson([...expectedPendingCodes].sort(compareText), "expected pending coverage codes"))) {
    throw new Error("central ingress pending coverage report is incomplete");
  }
  return {
    authority: "pinned-framework-management-policy",
    frameworkContextSha256,
    frameworkSources,
    frameworkSourcesSet: new Set(frameworkSources),
    frameworkSourcesSha256,
    policyResponseStatuses: new Set(policyResponseStatuses),
    policyResponseLines,
    responseSourceLine,
    pipelineResponseLines,
    optionsPreflightLine,
    managementPolicyOperations: coverage.managementPolicyOperations as number,
    publishedResponseVariants: coverage.publishedResponseVariants as number,
    responseSourceFile: "src/server/authz/pipeline.ts",
    policySourceFile: "src/server/authz/policies/management.ts",
  };
}

function sourceResponseHints(
  route: RecordValue,
  operationId: string,
  centralIngress: CentralIngressContext,
): SourceResponseHint[] {
  const routeFile = requireString(route.sourceFile, `${operationId}.sourceFile`);
  const routePath = requireString(route.routeTemplate, `${operationId}.routeTemplate`);
  const imports = requireArray(route.resolvedImports, `${operationId}.resolvedImports`).map((value, index) =>
    requireString(value, `${operationId}.resolvedImports[${index}]`));
  const importSet = new Set(imports);
  const hints: SourceResponseHint[] = [];
  const addHandler = (statusCode: string, sourceFiles: string[], contentSourceFile: string, mediaType: string, body?: "empty"): void => {
    for (const file of sourceFiles) {
      if (file !== routeFile && !importSet.has(file)) throw new Error(`${operationId} response hint source is outside the pinned handler closure: ${file}`);
    }
    hints.push({ statusCode, sourceFiles: [...new Set(sourceFiles)].sort(compareText), mediaType, contentSourceFile, ...(body === undefined ? {} : { body }) });
  };
  const addFramework = (statusCode: string, sourceFiles: string[], contentSourceFile: string, mediaType: string): void => {
    for (const file of sourceFiles) {
      if (!centralIngress.frameworkSourcesSet.has(file)) throw new Error(`${operationId} framework response witness is outside the pinned framework context: ${file}`);
    }
    if (!centralIngress.frameworkSourcesSet.has(contentSourceFile)) {
      throw new Error(`${operationId} framework response content source is outside the pinned framework context: ${contentSourceFile}`);
    }
    hints.push({ statusCode, sourceFiles: [...new Set(sourceFiles)].sort(compareText), mediaType, contentSourceFile });
  };

  const method = operationId.slice(0, operationId.indexOf(" "));
  const authFile = "src/lib/api/requireManagementAuth.ts";
  const jsonResponseFile = "src/lib/api/errorResponse.ts";
  const retirementFile = "src/lib/providers/chatgptWebRetirementResponse.ts";
  for (const [index, value] of requireArray(route.responseHints, `${routeFile}.responseHints; refresh the pinned source manifest`).entries()) {
    const hint = requireRecord(value, `${routeFile}.responseHints[${index}]`);
    assertKeys(hint, `${routeFile}.responseHints[${index}]`, ["method", "statusCode", "mediaType", "sourceFile"], ["body"]);
    if (!METHODS.includes(hint.method as Method)) throw new Error(`${routeFile} has an invalid source response method`);
    const statusCode = requireString(hint.statusCode, `${routeFile}.responseHints[${index}].statusCode`);
    const mediaType = requireString(hint.mediaType, `${routeFile}.responseHints[${index}].mediaType`);
    const sourceFile = requireString(hint.sourceFile, `${routeFile}.responseHints[${index}].sourceFile`);
    if (!/^[2-5][0-9]{2}$/.test(statusCode) || !/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(mediaType)) throw new Error(`${routeFile} has malformed source response metadata`);
    if (hint.body !== undefined && (hint.body !== "empty" || hint.method !== "HEAD" || sourceFile === authFile || sourceFile === retirementFile)) throw new Error(`${routeFile} has invalid empty response evidence`);
    if (hint.method !== method) continue;
    if (sourceFile === authFile) {
      if (!["401", "403", "503"].includes(statusCode) || mediaType !== "application/json") throw new Error(`${operationId} has an unsupported management guard response hint`);
      addHandler(statusCode, [routeFile, authFile, jsonResponseFile], jsonResponseFile, mediaType);
    } else if (sourceFile === retirementFile) {
      if (statusCode !== "410" || mediaType !== "application/json") throw new Error(`${operationId} has an unsupported retirement guard response hint`);
      addHandler(statusCode, [routeFile, retirementFile], retirementFile, mediaType);
    } else addHandler(statusCode, [routeFile, sourceFile], sourceFile, mediaType, hint.body as "empty" | undefined);
  }

  const routeExports = requireArray(requireRecord(route.exports, `${routeFile}.exports`).resolved, `${routeFile}.exports.resolved`);
  const seenCentralHints = new Set<string>();
  const selectedCentralStatuses: string[] = [];
  for (const [index, value] of requireArray(route.centralResponseHints, `${routeFile}.centralResponseHints; refresh the pinned source manifest`).entries()) {
    const hint = requireRecord(value, `${routeFile}.centralResponseHints[${index}]`);
    assertKeys(hint, `${routeFile}.centralResponseHints[${index}]`, [
      "method", "statusCode", "mediaType", "sourceFile", "routePath", "routeClass",
      "authority", "responseSourceLine", "evidenceSourceFiles", "frameworkContextSha256", "frameworkSourcesSha256",
    ], ["policySourceFile", "policySourceLine", "pipelineKind"]);
    const hintMethod = requireString(hint.method, `${routeFile}.centralResponseHints[${index}].method`);
    if (!METHODS.includes(hintMethod as Method) || !routeExports.includes(hintMethod)) {
      throw new Error(`${routeFile} central response hint is not bound to an exported method`);
    }
    const statusCode = requireString(hint.statusCode, `${routeFile}.centralResponseHints[${index}].statusCode`);
    const mediaType = requireString(hint.mediaType, `${routeFile}.centralResponseHints[${index}].mediaType`);
    const sourceFile = requireString(hint.sourceFile, `${routeFile}.centralResponseHints[${index}].sourceFile`);
    const policySourceFile = hint.policySourceFile;
    const evidenceSourceFiles = stringList(hint.evidenceSourceFiles, `${routeFile}.centralResponseHints[${index}].evidenceSourceFiles`, true);
    const routeHintPath = requireString(hint.routePath, `${routeFile}.centralResponseHints[${index}].routePath`);
    const pipeline = hint.authority === "pinned-framework-pipeline";
    const kind = hint.pipelineKind;
    // These exits precede all route policies; routeClass is descriptive only,
    // not proof of classification or of exclusive response shapes.
    const validPipeline = pipeline && (kind === "draining" || kind === "ip-deny")
      && hintMethod !== "HEAD" && hintMethod !== "OPTIONS"
      && ["PUBLIC", "MANAGEMENT", "CLIENT_API"].includes(String(hint.routeClass))
      && statusCode === (kind === "draining" ? "503" : "403")
      && hint.responseSourceLine === centralIngress.pipelineResponseLines.get(kind)
      && hint.policySourceFile === undefined && hint.policySourceLine === undefined
      && /^\/api\/[A-Za-z0-9._~-]+(?:\/[A-Za-z0-9._~-]+)*$/.test(routePath)
      && !routePath.split("/").some(segment => segment === "." || segment === "..");
    const validPolicy = hint.authority === centralIngress.authority && hint.routeClass === "MANAGEMENT"
      && policySourceFile === centralIngress.policySourceFile && hint.pipelineKind === undefined
      && centralIngress.policyResponseStatuses.has(statusCode)
      && hint.policySourceLine === centralIngress.policyResponseLines.get(statusCode)
      && hint.responseSourceLine === centralIngress.responseSourceLine;
    if ((!validPipeline && !validPolicy) || sourceFile !== centralIngress.responseSourceFile
      || routeHintPath !== routePath || hint.frameworkContextSha256 !== centralIngress.frameworkContextSha256
      || hint.frameworkSourcesSha256 !== centralIngress.frameworkSourcesSha256 || mediaType !== "application/json"
      || canonicalJson(toJson(evidenceSourceFiles, "central response witness files"))
        !== canonicalJson(toJson(centralIngress.frameworkSources, "pinned central framework source files"))) {
      throw new Error(`${operationId} central response hint is not source-bound to the pinned framework`);
    }
    const identity = `${hintMethod}\0${statusCode}\0${hint.authority}`;
    if (seenCentralHints.has(identity)) throw new Error(`${operationId} has a duplicate central response status hint`);
    seenCentralHints.add(identity);
    if (hintMethod === method) {
      if (validPolicy) selectedCentralStatuses.push(statusCode);
      addFramework(statusCode, evidenceSourceFiles, sourceFile, mediaType);
      if (validPipeline) hints[hints.length - 1]!.pipelineKind = kind as "draining" | "ip-deny";
    }
  }
  if (selectedCentralStatuses.length > 0) {
    const actual = [...new Set(selectedCentralStatuses)].sort((left, right) => Number(left) - Number(right));
    const expected = [...centralIngress.policyResponseStatuses].sort((left, right) => Number(left) - Number(right));
    if (canonicalJson(toJson(actual, `${operationId}.centralResponseHints.statuses`))
      !== canonicalJson(toJson(expected, "pinned management policy response statuses"))) {
      throw new Error(`${operationId} central response hints omit or add a pinned management policy response variant`);
    }
  }
  return hints;
}
function validateCentralResponseHintCoverage(
  routes: readonly RecordValue[],
  centralIngress: CentralIngressContext,
): void {
  const variants = new Map<string, Set<string>>();
  const policyOperations = new Set<string>();
  let variantCount = 0;
  for (const [routeIndex, route] of routes.entries()) {
    const routeFile = requireString(route.sourceFile, `routeFiles[${routeIndex}].sourceFile`);
    const routePath = requireString(route.routeTemplate, `${routeFile}.routeTemplate`);
    for (const value of requireArray(route.centralResponseHints, `${routeFile}.centralResponseHints`)) {
      const hint = requireRecord(value, `${routeFile}.centralResponseHints`);
      const method = requireString(hint.method, "central hint method");
      const status = requireString(hint.statusCode, "central hint status");
      if (hint.routePath !== routePath) throw new Error(`${routeFile} central hint has a different route`);
      const operation = `${method}\0${routePath}`;
      const authority = requireString(hint.authority, "central hint authority");
      const key = `${operation}\0${authority}`;
      const statuses = variants.get(key) ?? new Set<string>();
      if (statuses.has(status)) throw new Error(`${routeFile} has a duplicate central response witness`);
      statuses.add(status);
      variants.set(key, statuses);
      if (authority === "pinned-framework-management-policy") policyOperations.add(operation);
      variantCount++;
    }
  }
  for (const [key, statuses] of variants) {
    const expected = key.endsWith("\0pinned-framework-pipeline") ? ["403", "503"]
      : [...centralIngress.policyResponseStatuses].sort((left, right) => Number(left) - Number(right));
    if (canonicalJson(toJson([...statuses].sort(), "central statuses")) !== canonicalJson(toJson(expected, "expected central statuses"))) {
      throw new Error(`${key} central response witnesses are incomplete`);
    }
  }
  for (const route of routes) {
    const path = requireString(route.routeTemplate, "route template");
    if (!path.startsWith("/api/") || /[{*]/.test(path)) continue;
    const exports = requireArray(requireRecord(route.exports, "route exports").resolved, "resolved exports");
    for (const method of exports) {
      if (typeof method !== "string" || !METHODS.includes(method as Method) || method === "HEAD" || method === "OPTIONS") continue;
      if (!variants.has(`${method}\0${path}\0pinned-framework-pipeline`)) {
        throw new Error(`${method} ${path} is missing canonical pipeline response witnesses`);
      }
    }
  }
  if (variantCount !== centralIngress.publishedResponseVariants || policyOperations.size !== centralIngress.managementPolicyOperations) {
    throw new Error("central response hint coverage counts differ from the pinned manifest report");
  }
}


export function responseFor(spec: RecordValue | null, operationId: string, sourceHints: SourceResponseHint[]): Json {
  const variants: SourceResponseVariant[] = [];
  if (spec) {
    const responses = requireRecord(spec.responses, `${operationId}.responses`);
    if (Object.keys(responses).length === 0) throw new Error(`${operationId} has no response status`);
    for (const [statusCode, rawResponse] of Object.entries(responses).sort(([left], [right]) => {
      if (left === "default") return 1;
      if (right === "default") return -1;
      return compareText(left, right);
    })) {
      if (statusCode !== "default" && !/^[1-5](?:\d{2}|XX)$/.test(statusCode)) {
        throw new Error(`${operationId} has unsupported response status key ${statusCode}`);
      }
      const response = requireRecord(rawResponse, `${operationId}.responses.${statusCode}`);
      const content = response.content === undefined ? {} : requireRecord(response.content, `${operationId}.responses.${statusCode}.content`);
      const contentVariants = Object.entries(content).sort(([left], [right]) => compareText(left, right)).map(([mediaType, rawMedia]) => {
        const media = requireRecord(rawMedia, `${operationId}.responses.${statusCode}.content.${mediaType}`);
        return {
          mediaType,
          schema: media.schema === undefined ? null : convertSchema(media.schema, `${operationId}.responses.${statusCode}.${mediaType}.schema`),
        };
      });
      const headers = response.headers === undefined ? {} : requireRecord(response.headers, `${operationId}.responses.${statusCode}.headers`);
      const projectedHeaders: Record<string, Json> = {};
      for (const [name, rawHeader] of Object.entries(headers)) {
        const header = requireRecord(rawHeader, `${operationId}.responses.${statusCode}.headers.${name}`);
        projectedHeaders[name] = {
          required: header.required === true,
          schema: header.schema === undefined ? null : convertSchema(header.schema, `${operationId}.responses.${statusCode}.headers.${name}.schema`),
        };
      }
      variants.push({ statusCode, content: contentVariants, headers: projectedHeaders });
    }
  }

  for (const hint of sourceHints) {
    let variant = variants.find(value => value.statusCode === hint.statusCode);
    if (!variant) {
      variant = { statusCode: hint.statusCode, content: [], headers: {} };
      variants.push(variant);
    }
    const sourceFiles = new Set<string>(variant.sourceFiles === undefined
      ? []
      : stringList(variant.sourceFiles, `${operationId}.response.${hint.statusCode}.sourceFiles`));
    for (const file of hint.sourceFiles) sourceFiles.add(file);
    variant.sourceFiles = [...sourceFiles].sort(compareText);
    const content = requireArray(variant.content, `${operationId}.response.${hint.statusCode}.content`);
    const documentedContent = content.find(item => isRecord(item) && item.mediaType === hint.mediaType);
    if (!documentedContent) {
      content.push({ mediaType: hint.mediaType, schema: null, sourceFile: hint.contentSourceFile });
    }
  }
  for (const variant of variants) {
    const matching = sourceHints.filter(hint => hint.statusCode === variant.statusCode);
    if (matching.length > 0 && matching.every(hint => hint.body === "empty")) variant.body = "empty";
  }
  variants.sort((left, right) => {
    if (left.statusCode === "default") return 1;
    if (right.statusCode === "default") return -1;
    return compareText(String(left.statusCode), String(right.statusCode));
  });

  const successfulContent = variants.filter(variant => /^2(?:\d{2}|XX)$/.test(String(variant.statusCode)))
    .flatMap(variant => requireArray(variant.content, `${operationId}.response.content`));
  const successfulMediaTypes = [...new Set(successfulContent.map(content => requireString(requireRecord(content, "response content").mediaType, "response media type")))];
  const successfulSchemas = successfulContent.map(content => requireRecord(content, "response content").schema).filter((schema): schema is Json => schema !== null);
  const schema = successfulContent.some(content => requireRecord(content, "response content").schema === null)
    ? null
    : successfulSchemas.length === 0 ? null : successfulSchemas.length === 1 ? successfulSchemas[0]! : { anyOf: successfulSchemas };
  return {
    statusCodes: variants.map(variant => variant.statusCode),
    mediaType: successfulMediaTypes.length === 1 ? successfulMediaTypes[0]! : null,
    schema,
    variants,
  };
}

function specificationFor(manifest: RecordValue, method: Method, path: string): RecordValue | null {
  const openapi = requireRecord(manifest.openapi, "manifest.openapi");
  const operations = requireArray(openapi.operations, "manifest.openapi.operations").map((operation, index) => requireRecord(operation, `OpenAPI operation ${index}`));
  const exact = operations.filter(operation => operation.method === method && operation.path === path);
  if (exact.length > 1) throw new Error(`duplicate OpenAPI operation ${method} ${path}`);
  if (exact.length === 1) return requireRecord(resolveReferences(exact[0], openapi), `OpenAPI ${method} ${path}`);
  const shapedPath = path.replace(/\*[^/]+|\{[^}]+\}/g, "{}");
  const shaped = operations.filter(operation => operation.method === method && String(operation.path).replace(/\*[^/]+|\{[^}]+\}/g, "{}") === shapedPath);
  if (shaped.length > 1) throw new Error(`ambiguous OpenAPI path match for ${method} ${path}`);
  return shaped.length === 1 ? requireRecord(resolveReferences(shaped[0], openapi), `OpenAPI ${method} ${path}`) : null;
}

function securityAlternatives(manifest: RecordValue, spec: RecordValue | null, operationId: string): Json[] {
  const openapi = requireRecord(manifest.openapi, "manifest.openapi");
  const raw = spec && Object.prototype.hasOwnProperty.call(spec, "security") ? spec.security : openapi.security ?? [];
  const alternatives = requireArray(raw, `${operationId}.security`);
  const components = requireRecord(openapi.components, "manifest.openapi.components");
  const schemes = components.securitySchemes === undefined ? {} : requireRecord(components.securitySchemes, "OpenAPI security schemes");
  return alternatives.map((entry, index) => {
    const requirements = requireRecord(entry, `${operationId}.security[${index}]`);
    return Object.entries(requirements).sort(([left], [right]) => compareText(left, right)).map(([name, rawScopes]) => {
      const scopes = requireArray(rawScopes, `${operationId}.security.${name}`);
      if (scopes.some(scope => typeof scope !== "string")) throw new Error(`${operationId}.security.${name} scopes must be strings`);
      const schemeValue = schemes[name];
      if (schemeValue === undefined) {
        return { name, scopes: [...scopes] as string[], type: null, scheme: null, in: null, parameterName: null, unresolved: true };
      }
      const scheme = requireRecord(resolveReferences(schemeValue, openapi), `OpenAPI security scheme ${name}`);
      return {
        name,
        scopes: [...scopes] as string[],
        type: scheme.type === undefined ? null : toJson(scheme.type, `${name}.type`),
        scheme: scheme.scheme === undefined ? null : toJson(scheme.scheme, `${name}.scheme`),
        in: scheme.in === undefined ? null : toJson(scheme.in, `${name}.in`),
        parameterName: scheme.name === undefined ? null : toJson(scheme.name, `${name}.name`),
        unresolved: false,
      };
    });
  });
}

function discrepancies(path: string, spec: RecordValue | null, sourcePathSchemaMissing = false): Json[] {
  const result: Json[] = !spec
    ? [{ code: "undocumented-source-operation", authority: "source", detail: "Exported handler method is absent from the pinned OpenAPI specification; request/response behavior remains unqualified." }]
    : spec.path === path ? [] : [{
      code: "spec-path-parameter-name-mismatch",
      authority: "source",
      detail: `OpenAPI path ${String(spec.path)} uses different parameter names; source route parameter names define the dispatch path.`,
    }];
  if (path === "/api/system/version" && spec) result.push({
    code: "spec-annotation-flow-mapping-typo",
    authority: "source",
    detail: "Pinned OpenAPI news.description contains an unquoted comma parsed as an extra null key. Only the exact commit and document digest receive the reviewed annotation repair; no response type or behavior is inferred.",
  });
  if (sourcePathSchemaMissing) result.push({
    code: "spec-path-parameter-missing-schema",
    authority: "source",
    detail: "The matched OpenAPI path omits a referenced parameter schema; the Next route declares a required single-segment string parameter, which is retained as a source-derived constraint.",
  });
  return result;
}

type SideEffect = "read" | "unknown" | "mutation" | "secret" | "lifecycle" | "destructive";
type EvidenceBinding = {
  requestSchemaSha256: string;
  authSha256: string;
  sideEffect: SideEffect;
  responseProjectionSha256: string;
  operationSemanticsSha256: string;
  routeImportsSha256: string;
  frameworkContextSha256: string;
  mutationSafetySha256: string;
  sourceDerivation?: { record: string; sha256: string };
  effectiveTreeSha256?: string;
  databaseInitializationRequired?: true;
};

function eligibilityRecords(): Map<string, RecordValue> {
  const root = requireRecord(JSON.parse(readFileSync(eligibilityPath, "utf8")) as unknown, "release eligibility");
  assertKeys(root, "release eligibility", ["$schema", "schemaVersion", "recordKind", "release", "default", "operations", "history"], ["sourceDerivation", "effectiveTreeSha256"]);
  if (root.schemaVersion !== 3 || root.recordKind !== "omniroute-release-eligibility") throw new Error("release eligibility identity/version is unsupported");
  const expectedRelease = requireRecord(requireRecord(readRouteSources(manifestPath), "route source manifest").release, "manifest.release");
  const release = requireRecord(root.release, "release eligibility.release");
  assertKeys(release, "release eligibility.release", ["repository", "tag", "commit"]);
  if (release.repository !== expectedRelease.repository || release.tag !== expectedRelease.tag || release.commit !== expectedRelease.commit) {
    throw new Error("release eligibility pin does not match the route-source manifest");
  }
  const sourceManifest = requireRecord(readRouteSources(manifestPath), "route source manifest");
  if (canonicalJson(toJson(root.sourceDerivation ?? null, "eligibility derivation")) !== canonicalJson(toJson(sourceManifest.sourceDerivation ?? null, "manifest derivation"))
    || root.effectiveTreeSha256 !== sourceManifest.effectiveTreeSha256) throw new Error("release eligibility effective source mismatch");
  const defaultStatus = requireRecord(root.default, "release eligibility.default");
  assertKeys(defaultStatus, "release eligibility.default", ["status", "reason"]);
  if (defaultStatus.status !== "unavailable") throw new Error("release eligibility default must fail closed");
  requireString(defaultStatus.reason, "release eligibility.default.reason");
  requireArray(root.history, "release eligibility.history");
  const records = requireArray(root.operations, "release eligibility.operations");
  const result = new Map<string, RecordValue>();
  for (const value of records) {
    const record = requireRecord(value, "eligibility record");
    assertKeys(record, "eligibility record", ["operationId", "status", "reason", "source", "contract", "binding", "test", "evidence"], ["ingressEvidence", "lifecycleEvidence", "effectEvidence", "nativeEvidence", "a2aEvidence", "executionEvidence"]);
    const operationId = requireString(record.operationId, "eligibility operationId");
    if (result.has(operationId)) throw new Error(`duplicate eligibility record ${operationId}`);
    if (record.status !== "verified") throw new Error(`eligibility entries must be verified or omitted: ${operationId}`);
    requireString(record.reason, `${operationId}.eligibility.reason`);
    const source = requireRecord(record.source, `${operationId}.eligibility.source`);
    assertKeys(source, `${operationId}.eligibility.source`, ["file", "sha256", "gitBlobSha"]);
    const binding = requireRecord(record.binding, `${operationId}.eligibility.binding`);
    assertKeys(binding, `${operationId}.eligibility.binding`, ["requestSchemaSha256", "authSha256", "sideEffect", "responseProjectionSha256", "operationSemanticsSha256", "routeImportsSha256", "frameworkContextSha256", "mutationSafetySha256"], ["sourceDerivation", "effectiveTreeSha256", "databaseInitializationRequired"]);
    const test = requireRecord(record.test, `${operationId}.eligibility.test`);
    assertKeys(test, `${operationId}.eligibility.test`, ["id", "observedOutcome", "caseSha256", "outcomeSha256"]);
    const evidence = requireArray(record.evidence, `${operationId}.eligibility.evidence`);
    if (evidence.length === 0) throw new Error(`${operationId}.eligibility.evidence is empty`);
    result.set(operationId, record);
  }
  return result;
}

const OPERATION_CONTRACT_FIELDS = [
  "request", "auth", "response", "secrets", "sideEffect", "pagination",
  "streaming", "confirmation", "retry", "reconciliation", "mutationSafety",
] as const;

function contractFromOperation(operation: RecordValue): RecordValue {
  return Object.fromEntries(OPERATION_CONTRACT_FIELDS.map(field => [field, operation[field]]));
}

function bindingFor(operation: RecordValue, route: RecordValue, frameworkContextSha256: string, manifest: RecordValue): EvidenceBinding {
  const contract = toJson(contractFromOperation(operation), `${String(operation.operationId)}.contract`);
  return {
    requestSchemaSha256: sha256(canonicalJson(toJson(operation.request, "operation.request"))),
    authSha256: sha256(canonicalJson(toJson(operation.auth, "operation.auth"))),
    sideEffect: requireString(operation.sideEffect, "operation.sideEffect") as SideEffect,
    responseProjectionSha256: sha256(canonicalJson(toJson(operation.response, "operation.response"))),
    operationSemanticsSha256: sha256(canonicalJson(contract)),
    routeImportsSha256: requireString(route.resolvedImportsSha256, `${String(route.sourceFile)}.resolvedImportsSha256`),
    frameworkContextSha256,
    ...effectiveSourceBinding(manifest),
    ...(operation.operationId === "GET /api/admin/concurrency" || operation.operationId === "GET /api/analytics/auto-routing" || operation.operationId === "GET /api/analytics/diversity" || operation.operationId === "GET /api/admin/proxy-pool-visibility" || operation.operationId === "GET /api/a2a/status" || operation.operationId === "GET /api/a2a/tasks/history" || operation.operationId === "GET /api/auth/status" || operation.operationId === "GET /api/auth/mfa/status" || operation.operationId === "GET /api/auth/sso/config" || operation.operationId === "GET /api/settings/require-login" || requireArray(route.resolvedImports, "route.resolvedImports").includes("src/lib/db/core.ts") ? { databaseInitializationRequired: true as const } : {}),
    mutationSafetySha256: sha256(canonicalJson(toJson(operation.mutationSafety, "operation.mutationSafety"))),
  };
}

function effectiveSourceBinding(manifest: RecordValue): Pick<EvidenceBinding, "sourceDerivation" | "effectiveTreeSha256"> {
  if (manifest.sourceDerivation === undefined) {
    if (manifest.effectiveTreeSha256 !== undefined) throw new Error("Official source cannot declare a derived tree");
    return {};
  }
  const derivation = requireRecord(manifest.sourceDerivation, "manifest.sourceDerivation");
  assertKeys(derivation, "manifest.sourceDerivation", ["record", "sha256"]);
  const record = requireString(derivation.record, "manifest.sourceDerivation.record");
  const digest = requireString(derivation.sha256, "manifest.sourceDerivation.sha256");
  const tree = requireString(manifest.effectiveTreeSha256, "manifest.effectiveTreeSha256");
  if (record !== "provenance/derivations/omniroute-3.8.54-startup/manifest.json" || !/^[a-f0-9]{64}$/.test(digest) || !/^[a-f0-9]{64}$/.test(tree)) throw new Error("Invalid effective source identity");
  return { sourceDerivation: { record, sha256: digest }, effectiveTreeSha256: tree };
}

export type OperationEvidenceBinding = EvidenceBinding & {
  handlerSha256: string;
  handlerGitBlobSha: string;
  sideEffectSha256: string;
};

function outcomeBindingFor(route: RecordValue, binding: EvidenceBinding): OperationEvidenceBinding {
  return {
    handlerSha256: requireString(route.sha256, `${String(route.sourceFile)}.sha256`),
    handlerGitBlobSha: requireString(route.gitBlobSha, `${String(route.sourceFile)}.gitBlobSha`),
    ...binding,
    sideEffectSha256: sha256(canonicalJson(toJson(binding.sideEffect, "sideEffect classification"))),
  };
}

/** Retained collector output is trusted only after an authorized signed review commit. */
export function validateAcpNativeEvidence(value: unknown, binding: EvidenceBinding): void {
  const label = "ACP native evidence";
  const reference = requireRecord(value, label);
  assertKeys(reference, label, ["artifact", "sha256"]);
  const digest = requireString(reference.sha256, `${label}.sha256`);
  const artifact = requireString(reference.artifact, `${label}.artifact`);
  if (!/^[a-f0-9]{64}$/.test(digest) || artifact !== `provenance/qualification/native-acp-${digest}.json`) throw new Error(`${label} reference mismatch`);
  const file = resolve(packageRoot, artifact);
  const info = lstatSync(file);
  if (!info.isFile() || info.isSymbolicLink() || info.size > 1024 * 1024 || !realpathSync(file).startsWith(`${realpathSync(packageRoot)}${sep}`)) throw new Error(`${label} invalid file`);
  const bytes = readFileSync(file);
  if (createHash("sha256").update(bytes).digest("hex") !== digest) throw new Error(`${label} digest mismatch`);
  const proof = requireRecord(JSON.parse(bytes.toString("utf8")) as unknown, label);
  assertKeys(proof, label, ["schemaVersion", "kind", "repository", "runId", "attempt", "sourceRevision", "inputs", "results"]);
  if (proof.schemaVersion !== 1 || proof.kind !== "native-acp-actions-proof" || proof.repository !== GITHUB_REPOSITORY || typeof proof.runId !== "string" || !/^[1-9][0-9]{0,18}$/.test(proof.runId) || proof.attempt !== 1 || typeof proof.sourceRevision !== "string" || !/^[a-f0-9]{40}$/.test(proof.sourceRevision)) throw new Error(`${label} identity mismatch`);
  const gitEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
  gitEnv.GIT_CONFIG_NOSYSTEM = "1";
  gitEnv.GIT_CONFIG_GLOBAL = process.platform === "win32" ? "NUL" : "/dev/null";
  const git = (...args: string[]) => execFileSync("git", args, { cwd: packageRoot, env: gitEnv, encoding: "utf8", timeout: 120_000, maxBuffer: 1024 * 1024 });
  const commits = git("rev-list", "--reverse", "HEAD", "--", artifact).trim().split("\n");
  if (commits.length !== 1 || !/^[a-f0-9]{40}$/.test(commits[0]!)) throw new Error(`${label} must have one signed retention commit`);
  const review = commits[0]!;
  git("merge-base", "--is-ancestor", proof.sourceRevision, review);
  if (!Buffer.from(git("show", `${review}:${artifact}`), "utf8").equals(bytes)) throw new Error(`${label} retained blob mismatch`);
  const home = mkdtempSync(resolve(tmpdir(), "acp-review-"));
  try {
    const env = { ...gitEnv, GNUPGHOME: home };
    execFileSync("gpg", ["--batch", "--no-options", "--import", resolve(packageRoot, ".github/crux-experts-release-signing-key.asc")], { env, stdio: "ignore", timeout: 120_000 });
    for (const revision of [proof.sourceRevision, review]) {
      const result = spawnSync("git", ["-c", "gpg.program=gpg", "verify-commit", "--raw", revision], { cwd: packageRoot, env, encoding: "utf8", timeout: 120_000, maxBuffer: 1024 * 1024 });
      const signers = [...(result.stderr ?? "").matchAll(/^\[GNUPG:\] VALIDSIG ([A-F0-9]{40})\b/gm)];
      if (result.status !== 0 || signers.length !== 1 || signers[0]![1] !== "AF7968466B5B39C5E928FEFE716342D3EFBA5522") throw new Error(`${label} signature verification failed`);
    }
  } finally { rmSync(home, { recursive: true, force: true }); }
  const hashFile = (path: string) => createHash("sha256").update(readFileSync(resolve(packageRoot, path))).digest("hex");
  const inputs = requireRecord(proof.inputs, `${label}.inputs`);
  if (!binding.databaseInitializationRequired || !binding.sourceDerivation || !binding.effectiveTreeSha256) throw new Error(`${label} requires derived database source`);
  const verifiedSource = verifyQualificationSource(packageRoot);
  if (canonicalJson(toJson(verifiedSource.derivation, label)) !== canonicalJson(toJson(binding.sourceDerivation, label)) || verifiedSource.treeSha256 !== binding.effectiveTreeSha256) throw new Error(`${label} effective source mismatch`);
  const expected = { caseSha256: testCaseSourceHash("test/admin-acp-agents.test.ts", proof.sourceRevision), lockfileSha256: hashFile("bun.lock"), packageSha256: hashFile("package.json"), compilerPackageSha256: hashFile("node_modules/typescript/package.json"), compilerSha256: hashFile("node_modules/typescript/lib/typescript.js"), compilerVersion: ts.version, workflowSha256: hashFile(".github/workflows/windows-input-diagnostic.yml"), upstreamManifestSha256: hashFile("provenance/upstreams.json"), sourceManifestSha256: hashFile("provenance/route-sources.json"), fixtureSha256: hashFile("test/fixtures/acp-agents.fixture.ts"), testSha256: hashFile("test/admin-acp-agents.test.ts"), sourceDerivation: binding.sourceDerivation, effectiveTreeSha256: binding.effectiveTreeSha256 };
  if (canonicalJson(toJson(inputs, label)) !== canonicalJson(toJson(expected, label))) throw new Error(`${label} current input mismatch`);
  validateAcpNativeResults(proof.results);
}

/** Validate the collector's retained stage projection, independently of trust provenance. */
export function validateAcpNativeResults(value: unknown): void {
  const label = "ACP native evidence";
  const results = requireArray(value, `${label}.results`);
  if (results.length !== 2) throw new Error(`${label} requires both targets`);
  const ids = new Set<number>();
  for (const [index, target] of ["windows-x64", "windows-arm64"].entries()) {
    const result = requireRecord(results[index], `${label}.${target}`);
    assertKeys(result, label, ["target", "artifactId", "archiveSha256", "receiptSha256", "stageSha256", "stage"]);
    if (result.target !== target || !Number.isSafeInteger(result.artifactId) || (result.artifactId as number) <= 0 || ids.has(result.artifactId as number) || [result.archiveSha256, result.receiptSha256, result.stageSha256].some(hash => typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash))) throw new Error(`${label} target mismatch`);
    ids.add(result.artifactId as number);
    const expectedStage = { stage: "cleanup", category: "passed", recordCount: 3, outcomeCount: 3, environmentMatches: true, unknownEnvironmentCount: 0, sentinelAssertionPassed: true, outcomes: { success: { status: 0, code: "none", signal: "none", stdout: "success", error: "none" }, failure: { status: 17, code: "none", signal: "none", stdout: "failure", error: "other" }, stall: { status: null, code: "ETIMEDOUT", signal: "SIGKILL", stdout: "empty", error: "timeout" } } };
    if (canonicalJson(toJson(result.stage, label)) !== canonicalJson(toJson(expectedStage, label))) throw new Error(`${label} stage mismatch`);
  }
}

export function validateConcurrencyContract(value: unknown): void {
  const c = requireRecord(value, "concurrency contract"), request = requireRecord(c.request, "concurrency request"), auth = requireRecord(c.auth, "concurrency auth"), response = requireRecord(c.response, "concurrency response"), safety = requireRecord(c.mutationSafety, "concurrency safety");
  const same = (a: unknown, b: unknown) => canonicalJson(toJson(a, "concurrency contract")) === canonicalJson(toJson(b, "concurrency contract"));
  const empty = { type: "object", properties: {}, additionalProperties: false };
  const map = { ...empty, maxProperties: 10000 };
  const view = { type: "object", properties: { rateLimits: map, comboQueues: map, semaphores: map }, required: ["rateLimits", "comboQueues", "semaphores"], additionalProperties: false };
  const policy = { status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: false, handlerGuard: "requireManagementAuth", bootstrap: "none", alternatives: [{ kind: "management-api-key", anyOf: ["manage", "admin"] }, { kind: "dashboard-session" }, { kind: "auth-disabled", when: "central-and-handler-auth-not-required" }, { kind: "oma-access-token", minimumScope: requiredOmaScope("GET", "/api/admin/concurrency") }, { kind: "trusted-local", loopbackOnly: true }] };
  const success = requireArray(response.variants, "concurrency variants").filter(item => isRecord(item) && item.statusCode === "200");
  if (!same(request.pathSchema, empty) || !same(request.querySchema, empty) || !same(request.pathParameters, []) || !same(request.parameters, []) || request.body !== null || !same(c.secrets, { inputFields: [], outputFields: ["timestamp"] }) || !same(c.pagination, { mode: "none", parameters: [] }) || !same(c.streaming, { mode: "json", framing: "application/json" }) || success.length !== 1 || !same(requireRecord(success[0], "concurrency success").content, [{ mediaType: "application/json", schema: view, sourceFile: "src/app/api/admin/concurrency/route.ts" }])) throw new Error("concurrency request or response projection mismatch");
  if (c.sideEffect !== "lifecycle" || auth.domain !== "management" || !same(auth.sourcePolicy, policy) || requireRecord(c.confirmation, "concurrency confirmation").required !== true || !same(c.retry, { allowed: false, maxAttempts: 1, statusCodes: [] }) || c.reconciliation !== null || requireRecord(safety.preflight, "concurrency preflight").kind !== "not-applicable" || !same(safety.reconciliation, { kind: "unknown" }) || !same(safety.settlement, { responseComplete: { statusCodes: [] }, definiteRejection: null }) || response.mediaType !== "application/json" || !same(response.schema, view)) throw new Error("concurrency contract does not match source-bound lifecycle behavior");
}

export function validateAcpContract(value: unknown): void {
  const contract = requireRecord(value, "ACP contract");
  const same = (actual: unknown, expected: unknown) => canonicalJson(toJson(actual, "ACP contract")) === canonicalJson(toJson(expected, "ACP contract"));
  const auth = requireRecord(contract.auth, "ACP auth");
  const confirmation = requireRecord(contract.confirmation, "ACP confirmation");
  const safety = requireRecord(contract.mutationSafety, "ACP mutation safety");
  const preflight = requireRecord(safety.preflight, "ACP preflight");
  const response = requireRecord(contract.response, "ACP response");
  const count = { type: "integer", minimum: 0 };
  const view = { type: "object", properties: { agents: { type: "array", items: { type: "object", properties: { installed: { type: "boolean" }, isCustom: { type: "boolean" } }, required: ["installed", "isCustom"], additionalProperties: false } }, summary: { type: "object", properties: { total: count, installed: count, notFound: count, builtIn: count, custom: count }, required: ["total", "installed", "notFound", "builtIn", "custom"], additionalProperties: false } }, required: ["agents", "summary"], additionalProperties: false };
  if (contract.sideEffect !== "lifecycle" || auth.domain !== "management" || !same(auth.sourcePolicy, { status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: true, handlerGuard: "isAuthenticated", bootstrap: "none", alternatives: [{ kind: "management-api-key", anyOf: ["manage", "admin"] }, { kind: "dashboard-session" }, { kind: "auth-disabled", when: "central-and-handler-auth-not-required" }] }) || confirmation.required !== true || !same(contract.retry, { allowed: false, maxAttempts: 1, statusCodes: [] }) || contract.reconciliation !== null || preflight.kind !== "not-applicable" || !same(safety.reconciliation, { kind: "unknown" }) || !same(safety.settlement, { responseComplete: { statusCodes: [] }, definiteRejection: null }) || !same(response.schema, view)) throw new Error("ACP source contract safety mismatch");
}

export function validateAuthStatusContract(value: unknown): void {
  const contract = requireRecord(value, "auth status contract");
  const same = (actual: unknown, expected: unknown) => canonicalJson(toJson(actual, "auth status contract")) === canonicalJson(toJson(expected, "auth status contract"));
  const auth = requireRecord(contract.auth, "auth status auth");
  const confirmation = requireRecord(contract.confirmation, "auth status confirmation");
  const safety = requireRecord(contract.mutationSafety, "auth status mutation safety");
  const preflight = requireRecord(safety.preflight, "auth status preflight");
  const response = requireRecord(contract.response, "auth status response");
  const view = { type: "object", properties: { authenticated: { type: "boolean" } }, required: ["authenticated"], additionalProperties: false };
  if (contract.sideEffect !== "lifecycle" || auth.domain !== "public" || !same(auth.sourcePolicy, { status: "qualified", source: "omniroute-v3.8.54", routeClass: "public", alternatives: [{ kind: "anonymous" }], optionalSessionCookie: "dashboard-session" }) || confirmation.required !== true || !same(contract.retry, { allowed: false, maxAttempts: 1, statusCodes: [] }) || contract.reconciliation !== null || preflight.kind !== "not-applicable" || !same(safety.reconciliation, { kind: "unknown" }) || !same(safety.settlement, { responseComplete: { statusCodes: [] }, definiteRejection: null }) || response.mediaType !== "application/json" || !same(response.schema, view)) throw new Error("auth status contract does not match source-bound lifecycle behavior");
}

export function validateMfaStatusContract(value: unknown): void {
  const contract = requireRecord(value, "MFA status contract");
  const same = (actual: unknown, expected: unknown) => canonicalJson(toJson(actual, "MFA status contract")) === canonicalJson(toJson(expected, "MFA status contract"));
  const auth = requireRecord(contract.auth, "MFA status auth");
  const confirmation = requireRecord(contract.confirmation, "MFA status confirmation");
  const safety = requireRecord(contract.mutationSafety, "MFA status mutation safety");
  const response = requireRecord(contract.response, "MFA status response");
  const view = { type: "object", properties: { enabled: { type: "boolean" }, backupCodesRemaining: { type: "integer", minimum: 0 }, recoverySwitchSet: { type: "boolean" } }, required: ["enabled", "backupCodesRemaining", "recoverySwitchSet"], additionalProperties: false };
  const policy = { status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: false, handlerGuard: "requireManagementAuth", bootstrap: "none", alternatives: [{ kind: "management-api-key", anyOf: ["manage", "admin"] }, { kind: "dashboard-session" }, { kind: "auth-disabled", when: "central-and-handler-auth-not-required" }, { kind: "oma-access-token", minimumScope: "admin" }, { kind: "trusted-local", loopbackOnly: true }] };
  const preflight = requireRecord(safety.preflight, "MFA status preflight");
  if (contract.sideEffect !== "lifecycle" || auth.domain !== "management" || !same(auth.sourcePolicy, policy) || confirmation.required !== true || !same(contract.retry, { allowed: false, maxAttempts: 1, statusCodes: [] }) || contract.reconciliation !== null || preflight.kind !== "not-applicable" || !same(safety.reconciliation, { kind: "unknown" }) || !same(safety.settlement, { responseComplete: { statusCodes: [] }, definiteRejection: null }) || response.mediaType !== "application/json" || !same(response.schema, view)) throw new Error("MFA status contract does not match source-bound lifecycle behavior");
}
export function validateSsoConfigContract(value: unknown): void {
  const contract = requireRecord(value, "SSO config contract");
  const same = (a: unknown, b: unknown) => canonicalJson(toJson(a, "SSO config")) === canonicalJson(toJson(b, "SSO config"));
  const auth = requireRecord(contract.auth, "SSO auth"), safety = requireRecord(contract.mutationSafety, "SSO safety"), response = requireRecord(contract.response, "SSO response");
  const identifier = { type: "string", maxLength: 255, pattern: "^[A-Za-z0-9._-]*$" };
  const authority = { type: "string", maxLength: 512, pattern: "^(https://[A-Za-z0-9.-]+(?::[0-9]{1,5})?|http://(?:localhost|127\\.0\\.0\\.1|\\[::1\\])(?::[0-9]{1,5})?)$" };
  const uri = { type: "string", maxLength: 1024, pattern: "^(?:[A-Za-z][A-Za-z0-9+.-]*://[A-Za-z0-9._~:\\[\\]-]+(?:/[A-Za-z0-9._~:/-]*)?|[A-Za-z][A-Za-z0-9+.-]*:[A-Za-z0-9._~:/-]+|[A-Za-z0-9._-]+(?:/[A-Za-z0-9._~-]+)*)$" };
  const view = { type: "object", properties: { enabled: { type: "boolean" }, authorityHost: authority, tenantId: identifier, clientId: identifier, audience: uri, issuer: uri, scope: uri }, required: ["enabled"], additionalProperties: false };
  const request = requireRecord(contract.request, "SSO request");
  const empty = { type: "object", properties: {}, additionalProperties: false };
  const success = requireArray(response.variants, "SSO response variants").filter(item => isRecord(item) && item.statusCode === "200");
  if (!same(request.pathSchema, empty) || !same(request.querySchema, empty) || !same(request.pathParameters, []) || !same(request.parameters, []) || request.body !== null || !same(contract.secrets, { inputFields: [], outputFields: ["graphClientSecret", "groupMappings", "defaultKeyGroupId"] }) || !same(contract.pagination, { mode: "none", parameters: [] }) || !same(contract.streaming, { mode: "json", framing: "application/json" }) || success.length !== 1 || !same(requireRecord(success[0], "SSO success").content, [{ mediaType: "application/json", schema: view, sourceFile: "src/app/api/auth/sso/config/route.ts" }])) throw new Error("SSO request or success projection mismatch");
  if (contract.sideEffect !== "lifecycle" || auth.domain !== "public" || !same(auth.sourcePolicy, { status: "qualified", source: "omniroute-v3.8.54", routeClass: "public", alternatives: [{ kind: "anonymous" }] }) || requireRecord(contract.confirmation, "SSO confirmation").required !== true || !same(contract.retry, { allowed: false, maxAttempts: 1, statusCodes: [] }) || contract.reconciliation !== null || requireRecord(safety.preflight, "SSO preflight").kind !== "not-applicable" || !same(safety.reconciliation, { kind: "unknown" }) || !same(safety.settlement, { responseComplete: { statusCodes: [] }, definiteRejection: null }) || response.mediaType !== "application/json" || !same(response.schema, view)) throw new Error("SSO config contract does not match source-bound lifecycle behavior");
}

export function validateRequireLoginContract(value: unknown): void {
  const contract = requireRecord(value, "require-login contract");
  const same = (a: unknown, b: unknown) => canonicalJson(toJson(a, "require-login contract")) === canonicalJson(toJson(b, "require-login contract"));
  const auth = requireRecord(contract.auth, "require-login auth"), request = requireRecord(contract.request, "require-login request"), response = requireRecord(contract.response, "require-login response"), safety = requireRecord(contract.mutationSafety, "require-login safety");
  const empty = { type: "object", properties: {}, additionalProperties: false };
  const boolean = { type: "boolean" };
  const view = { type: "object", properties: { authenticated: boolean, requireLogin: boolean, hasPassword: boolean, settingsUnavailable: { const: true, type: "boolean" }, setupComplete: boolean, oidcEnabled: boolean, oidcDisablePasswordLogin: boolean, nodeVersion: { type: "string", maxLength: 100, pattern: "^(?:v[0-9]+\\.[0-9]+\\.[0-9]+|bun-[0-9]+\\.[0-9]+\\.[0-9]+ \\(Node\\.js API [0-9]+\\.[0-9]+\\.[0-9]+\\))$" }, nodeCompatible: boolean }, required: ["authenticated", "requireLogin", "hasPassword", "setupComplete", "oidcEnabled", "oidcDisablePasswordLogin", "nodeVersion", "nodeCompatible"], additionalProperties: false };
  const success = requireArray(response.variants, "require-login response variants").filter(item => isRecord(item) && item.statusCode === "200");
  if (!same(request.pathSchema, empty) || !same(request.querySchema, empty) || !same(request.pathParameters, []) || !same(request.parameters, []) || request.body !== null || !same(contract.secrets, { inputFields: [], outputFields: ["password", "oidcClientSecret"] }) || !same(contract.pagination, { mode: "none", parameters: [] }) || !same(contract.streaming, { mode: "json", framing: "application/json" }) || success.length !== 1 || !same(requireRecord(success[0], "require-login success").content, [{ mediaType: "application/json", schema: view, sourceFile: "src/app/api/settings/require-login/route.ts" }])) throw new Error("require-login request or response projection mismatch");
  if (contract.sideEffect !== "lifecycle" || auth.domain !== "public" || !same(auth.sourcePolicy, { status: "qualified", source: "omniroute-v3.8.54", routeClass: "public", alternatives: [{ kind: "anonymous" }] }) || requireRecord(contract.confirmation, "require-login confirmation").required !== true || !same(contract.retry, { allowed: false, maxAttempts: 1, statusCodes: [] }) || contract.reconciliation !== null || requireRecord(safety.preflight, "require-login preflight").kind !== "not-applicable" || !same(safety.reconciliation, { kind: "unknown" }) || !same(safety.settlement, { responseComplete: { statusCodes: [] }, definiteRejection: null }) || response.mediaType !== "application/json" || !same(response.schema, view)) throw new Error("require-login contract does not match source-bound lifecycle behavior");
}

/** A2A status remains unavailable until independent ingress and native effects are joined. */
export function validateA2aStatusContract(value: unknown): void {
  const contract = requireRecord(value, "A2A status contract");
  const same = (a: unknown, b: unknown) => canonicalJson(toJson(a, "A2A status")) === canonicalJson(toJson(b, "A2A status"));
  const request = requireRecord(contract.request, "A2A request"), auth = requireRecord(contract.auth, "A2A auth"), response = requireRecord(contract.response, "A2A response"), safety = requireRecord(contract.mutationSafety, "A2A safety");
  const empty = { type: "object", properties: {}, additionalProperties: false };
  const count = { type: "integer", minimum: 0, maximum: Number.MAX_SAFE_INTEGER };
  const counts = { type: "object", properties: { submitted: count, working: count, completed: count, failed: count, cancelled: count }, required: ["submitted", "working", "completed", "failed", "cancelled"], additionalProperties: false };
  const tasks = { type: "object", properties: { counts, total: count, activeStreams: count }, required: ["counts", "total", "activeStreams"], additionalProperties: false };
  const agent = { type: "object", properties: { name: { type: "string", enum: ["OmniRoute AI Gateway"] }, version: { type: "string", maxLength: 128 } }, required: ["name", "version"], additionalProperties: true };
  const capabilities = { type: "object", properties: { streaming: { type: "boolean" }, pushNotifications: { type: "boolean" } }, required: ["streaming", "pushNotifications"], additionalProperties: true };
  const view = { type: "object", properties: { status: { type: "string", enum: ["ok", "disabled"] }, online: { type: "boolean" }, enabled: { type: "boolean" }, tasks, agent: { oneOf: [{ type: "null" }, agent] }, capabilities: { oneOf: [{ type: "null" }, capabilities] } }, required: ["status", "online", "enabled", "tasks", "agent", "capabilities"], additionalProperties: false };
  const policy = { status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: false, handlerGuard: "none", bootstrap: "none", alternatives: [{ kind: "auth-disabled", when: "central-and-handler-auth-not-required" }, { kind: "management-api-key", anyOf: ["manage", "admin"] }, { kind: "dashboard-session" }, { kind: "oma-access-token", minimumScope: "read" }] };
  const success = requireArray(response.variants, "A2A response variants").filter(item => isRecord(item) && item.statusCode === "200");
  if (!same(request.pathSchema, empty) || !same(request.querySchema, empty) || !same(request.pathParameters, []) || !same(request.parameters, []) || request.body !== null || !same(contract.secrets, { inputFields: [], outputFields: ["url", "description", "skills", "error", "lastTaskAt"] }) || !same(contract.pagination, { mode: "none", parameters: [] }) || !same(contract.streaming, { mode: "json", framing: "application/json" }) || success.length !== 1 || !same(requireRecord(success[0], "A2A success").content, [{ mediaType: "application/json", schema: view, sourceFile: "src/app/api/a2a/status/route.ts" }])) throw new Error("A2A request or response projection mismatch");
  if (contract.sideEffect !== "lifecycle" || auth.domain !== "management" || !same(auth.sourcePolicy, policy) || requireRecord(contract.confirmation, "A2A confirmation").required !== true || !same(contract.retry, { allowed: false, maxAttempts: 1, statusCodes: [] }) || contract.reconciliation !== null || requireRecord(safety.preflight, "A2A preflight").kind !== "not-applicable" || !same(safety.reconciliation, { kind: "unknown" }) || !same(safety.settlement, { responseComplete: { statusCodes: [] }, definiteRejection: null }) || response.mediaType !== "application/json" || !same(response.schema, view)) throw new Error("A2A contract does not match source-bound lifecycle behavior");
}

export function validateA2aHistoryContract(value: unknown): void {
  const c = requireRecord(value, "history contract"), request = requireRecord(c.request, "history request"), response = requireRecord(c.response, "history response"), auth = requireRecord(c.auth, "history auth"), safety = requireRecord(c.mutationSafety, "history safety");
  const same = (a: unknown, b: unknown) => canonicalJson(toJson(a, "history contract")) === canonicalJson(toJson(b, "history contract"));
  const datetime = { type: "string", format: "date-time", pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?Z$" };
  const properties = { from: datetime, to: datetime, skill: { type: "string", minLength: 1 }, state: { type: "string", enum: ["submitted", "working", "completed", "failed", "cancelled"] }, limit: { type: "integer", minimum: 1 }, offset: { type: "integer", minimum: 0 } };
  const params = Object.entries(properties).map(([name, schema]) => ({ name, in: "query", required: false, style: "form", explode: true, allowReserved: false, schema, inputAllowed: true, sourceFile: "src/app/api/a2a/tasks/history/route.ts" }));
  const item = { type: "object", properties: { id: { type: "string" }, state: { type: "string" }, skill: { type: ["string", "null"] }, createdAt: { type: "string" }, updatedAt: { type: "string" }, completedAt: { type: ["string", "null"] } }, required: ["id", "state", "skill", "createdAt", "updatedAt", "completedAt"], additionalProperties: false };
  const view = { type: "object", properties: { tasks: { type: "array", items: item }, total: { type: "integer", minimum: 0 }, limit: { type: "integer", minimum: 1, maximum: 500 }, offset: { type: "integer", minimum: 0 } }, required: ["tasks", "total", "limit", "offset"], additionalProperties: false };
  const success = requireArray(response.variants, "history variants").filter(v => isRecord(v) && v.statusCode === "200");
  if (!same(request.pathSchema, { type: "object", properties: {}, additionalProperties: false }) || !same(request.pathParameters, []) || !same(request.querySchema, { type: "object", properties, additionalProperties: false }) || !same(request.parameters, params) || request.body !== null || response.mediaType !== "application/json" || !same(response.schema, view) || success.length !== 1 || !same(requireRecord(success[0], "history success").content, [{ mediaType: "application/json", schema: view, sourceFile: "src/app/api/a2a/tasks/history/route.ts" }])) throw new Error("history request or projection mismatch");
  if (auth.domain !== "management" || requireRecord(auth.sourcePolicy, "history auth policy").handlerGuard !== "requireManagementAuth" || c.sideEffect !== "lifecycle" || !same(c.pagination, { mode: "offset", parameters: ["limit", "offset"] }) || !same(c.streaming, { mode: "json", framing: "application/json" }) || !same(c.secrets, { inputFields: [], outputFields: ["input_json", "output_json", "api_key_id", "message"] }) || requireRecord(c.confirmation, "history confirmation").required !== true || !same(c.retry, { allowed: false, maxAttempts: 1, statusCodes: [] }) || c.reconciliation !== null || requireRecord(safety.preflight, "history preflight").kind !== "not-applicable" || !same(safety.reconciliation, { kind: "unknown" }) || !same(safety.settlement, { responseComplete: { statusCodes: [] }, definiteRejection: null })) throw new Error("history security or lifecycle mismatch");
  const expectedPolicy = { status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: false, handlerGuard: "requireManagementAuth", bootstrap: "none", alternatives: [{ kind: "management-api-key", anyOf: ["manage", "admin"] }, { kind: "dashboard-session" }, { kind: "auth-disabled", when: "central-and-handler-auth-not-required" }, { kind: "oma-access-token", minimumScope: "read" }, { kind: "trusted-local", loopbackOnly: true }] };
  if (!same(auth.sourcePolicy, expectedPolicy)) throw new Error("history authorization policy mismatch");
}

export function validateProxyPoolVisibilityContract(value: unknown): void {
  const c = requireRecord(value, "visibility contract"), request = requireRecord(c.request, "visibility request"), response = requireRecord(c.response, "visibility response"), auth = requireRecord(c.auth, "visibility auth"), safety = requireRecord(c.mutationSafety, "visibility safety");
  const same = (a: unknown, b: unknown) => canonicalJson(toJson(a, "visibility")) === canonicalJson(toJson(b, "visibility"));
  const route = "src/app/api/admin/proxy-pool-visibility/route.ts", empty = { type: "object", properties: {}, additionalProperties: false }, text = { type: "string", maxLength: 512 }, count = { type: "integer", minimum: 0, maximum: 1000000 };
  const properties = { scope: text, scopeId: text, proxyId: text, freeTierPauses: text, provider: text };
  const parameters = Object.entries(properties).map(([name, schema]) => ({ name, in: "query", required: false, style: "form", explode: true, allowReserved: false, schema, inputAllowed: true, sourceFile: route }));
  const setAside = { type: ["object", "null"], properties: { streak: count }, required: ["streak"], additionalProperties: false };
  const member = { type: "object", properties: { opaque: { type: "boolean" }, rank: { type: "integer", minimum: 1, maximum: 10000 }, signal: { type: "string", enum: ["position", "set-aside"] }, setAside, memberSetAside: { type: "array", maxItems: 10000, items: { type: "object", properties: { avoided: { type: "boolean" }, setAside }, required: ["avoided", "setAside"], additionalProperties: false } }, transportEvidence: { type: "object", properties: { failures: count, crossSuccesses: count, windowMs: count }, required: ["failures", "crossSuccesses", "windowMs"], additionalProperties: false } }, required: ["opaque", "rank", "signal", "setAside", "memberSetAside", "transportEvidence"], additionalProperties: false };
  const view = { type: "object", properties: { strategy: { type: ["string", "null"], enum: [null, "round-robin", "random", "latency", "sticky"] }, rankedBy: { type: "string", enum: ["health", "position"] }, processMemory: { type: "boolean", const: true }, members: { type: "array", items: member, maxItems: 10000 }, total: count, pauses: { type: "array", maxItems: 512, items: empty } }, required: ["processMemory"], additionalProperties: false };
  const policy = { status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: false, handlerGuard: "requireManagementAuth", bootstrap: "none", alternatives: [{ kind: "management-api-key", anyOf: ["manage", "admin"] }, { kind: "dashboard-session" }, { kind: "auth-disabled", when: "central-and-handler-auth-not-required" }, { kind: "oma-access-token", minimumScope: "read" }, { kind: "trusted-local", loopbackOnly: true }] };
  const success = requireArray(response.variants, "visibility variants").filter(v => isRecord(v) && v.statusCode === "200");
  if (!same(request.pathSchema, empty) || !same(request.pathParameters, []) || !same(request.querySchema, { type: "object", properties, additionalProperties: false }) || !same(request.parameters, parameters) || request.body !== null || !same(response.schema, view) || response.mediaType !== "application/json" || success.length !== 1 || !same(requireRecord(success[0], "visibility success").content, [{ mediaType: "application/json", schema: view, sourceFile: route }])) throw new Error("visibility request or projection mismatch");
  if (auth.domain !== "management" || !same(auth.sourcePolicy, policy) || c.sideEffect !== "lifecycle" || !same(c.pagination, { mode: "none", parameters: [] }) || !same(c.streaming, { mode: "json", framing: "application/json" }) || !same(c.secrets, { inputFields: ["scopeId", "proxyId", "provider"], outputFields: ["id", "name", "scope", "display", "userMasked", "member", "storeInstance", "kind", "since", "endsAt", "provider", "model", "until", "reason"] }) || requireRecord(c.confirmation, "visibility confirmation").required !== true || !same(c.retry, { allowed: false, maxAttempts: 1, statusCodes: [] }) || c.reconciliation !== null || requireRecord(safety.preflight, "visibility preflight").kind !== "not-applicable" || !same(safety.reconciliation, { kind: "unknown" }) || !same(safety.settlement, { responseComplete: { statusCodes: [] }, definiteRejection: null })) throw new Error("visibility lifecycle or authorization mismatch");
}

export function validateAutoRoutingAnalyticsContract(value: unknown): void {
  const c = requireRecord(value, "analytics contract"), request = requireRecord(c.request, "analytics request"), response = requireRecord(c.response, "analytics response"), auth = requireRecord(c.auth, "analytics auth"), safety = requireRecord(c.mutationSafety, "analytics safety");
  const same = (a: unknown, b: unknown) => canonicalJson(toJson(a, "analytics contract")) === canonicalJson(toJson(b, "analytics contract"));
  const empty = { type: "object", properties: {}, additionalProperties: false };
  const count = { type: "integer", minimum: 0 };
  const view = { type: "object", properties: { totalRequests: count, variantBreakdown: { type: "object", additionalProperties: count }, topProviders: { type: "array", maxItems: 10, items: { type: "object", properties: { provider: { type: "string" }, count }, required: ["provider", "count"], additionalProperties: false } } }, required: ["totalRequests", "variantBreakdown", "topProviders"], additionalProperties: false };
  const policy = { status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: false, handlerGuard: "requireManagementAuth", bootstrap: "none", alternatives: [{ kind: "management-api-key", anyOf: ["manage", "admin"] }, { kind: "dashboard-session" }, { kind: "auth-disabled", when: "central-and-handler-auth-not-required" }, { kind: "oma-access-token", minimumScope: "read" }, { kind: "trusted-local", loopbackOnly: true }] };
  const success = requireArray(response.variants, "analytics variants").filter(v => isRecord(v) && v.statusCode === "200");
  if (!same(request.pathSchema, empty) || !same(request.querySchema, empty) || !same(request.pathParameters, []) || !same(request.parameters, []) || request.body !== null || response.mediaType !== "application/json" || !same(response.schema, view) || success.length !== 1 || !same(requireRecord(success[0], "analytics success").content, [{ mediaType: "application/json", schema: view, sourceFile: "src/app/api/analytics/auto-routing/route.ts" }])) throw new Error("analytics request or projection mismatch");
  if (auth.domain !== "management" || !same(auth.sourcePolicy, policy) || c.sideEffect !== "lifecycle" || !same(c.pagination, { mode: "none", parameters: [] }) || !same(c.streaming, { mode: "json", framing: "application/json" }) || !same(c.secrets, { inputFields: [], outputFields: ["error_summary", "api_key_id", "connection_id", "request_body", "response_body"] }) || requireRecord(c.confirmation, "analytics confirmation").required !== true || !same(c.retry, { allowed: false, maxAttempts: 1, statusCodes: [] }) || c.reconciliation !== null || requireRecord(safety.preflight, "analytics preflight").kind !== "not-applicable" || !same(safety.reconciliation, { kind: "unknown" }) || !same(safety.settlement, { responseComplete: { statusCodes: [] }, definiteRejection: null })) throw new Error("analytics lifecycle or authorization mismatch");
}

export function validateCompressionAnalyticsContract(value: unknown): void {
  const c = requireRecord(value, "compression contract"), request = requireRecord(c.request, "compression request"), response = requireRecord(c.response, "compression response"), auth = requireRecord(c.auth, "compression auth"), safety = requireRecord(c.mutationSafety, "compression safety");
  const same = (a: unknown, b: unknown) => canonicalJson(toJson(a, "compression contract")) === canonicalJson(toJson(b, "compression contract"));
  const route = "src/app/api/analytics/compression/route.ts", empty = { type: "object", properties: {}, additionalProperties: false }, number = { type: "number" };
  const since = { type: "string", enum: ["24h", "7d", "30d", "all"] };
  const hour = { type: "object", properties: { hour: { type: "string" }, count: number, tokensSaved: number }, required: ["hour", "count", "tokensSaved"], additionalProperties: false };
  const usageNames = ["requestsWithReceipts", "promptTokens", "completionTokens", "totalTokens", "cacheReadTokens", "cacheWriteTokens", "estimatedUsdSaved"];
  const usage = { type: "object", properties: Object.fromEntries(usageNames.map(name => [name, number])), required: usageNames, additionalProperties: false };
  const mcp = { type: "object", properties: { snapshots: number, estimatedTokensSaved: number }, required: ["snapshots", "estimatedTokensSaved"], additionalProperties: false };
  const fields = { totalRequests: number, totalTokensSaved: number, avgSavingsPct: number, avgDurationMs: number, last24h: { type: "array", minItems: 24, maxItems: 24, items: hour }, totalSkipped: number, validationFallbacks: number, realUsage: usage, mcpDescriptionCompression: mcp };
  const view = { type: "object", properties: fields, required: Object.keys(fields), additionalProperties: false };
  const parameters = [{ name: "since", in: "query", required: false, style: "form", explode: true, allowReserved: false, schema: since, inputAllowed: true, sourceFile: route }];
  const policy = { status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: false, handlerGuard: "requireManagementAuth", bootstrap: "none", alternatives: [{ kind: "management-api-key", anyOf: ["manage", "admin"] }, { kind: "dashboard-session" }, { kind: "auth-disabled", when: "central-and-handler-auth-not-required" }, { kind: "oma-access-token", minimumScope: "read" }, { kind: "trusted-local", loopbackOnly: true }] };
  const success = requireArray(response.variants, "compression variants").filter(v => isRecord(v) && v.statusCode === "200");
  if (!same(request.pathSchema, empty) || !same(request.pathParameters, []) || !same(request.querySchema, { type: "object", properties: { since }, additionalProperties: false }) || !same(request.parameters, parameters) || request.body !== null || response.mediaType !== "application/json" || !same(response.schema, view) || success.length !== 1 || !same(requireRecord(success[0], "compression success").content, [{ mediaType: "application/json", schema: view, sourceFile: route }])) throw new Error("compression request or projection mismatch");
  if (auth.domain !== "management" || !same(auth.sourcePolicy, policy) || c.sideEffect !== "lifecycle" || !same(c.pagination, { mode: "none", parameters: [] }) || !same(c.streaming, { mode: "json", framing: "application/json" }) || !same(c.secrets, { inputFields: [], outputFields: ["byProvider", "byCompressionCombo", "bySkipReason", "bySource", "byMode", "byEngine", "request_id", "combo_id", "error"] }) || requireRecord(c.confirmation, "compression confirmation").required !== true || !same(c.retry, { allowed: false, maxAttempts: 1, statusCodes: [] }) || c.reconciliation !== null || requireRecord(safety.preflight, "compression preflight").kind !== "not-applicable" || !same(safety.reconciliation, { kind: "unknown" }) || !same(safety.settlement, { responseComplete: { statusCodes: [] }, definiteRejection: null })) throw new Error("compression safety mismatch");
}

export function validateDiversityAnalyticsContract(value: unknown): void {
  const c = requireRecord(value, "diversity contract"), request = requireRecord(c.request, "diversity request"), response = requireRecord(c.response, "diversity response"), auth = requireRecord(c.auth, "diversity auth"), safety = requireRecord(c.mutationSafety, "diversity safety");
  const same = (a: unknown, b: unknown) => canonicalJson(toJson(a, "diversity contract")) === canonicalJson(toJson(b, "diversity contract"));
  const empty = { type: "object", properties: {}, additionalProperties: false };
  const view = { type: "object", properties: { score: { type: "number", minimum: 0, maximum: 1 }, totalRequests: { type: "integer", minimum: 0 }, windowSize: { type: "integer", minimum: 0 }, ttlMs: { type: "integer", minimum: 0 } }, required: ["score", "totalRequests", "windowSize", "ttlMs"], additionalProperties: false };
  const policy = { status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: false, handlerGuard: "none", bootstrap: "none", alternatives: [{ kind: "management-api-key", anyOf: ["manage", "admin"] }, { kind: "dashboard-session" }, { kind: "auth-disabled", when: "central-and-handler-auth-not-required" }, { kind: "oma-access-token", minimumScope: "read" }, { kind: "trusted-local", loopbackOnly: true }] };
  const success = requireArray(response.variants, "diversity variants").filter(v => isRecord(v) && v.statusCode === "200");
  if (!same(request.pathSchema, empty) || !same(request.querySchema, empty) || !same(request.pathParameters, []) || !same(request.parameters, []) || request.body !== null || response.mediaType !== "application/json" || !same(response.schema, view) || success.length !== 1 || !same(requireRecord(success[0], "diversity success").content, [{ mediaType: "application/json", schema: view, sourceFile: "src/app/api/analytics/diversity/route.ts" }])) throw new Error("diversity request or projection mismatch");
  if (auth.domain !== "management" || !same(auth.sourcePolicy, policy) || c.sideEffect !== "lifecycle" || !same(c.pagination, { mode: "none", parameters: [] }) || !same(c.streaming, { mode: "json", framing: "application/json" }) || !same(c.secrets, { inputFields: [], outputFields: ["providers", "error", "model", "connection", "request"] }) || requireRecord(c.confirmation, "diversity confirmation").required !== true || !same(c.retry, { allowed: false, maxAttempts: 1, statusCodes: [] }) || c.reconciliation !== null || requireRecord(safety.preflight, "diversity preflight").kind !== "not-applicable" || !same(safety.reconciliation, { kind: "unknown" }) || !same(safety.settlement, { responseComplete: { statusCodes: [] }, definiteRejection: null })) throw new Error("diversity authorization or lifecycle mismatch");
}

export function validateComboMetricsContract(value: unknown, operationId: string): void {
  const read = operationId === "GET /api/combos/metrics";
  if (!read && operationId !== "DELETE /api/combos/metrics") throw new Error("invalid combo metrics operation");
  const c = requireRecord(value, "combo metrics contract"), request = requireRecord(c.request, "combo metrics request"), auth = requireRecord(c.auth, "combo metrics auth"), response = requireRecord(c.response, "combo metrics response");
  const same = (a: unknown, b: unknown) => canonicalJson(toJson(a, "combo metrics contract")) === canonicalJson(toJson(b, "combo metrics contract"));
  const route = "src/app/api/combos/metrics/route.ts", path = { type: "object", properties: {}, additionalProperties: false }, selector = { type: "string", maxLength: 100 };
  const policy = { status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: false, handlerGuard: "requireManagementAuth", bootstrap: "none", alternatives: [{ kind: "auth-disabled", when: "central-and-handler-auth-not-required" }, { kind: "management-api-key", anyOf: ["manage", "admin"] }, { kind: "dashboard-session" }, { kind: "oma-access-token", minimumScope: read ? "read" : "write" }, { kind: "trusted-local", loopbackOnly: true }] };
  const param = { name: "combo", in: "query", required: false, style: "form", explode: true, allowReserved: false, schema: selector, inputAllowed: true, sourceFile: route };
  const num = { type: "number", minimum: 0 }, str = { type: "string", minLength: 1, maxLength: 200 }, nullable = { oneOf: [{ type: "string", maxLength: 200 }, { type: "null" }] };
  const obj = (properties: Record<string, unknown>, required: string[]) => ({ type: "object", properties, required, additionalProperties: false });
  const modelFields = { requests: num, successes: num, failures: num, totalLatencyMs: num, lastStatus: { oneOf: [{ type: "string", enum: ["ok", "error"] }, { type: "null" }] }, lastUsedAt: nullable, avgLatencyMs: num, successRate: num };
  const model = obj(modelFields, Object.keys(modelFields));
  const targetFields = { ...modelFields, executionKey: str, stepId: nullable, model: { type: "string", minLength: 1, maxLength: 300 }, provider: nullable, providerId: nullable, connectionId: nullable, label: nullable };
  const map = (schema: unknown) => ({ type: "object", "x-key-role": "identifier", additionalProperties: schema });
  const byModel = map(model), byTarget = map(obj(targetFields, Object.keys(targetFields)));
  const shadowFields = { totalRequests: num, totalSuccesses: num, totalFailures: num, totalLatencyMs: num, lastUsedAt: nullable, byModel, byTarget, avgLatencyMs: num, successRate: num };
  const viewFields = { totalRequests: num, totalSuccesses: num, totalFailures: num, totalFallbacks: num, requestsWithFallback: num, skipsPerRequest: num, totalLatencyMs: num, strategy: { type: "string" }, lastUsedAt: nullable, intentCounts: map(num), byModel, byTarget, productionTraffic: { type: "boolean" }, avgLatencyMs: num, successRate: num, fallbackRate: num, persistedSkipBypassed: num, shadow: obj(shadowFields, Object.keys(shadowFields)) };
  const view = obj(viewFields, Object.keys(viewFields));
  const schema = read ? obj({ metrics: { oneOf: [{ type: "null" }, view, map({ oneOf: [view, { type: "null" }] })] }, message: { type: "string", maxLength: 200 } }, ["metrics"]) : obj({ success: { const: true }, message: str }, ["success", "message"]);
  const success = requireArray(response.variants, "metrics response variants").filter(row => isRecord(row) && row.statusCode === "200");
  if (!same(response.schema, schema) || success.length !== 1 || !same(requireRecord(success[0], "metrics success").content, [{ mediaType: "application/json", schema, sourceFile: route }])) throw new Error("combo metrics response mismatch");
  if (!same(request.pathSchema, path) || !same(request.pathParameters, []) || !same(request.querySchema, { ...path, properties: { combo: selector }, required: [] }) || !same(request.parameters, [param]) || request.body !== null || (read ? request.sourceNormalizer !== undefined : request.sourceNormalizer !== "omniroute-v3.8.52.combos.metrics-reset-query") || auth.domain !== "management" || !same(auth.sourcePolicy, policy) || response.mediaType !== "application/json" || c.sideEffect !== (read ? "read" : "mutation") || !same(c.pagination, { mode: "none", parameters: [] }) || !same(c.streaming, { mode: "json", framing: "application/json" }) || !same(c.retry, { allowed: false, maxAttempts: 1, statusCodes: [] }) || requireRecord(c.confirmation, "metrics confirmation").required !== !read) throw new Error("combo metrics contract mismatch");
  if (!same(c.secrets, { inputFields: [], outputFields: ["providers.connections.lastError", "config.apiKey"] }) || !same(c.confirmation, { required: !read, reason: read ? "Source-defined management-authorized read." : "Human confirmation is required before applying this combo management mutation." }) || request.specificationDocumented !== read) throw new Error("combo metrics metadata mismatch");
  if (read) { if (c.mutationSafety !== null || c.reconciliation !== null) throw new Error("combo metrics read safety mismatch"); return; }
  const safety = requireRecord(c.mutationSafety, "metrics safety"), preflight = requireRecord(safety.preflight, "metrics preflight");
  const observations = requireArray(preflight.observations, "metrics observations"), limits = stringList(preflight.visibilityLimits, "metrics visibility limits");
  const observation = requireRecord(observations[0], "metrics observation"), completeness = requireRecord(observation.readCompleteness, "metrics completeness"), relation = requireRecord(c.reconciliation, "metrics relation");
  const inputs = [{ source: { section: "query", path: ["combo"] }, target: { section: "query", field: "combo" } }];
  const targetRead = { operationId: "GET /api/combos/metrics", inputs, snapshot: { kind: "collection", identity: [{ name: "comboName", path: ["comboName"] }], state: [{ name: "metrics", path: ["metrics"] }] }, sourceView: "omniroute-v3.8.52.combos.metrics-reset-reconcile" };
  const expectedRelation = { targetRead, reconcile: { operationId: "GET /api/combos/metrics", inputs, outcome: { kind: "absent", identityFields: ["comboName"], stateFields: [] } } };
  const visibility = ["A named GET returns that name's metrics object or null; null means no exposed production or shadow metrics, not that hidden persisted-skip state is absent.", "An all-name GET exposes production and shadow metrics entries; standalone persisted-skip counters and names present only in that counter map are omitted.", "The all-name JSON map omits a metric named __proto__; a named GET can still observe that name directly.", "A named reset deletes production metrics, shadow metrics, and the selected name's persisted-skip counter.", "Reset-all deletes all three counter maps and stops the metrics cleanup interval until module reload.", "Preflight and readback observe only the visible view and are not an atomic lock against other writers or process-local state changes."];
  const expectedCompleteness = { kind: "single-response", sourceReason: "The pinned GET returns one selected production/shadow metrics object or null, or the complete exposed map for all production/shadow names. Neither response exposes standalone persisted-skip counters or names present only in that hidden counter map." };
  if (preflight.kind !== "required" || observations.length !== 1 || observation.name !== "metrics-reset-scope" || !same(completeness, expectedCompleteness) || !same(observation.read, relation.targetRead) || !same(relation, expectedRelation) || !same(limits, visibility) || !same(safety.reconciliation, { kind: "unknown" }) || !same(safety.settlement, { responseComplete: { statusCodes: [] }, definiteRejection: null })) throw new Error("combo metrics reset safety mismatch");
}

export function validateAuthCsrfContract(value: unknown): void {
  const c = requireRecord(value, "CSRF contract"), request = requireRecord(c.request, "CSRF request"), response = requireRecord(c.response, "CSRF response"), auth = requireRecord(c.auth, "CSRF auth"), safety = requireRecord(c.mutationSafety, "CSRF safety");
  const same = (a: unknown, b: unknown) => canonicalJson(toJson(a, "CSRF contract")) === canonicalJson(toJson(b, "CSRF contract"));
  const empty = { type: "object", properties: {}, additionalProperties: false };
  const view = { type: "object", properties: { issued: { type: "boolean" } }, required: ["issued"], additionalProperties: false };
  const policy = { status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: false, handlerGuard: "requireManagementAuth", bootstrap: "none", alternatives: [{ kind: "management-api-key", anyOf: ["manage", "admin"] }, { kind: "dashboard-session" }, { kind: "auth-disabled", when: "central-and-handler-auth-not-required" }, { kind: "oma-access-token", minimumScope: "admin" }, { kind: "trusted-local", loopbackOnly: true }] };
  const success = requireArray(response.variants, "CSRF variants").filter(v => isRecord(v) && v.statusCode === "200");
  if (!same(request.pathSchema, empty) || !same(request.querySchema, empty) || !same(request.pathParameters, []) || !same(request.parameters, []) || request.body !== null || response.mediaType !== "application/json" || !same(response.schema, view) || success.length !== 1 || !same(requireRecord(success[0], "CSRF success").content, [{ mediaType: "application/json", schema: view, sourceFile: "src/app/api/auth/csrf/route.ts" }])) throw new Error("CSRF request or projection mismatch");
  if (auth.domain !== "management" || !same(auth.sourcePolicy, policy) || c.sideEffect !== "lifecycle" || !same(c.secrets, { inputFields: [], outputFields: ["token", "expiresAt"] }) || !same(c.pagination, { mode: "none", parameters: [] }) || !same(c.streaming, { mode: "json", framing: "application/json" }) || requireRecord(c.confirmation, "CSRF confirmation").required !== true || !same(c.retry, { allowed: false, maxAttempts: 1, statusCodes: [] }) || c.reconciliation !== null || requireRecord(safety.preflight, "CSRF preflight").kind !== "not-applicable" || !same(safety.reconciliation, { kind: "unknown" }) || !same(safety.settlement, { responseComplete: { statusCodes: [] }, definiteRejection: null })) throw new Error("CSRF safety mismatch");
}

function validateEligibility(
  record: RecordValue | undefined,
  operationId: string,
  route: RecordValue,
  binding: EvidenceBinding,
  sourceHasher: ReturnType<typeof createTestCaseSourceHasher>,
  lifecycleBatch: ReturnType<typeof createCoreLifecycleIdentityBatch>,
): boolean {
  if (operationId === "GET /api/analytics/compression" && record) {
    validateCompressionAnalyticsContract(record.contract);
    if (!binding.databaseInitializationRequired || route.sourceFile !== "src/app/api/analytics/compression/route.ts" || route.sha256 !== "4159741eb6a3a6f0529bf290d0ec2287c56ff604af7ffb7a1689f36353c40fd5" || route.gitBlobSha !== "7006cac6eba75683d773afe1b1a1967607063e0f") throw new Error("compression requires exact lifecycle source");
  }
  if (!record) return false;
  if (providerInferenceRoute(operationId)) {
    const ref = requireRecord(record.executionEvidence, `${operationId}.executionEvidence`);
    assertKeys(ref, `${operationId}.executionEvidence`, ["artifact", "sha256"]);
    const providerTest = requireRecord(record.test, `${operationId}.test`);
    assertKeys(providerTest, `${operationId}.test`, ["id", "caseSha256", "outcomeSha256", "observedOutcome"]);
    validateProviderInferenceEvidence({ artifact: requireString(ref.artifact, `${operationId}.executionEvidence.artifact`), sha256: requireString(ref.sha256, `${operationId}.executionEvidence.sha256`) }, operationId, outcomeBindingFor(route, binding), packageRoot, { id: requireString(providerTest.id, "test.id"), caseSha256: requireString(providerTest.caseSha256, "test.caseSha256"), outcomeSha256: requireString(providerTest.outcomeSha256, "test.outcomeSha256"), observedOutcome: requireString(providerTest.observedOutcome, "test.observedOutcome") }, sourceHasher.hash(requireString(providerTest.id, "test.id")));
  } else if (record.executionEvidence !== undefined) throw new Error(`provider execution evidence is unsupported for ${operationId}`);
  if (cliSettingsIdentity(operationId) && !ompSettingsIdentity(operationId) && !cliSevenIdentity(operationId) && !cliMaskedIdentity(operationId)) throw new Error(`${operationId} awaits independent CLI settings evidence owners`);
  if (operationId === 'DELETE /api/key-templates/{id}') throw new Error(`${operationId} requires a revision-bound delete precondition`);
  const comboMetrics = operationId === "GET /api/combos/metrics" || operationId === "DELETE /api/combos/metrics";
  if (comboMetrics) {
    validateComboMetricsContract(record.contract, operationId);
    if (!binding.databaseInitializationRequired || route.sourceFile !== "src/app/api/combos/metrics/route.ts" || route.sha256 !== "e4757286e25c18ad075c5b948bb27cf1e7e3fcb2d01d8053c7d893af9a190416" || route.gitBlobSha !== "9266bfc7ba5444f3b8685775d10ad72210050634") throw new Error("combo metrics requires exact lifecycle source");
  }
  if (operationId === "GET /api/admin/concurrency") {
    validateConcurrencyContract(record.contract);
    assertConcurrencySourceBinding();
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error("concurrency requires independent native lifecycle evidence");
  }
  if (operationId === "GET /api/auth/csrf") {
    validateAuthCsrfContract(record.contract);
    if (!binding.databaseInitializationRequired || route.sourceFile !== "src/app/api/auth/csrf/route.ts" || route.sha256 !== "05ed2a77a15c322bdde3614a80b6057a788f99fcd221d90e2eb7a638561491a5" || route.gitBlobSha !== "a18026b4474ea4b7259d6ae0accfbc32429fef61") throw new Error("CSRF requires exact lifecycle source");
  }
  if (operationId === "GET /api/auth/oidc/login" || operationId === "GET /api/auth/oidc/callback") throw new Error("OIDC redirect/session transport is not qualified");
  if (operationId === "GET /api/admin/proxy-pool-visibility") {
    validateProxyPoolVisibilityContract(record.contract);
    if (!binding.databaseInitializationRequired || route.sourceFile !== "src/app/api/admin/proxy-pool-visibility/route.ts" || route.sha256 !== "58b6fb4ce329b58d35ff87af440857cf8ec70824b3d62f8c79ebf11ca797f8b8" || route.gitBlobSha !== "dcec8ab22c00d6ecc622313339742117f3bafac4") throw new Error("visibility requires exact lifecycle source");
  }
  if (operationId === "GET /api/analytics/auto-routing") {
    validateAutoRoutingAnalyticsContract(record.contract);
    if (!binding.databaseInitializationRequired || route.sourceFile !== "src/app/api/analytics/auto-routing/route.ts" || route.sha256 !== "a29213937ad3210c5edb4a3bf07c4c3bd55d52dca45ff1a76a185e06527ecbf1" || route.gitBlobSha !== "27fd7e8350f76a3e1a1429b69344c21ce350d9b5") throw new Error("analytics requires exact lifecycle source");
  }
  if (operationId === "GET /api/analytics/diversity") {
    validateDiversityAnalyticsContract(record.contract);
    if (!binding.databaseInitializationRequired || route.sourceFile !== "src/app/api/analytics/diversity/route.ts" || route.sha256 !== "5309a9f0b87006e3c613aa494c0364cf93f9c81d5c14bdde23865a858d1ba934" || route.gitBlobSha !== "15005c7d702621c7eacd93b4b079099a4e1dca65") throw new Error("diversity requires exact lifecycle source");
  }
  if (operationId === "GET /api/a2a/status") {
    validateA2aStatusContract(record.contract);
    if (!binding.databaseInitializationRequired || route.sourceFile !== "src/app/api/a2a/status/route.ts" || route.sha256 !== "d230afbd417035cd919d25853cf03e165392f83b1774739b780dd0000c8f6dc2" || route.gitBlobSha !== "4072255a115bd068918763682203c8f909d986df" || record.a2aEvidence === undefined) throw new Error("A2A status requires exact source and independent lifecycle evidence");
  }
  else if (record.a2aEvidence !== undefined) throw new Error(`A2A evidence is unsupported for ${operationId}`);
  if (operationId === "GET /api/a2a/tasks/history") {
    validateA2aHistoryContract(record.contract);
    if (!binding.databaseInitializationRequired || route.sourceFile !== "src/app/api/a2a/tasks/history/route.ts" || route.sha256 !== "0c35eb4cffe05b36d66d725049e354fd70bab29e2fade1346760bf80c5e85d01" || route.gitBlobSha !== "1b93277bd5560075f14b6453458445ea3ade6daa") throw new Error("history requires exact lifecycle source");
  }
  if (operationId === "GET /api/settings/require-login") {
    validateRequireLoginContract(record.contract);
    if (!binding.databaseInitializationRequired || route.sourceFile !== "src/app/api/settings/require-login/route.ts" || route.sha256 !== "8275bf8dcf185c5cfc93bdd910638b714bcd3252631118742e8cb193bed7308d" || route.gitBlobSha !== "9e8bbd1eb31e1a8659d90846f87340f7b00c5b3f") throw new Error("require-login requires exact lifecycle source");
  }
  if (operationId === "GET /api/acp/agents") { validateAcpContract(record.contract); validateAcpNativeEvidence(record.nativeEvidence, binding); }
  else if (record.nativeEvidence !== undefined) throw new Error(`native evidence is unsupported for ${operationId}`);
  if (operationId === "GET /api/auth/status") {
    validateAuthStatusContract(record.contract);
    if (!binding.databaseInitializationRequired || route.sourceFile !== "src/app/api/auth/status/route.ts" || route.sha256 !== "fb7c44407ba45fa0cf7464cee27458d866d5ba80283ebfa6d5a1a544f3684ede" || route.gitBlobSha !== "50f8b6c4b7983ffc191eed84009a9eda9c138d19") throw new Error("auth status requires the exact lifecycle source");
  }
  if (operationId === "GET /api/auth/mfa/status") {
    validateMfaStatusContract(record.contract);
    if (!binding.databaseInitializationRequired || route.sourceFile !== "src/app/api/auth/mfa/status/route.ts" || route.sha256 !== "722f9a027e69d1b0179130ea59787a58d468cf649d2e9383cac4b8f3498d5509" || route.gitBlobSha !== "e6aa48caa7c3c499f9a1d08853b2b50f3b603cd3") throw new Error("MFA status requires the exact lifecycle source");
  }
  if (operationId === "GET /api/auth/sso/config") {
    validateSsoConfigContract(record.contract);
    if (!binding.databaseInitializationRequired || route.sourceFile !== "src/app/api/auth/sso/config/route.ts" || route.sha256 !== "16971949ae2e1b8f2de41c4d0c301ee531ff328683ad1f78f67c313306e503bd" || route.gitBlobSha !== "f31fd0f17a8a8cb89ee70e47689e5b71ff5e5f87") throw new Error("SSO config requires exact lifecycle source");
  }
  if (binding.sideEffect === "unknown") throw new Error(`eligibility requires a source-qualified side-effect classification: ${operationId}`);
  const source = requireRecord(record.source, `${operationId}.eligibility.source`);
  if (record.status !== "verified"
    || source.file !== route.sourceFile || source.sha256 !== route.sha256 || source.gitBlobSha !== route.gitBlobSha) {
    throw new Error(`eligibility source binding mismatch: ${operationId}`);
  }
  const actual = requireRecord(record.binding, `${operationId}.eligibility.binding`);
  const expectedBinding = outcomeBindingFor(route, binding);
  const actualJson = toJson(actual, `${operationId}.eligibility.binding`);
  const expectedJson = toJson({
    requestSchemaSha256: binding.requestSchemaSha256,
    authSha256: binding.authSha256,
    sideEffect: binding.sideEffect,
    responseProjectionSha256: binding.responseProjectionSha256,
    operationSemanticsSha256: binding.operationSemanticsSha256,
    routeImportsSha256: binding.routeImportsSha256,
    frameworkContextSha256: binding.frameworkContextSha256,
    mutationSafetySha256: binding.mutationSafetySha256,
    ...(binding.sourceDerivation ? { sourceDerivation: binding.sourceDerivation, effectiveTreeSha256: binding.effectiveTreeSha256 } : {}),
    ...(binding.databaseInitializationRequired ? { databaseInitializationRequired: true } : {}),
  }, `${operationId}.expected binding`);
  if (canonicalJson(actualJson) !== canonicalJson(expectedJson)) throw new Error(`eligibility operation contract binding drift: ${operationId}`);
  const test = requireRecord(record.test, `${operationId}.eligibility.test`);
  const testId = requireString(test.id, `${operationId}.eligibility.test.id`);
  const caseSha256 = requireString(test.caseSha256, `${operationId}.eligibility.test.caseSha256`);
  const expectedCaseSha256 = sourceHasher.hash(testId);
  if (caseSha256 !== expectedCaseSha256) throw new Error(`eligibility test case source closure drift: ${operationId}`);
  const observedOutcome = requireString(test.observedOutcome, `${operationId}.eligibility.test.observedOutcome`);
  const expectedOutcomeSha256 = testOutcomeHash(operationId, testId, caseSha256, expectedBinding, record.contract, observedOutcome);
  if (requireString(test.outcomeSha256, `${operationId}.eligibility.test.outcomeSha256`) !== expectedOutcomeSha256) {
    throw new Error(`eligibility observed outcome digest mismatch: ${operationId}`);
  }
  const contractResponse = requireRecord(requireRecord(record.contract, `${operationId}.contract`).response, `${operationId}.response`);
  const witnessStatuses = new Set(requireArray(route.unknownHeaderJson ?? [], `${operationId}.unknownHeaderJson`).flatMap(value => {
    const witness = requireRecord(value, `${operationId}.constructor witness`);
    return witness.method === operationId.split(" ", 1)[0] && witness.sourceFile === route.sourceFile && typeof witness.statusCode === "string" ? [witness.statusCode] : [];
  }));
  const specializedStatuses = requireArray(contractResponse.variants, `${operationId}.response variants`).flatMap(value => {
    const variant = requireRecord(value, `${operationId}.response variant`);
    return typeof variant.statusCode === "string" && witnessStatuses.has(variant.statusCode) && requireArray(variant.content, `${operationId}.response content`).some(content => isRecord(content) && content.mediaType === "application/json" && content.sourceFile === route.sourceFile) ? [variant.statusCode] : [];
  });
  if (specializedStatuses.length && !operationRequiresIngressEvidence(operationId)) throw new Error(`${operationId} conditional media requires operation-bound ingress evidence`);
  if (operationRequiresIngressEvidence(operationId)) {
    const ingress = requireRecord(record.ingressEvidence, `${operationId}.eligibility.ingressEvidence`);
    if (typeof ingress.artifact !== "string" || !/^provenance\/qualification\/ingress-[a-f0-9]{64}\.json$/.test(ingress.artifact)) {
      throw new Error(`eligibility ingress artifact must be retained in provenance: ${operationId}`);
    }
    validateHealthIngressEvidence(ingress, expectedBinding, operationId, specializedStatuses, (quotaPreviewIdentity(operationId) || quotaPoolListLogIdentity(operationId) || quotaSchedulesIdentity(operationId) || quotaPoolDetailIdentity(operationId) || quotaKeyModelsIdentity(operationId) || quotaPlanIdentity(operationId) || quotaGroupsIdentity(operationId) || teamsReadIdentity(operationId) || evalReadIdentity(operationId) || dbInventoryIdentity(operationId) || keyGroupReadIdentity(operationId) || usageCacheHealthIdentity(operationId) || usageReportingIdentity(operationId) || settingsClusterIdentity(operationId) || compressionComboIdentity(operationId) || serviceStatusIdentity(operationId) || serviceToggleIdentity(operationId) || operationId === HEALTH_HEAD_ID || managementProxyIdentity(operationId) || vscodeViewIdentity(operationId) || vscodeCatalogIdentity(operationId) || ompMutationIdentity(operationId) || cliExtraIdentity(operationId) || cliMutationIdentity(operationId) || cliMaskedIdentity(operationId) || cliSevenIdentity(operationId) || operationId === COMBO_EXPORT_ID || ompSettingsIdentity(operationId) || discoveryCatalogIdentity(operationId) || settingsStoreIdentity(operationId) || supportedKeyTemplateIdentity(operationId) || gamificationReadIdentity(operationId) || usageModelsIdentity(operationId) || sqliteReadIdentity(operationId) || catalogFourIdentity(operationId) || V1_HEAD_IDS.includes(operationId as typeof V1_HEAD_IDS[number]) || specialtyFiveIdentity(operationId)) ? { contract: record.contract as unknown as OperationSourceContract, directOutcomePath: requireString(test.observedOutcome, `${operationId}.test.observedOutcome`), nativeReference: record.effectEvidence } : undefined);
  }
  else if (record.ingressEvidence !== undefined) throw new Error(`ingress evidence is unsupported for ${operationId}`);
  if (ompMutationIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires OMP mutation evidence`);
    validateOmpMutationReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,packageRoot);
  } else if (cliExtraIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires CLI extra evidence`);
    validateCliExtraReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,packageRoot);
  } else if (cliMutationIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires CLI mutation evidence`);
    validateCliMutationReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,packageRoot);
  } else if (cliMaskedIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires masked CLI source evidence`);
    validateCliMaskedReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,packageRoot);
  } else if (cliSevenIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires CLI source evidence`);
    validateCliSevenReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,packageRoot);
  } else if (ompSettingsIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`independent OMP settings evidence required: ${operationId}`);
    validateCliOmpReferences(record.effectEvidence, record.ingressEvidence, operationId, expectedBinding, packageRoot);
  } else if (discoveryCatalogIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`independent discovery evidence required: ${operationId}`);
    validateDiscoveryReferences(record.effectEvidence, record.ingressEvidence, operationId, expectedBinding, packageRoot);
  } else if (operationId === COMBO_EXPORT_ID) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error('combo export native evidence required');
    validateComboExportReferences(record.effectEvidence, record.ingressEvidence, operationId, expectedBinding, requireString(test.observedOutcome, `${operationId}.test.observedOutcome`), packageRoot);
  } else if (specialtyFiveIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`independent specialty evidence required: ${operationId}`);
    validateSpecialtyFiveReferences(record.effectEvidence, record.ingressEvidence, operationId, expectedBinding, requireString(test.observedOutcome, `${operationId}.test.observedOutcome`), packageRoot);
  } else if(vscodeViewIdentity(operationId)){
    if(record.effectEvidence===undefined)throw new Error(`${operationId} requires independent VS Code view evidence`);
    validateVscodeViewReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome,`${operationId}.test.observedOutcome`),packageRoot);
  } else if(vscodeCatalogIdentity(operationId)){
    if(!binding.databaseInitializationRequired||record.effectEvidence===undefined)throw new Error(`independent vscode catalog evidence required: ${operationId}`);
    validateVscodeReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome,`${operationId}.test.observedOutcome`),packageRoot);
  } else if(settingsClusterIdentity(operationId)){
    if(!binding.databaseInitializationRequired||record.effectEvidence===undefined)throw new Error(`${operationId} requires settings native evidence`);
    validateSettingsClusterReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome,`${operationId}.test.observedOutcome`),packageRoot);
  } else if (compressionComboIdentity(operationId)) {
    if(!binding.databaseInitializationRequired||record.effectEvidence===undefined)throw new Error(`${operationId} requires compression combo native evidence`);
    validateCompressionCombosReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome,`${operationId}.test.observedOutcome`),packageRoot);
  } else if (serviceStatusIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires service status native evidence`);
    validateServiceStatusReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome,`${operationId}.test.observedOutcome`),packageRoot);
  } else if (serviceToggleIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires service toggle native evidence`);
    validateServiceTogglesReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome, `${operationId}.test.observedOutcome`),packageRoot);
  } else if (operationId === HEALTH_HEAD_ID) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error('health HEAD native evidence required');
    validateHealthHeadReferences(record.effectEvidence, record.ingressEvidence, operationId, expectedBinding, requireString(test.observedOutcome, `${operationId}.test.observedOutcome`), packageRoot);
  } else if (quotaPreviewIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires quota preview storage evidence`);
    validateQuotaPreviewReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome,`${operationId}.test.observedOutcome`),packageRoot);
  } else if (quotaPoolListLogIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires quota list or log storage evidence`);
    validateQuotaListLogReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome,`${operationId}.test.observedOutcome`),packageRoot);
  } else if (quotaSchedulesIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires quota schedule storage evidence`);
    validateQuotaSchedulesReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome,`${operationId}.test.observedOutcome`),packageRoot);
  } else if (quotaPoolDetailIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires quota pool storage evidence`);
    validateQuotaPoolDetailsReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome,`${operationId}.test.observedOutcome`),packageRoot);
  } else if (quotaKeyModelsIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires quota key models storage evidence`);
    validateQuotaKeyModelsReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome,`${operationId}.test.observedOutcome`),packageRoot);
  } else if (quotaPlanIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires quota plan storage evidence`);
    validateQuotaPlansReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome,`${operationId}.test.observedOutcome`),packageRoot);
  } else if (quotaGroupsIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires quota groups storage evidence`);
    validateQuotaGroupsReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome,`${operationId}.test.observedOutcome`),packageRoot);
  } else if (teamsReadIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires independent team read storage evidence`);
    validateTeamsReadReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome,`${operationId}.test.observedOutcome`),packageRoot);
  } else if (usageReportingIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires independent usage reporting storage evidence`);
    validateUsageReportingReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome,`${operationId}.test.observedOutcome`),packageRoot);
  } else if (usageCacheHealthIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires independent cache health storage evidence`);
    validateUsageCacheHealthReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome,`${operationId}.test.observedOutcome`),packageRoot);
  } else if (catalogFourIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires independent catalog storage evidence`);
    validateCatalogFourReferences(record.effectEvidence, record.ingressEvidence, operationId, expectedBinding, requireString(test.observedOutcome, `${operationId}.test.observedOutcome`), packageRoot);
  } else if (V1_HEAD_IDS.includes(operationId as typeof V1_HEAD_IDS[number])) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`independent HEAD evidence required: ${operationId}`);
    validateV1HeadReferences(record.effectEvidence, record.ingressEvidence, operationId, expectedBinding, requireString(test.observedOutcome, `${operationId}.test.observedOutcome`), packageRoot);
  } else if (supportedKeyTemplateIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`independent key-template evidence required: ${operationId}`);
    validateKeyTemplateReferences(record.effectEvidence, record.ingressEvidence, operationId, expectedBinding, requireString(test.observedOutcome, `${operationId}.test.observedOutcome`), packageRoot);
  } else if (evalReadIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires independent evaluation evidence`);
    validateEvalReadReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome,`${operationId}.test.observedOutcome`),packageRoot);
  } else if(managementProxyIdentity(operationId)){if(!binding.databaseInitializationRequired||record.effectEvidence===undefined)throw new Error(`${operationId} requires proxy evidence`);validateManagementProxyReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome,`${operationId}.test.observedOutcome`),packageRoot);
  } else if (dbInventoryIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires independent inventory evidence`);
    validateDbInventoryReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome,`${operationId}.test.observedOutcome`),packageRoot);
  } else if (keyGroupReadIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`${operationId} requires independent key-group evidence`);
    validateKeyGroupsReferences(record.effectEvidence,record.ingressEvidence,operationId,expectedBinding,requireString(test.observedOutcome, `${operationId}.test.observedOutcome`),packageRoot);
  } else if (settingsStoreIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`independent settings-store evidence required: ${operationId}`);
    validateSettingsStoreReferences(record.effectEvidence, record.ingressEvidence, operationId, expectedBinding, requireString(test.observedOutcome, `${operationId}.test.observedOutcome`), packageRoot);
  } else if (gamificationReadIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`independent gamification evidence required: ${operationId}`);
    validateGamificationReadReferences(record.effectEvidence, record.ingressEvidence, operationId, expectedBinding, requireString(test.observedOutcome, `${operationId}.test.observedOutcome`), packageRoot);
  } else if (sqliteReadIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined
      || binding.sourceDerivation?.sha256 !== "f2b898a24644ee6f08fb08d06a1246bba31aeaa85577af233aa4097fe1d39f07"
      || binding.effectiveTreeSha256 !== "1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4") throw new Error(`independent SQLite native evidence required: ${operationId}`);
    validateSqliteReadReferences(record.effectEvidence, record.ingressEvidence);
  } else if (usageModelsIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`independent native usage models evidence required: ${operationId}`);
    const effect = requireRecord(record.effectEvidence, `${operationId}.effectEvidence`);
    assertKeys(effect, `${operationId}.effectEvidence`, ["artifact", "sha256"]);
    const path = requireString(effect.artifact, `${operationId}.effectEvidence.artifact`), digest = requireString(effect.sha256, `${operationId}.effectEvidence.sha256`);
    if (!/^[a-f0-9]{64}$/.test(digest) || path !== `provenance/qualification/usage-models-direct-native-${digest}.json`) throw new Error(`native usage models evidence path mismatch: ${operationId}`);
    const full = resolve(packageRoot, path), info = lstatSync(full);
    if (!info.isFile() || info.isSymbolicLink() || info.size > 2 * 1024 * 1024 || !realpathSync(full).startsWith(`${realpathSync(packageRoot)}${sep}`)) throw new Error(`invalid native usage models evidence: ${operationId}`);
    const bytes = readFileSync(full);
    if (createHash("sha256").update(bytes).digest("hex") !== digest) throw new Error(`native usage models evidence digest mismatch: ${operationId}`);
    validateUsageModelsNativeEvidence(JSON.parse(bytes.toString("utf8")), expectedBinding, operationId, packageRoot);
  } else if (compressionConfigIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`independent native compression evidence required: ${operationId}`);
    const effect = requireRecord(record.effectEvidence, `${operationId}.effectEvidence`);
    assertKeys(effect, `${operationId}.effectEvidence`, ["artifact", "sha256"]);
    const path = requireString(effect.artifact, `${operationId}.effectEvidence.artifact`), digest = requireString(effect.sha256, `${operationId}.effectEvidence.sha256`);
    if (!/^[a-f0-9]{64}$/.test(digest) || path !== `provenance/qualification/compression-config-native-${digest}.json`) throw new Error(`native compression evidence path mismatch: ${operationId}`);
    const full = resolve(packageRoot, path), info = lstatSync(full);
    if (!info.isFile() || info.isSymbolicLink() || info.size > 2 * 1024 * 1024 || !realpathSync(full).startsWith(`${realpathSync(packageRoot)}${sep}`)) throw new Error(`invalid native compression evidence: ${operationId}`);
    const bytes = readFileSync(full);
    if (createHash("sha256").update(bytes).digest("hex") !== digest) throw new Error(`native compression evidence digest mismatch: ${operationId}`);
    validateCompressionConfigNativeEvidence(JSON.parse(bytes.toString("utf8")), expectedBinding, operationId, packageRoot);
  } else if (managementConfigIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`independent native management evidence required: ${operationId}`);
    const effect = requireRecord(record.effectEvidence, `${operationId}.effectEvidence`);
    assertKeys(effect, `${operationId}.effectEvidence`, ["artifact", "sha256"]);
    const path = requireString(effect.artifact, `${operationId}.effectEvidence.artifact`), digest = requireString(effect.sha256, `${operationId}.effectEvidence.sha256`);
    if (!/^[a-f0-9]{64}$/.test(digest) || path !== `provenance/qualification/management-read-native-${digest}.json`) throw new Error(`native management evidence path mismatch: ${operationId}`);
    const full = resolve(packageRoot, path), info = lstatSync(full);
    if (!info.isFile() || info.isSymbolicLink() || info.size > 2 * 1024 * 1024 || !realpathSync(full).startsWith(`${realpathSync(packageRoot)}${sep}`)) throw new Error(`invalid native management evidence: ${operationId}`);
    const bytes = readFileSync(full);
    if (createHash("sha256").update(bytes).digest("hex") !== digest) throw new Error(`native management evidence digest mismatch: ${operationId}`);
    validateManagementReadNativeEvidence(JSON.parse(bytes.toString("utf8")), expectedBinding, operationId, packageRoot);
  } else if (settingsReadIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`independent native settings evidence required: ${operationId}`);
    const effect = requireRecord(record.effectEvidence, `${operationId}.effectEvidence`);
    assertKeys(effect, `${operationId}.effectEvidence`, ["artifact", "sha256"]);
    const path = requireString(effect.artifact, `${operationId}.effectEvidence.artifact`);
    const digest = requireString(effect.sha256, `${operationId}.effectEvidence.sha256`);
    if (!/^[a-f0-9]{64}$/.test(digest) || path !== `provenance/qualification/settings-read-native-${digest}.json`) throw new Error(`native settings evidence path mismatch: ${operationId}`);
    const full = resolve(packageRoot, path), info = lstatSync(full);
    if (!info.isFile() || info.isSymbolicLink() || info.size > 2 * 1024 * 1024 || !realpathSync(full).startsWith(`${realpathSync(packageRoot)}${sep}`)) throw new Error(`invalid native settings evidence: ${operationId}`);
    const bytes = readFileSync(full);
    if (createHash("sha256").update(bytes).digest("hex") !== digest) throw new Error(`native settings evidence digest mismatch: ${operationId}`);
    validateSettingsReadNativeEvidence(JSON.parse(bytes.toString("utf8")), expectedBinding, operationId, packageRoot);
  } else if (storedUsageIdentity(operationId)) {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`independent native stored usage evidence required: ${operationId}`);
    const effect = requireRecord(record.effectEvidence, `${operationId}.effectEvidence`);
    assertKeys(effect, `${operationId}.effectEvidence`, ["artifact", "sha256"]);
    const path = requireString(effect.artifact, `${operationId}.effectEvidence.artifact`), digest = requireString(effect.sha256, `${operationId}.effectEvidence.sha256`);
    if (!/^[a-f0-9]{64}$/.test(digest) || path !== `provenance/qualification/stored-usage-direct-native-${digest}.json`) throw new Error(`native stored usage evidence path mismatch: ${operationId}`);
    const full = resolve(packageRoot, path), info = lstatSync(full);
    if (!info.isFile() || info.isSymbolicLink() || info.size > 2 * 1024 * 1024 || !realpathSync(full).startsWith(`${realpathSync(packageRoot)}${sep}`)) throw new Error(`invalid native stored usage evidence: ${operationId}`);
    const bytes = readFileSync(full);
    if (createHash("sha256").update(bytes).digest("hex") !== digest) throw new Error(`native stored usage evidence digest mismatch: ${operationId}`);
    validateStoredUsageDirectNativeEvidence(JSON.parse(bytes.toString("utf8")), expectedBinding, operationId, packageRoot);
  } else if (operationId === "GET /api/providers/deprecated" || operationId === "GET /api/auth/csrf" || comboMetrics || operationId === "GET /api/admin/concurrency") {
    if (!binding.databaseInitializationRequired || record.effectEvidence === undefined) throw new Error(`independent effect evidence required: ${operationId}`);
    const effect = requireRecord(record.effectEvidence, `${operationId}.effectEvidence`);
    const prefix = operationId === "GET /api/auth/csrf" ? "provenance/qualification/csrf-lifecycle-" : operationId === "GET /api/admin/concurrency" ? "provenance/qualification/concurrency-lifecycle-" : comboMetrics ? "provenance/qualification/combo-lifecycle-" : "provenance/qualification/deprecated-provider-sweep-";
    if (typeof effect.artifact !== "string" || !effect.artifact.startsWith(prefix)) throw new Error(`effect evidence domain mismatch: ${operationId}`);
  } else if (record.effectEvidence !== undefined) throw new Error(`effect evidence is unsupported for ${operationId}`);
  if (binding.databaseInitializationRequired) validateCoreLifecycleEvidenceInBatch(lifecycleBatch, record.lifecycleEvidence, binding, operationId === "GET /api/auth/csrf" ? ["csrf", record.effectEvidence] : operationId === "GET /api/admin/concurrency" ? ["concurrency", record.effectEvidence] : comboMetrics ? ["comboMetrics", record.effectEvidence] : operationId === "GET /api/providers/deprecated" ? record.effectEvidence : undefined, operationId === "GET /api/auth/mfa/status", operationId === "GET /api/auth/sso/config", operationId === "GET /api/settings/require-login", operationId === "GET /api/a2a/status" ? record.a2aEvidence : undefined, operationId === "GET /api/a2a/tasks/history", operationId === "GET /api/admin/proxy-pool-visibility", operationId === "GET /api/analytics/auto-routing", operationId === "GET /api/analytics/compression", operationId === "GET /api/analytics/diversity");
  else if (record.lifecycleEvidence !== undefined) throw new Error(`lifecycle evidence is unsupported for ${operationId}`);
  const evidence = requireArray(record.evidence, `${operationId}.eligibility.evidence`);
  if (evidence.length === 0) throw new Error(`eligibility evidence is empty: ${operationId}`);
  return true;
}

function assertKeys(record: RecordValue, label: string, required: readonly string[], optional: readonly string[] = []): void {
  const allowed = new Set([...required, ...optional]);
  const missing = required.filter(key => !Object.prototype.hasOwnProperty.call(record, key));
  const extra = Object.keys(record).filter(key => !allowed.has(key));
  if (missing.length > 0 || extra.length > 0) {
    throw new Error(`${label} has missing keys [${missing.join(", ")}] or unsupported keys [${extra.join(", ")}]`);
  }
}

function stringList(value: unknown, label: string, nonempty = false): string[] {
  const values = requireArray(value, label);
  if ((nonempty && values.length === 0) || values.some(item => typeof item !== "string" || item.length === 0)) {
    throw new Error(`${label} must contain ${nonempty ? "one or more" : "only"} non-empty strings`);
  }
  const strings = values as string[];
  if (new Set(strings).size !== strings.length) throw new Error(`${label} contains duplicates`);
  return strings;
}

function matchesSourceOperationBinding(operationId: string, methods: readonly string[], pathTemplate: string): boolean {
  const separator = operationId.indexOf(" ");
  return separator > 0 && operationId.slice(separator + 1) === pathTemplate
    && methods.includes(operationId.slice(0, separator));
}

function validateSchemaValue(value: unknown, label: string): void {
  convertSchema(value, label);
}

function validateRequestContract(value: unknown, baseValue: unknown, operationId: string, routeFile: string): void {
  const request = requireRecord(value, `${operationId}.contract.request`);
  assertKeys(request, `${operationId}.contract.request`, ["pathSchema", "querySchema", "pathParameters", "parameters", "body", "specificationDocumented"], ["normalizations", "sourceValidator", "sourceNormalizer"]);
  validateSchemaValue(request.pathSchema, `${operationId}.contract.request.pathSchema`);
  validateSchemaValue(request.querySchema, `${operationId}.contract.request.querySchema`);
  if (typeof request.specificationDocumented !== "boolean") throw new Error(`${operationId}.contract.request.specificationDocumented must be boolean`);
  const base = requireRecord(baseValue, `${operationId}.base.request`);
  if (request.specificationDocumented !== base.specificationDocumented) throw new Error(`${operationId}.contract cannot relabel specification authority`);
  if (canonicalJson(toJson(request.pathParameters, "request.pathParameters")) !== canonicalJson(toJson(base.pathParameters, "base.pathParameters"))) {
    throw new Error(`${operationId}.contract cannot alter source-derived path serialization`);
  }
  const routeParameters = requireArray(request.parameters, `${operationId}.contract.parameters`);
  const specificationParameters = requireArray(base.parameters, `${operationId}.base.parameters`);
  const specificationPrefix = routeParameters.slice(0, specificationParameters.length);
  if (canonicalJson(toJson(specificationPrefix, "request specification parameters"))
    !== canonicalJson(toJson(specificationParameters, "base specification parameters"))) {
    throw new Error(`${operationId}.contract cannot alter or remove OpenAPI parameter serialization`);
  }
  const routeOnlyParameters = routeParameters.slice(specificationParameters.length);
  if (routeOnlyParameters.length > 0) {
    const querySchema = requireRecord(request.querySchema, `${operationId}.contract.querySchema`);
    const queryProperties = requireRecord(querySchema.properties, `${operationId}.contract.querySchema.properties`);
    const seen = new Set(specificationParameters.map(value => requireString(requireRecord(value, "base parameter").name, "base parameter.name")));
    for (const [index, value] of routeOnlyParameters.entries()) {
      const parameter = requireRecord(value, `${operationId}.contract.routeOnlyParameters[${index}]`);
      const label = `${operationId}.contract.routeOnlyParameters[${index}]`;
      if (parameter.in !== "query" || parameter.sourceFile !== routeFile || parameter.inputAllowed !== true
        || typeof parameter.name !== "string" || seen.has(parameter.name)
        || !Object.prototype.hasOwnProperty.call(queryProperties, parameter.name)
        || canonicalJson(toJson(parameter.schema, `${label}.schema`))
          !== canonicalJson(toJson(queryProperties[parameter.name], `${operationId}.querySchema.${String(parameter.name)}`))) {
        throw new Error(`${label} must be a unique query input bound to the pinned route and its matching schema`);
      }
      seen.add(parameter.name);
    }
  }
  const pathParameters = requireArray(request.pathParameters, `${operationId}.contract.pathParameters`);
  for (const [index, value] of pathParameters.entries()) {
    const parameter = requireRecord(value, `${operationId}.contract.pathParameters[${index}]`);
    assertKeys(parameter, `${operationId}.contract.pathParameters[${index}]`, ["name", "specName", "serialization", "required"], ["style", "explode"]);
    requireString(parameter.name, `${operationId}.pathParameter.name`);
    requireString(parameter.specName, `${operationId}.pathParameter.specName`);
    if (!["simple", "label", "matrix", "catch-all-segments"].includes(String(parameter.serialization)) || typeof parameter.required !== "boolean") {
      throw new Error(`${operationId}.contract.pathParameters[${index}] has unsupported serialization`);
    }
  }
  const parameters = requireArray(request.parameters, `${operationId}.contract.parameters`);
  for (const [index, value] of parameters.entries()) {
    const parameter = requireRecord(value, `${operationId}.contract.parameters[${index}]`);
    assertKeys(parameter, `${operationId}.contract.parameters[${index}]`, ["name", "in", "required", "style", "explode", "allowReserved", "schema", "inputAllowed"], ["sourceFile"]);
    const location = requireString(parameter.in, `${operationId}.parameter.in`);
    if (!["path", "query", "header", "cookie"].includes(location)
      || typeof parameter.required !== "boolean" || typeof parameter.explode !== "boolean"
      || typeof parameter.allowReserved !== "boolean" || typeof parameter.inputAllowed !== "boolean"
      || parameter.inputAllowed !== (location === "path" || location === "query")) {
      throw new Error(`${operationId}.contract.parameters[${index}] has invalid location or input permission`);
    }
    requireString(parameter.name, `${operationId}.parameter.name`);
    if (parameter.sourceFile !== undefined) {
      const sourceFile = requireString(parameter.sourceFile, `${operationId}.parameter.sourceFile`);
      if (!/^src\/app\/.+\/route\.ts$/.test(sourceFile)) throw new Error(`${operationId}.parameter.sourceFile must name a route receipt`);
    }
    requireString(parameter.style, `${operationId}.parameter.style`);
    validateSchemaValue(parameter.schema, `${operationId}.parameter.schema`);
  }
  const body = request.body;
  if (body !== null) {
    const bodyRecord = requireRecord(body, `${operationId}.contract.body`);
    assertKeys(bodyRecord, `${operationId}.contract.body`, ["required", "mediaType", "schema", "contentVariants"]);
    if (typeof bodyRecord.required !== "boolean" || !(bodyRecord.mediaType === null || typeof bodyRecord.mediaType === "string")) throw new Error(`${operationId}.contract.body has invalid required/mediaType`);
    if (bodyRecord.schema !== null) validateSchemaValue(bodyRecord.schema, `${operationId}.contract.body.schema`);
    const variants = requireArray(bodyRecord.contentVariants, `${operationId}.contract.body.contentVariants`);
    if (variants.length === 0) throw new Error(`${operationId}.contract.body.contentVariants cannot be empty`);
    for (const [index, item] of variants.entries()) {
      const variant = requireRecord(item, `${operationId}.contract.body.contentVariants[${index}]`);
      assertKeys(variant, `${operationId}.body.contentVariant`, ["mediaType", "schema"]);
      requireString(variant.mediaType, `${operationId}.body.contentVariant.mediaType`);
      if (variant.schema !== null) validateSchemaValue(variant.schema, `${operationId}.body.contentVariant.schema`);
    }
    const baseBody = base.body === null ? null : requireRecord(base.body, `${operationId}.base.body`);
    if (baseBody) {
      const baseVariants = requireArray(baseBody.contentVariants, `${operationId}.base.body.contentVariants`).map(item => requireRecord(item, "base body variant").mediaType);
      const variantTypes = variants.map(item => requireRecord(item, "body variant").mediaType);
      if (canonicalJson(toJson(variantTypes, "body media types")) !== canonicalJson(toJson(baseVariants, "base body media types"))) {
        throw new Error(`${operationId}.contract drops or changes documented request media types`);
      }
    }
  }
  if (request.sourceValidator !== undefined) {
    const binding = sourceRequestValidatorBinding(request.sourceValidator);
    if (!binding || !matchesSourceOperationBinding(operationId, binding.methods, binding.pathTemplate)) {
      throw new Error(`${operationId}.contract.request.sourceValidator is not allowed for this operation`);
    }
    if (body === null || !isRecord(body) || body.required !== true) {
      throw new Error(`${operationId}.contract.request.sourceValidator requires a required request body`);
    }
  }
  if (request.sourceNormalizer !== undefined) {
    const binding = sourceNormalizationBinding(request.sourceNormalizer);
    if (!binding || !matchesSourceOperationBinding(operationId, binding.methods, binding.pathTemplate)
      || (binding.section === "body" && (body === null || !isRecord(body) || body.required !== true))) {
      throw new Error(`${operationId}.contract.request.sourceNormalizer does not match its closed source operation`);
    }
  }
  if (request.normalizations !== undefined) {
    const normalizations = requireArray(request.normalizations, `${operationId}.contract.normalizations`);
    if (normalizations.length === 0) throw new Error(`${operationId}.contract.normalizations cannot be empty`);
    for (const [index, value] of normalizations.entries()) {
      const normalization = requireRecord(value, `${operationId}.contract.normalizations[${index}]`);
      assertKeys(normalization, `${operationId}.normalization`, ["section", "path", "kind"]);
      if (!["path", "query", "body"].includes(String(normalization.section))
        || !["trim-string", "trim-string-array"].includes(String(normalization.kind))) throw new Error(`${operationId}.contract.normalization is unsupported`);
      stringList(normalization.path, `${operationId}.normalization.path`, true);
    }
  }
  const baseNormalizations = base.normalizations;
  if (baseNormalizations !== undefined
    && canonicalJson(toJson(request.normalizations, `${operationId}.normalizations`)) !== canonicalJson(toJson(baseNormalizations, `${operationId}.base.normalizations`))) {
    throw new Error(`${operationId}.contract must preserve the exact pinned source normalization`);
  }
}

export function validateResponseContract(value: unknown, baseValue: unknown, operationId: string, source?: unknown, constructorWitnesses: readonly unknown[] = []): void {
  const response = requireRecord(value, `${operationId}.contract.response`);
  assertKeys(response, `${operationId}.contract.response`, ["statusCodes", "mediaType", "schema", "variants"]);
  const statusCodes = stringList(response.statusCodes, `${operationId}.response.statusCodes`);
  if (!(response.mediaType === null || typeof response.mediaType === "string")) throw new Error(`${operationId}.response.mediaType must be string or null`);
  if (response.schema !== null) validateSchemaValue(response.schema, `${operationId}.response.schema`);
  const variants = requireArray(response.variants, `${operationId}.response.variants`);
  const variantStatuses: string[] = [];
  const successfulTypes = new Set<string>();
  for (const [index, value] of variants.entries()) {
    const variant = requireRecord(value, `${operationId}.response.variants[${index}]`);
    assertKeys(variant, `${operationId}.response.variant`, ["statusCode", "content", "headers"], ["sourceFiles", "body"]);
    const status = requireString(variant.statusCode, `${operationId}.response.statusCode`);
    if (status !== "default" && !/^[1-5](?:\d{2}|XX)$/.test(status)) throw new Error(`${operationId}.response has unsupported status ${status}`);
    if (variant.body !== undefined && variant.body !== "empty") throw new Error(`${operationId}.response.body must be empty when present`);
    variantStatuses.push(status);
    if (variant.sourceFiles !== undefined) stringList(variant.sourceFiles, `${operationId}.response.sourceFiles`);
    const content = requireArray(variant.content, `${operationId}.response.content`);
    for (const [contentIndex, item] of content.entries()) {
      const contentVariant = requireRecord(item, `${operationId}.response.content[${contentIndex}]`);
      assertKeys(contentVariant, `${operationId}.response.contentVariant`, ["mediaType", "schema"], ["sourceFile"]);
      const mediaType = requireString(contentVariant.mediaType, `${operationId}.response.mediaType`);
      if (contentVariant.sourceFile !== undefined) {
        const sourceFile = requireString(contentVariant.sourceFile, `${operationId}.response.content.sourceFile`);
        if (!/^(?:src|packages)\/.+\.tsx?$/.test(sourceFile)) throw new Error(`${operationId}.response content source must identify a pinned source file`);
      }
      if (contentVariant.schema !== null) validateSchemaValue(contentVariant.schema, `${operationId}.response.content.schema`);
      if (/^2(?:\d{2}|XX)$/.test(status)) successfulTypes.add(mediaType);
    }
    const headers = requireRecord(variant.headers, `${operationId}.response.headers`);
    for (const [name, headerValue] of Object.entries(headers)) {
      const header = requireRecord(headerValue, `${operationId}.response.headers.${name}`);
      assertKeys(header, `${operationId}.response.header`, ["required", "schema"]);
      if (typeof header.required !== "boolean") throw new Error(`${operationId}.response.headers.${name}.required must be boolean`);
      if (header.schema !== null) validateSchemaValue(header.schema, `${operationId}.response.headers.${name}.schema`);
    }
  }
  if (canonicalJson(toJson(statusCodes, "response.statusCodes")) !== canonicalJson(toJson(variantStatuses, "response.variantStatuses"))) {
    throw new Error(`${operationId}.response.statusCodes must exactly match response variants`);
  }
  const expectedMedia = successfulTypes.size === 1 ? [...successfulTypes][0] : null;
  if (response.mediaType !== expectedMedia) throw new Error(`${operationId}.response.mediaType must summarize successful response variants`);

  if(managementProxyIdentity(operationId)){
    const identity=managementProxyIdentity(operationId)!,template={request:{parameters:[]},auth:{specificationAlternatives:[]},response:baseValue} as unknown as OperationSourceContract,route=`src/app${operationId.slice(4).replace('{id}','[id]')}/route.ts`;
    if(!isRecord(source)||source.file!==route||source.sha256!==identity[0]||source.gitBlobSha!==identity[1]||canonicalJson(toJson(response,'proxy response'))!==canonicalJson(toJson(managementProxyContract(operationId,template).response,'expected proxy response')))throw new Error(`${operationId} requires its exact source-bound response`);return;
  }
  const base = requireRecord(baseValue, `${operationId}.base.response`);
  const baseVariants = requireArray(base.variants, `${operationId}.base.response.variants`);
  if(settingsClusterIdentity(operationId)){
    const identity=settingsClusterIdentity(operationId)!,template={request:{},auth:{specificationAlternatives:[]},response:base} as unknown as OperationSourceContract;
    if(!isRecord(source)||source.file!==identity[2]||source.sha256!==identity[0]||source.gitBlobSha!==identity[1]||canonicalJson(toJson(response,'settings response'))!==canonicalJson(toJson(settingsClusterContract(operationId,template).response,'expected settings response')))throw new Error(`${operationId} requires exact settings response`);return;
  }
  if (compressionComboIdentity(operationId)) {
    const identity=compressionComboIdentity(operationId)!,template={request:{},auth:{specificationAlternatives:[]},response:base} as unknown as OperationSourceContract;
    if(!isRecord(source)||source.file!==identity[2]||source.sha256!==identity[0]||source.gitBlobSha!==identity[1]||canonicalJson(toJson(response,'combo response'))!==canonicalJson(toJson(compressionComboContract(operationId,template).response,'expected combo response')))throw new Error(`${operationId} requires exact combo response`);return;
  }
  if (serviceStatusIdentity(operationId)) {
    const identity=serviceStatusIdentity(operationId)!,template={request:{},auth:{specificationAlternatives:[]},response:base} as unknown as OperationSourceContract;
    if(!isRecord(source)||source.file!==`src/app${operationId.slice(4)}/route.ts`||source.sha256!==identity[0]||source.gitBlobSha!==identity[1]||canonicalJson(toJson(response,'service status response'))!==canonicalJson(toJson(serviceStatusContract(operationId,template).response,'expected service status response')))throw new Error(`${operationId} requires exact source-bound status response`);
    return;
  }
  if (serviceToggleIdentity(operationId)) {
    const identity=serviceToggleIdentity(operationId)!;
    if(!isRecord(source)||source.file!==`src/app${operationId.slice(5)}/route.ts`||source.sha256!==identity[0]||source.gitBlobSha!==identity[1]||canonicalJson(toJson(response,'service toggle response'))!==canonicalJson(toJson(serviceToggleResponse(operationId),'expected service toggle response'))) throw new Error(`${operationId} requires exact source-bound service response`);
    return;
  }
  if (operationId === COMBO_EXPORT_ID) {
    if (!isRecord(source) || source.file !== 'src/app/api/combos/export/route.ts' || source.sha256 !== COMBO_EXPORT_SHA256 || source.gitBlobSha !== COMBO_EXPORT_BLOB || canonicalJson(toJson(response, 'combo export response')) !== canonicalJson(toJson(comboExportResponse(base as unknown as Parameters<typeof comboExportResponse>[0]), 'expected combo export response'))) throw new Error('combo export requires exact source-bound response');
    return;
  }
  if(vscodeViewIdentity(operationId)){
    const identity=vscodeViewIdentity(operationId)!,template={request:{},auth:{specificationAlternatives:[]},response:base} as unknown as OperationSourceContract;
    const route=operationId===VSCODE_VIEW_SLUG?'src/app/api/v1/vscode/combos/[token]/[[...slug]]/route.ts':`src/app${operationId.slice(4).replace('{token}','[token]')}/route.ts`;
    if(!isRecord(source)||source.sha256!==identity[0]||source.gitBlobSha!==identity[1]||source.file!==route||canonicalJson(toJson(response,'VS Code view response'))!==canonicalJson(toJson(vscodeViewContract(operationId,template).response,'expected VS Code view response')))throw new Error(`${operationId} requires its exact source-bound response`);
    return;
  }
  if(vscodeCatalogIdentity(operationId)){
    const identity=vscodeCatalogIdentity(operationId)!;
    if(!isRecord(source)||source.sha256!==identity[0]||source.gitBlobSha!==identity[1]||source.file!==`src/app${operationId.slice(4).replace('{token}','[token]')}/route.ts`||canonicalJson(toJson(response,'vscode response'))!==canonicalJson(toJson(vscodeCatalogResponse(operationId,base as unknown as Parameters<typeof vscodeCatalogResponse>[1]),'expected vscode response')))throw new Error(`${operationId} requires the exact vscode catalog response`);
    return;
  }
  const templateIdentity = keyTemplateIdentity(operationId);
  if (templateIdentity) {
    const path = operationId.endsWith(" /api/key-templates") ? "src/app/api/key-templates/route.ts" : operationId.endsWith(" /api/key-templates/{id}") ? "src/app/api/key-templates/[id]/route.ts" : "src/app/api/keys/[id]/template-policy/route.ts";
    if (!isRecord(source) || source.file !== path || source.sha256 !== templateIdentity[0] || source.gitBlobSha !== templateIdentity[1] || canonicalJson(toJson(response, "template response")) !== canonicalJson(toJson((operationId.startsWith("GET ") ? keyTemplateReadResponse : keyTemplateWriteResponse)(operationId, base as unknown as Parameters<typeof keyTemplateReadResponse>[1]), "expected template response"))) throw new Error(`${operationId} requires the exact source-bound template response`);
    return;
  }
  if (["GET /healthz", "HEAD /healthz", "GET /readyz", "HEAD /readyz"].includes(operationId)) {
    const ready = operationId.endsWith("/readyz");
    const method = operationId.startsWith("GET ") ? "GET" : "HEAD";
    const sourceFile = ready ? "src/app/readyz/route.ts" : "src/app/healthz/route.ts";
    if (!isRecord(source) || source.file !== sourceFile
      || source.sha256 !== (ready ? "e96d11751fc0753a179e47e866460aca5fec212beba1eef98f41a2ef2c6537e8" : "616e3aa0c9d025311d2731dc3f708dff0651fd76ab0046b7daebb89e2055b52b")
      || source.gitBlobSha !== (ready ? "796db3b2158f65c2ca898efe6fda82780286f59a" : "5ac54700fd830c192ce62274d0963888f96e2989") || baseVariants.length !== 0
      || canonicalJson(toJson(response, "healthz response")) !== canonicalJson(toJson(healthzResponse(method, sourceFile), "expected healthz response"))) {
      throw new Error(`${operationId} requires the exact source-bound lifecycle response`);
    }
    return;
  }
  const cohortPreflight = preflightOperation(operationId);
  if (cohortPreflight) {
    const expected = preflightResponse();
    if (!isRecord(source) || source.file !== cohortPreflight.source.file
      || source.sha256 !== cohortPreflight.source.sha256 || source.gitBlobSha !== cohortPreflight.source.gitBlobSha
      || baseVariants.length !== 0 || canonicalJson(toJson(response, "preflight response")) !== canonicalJson(toJson(expected, "expected preflight response"))) {
      throw new Error(`${operationId} requires the exact source-bound preflight response`);
    }
    return;
  }
  if (operationId === "OPTIONS /api/gamification/anomalies") {
    const expected = { statusCodes: ["204", "503"], mediaType: null, schema: null, variants: [
      { statusCode: "204", content: [], headers: {}, body: "empty" },
      { statusCode: "503", content: [], headers: {} },
    ] };
    if (!isRecord(source) || source.file !== "src/app/api/gamification/anomalies/route.ts"
      || source.sha256 !== "58f5c529d88926c443eb2f4ba854d2c0765ffc15d1db95598bb21a1a733f653d"
      || source.gitBlobSha !== "79c2144be34670f5d6ea5c57a1af6638d791aa8a"
      || baseVariants.length !== 0 || canonicalJson(toJson(response, "OPTIONS response")) !== canonicalJson(toJson(expected, "expected OPTIONS response"))) {
      throw new Error(`${operationId} requires the exact source-bound preflight response`);
    }
    return;
  }
  const expectedStatuses = baseVariants.map(item => requireRecord(item, "base response variant").statusCode);
  const extra = variants.length === baseVariants.length + 1 ? variants[variants.length - 1] : undefined;
  const extraIsReasoningFailure = operationId === REASONING_OPERATION && isRecord(source)
    && source.file === REASONING_ROUTE && source.sha256 === REASONING_SHA256 && source.gitBlobSha === REASONING_GIT_BLOB
    && !expectedStatuses.includes("500") && isRecord(extra)
    && canonicalJson(toJson(extra, "reasoning framework response")) === canonicalJson(toJson({ statusCode: "500", content: [], body: "empty", headers: {} }, "expected reasoning framework response"));
  if (extraIsReasoningFailure) expectedStatuses.push("500");
  if (canonicalJson(toJson(variantStatuses, "response statuses")) !== canonicalJson(toJson(expectedStatuses, "base response statuses"))) {
    throw new Error(`${operationId}.contract drops or changes a documented or source-derived response status`);
  }
  for (const [index, item] of variants.slice(0, baseVariants.length).entries()) {
    const actual = requireRecord(item, "response variant");
    const expected = requireRecord(baseVariants[index], "base response variant");
    if (actual.body !== expected.body) throw new Error(`${operationId}.contract alters source-derived response body evidence`);
    const actualTypes = requireArray(actual.content, "response variant content")
      .map(content => requireRecord(content, "response content variant").mediaType);
    const expectedTypes = requireArray(expected.content, "base response content")
      .map(content => requireRecord(content, "base response content variant").mediaType);
    const sourceRecord = isRecord(source) ? source : undefined;
    const reporting = usageReportingIdentity(operationId);
    const reviewedReporting = !!reporting && actual.statusCode === "200" && sourceRecord?.sha256 === reporting[0] && sourceRecord?.gitBlobSha === reporting[1] && sourceRecord?.file === `src/app/api/usage/${operationId.endsWith("/history") ? "history" : "analytics"}/route.ts`;
    const specialized = typeof actual.statusCode === "string" && /^2\d\d$/.test(actual.statusCode) && expectedTypes.length === 0 && actualTypes.length === 1 && actualTypes[0] === "application/json" && (reviewedReporting || constructorWitnesses.some(witness => isRecord(witness) && Object.keys(witness).sort().join(",") === "method,sourceFile,statusCode" && witness.method === operationId.split(" ", 1)[0] && witness.statusCode === actual.statusCode && witness.sourceFile === sourceRecord?.file));
    if (!specialized && canonicalJson(toJson(actualTypes, "response media types")) !== canonicalJson(toJson(expectedTypes, "base response media types"))) {
      throw new Error(`${operationId}.contract drops or changes a documented or source-derived response media type`);
    }
    if (canonicalJson(toJson(actual.sourceFiles ?? null, "response variant sourceFiles")) !== canonicalJson(toJson(expected.sourceFiles ?? null, "base response variant sourceFiles"))) {
      throw new Error(`${operationId}.contract alters response status source provenance`);
    }
    const actualContent = requireArray(actual.content, "response content");
    const expectedContent = requireArray(expected.content, "base response content");
    for (const [contentIndex, contentValue] of actualContent.entries()) {
      const actualContentRecord = requireRecord(contentValue, "response content variant");
      if (specialized) {
        if (actualContentRecord.sourceFile !== sourceRecord?.file || actualContentRecord.mediaType !== "application/json") throw new Error(`${operationId}.specialized response media provenance mismatch`);
        continue;
      }
      const expectedContentRecord = requireRecord(expectedContent[contentIndex], "base response content variant");
      if (canonicalJson(toJson(actualContentRecord.sourceFile ?? null, "response content sourceFile"))
        !== canonicalJson(toJson(expectedContentRecord.sourceFile ?? null, "base response content sourceFile"))) {
        throw new Error(`${operationId}.contract alters response media source provenance`);
      }
    }
  }
}

function validateFieldMappings(value: unknown, label: string): void {
  for (const [index, item] of requireArray(value, label).entries()) {
    const mapping = requireRecord(item, `${label}[${index}]`);
    assertKeys(mapping, `${label}[${index}]`, ["target", "source"]);
    const target = requireRecord(mapping.target, `${label}[${index}].target`);
    assertKeys(target, `${label}[${index}].target`, ["section", "field"]);
    if (!["path", "query"].includes(String(target.section))) throw new Error(`${label}[${index}] has unsupported target section`);
    requireString(target.field, `${label}[${index}].target.field`);
    const source = requireRecord(mapping.source, `${label}[${index}].source`);
    assertKeys(source, `${label}[${index}].source`, ["section", "path"]);
    if (!["path", "query", "body", "result"].includes(String(source.section))) throw new Error(`${label}[${index}] has unsupported source section`);
    if (!Array.isArray(source.path) || source.path.some(part => typeof part !== "string")) throw new Error(`${label}[${index}].source.path must be string array`);
  }
}

function validateReconciliation(value: unknown, operationId: string): void {
  if (value === null) return;
  const relation = requireRecord(value, `${operationId}.contract.reconciliation`);
  assertKeys(relation, `${operationId}.reconciliation`, ["targetRead", "reconcile"]);
  const targetRead = requireRecord(relation.targetRead, `${operationId}.reconciliation.targetRead`);
  assertKeys(targetRead, `${operationId}.targetRead`, ["operationId", "inputs", "snapshot"], ["sourceView"]);
  requireString(targetRead.operationId, `${operationId}.targetRead.operationId`);
  validateFieldMappings(targetRead.inputs, `${operationId}.targetRead.inputs`);
  const snapshot = requireRecord(targetRead.snapshot, `${operationId}.targetRead.snapshot`);
  assertKeys(snapshot, `${operationId}.targetRead.snapshot`, ["kind", "identity", "state"], ["collectionPath", "selection"]);
  if (!["resource", "collection", "action"].includes(String(snapshot.kind))) throw new Error(`${operationId}.targetRead.snapshot.kind is invalid`);
  for (const field of ["identity", "state"]) {
    for (const [index, value] of requireArray(snapshot[field], `${operationId}.targetRead.snapshot.${field}`).entries()) {
      const projected = requireRecord(value, `${operationId}.snapshot.${field}[${index}]`);
      assertKeys(projected, `${operationId}.snapshot.${field}[${index}]`, ["name", "path"], ["sourceView"]);
      requireString(projected.name, `${operationId}.snapshot.${field}.name`);
      stringList(projected.path, `${operationId}.snapshot.${field}.path`);
      if (projected.sourceView !== undefined) {
        const binding = sourceStateViewBinding(projected.sourceView);
        if (field !== "state" || !binding || binding.section !== "body" || binding.readMethod !== "GET"
          || targetRead.operationId !== `${binding.readMethod} ${binding.pathTemplate}`) {
          throw new Error(`${operationId}.snapshot source state view does not match its closed target read`);
        }
      }
    }
  }
  if (snapshot.collectionPath !== undefined) stringList(snapshot.collectionPath, `${operationId}.targetRead.snapshot.collectionPath`, true);
  if (snapshot.selection !== undefined) {
    const selection = requireRecord(snapshot.selection, `${operationId}.targetRead.snapshot.selection`);
    assertKeys(selection, `${operationId}.targetRead.snapshot.selection`, ["input", "rowPath"]);
    const input = requireRecord(selection.input, `${operationId}.targetRead.snapshot.selection.input`);
    assertKeys(input, `${operationId}.selection.input`, ["section", "path"]);
    if (!["path", "query", "body"].includes(String(input.section))) throw new Error(`${operationId}.selection.input.section is invalid`);
    stringList(input.path, `${operationId}.selection.input.path`, true);
    stringList(selection.rowPath, `${operationId}.selection.rowPath`, true);
  }
  const reconciliation = requireRecord(relation.reconcile, `${operationId}.reconciliation.reconcile`);
  assertKeys(reconciliation, `${operationId}.reconcile`, ["operationId", "inputs", "outcome"]);
  requireString(reconciliation.operationId, `${operationId}.reconcile.operationId`);
  validateFieldMappings(reconciliation.inputs, `${operationId}.reconcile.inputs`);
  const outcome = requireRecord(reconciliation.outcome, `${operationId}.reconcile.outcome`);
  assertKeys(outcome, `${operationId}.reconcile.outcome`, ["kind", "identityFields", "stateFields"], ["expectedFromInput"]);
  if (!["exists", "absent", "matches", "upsert"].includes(String(outcome.kind))) throw new Error(`${operationId}.reconcile.outcome.kind is invalid`);
  if (targetRead.sourceView !== undefined
    && !sourceRelationViewMatches(targetRead.sourceView, operationId, targetRead.operationId, reconciliation.operationId, outcome.kind)) {
    throw new Error(`${operationId}.targetRead source relation view does not match its exact mutation and read operations`);
  }
  stringList(outcome.identityFields, `${operationId}.reconcile.identityFields`);
  stringList(outcome.stateFields, `${operationId}.reconcile.stateFields`);
  if (outcome.expectedFromInput !== undefined) {
    for (const [index, item] of requireArray(outcome.expectedFromInput, `${operationId}.reconcile.expectedFromInput`).entries()) {
      const expected = requireRecord(item, `${operationId}.expectedFromInput[${index}]`);
      assertKeys(expected, `${operationId}.expectedFromInput[${index}]`, ["name", "source"], ["sourceView"]);
      requireString(expected.name, `${operationId}.expectedFromInput.name`);
      const source = requireRecord(expected.source, `${operationId}.expectedFromInput.source`);
      assertKeys(source, `${operationId}.expectedFromInput.source`, ["section", "path"]);
      if (!["path", "query", "body"].includes(String(source.section))) throw new Error(`${operationId}.expectedFromInput.source.section is invalid`);
      const path = stringList(source.path, `${operationId}.expectedFromInput.source.path`);
      if (expected.sourceView !== undefined) {
        const binding = sourceStateViewBinding(expected.sourceView);
        const fields = requireArray(snapshot.state, `${operationId}.snapshot.state`).map(value => requireRecord(value, `${operationId}.snapshot.state field`));
        const field = fields.find(field => field.name === expected.name);
        if (!binding || binding.section !== "body" || binding.readMethod !== "GET"
          || !matchesSourceOperationBinding(operationId, binding.methods, binding.pathTemplate)
          || reconciliation.operationId !== `${binding.readMethod} ${binding.pathTemplate}`
          || field?.sourceView !== expected.sourceView || source.section !== "body" || path.length !== 0) {
          throw new Error(`${operationId}.expected source state view does not match its closed mutation`);
        }
      }
    }
  }
}

function validateReadCompleteness(value: unknown, operationId: string, readId: string): void {
  const proof = requireRecord(value, `${operationId}.readCompleteness`);
  if (proof.kind === "single-response") {
    assertKeys(proof, `${operationId}.readCompleteness`, ["kind", "sourceReason"]);
  } else if (proof.kind === "unpaginated-list") {
    assertKeys(proof, `${operationId}.readCompleteness`, ["kind", "sourceReason", "itemsPath", "totalPath", "identityPaths"]);
    stringList(proof.itemsPath, `${operationId}.readCompleteness.itemsPath`, true);
    stringList(proof.totalPath, `${operationId}.readCompleteness.totalPath`, true);
    const identities = requireArray(proof.identityPaths, `${operationId}.readCompleteness.identityPaths`);
    if (identities.length === 0 || identities.length > 4) throw new Error(`${operationId}.readCompleteness identity path count is invalid`);
    for (const path of identities) stringList(path, `${operationId}.readCompleteness.identityPath`, true);
    if (!sourceUnpaginatedListProofMatches(readId, proof, operationId)) throw new Error(`${operationId}.readCompleteness does not match a pinned complete list source`);
  } else throw new Error(`${operationId}.readCompleteness kind is unsupported`);
  requireString(proof.sourceReason, `${operationId}.readCompleteness.sourceReason`);
}

function validateMutationSafety(value: unknown, operationId: string, sideEffect: unknown, responseValue: unknown): void {
  if (value === null) {
    if (sideEffect !== "read" && sideEffect !== "unknown") throw new Error(`${operationId}.mutationSafety is required for mutations`);
    return;
  }
  if (sideEffect === "read") throw new Error(`${operationId}.read operation cannot carry mutation safety`);
  const safety = requireRecord(value, `${operationId}.mutationSafety`);
  assertKeys(safety, `${operationId}.mutationSafety`, ["preflight", "reconciliation", "settlement"]);
  const preflight = requireRecord(safety.preflight, `${operationId}.preflight`);
  if (preflight.kind === "required") {
    assertKeys(preflight, `${operationId}.preflight`, ["kind", "observations"], ["visibilityLimits"]);
    const observations = requireArray(preflight.observations, `${operationId}.observations`);
    if (observations.length < 1 || observations.length > 16) throw new Error(`${operationId}.preflight observation count is invalid`);
    if (preflight.visibilityLimits !== undefined) {
      const visibilityLimits = requireArray(preflight.visibilityLimits, `${operationId}.preflight.visibilityLimits`);
      if (visibilityLimits.length < 1 || visibilityLimits.length > 16) throw new Error(`${operationId}.preflight visibility limit count is invalid`);
      for (const [index, value] of visibilityLimits.entries()) {
        const limit = requireString(value, `${operationId}.preflight.visibilityLimits[${index}]`);
        if (limit.trim().length === 0 || limit.length > 500 || /[\u0000-\u001f\u007f]/.test(limit)) {
          throw new Error(`${operationId}.preflight visibility limit is empty, oversized, or contains control characters`);
        }
      }
    }
    const names = new Set<string>();
    for (const observationValue of observations) {
      const observation = requireRecord(observationValue, `${operationId}.observation`);
      assertKeys(observation, `${operationId}.observation`, ["name", "read", "readCompleteness"]);
      const name = requireString(observation.name, `${operationId}.observation.name`);
      const read = requireRecord(observation.read, `${operationId}.observation.read`);
      validateReadCompleteness(observation.readCompleteness, operationId, requireString(read.operationId, `${operationId}.observation.read.operationId`));
      if (names.has(name)) throw new Error(`${operationId}.observation name is duplicated`);
      names.add(name);
      if (read.sourceView !== undefined && !sourcePreflightViewMatches(read.sourceView, operationId, read.operationId)) {
        throw new Error(`${operationId}.source relation preflight does not match its exact mutation and read operation`);
      }
      const { sourceView: _sourceView, ...plainRead } = read;
      validateReconciliation({ targetRead: plainRead, reconcile: { operationId: read.operationId, inputs: [], outcome: { kind: "matches", identityFields: [], stateFields: [] } } }, operationId);
    }
  } else if (preflight.kind === "not-applicable") {
    assertKeys(preflight, `${operationId}.preflight`, ["kind", "sourceReason"]);
    requireString(preflight.sourceReason, `${operationId}.preflight.sourceReason`);
  } else if (preflight.kind === "unavailable") {
    assertKeys(preflight, `${operationId}.preflight`, ["kind", "reason"]);
    requireString(preflight.reason, `${operationId}.preflight.reason`);
  } else throw new Error(`${operationId}.preflight kind is invalid`);
  const reconciliation = requireRecord(safety.reconciliation, `${operationId}.mutationSafety.reconciliation`);
  if (reconciliation.kind === "unknown") assertKeys(reconciliation, `${operationId}.mutationSafety.reconciliation`, ["kind"]);
  else if (reconciliation.kind === "complete") {
    assertKeys(reconciliation, `${operationId}.mutationSafety.reconciliation`, ["kind", "postconditions"]);
    const postconditions = requireArray(reconciliation.postconditions, `${operationId}.postconditions`);
    if (postconditions.length < 1 || postconditions.length > 16) throw new Error(`${operationId}.postcondition count is invalid`);
    const names = new Set<string>();
    for (const value of postconditions) {
      const item = requireRecord(value, `${operationId}.postcondition`);
      assertKeys(item, `${operationId}.postcondition`, ["name", "relation", "readCompleteness"]);
      const name = requireString(item.name, `${operationId}.postcondition.name`);
      const relation = requireRecord(item.relation, `${operationId}.postcondition.relation`);
      const targetRead = requireRecord(relation.targetRead, `${operationId}.postcondition.targetRead`);
      validateReadCompleteness(item.readCompleteness, operationId, requireString(targetRead.operationId, `${operationId}.postcondition.targetRead.operationId`));
      if (names.has(name)) throw new Error(`${operationId}.postcondition name is duplicated`);
      names.add(name);
      validateReconciliation(item.relation, operationId);
    }
  } else throw new Error(`${operationId}.reconciliation kind is invalid`);
  const settlement = requireRecord(safety.settlement, `${operationId}.settlement`);
  assertKeys(settlement, `${operationId}.settlement`, ["responseComplete", "definiteRejection"]);
  const responseComplete = requireRecord(settlement.responseComplete, `${operationId}.responseComplete`);
  assertKeys(responseComplete, `${operationId}.responseComplete`, ["statusCodes"]);
  const statuses = requireArray(responseComplete.statusCodes, `${operationId}.responseComplete.statusCodes`);
  if (new Set(statuses).size !== statuses.length || statuses.some(status => !Number.isInteger(status) || Number(status) < 200 || Number(status) > 299)) throw new Error(`${operationId}.responseComplete status is invalid`);
  const response = requireRecord(responseValue, `${operationId}.response`);
  const declared = new Set(requireArray(response.statusCodes, `${operationId}.response.statusCodes`));
  if (statuses.some(status => !declared.has(String(status)))) throw new Error(`${operationId}.responseComplete status is not source declared`);
  if (settlement.definiteRejection !== null) throw new Error(`${operationId}.definiteRejection has no reviewed source classifier`);
}

function validateSourceAuthorizationPolicy(value: unknown, domain: string, operationId: string): void {
  const policy = requireRecord(value, `${operationId}.contract.auth.sourcePolicy`);
  if (policy.status !== "qualified" || policy.source !== "omniroute-v3.8.54") {
    throw new Error(`${operationId}.contract.auth.sourcePolicy must be qualified against the pinned source`);
  }
  const routeClass = requireString(policy.routeClass, `${operationId}.auth.sourcePolicy.routeClass`);
  const alternatives = requireArray(policy.alternatives, `${operationId}.auth.sourcePolicy.alternatives`);
  if (alternatives.length === 0) throw new Error(`${operationId}.auth.sourcePolicy.alternatives cannot be empty`);
  const managementKinds = ["management-api-key", "dashboard-session", "auth-disabled", "oma-access-token", "oma-whoami-bootstrap", "mcp-connect", "runtime-api-key", "metadata-api-key", "trusted-local", "preflight-anonymous"];
  const clientKinds = ["runtime-api-key", "metadata-api-key", "anonymous", "preflight-anonymous"];
  const allowedKinds = routeClass === "management" ? managementKinds : routeClass === "client-api" ? clientKinds
    : routeClass === "public" ? ["anonymous"] : routeClass === "local" ? ["trusted-local"] : [];
  if (allowedKinds.length === 0) throw new Error(`${operationId}.auth.sourcePolicy.routeClass is unsupported`);
  for (const [index, item] of alternatives.entries()) {
    const alternative = requireRecord(item, `${operationId}.auth.sourcePolicy.alternatives[${index}]`);
    const kind = requireString(alternative.kind, `${operationId}.auth.sourcePolicy.alternatives[${index}].kind`);
    if (!allowedKinds.includes(kind)) throw new Error(`${operationId}.auth.sourcePolicy alternative is invalid for ${routeClass}`);
    switch (kind) {
      case "preflight-anonymous":
        assertKeys(alternative, `${operationId}.sourcePolicy`, ["kind"]);
        const entry = preflightOperation(operationId);
        const anomaly = operationId === "OPTIONS /api/gamification/anomalies" && routeClass === "management";
        const expectedClass = entry?.routeClass === "MANAGEMENT" ? "management" : entry?.routeClass === "CLIENT_API" ? "client-api" : undefined;
        if ((!anomaly && (!entry || routeClass !== expectedClass)) || alternatives.length !== 1 || policy.localOnly !== false
          || (routeClass === "management" && (policy.handlerGuard !== "none" || policy.bootstrap !== "none"))) {
          throw new Error(`${operationId}.auth.sourcePolicy anonymous preflight is not a reviewed operation`);
        }
        break;
      case "management-api-key": {
        assertKeys(alternative, `${operationId}.sourcePolicy`, ["kind", "anyOf"]);
        const scopes = stringList(alternative.anyOf, `${operationId}.auth.sourcePolicy.management-api-key.anyOf`, true);
        if (scopes.some(scope => !["manage", "admin"].includes(scope))) throw new Error(`${operationId}.auth.sourcePolicy management key scopes are invalid`);
        break;
      }
      case "dashboard-session":
      case "anonymous":
        assertKeys(alternative, `${operationId}.sourcePolicy`, ["kind"]);
        break;
      case "auth-disabled":
        assertKeys(alternative, `${operationId}.sourcePolicy`, ["kind", "when"]);
        if (alternative.when !== "central-and-handler-auth-not-required") {
          throw new Error(`${operationId}.auth.sourcePolicy conditional authorization must retain its server-enforced condition`);
        }
        break;
      case "oma-access-token": {
        assertKeys(alternative, `${operationId}.sourcePolicy`, ["kind", "minimumScope"]);
        const separator = operationId.indexOf(" ");
        if (alternative.minimumScope !== requiredOmaScope(operationId.slice(0, separator), operationId.slice(separator + 1))) {
          throw new Error(`${operationId}.auth.sourcePolicy OMA scope differs from pinned source policy`);
        }
        break;
      }
      case "oma-whoami-bootstrap":
        assertKeys(alternative, `${operationId}.sourcePolicy`, ["kind", "operationId"]);
        if (alternative.operationId !== "GET /api/cli/whoami") throw new Error(`${operationId}.auth.sourcePolicy OMA bootstrap ID is invalid`);
        break;
      case "mcp-connect":
        assertKeys(alternative, `${operationId}.sourcePolicy`, ["kind", "pathPrefix", "handlerOptIn"]);
        if (alternative.pathPrefix !== "/api/mcp/" || alternative.handlerOptIn !== true || !operationId.endsWith("/api/mcp/") && !operationId.includes("/api/mcp/")) {
          throw new Error(`${operationId}.auth.sourcePolicy MCP exception is not bound to its opted-in route`);
        }
        break;
      case "runtime-api-key":
      case "metadata-api-key":
        assertKeys(alternative, `${operationId}.sourcePolicy`, ["kind", "sourceScopes"]);
        stringList(alternative.sourceScopes, `${operationId}.auth.sourcePolicy.${kind}.sourceScopes`);
        break;
      case "trusted-local":
        assertKeys(alternative, `${operationId}.sourcePolicy`, ["kind", "loopbackOnly"]);
        if (alternative.loopbackOnly !== true) throw new Error(`${operationId}.auth.sourcePolicy trusted-local boundary must be loopback-only`);
        break;
    }
  }
  if (routeClass === "management") {
    assertKeys(policy, `${operationId}.sourcePolicy`, ["status", "source", "routeClass", "localOnly", "handlerGuard", "bootstrap", "alternatives"]);
    if (typeof policy.localOnly !== "boolean" || typeof policy.handlerGuard !== "string" || !["none", "requireManagementAuth", "isAuthenticated"].includes(policy.handlerGuard)
      || !["none", "oma-whoami"].includes(String(policy.bootstrap))) throw new Error(`${operationId}.auth.sourcePolicy management fields are invalid`);
    if (policy.handlerGuard === "isAuthenticated"
      && (policy.bootstrap !== "none" || alternatives.some(item => !isRecord(item)
        || !["management-api-key", "dashboard-session", "auth-disabled"].includes(String(item.kind))))) {
      throw new Error(`${operationId}.auth.sourcePolicy isAuthenticated contains an unproven authorization alternative`);
    }
    const bootstrapCount = alternatives.filter(item => isRecord(item) && item.kind === "oma-whoami-bootstrap").length;
    if (policy.bootstrap === "oma-whoami") {
      if (operationId !== "GET /api/cli/whoami" || bootstrapCount !== 1) throw new Error(`${operationId}.auth.sourcePolicy bootstrap is not the exact whoami operation`);
    } else if (bootstrapCount !== 0 || operationId === "GET /api/cli/whoami") {
      throw new Error(`${operationId}.auth.sourcePolicy whoami must use its non-recursive bootstrap alternative`);
    }
  } else if (routeClass === "client-api") {
    assertKeys(policy, `${operationId}.sourcePolicy`, ["status", "source", "routeClass", "localOnly", "alternatives"]);
    if (typeof policy.localOnly !== "boolean") throw new Error(`${operationId}.auth.sourcePolicy client API localOnly must be boolean`);
  } else if (routeClass === "public") {
    assertKeys(policy, `${operationId}.sourcePolicy`, policy.optionalSessionCookie === undefined ? ["status", "source", "routeClass", "alternatives"] : ["status", "source", "routeClass", "alternatives", "optionalSessionCookie"]);
    if (policy.optionalSessionCookie !== undefined && (policy.optionalSessionCookie !== "dashboard-session" || operationId !== "GET /api/auth/status")) throw new Error(`${operationId}.auth.sourcePolicy optional session is not source-bound`);
    if (alternatives.length !== 1) throw new Error(`${operationId}.auth.sourcePolicy public route must have one anonymous alternative`);
  } else {
    assertKeys(policy, `${operationId}.sourcePolicy`, ["status", "source", "routeClass", "localOnly", "alternatives"]);
    if (policy.localOnly !== true || alternatives.length !== 1) throw new Error(`${operationId}.auth.sourcePolicy local route must be loopback-only`);
  }
  const has = (kind: string): boolean => alternatives.some(item => isRecord(item) && item.kind === kind);
  const compatible = domain === "management"
    ? routeClass === "management" && ["management-api-key", "dashboard-session", "oma-access-token", "oma-whoami-bootstrap", "mcp-connect", "trusted-local", "preflight-anonymous"].some(has)
    : domain === "runtime"
      ? ["client-api", "management"].includes(routeClass) && (has("runtime-api-key") || (preflightOperation(operationId) !== undefined && has("preflight-anonymous")))
      : domain === "metadata"
        ? ["client-api", "management"].includes(routeClass) && has("metadata-api-key")
        : domain === "public"
          ? routeClass === "public" && has("anonymous")
          : routeClass === "local" || (routeClass === "management" && has("trusted-local"));
  if (!compatible) throw new Error(`${operationId}.auth.sourcePolicy alternatives do not match credential domain ${domain}`);
  const entry = preflightOperation(operationId);
  if (entry) {
    const expectedClass = entry.routeClass === "MANAGEMENT" ? "management" : entry.routeClass === "CLIENT_API" ? "client-api" : "public";
    const expectedDomain = entry.routeClass === "MANAGEMENT" ? "management" : entry.routeClass === "CLIENT_API" ? "runtime" : "public";
    const expectedAlternative = entry.routeClass === "PUBLIC" ? "anonymous" : "preflight-anonymous";
    if (routeClass !== expectedClass || domain !== expectedDomain || alternatives.length !== 1 || !has(expectedAlternative)
      || (routeClass === "public" && policy.optionalSessionCookie !== undefined)) {
      throw new Error(`${operationId}.auth.sourcePolicy differs from its reviewed preflight route class`);
    }
  }
}

function validateOperationContract(value: unknown, base: RecordValue, operationId: string, routeFile: string, constructorWitnesses: readonly unknown[] = []): RecordValue {
  const contract = requireRecord(toJson(value, `${operationId}.contract`), `${operationId}.contract`);
  assertKeys(contract, `${operationId}.contract`, OPERATION_CONTRACT_FIELDS);
  validateRequestContract(contract.request, base.request, operationId, routeFile);
  const auth = requireRecord(contract.auth, `${operationId}.contract.auth`);
  assertKeys(auth, `${operationId}.contract.auth`, ["domain", "specificationAlternatives", "sourcePolicy"]);
  const domain = requireString(auth.domain, `${operationId}.contract.auth.domain`);
  if (!["public", "runtime", "metadata", "management", "local"].includes(domain)) throw new Error(`${operationId}.contract.auth.domain must be source-qualified`);
  validateSourceAuthorizationPolicy(auth.sourcePolicy, domain, operationId);
  const policy = requireRecord(auth.sourcePolicy, `${operationId}.auth.sourcePolicy`);
  if (policy.optionalSessionCookie !== undefined) {
    const source = requireRecord(base.source, `${operationId}.source`);
    const confirmation = requireRecord(contract.confirmation, `${operationId}.confirmation`);
    const retry = requireRecord(contract.retry, `${operationId}.retry`);
    if (source.file !== "src/app/api/auth/status/route.ts" || source.sha256 !== "fb7c44407ba45fa0cf7464cee27458d866d5ba80283ebfa6d5a1a544f3684ede"
      || !["unknown", "lifecycle"].includes(String(contract.sideEffect)) || confirmation.required !== true || retry.allowed !== false || retry.maxAttempts !== 1 || !Array.isArray(retry.statusCodes) || retry.statusCodes.length !== 0) {
      throw new Error(`${operationId}.optional session requires the exact gated source`);
    }
  }
  const baseAuth = requireRecord(base.auth, `${operationId}.base.auth`);
  if (canonicalJson(toJson(auth.specificationAlternatives, `${operationId}.auth.specificationAlternatives`))
    !== canonicalJson(toJson(baseAuth.specificationAlternatives, `${operationId}.base.auth.specificationAlternatives`))) {
    throw new Error(`${operationId}.contract cannot rewrite OpenAPI security alternatives`);
  }
  validateResponseContract(contract.response, base.response, operationId, base.source, constructorWitnesses);
  const secrets = requireRecord(contract.secrets, `${operationId}.contract.secrets`);
  assertKeys(secrets, `${operationId}.contract.secrets`, ["inputFields", "outputFields"]);
  stringList(secrets.inputFields, `${operationId}.secrets.inputFields`);
  stringList(secrets.outputFields, `${operationId}.secrets.outputFields`);
  if (!["read", "mutation", "secret", "lifecycle", "destructive", "unknown"].includes(String(contract.sideEffect))) {
    throw new Error(`${operationId}.contract.sideEffect is invalid`);
  }
  const pagination = requireRecord(contract.pagination, `${operationId}.contract.pagination`);
  assertKeys(pagination, `${operationId}.contract.pagination`, ["mode", "parameters"]);
  if (!["none", "offset", "cursor", "unknown"].includes(String(pagination.mode))) throw new Error(`${operationId}.pagination.mode is invalid`);
  stringList(pagination.parameters, `${operationId}.pagination.parameters`);
  const streaming = requireRecord(contract.streaming, `${operationId}.contract.streaming`);
  assertKeys(streaming, `${operationId}.contract.streaming`, ["mode", "framing"]);
  if (!["json", "text", "sse", "websocket", "binary", "unknown"].includes(String(streaming.mode))) throw new Error(`${operationId}.streaming.mode is invalid`);
  requireString(streaming.framing, `${operationId}.streaming.framing`);
  const confirmation = requireRecord(contract.confirmation, `${operationId}.contract.confirmation`);
  assertKeys(confirmation, `${operationId}.contract.confirmation`, ["required", "reason"]);
  if (typeof confirmation.required !== "boolean") throw new Error(`${operationId}.confirmation.required must be boolean`);
  requireString(confirmation.reason, `${operationId}.confirmation.reason`);
  const retry = requireRecord(contract.retry, `${operationId}.contract.retry`);
  assertKeys(retry, `${operationId}.contract.retry`, ["allowed", "maxAttempts", "statusCodes"]);
  if (typeof retry.allowed !== "boolean" || typeof retry.maxAttempts !== "number" || !Number.isInteger(retry.maxAttempts)
    || retry.maxAttempts < 1 || retry.maxAttempts > (providerInferenceRoute(operationId) ? 20 : 2)) throw new Error(`${operationId}.retry policy is invalid`);
  const retryStatuses = requireArray(retry.statusCodes, `${operationId}.retry.statusCodes`);
  if (retryStatuses.some(status => typeof status !== "number" || !Number.isInteger(status) || status < 100 || status > 599)) {
    throw new Error(`${operationId}.retry.statusCodes must be HTTP status integers`);
  }
  if (!retry.allowed && (retry.maxAttempts !== 1 || retryStatuses.length > 0)) throw new Error(`${operationId}.disabled retry must have one attempt and no statuses`);
  validateReconciliation(contract.reconciliation, operationId);
  validateMutationSafety(contract.mutationSafety, operationId, contract.sideEffect, contract.response);
  if (providerInferenceRoute(operationId)) {
    const expected = providerInferenceContract(operationId, contractFromOperation(base) as unknown as OperationSourceContract);
    if (canonicalJson(toJson(contract, "provider contract")) !== canonicalJson(toJson(expected, "reviewed provider contract"))) throw new Error(`${operationId} requires its reviewed provider contract`);
  }
  const vscodeView=vscodeViewIdentity(operationId);
  if(vscodeView){const source=requireRecord(base.source,`${operationId}.source`),expected=vscodeViewContract(operationId,contractFromOperation(base) as unknown as OperationSourceContract);if(source.sha256!==vscodeView[0]||source.gitBlobSha!==vscodeView[1]||canonicalJson(toJson(contract,'VS Code view contract'))!==canonicalJson(toJson(expected,'reviewed VS Code view contract')))throw new Error(`${operationId} requires its exact source-bound VS Code view contract`);}
  const vscodeIdentity=vscodeCatalogIdentity(operationId);
  if(vscodeIdentity){const source=requireRecord(base.source,`${operationId}.source`),expected=vscodeCatalogContract(operationId,contractFromOperation(base) as unknown as Parameters<typeof vscodeCatalogContract>[1]);if(source.sha256!==vscodeIdentity[0]||source.gitBlobSha!==vscodeIdentity[1]||canonicalJson(toJson(contract,'vscode contract'))!==canonicalJson(toJson(expected,'reviewed vscode contract')))throw new Error(`${operationId} requires the exact source-bound vscode contract`);}
  if(settingsClusterIdentity(operationId)){
    const source=requireRecord(base.source,`${operationId}.source`),identity=settingsClusterIdentity(operationId)!,expected=settingsClusterContract(operationId,contractFromOperation(base) as unknown as OperationSourceContract);
    if(source.sha256!==identity[0]||source.gitBlobSha!==identity[1]||canonicalJson(toJson(contract,'settings contract'))!==canonicalJson(toJson(expected,'reviewed settings contract')))throw new Error(`${operationId} requires exact settings contract`);
  }
  if (compressionComboIdentity(operationId)) {
    const source=requireRecord(base.source,`${operationId}.source`),identity=compressionComboIdentity(operationId)!,expected=compressionComboContract(operationId,contractFromOperation(base) as unknown as OperationSourceContract);
    if(source.sha256!==identity[0]||source.gitBlobSha!==identity[1]||canonicalJson(toJson(contract,'combo contract'))!==canonicalJson(toJson(expected,'reviewed combo contract')))throw new Error(`${operationId} requires exact combo contract`);
  }
  if (serviceStatusIdentity(operationId)) {
    const source=requireRecord(base.source,`${operationId}.source`),identity=serviceStatusIdentity(operationId)!,expected=serviceStatusContract(operationId,contractFromOperation(base) as unknown as OperationSourceContract);
    if(source.sha256!==identity[0]||source.gitBlobSha!==identity[1]||canonicalJson(toJson(contract,'service status contract'))!==canonicalJson(toJson(expected,'reviewed service status contract')))throw new Error(`${operationId} requires exact source-bound service status contract`);
  }
  if (serviceToggleIdentity(operationId)) {
    const source=requireRecord(base.source,`${operationId}.source`),identity=serviceToggleIdentity(operationId)!,expected=serviceToggleContract(operationId,contractFromOperation(base) as unknown as OperationSourceContract);
    if(source.sha256!==identity[0]||source.gitBlobSha!==identity[1]||canonicalJson(toJson(contract,'service toggle contract'))!==canonicalJson(toJson(expected,'reviewed service toggle contract')))throw new Error(`${operationId} requires exact source-bound service contract`);
  }
  const v1Identity = v1CatalogIdentity(operationId);
  const ompWriteIdentity=ompMutationIdentity(operationId);
  if(ompWriteIdentity){const source=requireRecord(base.source,`${operationId}.source`),expected=ompMutationContract(operationId,contractFromOperation(base) as unknown as OperationSourceContract);if(source.sha256!==ompWriteIdentity[0]||source.gitBlobSha!==ompWriteIdentity[1]||canonicalJson(toJson(contract,'OMP mutation contract'))!==canonicalJson(toJson(expected,'reviewed OMP mutation contract')))throw new Error(`${operationId} requires the exact source-bound OMP mutation contract`);}
  const mutationIdentity=cliMutationIdentity(operationId)??cliExtraIdentity(operationId);
  if(mutationIdentity){const source=requireRecord(base.source,`${operationId}.source`),expected=cliMutationContract(operationId,contractFromOperation(base) as unknown as OperationSourceContract);if(source.sha256!==mutationIdentity[0]||source.gitBlobSha!==mutationIdentity[1]||canonicalJson(toJson(contract,'CLI mutation contract'))!==canonicalJson(toJson(expected,'reviewed CLI mutation contract')))throw new Error(`${operationId} requires the exact source-bound CLI mutation contract`);}
  const cliIdentity = cliSevenIdentity(operationId) ?? cliMaskedIdentity(operationId);
  if (cliIdentity) {
    const source = requireRecord(base.source, `${operationId}.source`), expected = cliSettingsContract(operationId, contractFromOperation(base) as unknown as OperationSourceContract);
    if (source.sha256 !== cliIdentity[0] || source.gitBlobSha !== cliIdentity[1] || canonicalJson(toJson(contract,'CLI settings contract')) !== canonicalJson(toJson(expected,'reviewed CLI settings contract'))) throw new Error(`${operationId} requires exact source-bound CLI contract`);
  }
  const ompIdentity = ompSettingsIdentity(operationId);
  if (ompIdentity) {
    const source = requireRecord(base.source, `${operationId}.source`);
    const expected = ompSettingsContract(operationId, contractFromOperation(base) as unknown as OperationSourceContract);
    if (source.sha256 !== ompIdentity[0] || source.gitBlobSha !== ompIdentity[1] || canonicalJson(toJson(contract, 'OMP settings contract')) !== canonicalJson(toJson(expected, 'reviewed OMP settings contract'))) throw new Error(`${operationId} requires the exact source-bound OMP settings contract`);
  }
  if (operationId === HEALTH_HEAD_ID) {
    const source = requireRecord(base.source, `${operationId}.source`), expected = healthHeadContract(contractFromOperation(base) as unknown as OperationSourceContract);
    if (source.sha256 !== HEALTH_HEAD_SOURCE[0] || source.gitBlobSha !== HEALTH_HEAD_SOURCE[1] || canonicalJson(toJson(contract, 'health HEAD contract')) !== canonicalJson(toJson(expected, 'reviewed health HEAD contract'))) throw new Error(`${operationId} requires exact source-bound contract`);
  }
  if (v1Identity) {
    const source = requireRecord(base.source, `${operationId}.source`);
    const contractFor = catalogFourIdentity(operationId) ? catalogFourContract : v1CatalogContract;
    const expected = contractFor(operationId, contractFromOperation(base) as unknown as OperationSourceContract);
    if (source.sha256 !== v1Identity[0] || source.gitBlobSha !== v1Identity[1] || canonicalJson(toJson(contract, "v1 catalog contract")) !== canonicalJson(toJson(expected, "reviewed v1 catalog contract"))) throw new Error(`${operationId} requires the exact source-bound v1 catalog contract`);
  }
  const sqliteIdentity = sqliteReadIdentity(operationId);
  const discoveryIdentity = discoveryCatalogIdentity(operationId);
  if (discoveryIdentity) {
    const source = requireRecord(base.source, `${operationId}.source`);
    const expected = discoveryCatalogContract(operationId, contractFromOperation(base) as unknown as OperationSourceContract);
    if (source.sha256 !== discoveryIdentity[0] || source.gitBlobSha !== discoveryIdentity[1]
      || canonicalJson(toJson(contract, 'discovery contract')) !== canonicalJson(toJson(expected, 'reviewed discovery contract'))) throw new Error(`${operationId} requires the exact source-bound discovery contract`);
  }
  if (sqliteIdentity) {
    const source = requireRecord(base.source, `${operationId}.source`);
    const expected = sqliteReadContract(operationId, contractFromOperation(base) as unknown as Parameters<typeof sqliteReadContract>[1]);
    if (source.sha256 !== sqliteIdentity[0] || source.gitBlobSha !== sqliteIdentity[1]
      || canonicalJson(toJson(contract, "SQLite read contract")) !== canonicalJson(toJson(expected, "reviewed SQLite read contract"))) throw new Error(`${operationId} requires the exact source-bound SQLite read contract`);
  }
  const evaluationIdentity = evalReadIdentity(operationId);
  if (evaluationIdentity) {
    const source=requireRecord(base.source,`${operationId}.source`),expected=evalReadContract(operationId,contractFromOperation(base) as unknown as OperationSourceContract);
    if(source.sha256!==evaluationIdentity[0]||source.gitBlobSha!==evaluationIdentity[1]||canonicalJson(toJson(contract,'evaluation contract'))!==canonicalJson(toJson(expected,'reviewed evaluation contract')))throw new Error(`${operationId} requires the exact source-bound evaluation contract`);
  }
  const proxyIdentity=managementProxyIdentity(operationId);if(proxyIdentity){const source=requireRecord(base.source,`${operationId}.source`),expected=managementProxyContract(operationId,contractFromOperation(base) as unknown as OperationSourceContract);if(source.sha256!==proxyIdentity[0]||source.gitBlobSha!==proxyIdentity[1]||canonicalJson(toJson(contract,'proxy contract'))!==canonicalJson(toJson(expected,'reviewed proxy contract')))throw new Error(`${operationId} requires the exact proxy contract`);}
  const inventoryIdentity = dbInventoryIdentity(operationId);
  if (inventoryIdentity) {
    const source=requireRecord(base.source,`${operationId}.source`),expected=dbInventoryContract(operationId,contractFromOperation(base) as unknown as OperationSourceContract);
    if(source.sha256!==inventoryIdentity[0]||source.gitBlobSha!==inventoryIdentity[1]||canonicalJson(toJson(contract,'inventory contract'))!==canonicalJson(toJson(expected,'reviewed inventory contract')))throw new Error(`${operationId} requires the exact source-bound inventory contract`);
  }
  const keyGroupIdentity = keyGroupReadIdentity(operationId);
  if (keyGroupIdentity) {
    const source = requireRecord(base.source, `${operationId}.source`);
    const expected = keyGroupReadContract(operationId, contractFromOperation(base) as unknown as Parameters<typeof keyGroupReadContract>[1]);
    if (source.sha256 !== keyGroupIdentity[0] || source.gitBlobSha !== keyGroupIdentity[1] || canonicalJson(toJson(contract, 'key-group contract')) !== canonicalJson(toJson(expected, 'reviewed key-group contract'))) throw new Error(`${operationId} requires the exact source-bound key-group contract`);
  }
  const settingsIdentity = settingsStoreIdentity(operationId);
  if (settingsIdentity) {
    const source = requireRecord(base.source, `${operationId}.source`);
    const expected = settingsStoreContract(operationId, contractFromOperation(base) as unknown as Parameters<typeof settingsStoreContract>[1]);
    if (source.sha256 !== settingsIdentity[0] || source.gitBlobSha !== settingsIdentity[1] || canonicalJson(toJson(contract, 'settings store contract')) !== canonicalJson(toJson(expected, 'reviewed settings store contract'))) throw new Error(`${operationId} requires the exact source-bound settings store contract`);
  }
  const gameIdentity = gamificationReadIdentity(operationId);
  if (gameIdentity) {
    const source = requireRecord(base.source, `${operationId}.source`);
    const expected = gamificationReadContract(operationId, contractFromOperation(base) as unknown as Parameters<typeof gamificationReadContract>[1]);
    if (source.sha256 !== gameIdentity[0] || source.gitBlobSha !== gameIdentity[1] || canonicalJson(toJson(contract, "gamification contract")) !== canonicalJson(toJson(expected, "reviewed gamification contract"))) throw new Error(`${operationId} requires the exact source-bound gamification contract`);
  }
  const quotaPreview=quotaPreviewIdentity(operationId);
  if(quotaPreview){const source=requireRecord(base.source,`${operationId}.source`),expected=quotaPreviewContract(operationId,contractFromOperation(base) as unknown as OperationSourceContract);if(source.sha256!==quotaPreview[0]||source.gitBlobSha!==quotaPreview[1]||canonicalJson(toJson(contract,'quota preview contract'))!==canonicalJson(toJson(expected,'reviewed quota preview contract')))throw new Error(`${operationId} requires exact source-bound quota preview contract`);}
  const quotaListLog=quotaPoolListLogIdentity(operationId);
  if(quotaListLog){const source=requireRecord(base.source,`${operationId}.source`),expected=quotaPoolListLogContract(operationId,contractFromOperation(base) as unknown as OperationSourceContract);if(source.sha256!==quotaListLog[0]||source.gitBlobSha!==quotaListLog[1]||canonicalJson(toJson(contract,'quota list or log contract'))!==canonicalJson(toJson(expected,'reviewed quota list or log contract')))throw new Error(`${operationId} requires exact source-bound quota list or log contract`);}
  const quotaSchedule=quotaSchedulesIdentity(operationId);
  if(quotaSchedule){const source=requireRecord(base.source,`${operationId}.source`),expected=quotaSchedulesContract(operationId,contractFromOperation(base) as unknown as OperationSourceContract);if(source.sha256!==quotaSchedule[0]||source.gitBlobSha!==quotaSchedule[1]||canonicalJson(toJson(contract,'quota schedules contract'))!==canonicalJson(toJson(expected,'reviewed quota schedules contract')))throw new Error(`${operationId} requires exact source-bound quota schedules contract`);}
  const quotaPool=quotaPoolDetailIdentity(operationId);
  if(quotaPool){const source=requireRecord(base.source,`${operationId}.source`),expected=quotaPoolDetailContract(operationId,contractFromOperation(base) as unknown as OperationSourceContract);if(source.sha256!==quotaPool[0]||source.gitBlobSha!==quotaPool[1]||canonicalJson(toJson(contract,'quota pool contract'))!==canonicalJson(toJson(expected,'reviewed quota pool contract')))throw new Error(`${operationId} requires exact source-bound quota pool contract`);}
  const quotaModels=quotaKeyModelsIdentity(operationId);
  if(quotaModels){const source=requireRecord(base.source,`${operationId}.source`),expected=quotaKeyModelsContract(operationId,contractFromOperation(base) as unknown as OperationSourceContract);if(source.sha256!==quotaModels[0]||source.gitBlobSha!==quotaModels[1]||canonicalJson(toJson(contract,'quota key models contract'))!==canonicalJson(toJson(expected,'reviewed quota key models contract')))throw new Error(`${operationId} requires exact source-bound quota key models contract`);}
  const quotaPlan=quotaPlanIdentity(operationId);
  if(quotaPlan){const source=requireRecord(base.source,`${operationId}.source`),expected=quotaPlanContract(operationId,contractFromOperation(base) as unknown as OperationSourceContract);if(source.sha256!==quotaPlan[0]||source.gitBlobSha!==quotaPlan[1]||canonicalJson(toJson(contract,'quota plan contract'))!==canonicalJson(toJson(expected,'reviewed quota plan contract')))throw new Error(`${operationId} requires exact source-bound quota plan contract`);}
  const quotaGroups=quotaGroupsIdentity(operationId);
  if(quotaGroups){const source=requireRecord(base.source,`${operationId}.source`),expected=quotaGroupsContract(operationId,contractFromOperation(base) as unknown as OperationSourceContract);if(source.sha256!==quotaGroups[0]||source.gitBlobSha!==quotaGroups[1]||canonicalJson(toJson(contract,'quota groups contract'))!==canonicalJson(toJson(expected,'reviewed quota groups contract')))throw new Error(`${operationId} requires exact source-bound quota groups contract`);}
  const teamsIdentity=teamsReadIdentity(operationId);
  if(teamsIdentity){const source=requireRecord(base.source,`${operationId}.source`),expected=teamsReadContract(operationId,contractFromOperation(base) as unknown as OperationSourceContract);if(source.sha256!==teamsIdentity[0]||source.gitBlobSha!==teamsIdentity[1]||canonicalJson(toJson(contract,'team read contract'))!==canonicalJson(toJson(expected,'reviewed team read contract')))throw new Error(`${operationId} requires exact source-bound team read contract`);}
  const reportingIdentity = usageReportingIdentity(operationId);
  if (reportingIdentity) {
    const source = requireRecord(base.source, `${operationId}.source`),expected = usageReportingContract(operationId, contractFromOperation(base) as unknown as OperationSourceContract);
    if (source.sha256 !== reportingIdentity[0] || source.gitBlobSha !== reportingIdentity[1] || canonicalJson(toJson(contract,'usage reporting contract')) !== canonicalJson(toJson(expected,'reviewed usage reporting contract'))) throw new Error(`${operationId} requires exact source-bound usage reporting contract`);
  }
  const cacheHealthIdentity = usageCacheHealthIdentity(operationId);
  if (cacheHealthIdentity) {
    const source = requireRecord(base.source, `${operationId}.source`);
    const expected = usageCacheHealthContract(operationId, contractFromOperation(base) as unknown as OperationSourceContract);
    if (source.sha256 !== cacheHealthIdentity[0] || source.gitBlobSha !== cacheHealthIdentity[1] || canonicalJson(toJson(contract, 'usage cache health contract')) !== canonicalJson(toJson(expected, 'reviewed usage cache health contract'))) throw new Error(`${operationId} requires exact source-bound usage cache health contract`);
  }
  const localIdentity = usageModelsIdentity(operationId);
  if (localIdentity) {
    const source = requireRecord(base.source, `${operationId}.source`);
    const expected = usageModelsContract(operationId, contractFromOperation(base) as unknown as Parameters<typeof usageModelsContract>[1]);
    if (source.sha256 !== localIdentity[0] || source.gitBlobSha !== localIdentity[1] || canonicalJson(toJson(contract, "usage models contract")) !== canonicalJson(toJson(expected, "reviewed usage models contract"))) throw new Error(`${operationId} requires the exact source-bound usage models contract`);
  }
  const compressionIdentity = compressionConfigIdentity(operationId);
  const templateIdentity = keyTemplateIdentity(operationId);
  if (templateIdentity) {
    const source = requireRecord(base.source, `${operationId}.source`);
    const expected = (operationId.startsWith("GET ") ? keyTemplateReadContract : keyTemplateWriteContract)(operationId, contractFromOperation(base) as unknown as Parameters<typeof keyTemplateReadContract>[1]);
    if (source.sha256 !== templateIdentity[0] || source.gitBlobSha !== templateIdentity[1] || canonicalJson(toJson(contract, "template contract")) !== canonicalJson(toJson(expected, "expected template contract"))) throw new Error(`${operationId} requires the exact source-bound template contract`);
  }
  if (compressionIdentity) {
    const source = requireRecord(base.source, `${operationId}.source`);
    const expected = compressionConfigContract(operationId, contractFromOperation(base) as unknown as Parameters<typeof compressionConfigContract>[1]);
    if (source.sha256 !== compressionIdentity[0] || source.gitBlobSha !== compressionIdentity[1]
      || canonicalJson(toJson(contract, "compression contract")) !== canonicalJson(toJson(expected, "reviewed compression contract"))) throw new Error(`${operationId} requires the exact source-bound compression contract`);
  }
  const usageIdentity = storedUsageIdentity(operationId);
  if (usageIdentity) {
    const source = requireRecord(base.source, `${operationId}.source`);
    const expected = storedUsageContract(operationId, contractFromOperation(base) as unknown as Parameters<typeof storedUsageContract>[1]);
    if (source.sha256 !== usageIdentity[0] || source.gitBlobSha !== usageIdentity[1]
      || canonicalJson(toJson(contract, "stored usage contract")) !== canonicalJson(toJson(expected, "reviewed stored usage contract"))) {
      throw new Error(`${operationId} requires the exact source-bound stored usage contract`);
    }
  }
  return contract;
}

/** Source-bound method disposition; the sibling GET remains independently classified. */
export function retiredContextComboMethod(route: RecordValue, method: string): string | undefined {
  if ((method !== "PUT" && method !== "POST")
    || route.sourceFile !== "src/app/api/context/combos/default/route.ts"
    || route.routeTemplate !== "/api/context/combos/default"
    || route.sha256 !== "5142e03acbdfa65ceb5210a09a516110791a9bae9947c5de41d47f9aa8e902c7"
    || route.gitBlobSha !== "40a6516fe4ce1c8d2a4ee5eba2ff0661557157ea") return undefined;
  return "The pinned handler rejects this retired method with HTTP 410 after management authorization; use the compression settings operation instead.";
}

/** The six methods rehost an embedded service UI; OPTIONS is classified independently. */
export function embeddedServiceUiMethod(route: RecordValue, method: string): string | undefined {
  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'].includes(method)
    || route.sourceFile !== 'src/app/(dashboard)/dashboard/providers/services/[name]/embed/[[...path]]/route.ts'
    || route.routeTemplate !== '/dashboard/providers/services/{name}/embed/*path'
    || route.sha256 !== '32c8860fc039ed06a3140f6e61f45968fe08022d8ae19ebc22d5f9110e2d1fef'
    || route.gitBlobSha !== '9630180710f7b98f79777485d858a7bcf84e8dff'
    || route.resolvedImportsSha256 !== 'a5a0a80a3b82b89a00aced06f4abf5e0695cca6767e1d76effffe4bd4a7bacd6') return undefined;
  const exports = route.exports;
  if (!isRecord(exports) || !Array.isArray(exports.direct) || !exports.direct.includes(method)
    || !Array.isArray(exports.resolved) || !exports.resolved.includes(method)
    || !Array.isArray(exports.reExports) || exports.reExports.length !== 0) return undefined;
  return 'The pinned route rehosts an embedded service browser UI through a generic reverse proxy; its arbitrary paths and forwarded requests do not define an OmniRoute administration operation.';
}

/** Exact private transport and passive documentation methods from the pinned source. */
export function internalTransportOrDocumentationMethod(route: RecordValue, method: string): string | undefined {
  const reviewed: ReadonlyArray<readonly [string, string, string, string, string, string, string]> = [
    ['POST', '/api/internal/codex-responses-ws', 'src/app/api/internal/codex-responses-ws/route.ts', '78004e9289747f63d58b9170a2b6628b3172afc62d86efe6dbce2433411f96c4', '91f4fde752605b921d8f30ea99cc9ba42538062d', '636c216d6572cb16eec3fc5195fa280e37f8e558c4e01e454de6d9ee9bd8d9e1', 'The pinned route is a secret-gated internal WebSocket bridge protocol for server coordination, rather than an administration operation.'],
    ['POST', '/api/tools/traffic-inspector/internal/ingest', 'src/app/api/tools/traffic-inspector/internal/ingest/route.ts', 'b858c68a7c54d5831568adf058f4cef79ff218c28be73ba4ef23688752d44baa', '885b48ce5ac8f49c1d0c22c882d8a21b76cb22d1', '2fe17a672eef0989bf25790d0c97ab88045f18da8aace1da275129449479fc5a', 'The pinned route is a local secret-gated internal traffic-ingest protocol for the server traffic buffer, rather than an administration operation.'],
    ['GET', '/api/docs', 'src/app/api/docs/route.ts', '5be1f31375d5d7cfd2d65c02c33877d239cba28693d473c4439ce68f90c4f5b6', '978449f1d168f565d5036e84f3f43f9922a7155b', '4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945', 'The pinned route serves a passive API reference HTML shell, rather than an administration operation.'],
    ['GET', '/api/docs/codex-cli', 'src/app/api/docs/codex-cli/route.ts', 'f9e67e4c4f331d3c5ed2b3e6df59bdf45c6db5ffef997a4972ad6f138bf03a3c', 'f9ca26cf466fd870c83caf66a699a5686e8ffeb9', '4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945', 'The pinned route reads a bundled Markdown guide, rather than an administration operation.'],
  ];
  const match = reviewed.find(([m, path, file, digest, blob, closure]) => method === m && route.routeTemplate === path && route.sourceFile === file && route.sha256 === digest && route.gitBlobSha === blob && route.resolvedImportsSha256 === closure);
  if (!match) return undefined;
  const exports = route.exports;
  if (!isRecord(exports) || !Array.isArray(exports.direct) || !exports.direct.includes(method)
    || !Array.isArray(exports.resolved) || !exports.resolved.includes(method)
    || !Array.isArray(exports.reExports) || exports.reExports.length !== 0) return undefined;
  return match[6];
}

/** Project the reviewed effect receipt into the generated runtime qualification. */
export function qualificationEffectEvidence(operationId: string, eligibilityRecord: RecordValue): { effectSha256?: unknown } {
  return operationRequiresEffectEvidence(operationId)
    ? { effectSha256: requireRecord(eligibilityRecord.effectEvidence, `${operationId}.effectEvidence`).sha256 }
    : {};
}

function makeOperation(
  manifest: RecordValue,
  route: RecordValue,
  method: Method,
  eligibility: Map<string, RecordValue>,
  frameworkContextSha256: string,
  centralIngress: CentralIngressContext,
  explicitContract?: unknown,
  requireContract = false,
  sourceHasher = createTestCaseSourceHasher(),
  lifecycleBatch = createCoreLifecycleIdentityBatch(),
): RecordValue {
  const sourceTemplate = requireString(route.routeTemplate, `${String(route.sourceFile)}.routeTemplate`);
  const path = sourceTemplate.replace(/\*([A-Za-z0-9._~-]+)/g, "{$1}");
  if (normalizeNextRoutePath(requireString(route.sourceFile, "route.sourceFile")) !== sourceTemplate) throw new Error(`route template drift: ${String(route.sourceFile)}`);
  const operationId = `${method} ${path}`;
  const spec = specificationFor(manifest, method, path);
  const parameters = spec ? mergedParameters(spec, requireRecord(manifest.openapi, "manifest.openapi"), operationId) : [];
  const sourceQueryParameters = sourceQueryParameterHints(route, method, operationId);
  for (const sourceParameter of sourceQueryParameters) {
    const name = requireString(sourceParameter.name, `${operationId}.sourceQueryParameter.name`);
    const existing = parameters.find(parameter => parameter.in === "query" && parameter.name === name);
    if (existing) throw new Error(`${operationId} has both OpenAPI and source-only declarations for query parameter ${name}`);
    parameters.push(sourceParameter);
  }
  const sourceParams = sourcePathParameters(route);
  const pathProperties: Record<string, Json> = {};
  const pathRequired: string[] = [];
  const specPathNames = spec ? [...requireString(spec.path, `${operationId}.spec.path`).matchAll(/\{([^}]+)\}/g)].map(match => match[1]!).filter(Boolean) : [];
  if (spec && specPathNames.length !== sourceParams.length) throw new Error(`OpenAPI path parameter count differs from source: ${operationId}`);
  const pathParameters: Json[] = [];
  let sourcePathSchemaMissing = false;
  sourceParams.forEach((parameter, index) => {
    const specName = specPathNames[index];
    const documented = parameters.find(candidate => candidate.in === "path" && candidate.name === specName);
    const pathHint = parameter.catchAll ? sourcePathSchemaHint(route, method, parameter.name) : undefined;
    if (spec && !documented && !parameter.catchAll) sourcePathSchemaMissing = true;
    const style = documented === undefined || parameter.catchAll ? "simple" : requireString(documented.style, `${operationId}.path.${parameter.name}.style`);
    if (!["simple", "label", "matrix"].includes(style)) throw new Error(`${operationId}.path.${parameter.name} has unsupported path serialization ${style}`);
    let explode = false;
    if (documented !== undefined && !parameter.catchAll) {
      if (typeof documented.explode !== "boolean") throw new Error(`${operationId}.path.${parameter.name}.explode must be boolean`);
      explode = documented.explode;
    }
    const documentedSchema = documented === undefined ? undefined : toJson(documented.schema, `${operationId}.path.${parameter.name}.schema`);
    const sourceSegmentSchema: Json = { type: "string", minLength: 1 };
    pathProperties[parameter.name] = documentedSchema === undefined
      ? pathHint ?? sourceSegmentSchema
      : pathHint === undefined ? documentedSchema : { allOf: [documentedSchema, pathHint] };
    if (!parameter.optional) pathRequired.push(parameter.name);
    pathParameters.push(toJson({
      name: parameter.name,
      specName: specName ?? parameter.name,
      serialization: parameter.catchAll ? "catch-all-segments" : style,
      required: !parameter.optional,
      ...(documented === undefined || parameter.catchAll ? {} : { style, explode }),
    }, `${operationId}.pathParameters[${index}]`));
  });
  const pathSchema: Json = { type: "object", properties: pathProperties, additionalProperties: false, ...(pathRequired.length ? { required: [...new Set(pathRequired)].sort(compareText) } : {}) };
  const queryProperties: Record<string, Json> = {};
  const queryRequired: string[] = [];
  for (const parameter of parameters) {
    if (parameter.in === "query") {
      const name = requireString(parameter.name, `${operationId}.queryParameter.name`);
      queryProperties[name] = toJson(parameter.schema, `${operationId}.query.${name}.schema`);
      if (parameter.required) queryRequired.push(name);
    }
  }
  const querySchema: Json = { type: "object", properties: queryProperties, additionalProperties: false, ...(queryRequired.length ? { required: [...new Set(queryRequired)].sort(compareText) } : {}) };
  const body = requestBodyFor(spec, operationId);
  const normalizations = sourceRequestNormalizations(route, operationId);
  const request: Json = {
    pathSchema,
    querySchema,
    pathParameters,
    parameters: toJson(parameters, `${operationId}.parameters`),
    body,
    specificationDocumented: spec !== null,
    ...(normalizations === undefined ? {} : { normalizations }),
  };
  const responseHints = sourceResponseHints(route, operationId, centralIngress);
  const response = responseFor(spec, operationId, responseHints);
  const security = securityAlternatives(manifest, spec, operationId);
  const auth: Json = {
    domain: "unknown",
    specificationAlternatives: security,
    sourcePolicy: { status: "unknown" },
  };
  const specificationDiscrepancies = discrepancies(path, spec, sourcePathSchemaMissing);
  for (const parameter of sourceQueryParameters) {
    specificationDiscrepancies.push({
      code: "source-query-parameter-not-documented",
      authority: "source",
      detail: `${String(parameter.sourceFile)} reads optional query parameter ${String(parameter.name)}; its scalar form serialization and schema are derived from the handler and are not documented by OpenAPI.`,
    });
  }
  const documentedResponses = spec ? requireRecord(spec.responses, `${operationId}.responses`) : {};
  for (const hint of responseHints) {
    const documentedResponse = documentedResponses[hint.statusCode];
    const documentedContent = isRecord(documentedResponse) && isRecord(documentedResponse.content)
      ? documentedResponse.content
      : {};
    if (!Object.prototype.hasOwnProperty.call(documentedContent, hint.mediaType)) {
      specificationDiscrepancies.push({
        code: "source-response-status-or-media-not-documented",
        authority: "source",
        detail: `${hint.sourceFiles.join(", ")} establishes HTTP ${hint.statusCode} with ${hint.mediaType}; this source-derived status/media variant is preserved alongside OpenAPI declarations.`,
      });
    }
  }
  for (const [alternativeIndex, alternative] of security.entries()) {
    for (const [schemeIndex, value] of requireArray(alternative, `${operationId}.securityAlternatives[${alternativeIndex}]`).entries()) {
      const scheme = requireRecord(value, `${operationId}.securityAlternatives[${alternativeIndex}][${schemeIndex}]`);
      if (scheme.unresolved === true) {
        specificationDiscrepancies.push({
          code: "unresolved-security-scheme",
          authority: "specification",
          detail: `OpenAPI security requirement names undeclared scheme ${String(scheme.name)}; its form is preserved as unresolved and is not inferred.`,
        });
      }
    }
  }
  const sourceClass = requireString(route.classification, `${String(route.sourceFile)}.classification`);
  const retiredReason = sourceClass === "external" ? retiredContextComboMethod(route, method) ?? embeddedServiceUiMethod(route, method) ?? internalTransportOrDocumentationMethod(route, method) : undefined;
  const routeClass = retiredReason ? "source-justified-non-invokable" : sourceClass;
  const reason = retiredReason ?? (routeClass === "source-justified-non-invokable"
    ? requireString(route.classificationReason, `${String(route.sourceFile)}.classificationReason`)
    : "No operation-specific source-bound request/auth/side-effect/response behavior test is recorded.");
  const responseRecord = requireRecord(response, `${operationId}.response`);
  const responseVariants = requireArray(responseRecord.variants, `${operationId}.response.variants`);
  const responseMediaType = responseRecord.mediaType === null ? null : requireString(responseRecord.mediaType, `${operationId}.response.mediaType`);
  const requestRecord = requireRecord(request, `${operationId}.request`);
  const bodyRecord = requestRecord.body === null ? null : requireRecord(requestRecord.body, `${operationId}.request.body`);
  const requestMediaType = bodyRecord === null || bodyRecord.mediaType === null ? null : requireString(bodyRecord.mediaType, `${operationId}.request.body.mediaType`);
  const base: RecordValue = {
    operationId,
    method,
    pathTemplate: path,
    ...(operationId === "GET /api/admin/concurrency" || operationId === "GET /api/analytics/auto-routing" || operationId === "GET /api/admin/proxy-pool-visibility" || operationId === "GET /api/a2a/status" || operationId === "GET /api/a2a/tasks/history" || operationId === "GET /api/auth/status" || operationId === "GET /api/auth/sso/config" || operationId === "GET /api/settings/require-login" || requireArray(route.resolvedImports, `${operationId}.resolvedImports`).includes("src/lib/db/core.ts") ? { databaseInitializationRequired: true } : {}),
    request,
    response,
    mediaType: { request: requestMediaType, response: responseMediaType },
    auth,
    secrets: { inputFields: [], outputFields: [] },
    sideEffect: "unknown",
    pagination: { mode: "none", parameters: [] },
    streaming: {
      mode: responseVariants.some(variant => isRecord(variant) && requireArray(variant.content, `${operationId}.response.content`).some(content => isRecord(content) && content.mediaType === "text/event-stream")) ? "sse" : "unknown",
      framing: responseVariants.some(variant => isRecord(variant) && requireArray(variant.content, `${operationId}.response.content`).some(content => isRecord(content) && content.mediaType === "text/event-stream")) ? "text/event-stream" : "behavior-unverified",
    },
    confirmation: { required: true, reason: "Source-side effect and auth behavior have not been operation-qualified." },
    retry: { allowed: false, maxAttempts: 1, statusCodes: [] },
    source: {
      file: route.sourceFile,
      sha256: route.sha256,
      gitBlobSha: route.gitBlobSha,
      export: requireArray(requireRecord(route.exports, `${String(route.sourceFile)}.exports`).direct, "route.exports.direct").includes(method) ? "direct" : "re-export",
    },
    specification: {
      documented: spec !== null,
      path: spec?.path ?? null,
      operationId: spec?.operationId ?? null,
      discrepancies: specificationDiscrepancies,
    },
    reconciliation: null,
    mutationSafety: method === "GET" || method === "HEAD" || method === "OPTIONS" ? null : {
      preflight: { kind: "unavailable", reason: "No source-qualified preflight observation is recorded." },
      reconciliation: { kind: "unknown" },
      settlement: { responseComplete: { statusCodes: [] }, definiteRejection: null },
    },
  };
  const eligibilityRecord = eligibility.get(operationId);
  if (routeClass === "source-justified-non-invokable" && (eligibilityRecord || explicitContract !== undefined)) {
    throw new Error(`source-justified non-invokable operation cannot carry qualification: ${operationId}`);
  }
  if (eligibilityRecord && !Object.prototype.hasOwnProperty.call(eligibilityRecord, "contract")) {
    throw new Error(`eligibility record has no source-reviewed operation contract: ${operationId}`);
  }
  const contractValue = explicitContract !== undefined ? explicitContract : eligibilityRecord?.contract;
  if (requireContract && contractValue === undefined) throw new Error(`operationEvidenceBinding requires a source-reviewed contract: ${operationId}`);
  const effective: RecordValue = contractValue === undefined
    ? base
    : { ...base, ...validateOperationContract(contractValue, base, operationId, requireString(route.sourceFile, `${operationId}.sourceFile`), requireArray(route.unknownHeaderJson ?? [], `${operationId}.unknownHeaderJson`)) };
  if (eligibilityRecord && effective.sideEffect !== "read"
    && requireRecord(requireRecord(effective.mutationSafety, `${operationId}.mutationSafety`).preflight, `${operationId}.preflight`).kind === "unavailable") {
    throw new Error(`stored verified eligibility cannot promote a mutation with unavailable preflight: ${operationId}`);
  }
  const effectiveRequest = requireRecord(effective.request, `${operationId}.request`);
  const effectiveBody = effectiveRequest.body === null ? null : requireRecord(effectiveRequest.body, `${operationId}.request.body`);
  const effectiveResponse = requireRecord(effective.response, `${operationId}.response`);
  effective.mediaType = {
    request: effectiveBody === null || effectiveBody.mediaType === null ? null : requireString(effectiveBody.mediaType, `${operationId}.request.body.mediaType`),
    response: effectiveResponse.mediaType === null ? null : requireString(effectiveResponse.mediaType, `${operationId}.response.mediaType`),
  };
  const binding = bindingFor(effective, route, frameworkContextSha256, manifest);
  const effectiveAuth = requireRecord(effective.auth, `${operationId}.auth`);
  const effectivePolicy = requireRecord(effectiveAuth.sourcePolicy, `${operationId}.auth.sourcePolicy`);
  const verified = routeClass === "external" && effectivePolicy.status === "qualified"
    && validateEligibility(eligibilityRecord, operationId, route, binding, sourceHasher, lifecycleBatch);
  effective.coverage = routeClass === "source-justified-non-invokable"
    ? { status: "non-invokable", adapterId: null, reason }
    : verified
      ? providerInferenceRoute(operationId)
        ? { status: "invokable", adapterId: null, reason: null, execution: { kind: "provider", providerId: "omniroute", ...providerInferenceRoute(operationId) } }
        : { status: "invokable", adapterId: `typed.${method.toLowerCase()}.${path.toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "")}`, reason: null }
      : { status: "unqualified", adapterId: null, reason };
  if (verified && eligibilityRecord) {
    const test = requireRecord(eligibilityRecord.test, `${operationId}.eligibility.test`);
    const release = requireRecord(manifest.release, "manifest.release");
    effective.qualification = {
      releaseCommit: requireString(release.commit, "manifest.release.commit"),
      binding: outcomeBindingFor(route, binding),
      test: {
        id: requireString(test.id, `${operationId}.eligibility.test.id`),
        caseSha256: requireString(test.caseSha256, `${operationId}.eligibility.test.caseSha256`),
        outcomeSha256: requireString(test.outcomeSha256, `${operationId}.eligibility.test.outcomeSha256`),
      },
      ...(operationRequiresIngressEvidence(operationId) ? { ingressSha256: requireRecord(eligibilityRecord.ingressEvidence, `${operationId}.ingressEvidence`).sha256 } : {}),
      ...(binding.databaseInitializationRequired ? { lifecycleSha256: requireRecord(eligibilityRecord.lifecycleEvidence, `${operationId}.lifecycleEvidence`).sha256 } : {}),
      ...qualificationEffectEvidence(operationId, eligibilityRecord),
      ...(operationId === "GET /api/acp/agents" ? { nativeEvidenceSha256: requireRecord(eligibilityRecord.nativeEvidence, `${operationId}.nativeEvidence`).sha256 } : {}),
      ...(providerInferenceRoute(operationId) ? { executionSha256: requireRecord(eligibilityRecord.executionEvidence, `${operationId}.executionEvidence`).sha256 } : {}),
      ...(operationId === "GET /api/a2a/status" ? { a2aEvidenceSha256: requireRecord(eligibilityRecord.a2aEvidence, `${operationId}.a2aEvidence`).sha256 } : {}),
    };
  }
  return effective;
}
function validateClosedRelations(operations: readonly RecordValue[]): void {
  const byId = new Map(operations.map(operation => [String(operation.operationId), operation]));
  const requireRead = (operationId: string, relatedId: string, proof: unknown): void => {
    const related = byId.get(relatedId);
    if (!related || (related.method !== "GET" && related.method !== "HEAD")
      || requireRecord(related.coverage, `${relatedId}.coverage`).status !== "invokable") {
      throw new Error(`${operationId} references an unqualified or incomplete safety read: ${relatedId}`);
    }
    const pagination = requireRecord(related.pagination, `${relatedId}.pagination`);
    const completeness = requireRecord(proof, `${operationId}.readCompleteness`);
    if ((completeness.kind === "single-response" && pagination.mode !== "none")
      || (completeness.kind === "unpaginated-list"
        && (pagination.mode !== "offset" || !sourceUnpaginatedListProofMatches(relatedId, completeness, operationId)))) {
      throw new Error(`${operationId} references a safety read without a complete source proof: ${relatedId}`);
    }
  };
  for (const operation of operations) {
    const safety = operation.mutationSafety;
    if (safety !== null) {
      const contract = requireRecord(safety, `${String(operation.operationId)}.mutationSafety`);
      const preflight = requireRecord(contract.preflight, `${String(operation.operationId)}.preflight`);
      if (preflight.kind === "required") for (const value of requireArray(preflight.observations, "observations")) {
        const observation = requireRecord(value, "observation");
        const read = requireRecord(observation.read, "observation.read");
        requireRead(String(operation.operationId), requireString(read.operationId, "observation.read.operationId"), observation.readCompleteness);
      }
      const reconciliation = requireRecord(contract.reconciliation, "mutation reconciliation");
      if (reconciliation.kind === "complete") for (const value of requireArray(reconciliation.postconditions, "postconditions")) {
        const postcondition = requireRecord(value, "postcondition");
        const relation = requireRecord(postcondition.relation, "postcondition.relation");
        for (const key of ["targetRead", "reconcile"]) {
          const read = requireRecord(relation[key], `postcondition.${key}`);
          requireRead(String(operation.operationId), requireString(read.operationId, `postcondition.${key}.operationId`), postcondition.readCompleteness);
        }
      }
    }
    if (operation.reconciliation === null) continue;
    const relation = requireRecord(operation.reconciliation, `${String(operation.operationId)}.reconciliation`);
    for (const key of ["targetRead", "reconcile"] as const) {
      const side = requireRecord(relation[key], `${String(operation.operationId)}.reconciliation.${key}`);
      const relatedId = requireString(side.operationId, `${String(operation.operationId)}.reconciliation.${key}.operationId`);
      const related = byId.get(relatedId);
      if (!related) throw new Error(`${String(operation.operationId)} references a reconciliation operation outside the pinned inventory: ${relatedId}`);
      if (related.method !== "GET" && related.method !== "HEAD") throw new Error(`${String(operation.operationId)} reconciliation relation must reference a read operation: ${relatedId}`);
      if (requireRecord(related.coverage, `${relatedId}.coverage`).status !== "invokable") {
        throw new Error(`${String(operation.operationId)} reconciliation relation references an unqualified read operation: ${relatedId}`);
      }
    }
  }
}


export function generateOperations(manifestValue: unknown, eligibility = eligibilityRecords()): RecordValue {
  const manifest = requireRecord(manifestValue, "route source manifest");
  const routes = requireArray(manifest.routeFiles, "manifest.routeFiles").map((route, index) => requireRecord(route, `manifest.routeFiles[${index}]`));
  const framework = requireRecord(manifest.frameworkContext, "manifest.frameworkContext");
  const frameworkContextSha256 = requireString(framework.sha256, "manifest.frameworkContext.sha256");
  const centralIngress = validateCentralIngressContext(manifest, frameworkContextSha256);
  validateCentralResponseHintCoverage(routes, centralIngress);
  const operations: RecordValue[] = [];
  const seen = new Set<string>();
  const sourceHasher = createTestCaseSourceHasher();
  const lifecycleBatch = createCoreLifecycleIdentityBatch();
  for (const route of [...routes].sort((left, right) => compareText(String(left.sourceFile), String(right.sourceFile)))) {
    const exports = requireRecord(route.exports, `${String(route.sourceFile)}.exports`);
    for (const methodValue of requireArray(exports.resolved, `${String(route.sourceFile)}.exports.resolved`)) {
      const method = requireString(methodValue, "route export") as Method;
      if (!(METHODS as readonly string[]).includes(method)) throw new Error(`unsupported exported HTTP method ${method}`);
      const operation = makeOperation(manifest, route, method, eligibility, frameworkContextSha256, centralIngress, undefined, false, sourceHasher, lifecycleBatch);
      if (seen.has(operation.operationId as string)) throw new Error(`multiple source handlers map to ${String(operation.operationId)}; resolve the route ambiguity explicitly`);
      seen.add(operation.operationId as string);
      operations.push(operation);
    }
  }
  validateClosedRelations(operations);
  operations.sort((left, right) => compareText(String(left.operationId), String(right.operationId)));
  const methodCounts = Object.fromEntries(METHODS.map(method => [method, operations.filter(operation => operation.method === method).length]));
  const documentedOperations = operations.filter(operation => requireRecord(operation.specification, "operation.specification").documented === true).length;
  const nonInvokableOperations = operations.filter(operation => requireRecord(operation.coverage, "operation.coverage").status === "non-invokable").length;
  const invokableOperations = operations.filter(operation => requireRecord(operation.coverage, "operation.coverage").status === "invokable").length;
  const routeImportDigestEntries: [string, string][] = routes.map((route): [string, string] => [
    requireString(route.sourceFile, "route.sourceFile"),
    requireString(route.resolvedImportsSha256, `${String(route.sourceFile)}.resolvedImportsSha256`),
  ]);
  const sourceContext = {
    frameworkContextSha256,
    ...effectiveSourceBinding(manifest),
    routeImportDigests: Object.fromEntries(routeImportDigestEntries.sort(([left], [right]) => compareText(left, right))),
  };
  const openapi = requireRecord(manifest.openapi, "manifest.openapi");
  const discrepancies = requireRecord(manifest.discrepancies, "manifest.discrepancies");
  const sourceFiles = requireArray(requireRecord(manifest.sourceCorpus, "manifest.sourceCorpus").files, "manifest.sourceCorpus.files");
  const eligibilityJson = toJson(JSON.parse(readFileSync(eligibilityPath, "utf8")), "release eligibility");
  lifecycleBatch.finish();
  return {
    $schema: "./operations.schema.json",
    schemaVersion: 3,
    recordKind: "omniroute-operation-contract",
    release: toJson(manifest.release, "manifest.release"),
    generatedFrom: {
      manifest: "provenance/route-sources.json",
      manifestSha256: sha256(canonicalJson(toJson(manifest, "manifest"))),
      eligibility: "contracts/release-eligibility.json",
      eligibilitySha256: sha256(canonicalJson(eligibilityJson)),
      sourceCorpusFileCount: sourceFiles.length,
      authority: "pinned exported handler bytes/imports; framework policy context; OpenAPI as a separate specification source",
    },
    sourceContext,
    counts: {
      routeFiles: routes.length,
      sourceOperations: operations.length,
      openapiPaths: openapi.pathCount,
      openapiOperations: openapi.operationCount,
      documentedOperations,
      unmatchedSpecificationMethods: requireArray(discrepancies.specificationOnlyMethods, "specification-only methods").length,
      invokableOperations,
      nonInvokableOperations,
      unqualifiedOperations: operations.length - invokableOperations - nonInvokableOperations,
      methodCounts,
    },
    operations,
  };
}
// The source store rechecks file bytes on every read and returns a deeply frozen
// object for a digest. Keep derived indexes private and tied to that identity.
type SourceOperationIndex = {
  routes: RecordValue[];
  byPath: Map<string, RecordValue[]>;
  validated?: { frameworkContextSha256: string; centralIngress: CentralIngressContext };
};
const sourceOperationIndexes = new WeakMap<object, SourceOperationIndex>();

function sourceOperationFor(operationId: string): {
  manifest: RecordValue;
  route: RecordValue;
  method: Method;
  frameworkContextSha256: string;
  centralIngress: CentralIngressContext;
} {
  const separator = operationId.indexOf(" ");
  if (separator < 1) throw new Error(`invalid operation ID: ${operationId}`);
  const methodValue = operationId.slice(0, separator);
  if (!(METHODS as readonly string[]).includes(methodValue)) throw new Error(`invalid operation method: ${methodValue}`);
  const method = methodValue as Method;
  const path = operationId.slice(separator + 1);
  const manifest = requireRecord(readRouteSources(manifestPath), "route source manifest");
  let index = sourceOperationIndexes.get(manifest);
  if (!index) {
    const routes = requireArray(manifest.routeFiles, "manifest.routeFiles").map((route, position) => requireRecord(route, `manifest.routeFiles[${position}]`));
    const byPath = new Map<string, RecordValue[]>();
    for (const route of routes) {
      const template = requireString(route.routeTemplate, `${String(route.sourceFile)}.routeTemplate`).replace(/\*([A-Za-z0-9._~-]+)/g, "{$1}");
      const matches = byPath.get(template);
      if (matches) matches.push(route); else byPath.set(template, [route]);
    }
    index = { routes, byPath };
    sourceOperationIndexes.set(manifest, index);
  }
  const matches = (index.byPath.get(path) ?? []).filter(candidate =>
    requireArray(requireRecord(candidate.exports, `${String(candidate.sourceFile)}.exports`).resolved, "route exports").includes(method));
  if (matches.length !== 1) throw new Error(matches.length === 0
    ? `operation is absent from pinned source inventory: ${operationId}`
    : `operation maps ambiguously to pinned source handlers: ${operationId}`);
  const route = matches[0]!;
  if (route.classification !== "external") throw new Error(`source operation is not externally invokable: ${operationId}`);
  if (!index.validated) {
    const framework = requireRecord(manifest.frameworkContext, "manifest.frameworkContext");
    const frameworkContextSha256 = requireString(framework.sha256, "manifest.frameworkContext.sha256");
    const centralIngress = validateCentralIngressContext(manifest, frameworkContextSha256);
    validateCentralResponseHintCoverage(index.routes, centralIngress);
    index.validated = { frameworkContextSha256, centralIngress };
  }
  return { manifest, route, method, ...index.validated };
}

export function operationContractTemplate(operationId: string): RecordValue {
  const source = sourceOperationFor(operationId);
  const operation = makeOperation(source.manifest, source.route, source.method, new Map(), source.frameworkContextSha256, source.centralIngress);
  return contractFromOperation(operation);
}
/** Fail closed if the reviewed cache implementation is no longer in the pinned handler closure. */
export function assertCacheMetricsSourceBinding(operationId: string): void {
  if (operationId !== "GET /api/settings/cache-metrics" && operationId !== "DELETE /api/settings/cache-metrics") {
    throw new Error(`not a reviewed cache metrics operation: ${operationId}`);
  }
  const { manifest, route } = sourceOperationFor(operationId);
  const backend = "src/lib/db/settings/cacheMetrics.ts";
  const corpus = requireRecord(manifest.sourceCorpus, "manifest.sourceCorpus");
  const receipts = requireArray(corpus.files, "manifest.sourceCorpus.files")
    .map((value, index) => requireRecord(value, `manifest.sourceCorpus.files[${index}]`))
    .filter(receipt => receipt.path === backend);
  if (route.sha256 !== "1a8b1e376b02daa883d2d90eca5274684c4cdee7cb7a56d83d0a30f68032362a"
    || !requireArray(route.resolvedImports, `${operationId}.resolvedImports`).includes(backend)
    || receipts.length !== 1 || receipts[0]?.sha256 !== "f7776cc689e5ae183843487ece81d8ec8c764ec790db5e94af2cb0e284ff2fdc"
    || receipts[0]?.gitBlobSha !== "725f053280b17f5eaa210d770fe701399146b8c3") {
    throw new Error(`${operationId} cache metrics source differs from the reviewed handler and backend`);
  }
}

/** Bind the diagnostic fixture to each upstream snapshot owner, not only the route. */
export function assertConcurrencySourceBinding(): void {
  const operationId = "GET /api/admin/concurrency";
  const { manifest, route } = sourceOperationFor(operationId);
  const owners = [
    ["open-sse/services/rateLimitManager.ts", "aa0063219f37cdec0ebc7a76c62bfd3ae36fddae7f09424fbda825b2f1e68353", "4db0c3a4cc2fe61da287e4319b1b018c208bee00"],
    ["open-sse/services/rateLimitSemaphore.ts", "5a9ec64a646eb205f01e71b60b76af60cc14f3035c9c0d24fdb9b2ebd332bc55", "299ed0d754542a0e4dc3001bb1df92c2cd2438be"],
    ["open-sse/services/accountSemaphore.ts", "3b308d0995a4e1deb363e27c41d52a6f0e8d7aee593261618cd1303b1bd25eff", "549f69123b079df85703212e7bca35c3d1ebc864"],
  ];
  const receipts = requireArray(requireRecord(manifest.sourceCorpus, "manifest.sourceCorpus").files, "manifest.sourceCorpus.files")
    .map((value, index) => requireRecord(value, `manifest.sourceCorpus.files[${index}]`));
  const imports = requireArray(route.resolvedImports, `${operationId}.resolvedImports`);
  if (route.sha256 !== "d153dfc298841d3971c7ffab84f043386e4afd0902ccd64df874640c22f94a15"
    || route.gitBlobSha !== "7fd03e4742e0daecc8bb74f88abba0cd61cee9c9"
    || owners.some(([path, sha, blob]) => {
      const matching = receipts.filter(receipt => receipt.path === path);
      return !imports.includes(path) || matching.length !== 1 || matching[0]?.sha256 !== sha || matching[0]?.gitBlobSha !== blob;
    })) throw new Error("concurrency route or owner source differs from reviewed source");
}

/** Compute a source/contract binding only; explicit contracts never create eligibility. */
export function operationEvidenceBinding(operationId: string, explicitContract?: unknown): OperationEvidenceBinding {
  const source = sourceOperationFor(operationId);
  const contract = explicitContract !== undefined ? explicitContract : eligibilityRecords().get(operationId)?.contract;
  if (contract === undefined) throw new Error(`operationEvidenceBinding requires an explicit or stored source-reviewed contract: ${operationId}`);
  const operation = makeOperation(source.manifest, source.route, source.method, new Map(), source.frameworkContextSha256, source.centralIngress, contract, true);
  return outcomeBindingFor(source.route, bindingFor(operation, source.route, source.frameworkContextSha256, source.manifest));
}


export function generateContracts(): string {
  const manifest = readRouteSources(manifestPath);
  return `${JSON.stringify(sortJson(toJson(generateOperations(manifest), "operations")), null, 2)}\n`;
}

if (import.meta.main) {
  if (process.argv.includes("--check")) {
    const expected = readFileSync(outputPath, "utf8");
    if (expected !== generateContracts()) throw new Error("operations.json is stale; run bun scripts/generate-contracts.ts");
  } else {
    writeFileSync(outputPath, generateContracts());
  }
  const routeManifest = requireRecord(readRouteSources(manifestPath), "route source manifest");
  const centralIngress = requireRecord(routeManifest.centralIngress, "manifest.centralIngress");
  const coverage = requireRecord(centralIngress.coverage, "manifest.centralIngress.coverage");
  console.log(JSON.stringify({
    centralIngress: {
      apiOperationsConsidered: coverage.apiOperationsConsidered,
      managementPolicyOperations: coverage.managementPolicyOperations,
      publishedResponseVariants: coverage.publishedResponseVariants,
      skippedReasons: coverage.skippedReasons,
      pendingCoverage: coverage.pendingCoverage,
      pendingCoverageReleaseEffect: "no-exclusion",
    },
  }, null, 2));
}
