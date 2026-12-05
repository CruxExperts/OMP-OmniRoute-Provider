import { operationContractTemplate } from "../../scripts/generate-contracts.ts";
import { requiredOmaScope } from "../../src/admin/authorization-policy.ts";
import type { OperationSourceContract } from "../../src/admin/eligibility.ts";
import { getOperation, type JsonSchema, type OperationDescriptor } from "../../src/admin/registry.ts";
import type { ManagementConfigRead } from "./management-config-reads.fixture.ts";
const flag: JsonSchema = { type: "boolean" }, count: JsonSchema = { type: "integer", minimum: 0, maximum: 4294967295 };
const closed = (properties: Record<string, JsonSchema>): JsonSchema => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const views: Record<ManagementConfigRead, JsonSchema> = {
  "task-routing": closed({ enabled: flag, detectionEnabled: flag, taskModelCount: count }),
  "background-degradation": closed({ enabled: flag, mappingCount: count, patternCount: count }),
  "cli-versions": closed({ sources: { type: "array", items: { type: "string", enum: ["default", "settings", "env", "discovered"] } } }),
  "ip-filter": closed({ enabled: flag, mode: { type: "string", enum: ["blacklist", "whitelist"] }, blacklistCount: count, whitelistCount: count, tempBanCount: count }),
  "tier-config": closed({ providerOverrideCount: count, modelOverrideCount: count, freeProviderCount: count }),
};
export function managementConfigContract(name: ManagementConfigRead): OperationSourceContract {
  const id = `GET /api/settings/${name}`, template = operationContractTemplate(id) as unknown as OperationSourceContract;
  return { ...template, auth: { domain: "management", specificationAlternatives: template.auth.specificationAlternatives, sourcePolicy: { status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: false, handlerGuard: "requireManagementAuth", bootstrap: "none", alternatives: [{ kind: "management-api-key", anyOf: ["manage", "admin"] }, { kind: "dashboard-session" }, { kind: "auth-disabled", when: "central-and-handler-auth-not-required" }, { kind: "oma-access-token", minimumScope: requiredOmaScope("GET", `/api/settings/${name}`) }, { kind: "trusted-local", loopbackOnly: true }] } },
    response: { ...template.response, schema: views[name] }, secrets: { inputFields: [], outputFields: [] }, sideEffect: "lifecycle", pagination: { mode: "none", parameters: [] }, streaming: { mode: "json", framing: "application/json" }, confirmation: { required: true, reason: "A cold module import initializes the database and can initialize process state. These effects have uncertain settlement." }, retry: { allowed: false, maxAttempts: 1, statusCodes: [] }, reconciliation: null, mutationSafety: { preflight: { kind: "not-applicable", sourceReason: "No independent read settles initialization effects." }, reconciliation: { kind: "unknown" }, settlement: { responseComplete: { statusCodes: [] }, definiteRejection: null } } };
}
export function managementConfigDescriptor(name: ManagementConfigRead): OperationDescriptor {
  const id = `GET /api/settings/${name}`, original = getOperation(id);
  if (!original) throw new Error(`Missing operation: ${id}`);
  return { ...original, ...managementConfigContract(name) };
}
