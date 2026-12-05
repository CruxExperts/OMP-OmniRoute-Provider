/** Research candidate only: closed summaries of pinned usage routes. No eligibility is granted here. */
import { requiredOmaScope } from "./authorization-policy.ts";
import type { OperationSourceContract } from "./eligibility.ts";
import type { JsonSchema } from "./registry.ts";

export const STORED_USAGE_IDENTITIES: Readonly<Record<string, readonly [string, string]>> = {
  "GET /api/usage/by-run": ["a07ea8704f1cf86aab5538a4c328d3d18aa3f8fb7e83f3e1c38cdd81c89b2dfd", "e074e9caba16ce1787a1ba68750d0be28b3c4655"],
  "GET /api/usage/model-latency-stats": ["bbf5bae04dd85446038f1654a0735885ba5a9c81c45483b0c7adf69fa5d88228", "bd096d94960e96b73596ace951f4c5282c0fc453"],
};
export function storedUsageIdentity(id: string): readonly [string, string] | undefined {
  return Object.hasOwn(STORED_USAGE_IDENTITIES, id) ? STORED_USAGE_IDENTITIES[id] : undefined;
}
const number: JsonSchema = { type: "number" };
const empty: JsonSchema = { type: "object", properties: {}, additionalProperties: false };
const latencyFields = { totalRequests: number, successfulRequests: number, successRate: number, avgLatencyMs: number, p50LatencyMs: number, p95LatencyMs: number };
const row = (properties: Record<string, JsonSchema>): JsonSchema => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
export function storedUsageContract(id: string, template: OperationSourceContract): OperationSourceContract {
  if (!storedUsageIdentity(id)) throw Error("unreviewed stored usage route");
  const byRun = id === "GET /api/usage/by-run";
  const properties: Record<string, JsonSchema> = byRun ? { run_id: { type: "string", minLength: 1, maxLength: 256 } } : {
    windowHours: { type: "number", exclusiveMinimum: 0, maximum: 720 }, minSamples: { type: "integer", minimum: 1 }, maxRows: { type: "integer", minimum: 1, maximum: 50000 }, provider: { type: "string", minLength: 1, maxLength: 64 }, model: { type: "string", minLength: 1, maxLength: 256 },
  };
  const parameters = Object.entries(properties).map(([name, schema]) => ({ name, in: "query" as const, required: byRun, style: "form", explode: true, allowReserved: false, schema, inputAllowed: true, sourceFile: `src/app/api/usage/${byRun ? "by-run" : "model-latency-stats"}/route.ts` }));
  const schema = byRun ? row({ rows: { type: "array", items: row({ amountUsd: number }) } }) : row({ windowHours: number, entries: { type: "array", items: row(latencyFields) } });
  return {
    ...template,
    request: { ...template.request, pathSchema: empty, pathParameters: [], querySchema: byRun ? { type: "object", properties, required: ["run_id"], additionalProperties: false } : template.request.querySchema, parameters: byRun ? parameters : template.request.parameters, body: null,
      normalizations: (byRun ? ["run_id"] : ["provider", "model"]).map(name => ({ section: "query" as const, path: [name], kind: "trim-string" as const })) },
    auth: { domain: "management", specificationAlternatives: template.auth.specificationAlternatives, sourcePolicy: {
      status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: false, handlerGuard: "requireManagementAuth", bootstrap: "none", alternatives: [
        { kind: "management-api-key", anyOf: ["manage", "admin"] }, { kind: "dashboard-session" }, { kind: "auth-disabled", when: "central-and-handler-auth-not-required" }, { kind: "oma-access-token", minimumScope: requiredOmaScope("GET", id.slice(4)) }, { kind: "trusted-local", loopbackOnly: true },
      ],
    } },
    response: { ...template.response, schema }, secrets: { inputFields: [], outputFields: ["runId", "requestId", "provider", "model", "apiKeyId", "usageEvidence", "generatedAt", "error"] },
    sideEffect: "lifecycle", pagination: { mode: "none", parameters: [] }, streaming: { mode: "json", framing: "application/json" }, confirmation: { required: true, reason: "Stored usage uses database initialization and a closed numeric projection." }, retry: { allowed: false, maxAttempts: 1, statusCodes: [] }, reconciliation: null, mutationSafety: { preflight: { kind: "not-applicable", sourceReason: "No independent read settles database initialization effects." }, reconciliation: { kind: "unknown" }, settlement: { responseComplete: { statusCodes: [] }, definiteRejection: null } },
  };
}
