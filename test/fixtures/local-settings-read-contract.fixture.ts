import { operationContractTemplate } from "../../scripts/generate-contracts.ts";
import { requiredOmaScope } from "../../src/admin/authorization-policy.ts";
import type { OperationSourceContract } from "../../src/admin/eligibility.ts";
import { getOperation, type JsonSchema, type OperationDescriptor } from "../../src/admin/registry.ts";
import type { SettingsRead } from "./local-settings-reads.fixture.ts";

const number: JsonSchema = { type: "number" }, count: JsonSchema = { type: "integer", minimum: 0, maximum: 4294967295 }, bool: JsonSchema = { type: "boolean" };
const views: Record<SettingsRead, JsonSchema> = {
  "auto-disable-accounts": { type: "object", properties: { enabled: bool, threshold: number, scope: { type: "string", enum: ["all", "subscription"] } }, required: ["enabled", "threshold", "scope"], additionalProperties: false },
  "combo-defaults": { type: "object", properties: { comboDefaults: { type: "object", properties: { maxRetries: number, retryDelayMs: number, fallbackDelayMs: number, handoffThreshold: number, maxMessagesForSummary: number, maxComboDepth: number, trackMetrics: bool, reasoningTokenBufferEnabled: bool, zeroLatencyOptimizationsEnabled: bool }, additionalProperties: false } }, required: ["comboDefaults"], additionalProperties: false },
  "thinking-budget": { type: "object", properties: { mode: { type: "string", enum: ["passthrough", "auto", "custom", "adaptive"] }, customBudget: number, effortLevel: { type: "string", enum: ["none", "low", "medium", "high", "xhigh", "max"] } }, required: ["mode", "customBudget", "effortLevel"], additionalProperties: false },
  "system-prompt": { type: "object", properties: { enabled: bool }, required: ["enabled"], additionalProperties: false },
  "payload-rules": { type: "object", properties: { defaultCount: count, overrideCount: count, filterCount: count, defaultRawCount: count }, required: ["defaultCount", "overrideCount", "filterCount", "defaultRawCount"], additionalProperties: false },
};

/** Candidate projections only; cold lifecycle and hosted ingress remain unqualified. */
export function localSettingsReadContract(name: SettingsRead): OperationSourceContract {
  const id = `GET /api/settings/${name}`, template = operationContractTemplate(id) as unknown as OperationSourceContract;
  const omitted = name === "system-prompt" ? ["prefixPrompt", "suffixPrompt", "prompt"] : name === "payload-rules" ? ["default", "override", "filter", "defaultRaw"] : name === "combo-defaults" ? ["providerOverrides", "handoffModel"] : [];
  return { ...template, auth: { domain: "management", specificationAlternatives: template.auth.specificationAlternatives, sourcePolicy: { status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: false, handlerGuard: "requireManagementAuth", bootstrap: "none", alternatives: [ { kind: "management-api-key", anyOf: ["manage", "admin"] }, { kind: "dashboard-session" }, { kind: "auth-disabled", when: "central-and-handler-auth-not-required" }, { kind: "oma-access-token", minimumScope: requiredOmaScope("GET", `/api/settings/${name}`) }, { kind: "trusted-local", loopbackOnly: true } ] } },
    response: { ...template.response, schema: views[name] }, secrets: { inputFields: [], outputFields: omitted }, sideEffect: "lifecycle", pagination: { mode: "none", parameters: [] }, streaming: { mode: "json", framing: "application/json" }, confirmation: { required: true, reason: "A cold module import initializes the database; runtime globals or file caches may also initialize. These effects have uncertain settlement." }, retry: { allowed: false, maxAttempts: 1, statusCodes: [] }, reconciliation: null, mutationSafety: { preflight: { kind: "not-applicable", sourceReason: "No independent read settles initialization effects." }, reconciliation: { kind: "unknown" }, settlement: { responseComplete: { statusCodes: [] }, definiteRejection: null } } };
}
export function localSettingsReadDescriptor(name: SettingsRead): OperationDescriptor {
  const id = `GET /api/settings/${name}`, original = getOperation(id);
  if (!original) throw new Error(`Missing operation: ${id}`);
  return { ...original, ...localSettingsReadContract(name) };
}
