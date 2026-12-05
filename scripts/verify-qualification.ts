import { verifyFreshSpecialtyFive } from './specialty-five-fresh.ts';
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
/** Compare freshly executed outcomes with reviewed, content-addressed reference evidence. */
export function verifyFreshQualification(): { verifiedOperations: number } {
  const eligibility = record(JSON.parse(readFileSync(resolve(root, "contracts/release-eligibility.json"), "utf8")));
  if (!Array.isArray(eligibility.operations)) throw new Error("Qualification operation inventory is missing");
  const sourceHasher = createTestCaseSourceHasher();
  for (const value of eligibility.operations) {
    const entry = record(value);
    if (entry.status !== "verified" || typeof entry.operationId !== "string") throw new Error("Invalid qualified operation identity");
    const test = record(entry.test);
    if (typeof test.id !== "string" || typeof test.observedOutcome !== "string" || !/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(test.observedOutcome)) throw new Error("Qualification must reference reviewed content-addressed evidence");
    const binding = operationEvidenceBinding(entry.operationId, entry.contract);
    const currentCase = sourceHasher.hash(test.id);
    if (test.caseSha256 !== currentCase) throw new Error(`Qualification test source changed: ${entry.operationId}`);
    const referenceOutcome = testOutcomeHash(entry.operationId, test.id, currentCase, binding, entry.contract, test.observedOutcome);
    if (referenceOutcome !== test.outcomeSha256) throw new Error(`Reviewed outcome digest changed: ${entry.operationId}`);
    const freshOutcome = testOutcomeHash(entry.operationId, test.id, currentCase, binding, entry.contract, outcomeArtifactPath(entry.operationId));
    if (freshOutcome !== referenceOutcome) throw new Error(`Fresh outcome differs from reviewed qualification: ${entry.operationId}`);
  }
  verifyFreshSpecialtyFive(eligibility.operations, root);
  verifyFreshV1CatalogHeads(eligibility.operations, root);
  verifyFreshIngressCohorts(eligibility.operations, root);
  verifyFreshSettingsReadNative(eligibility.operations, root);
  verifyFreshStoredUsageDirect(eligibility.operations, root);
  verifyFreshCompressionConfig(eligibility.operations, root);
  verifyFreshUsageModels(eligibility.operations, root);
  verifyFreshSqliteReads(eligibility.operations, root);
  verifyFreshDiscovery(eligibility.operations, root);
  verifyFreshCliOmp(eligibility.operations, root);
  verifyFreshGamificationReads(eligibility.operations, root);
  verifyFreshKeyTemplates(eligibility.operations, root);
  verifyFreshSettingsStore(eligibility.operations, root);
  verifyFreshManagementReadNative(eligibility.operations, root);
  return { verifiedOperations: eligibility.operations.length };
}
if (import.meta.main) console.log(JSON.stringify(verifyFreshQualification()));
