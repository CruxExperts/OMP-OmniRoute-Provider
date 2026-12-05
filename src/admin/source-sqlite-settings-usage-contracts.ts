/** Candidate contracts only. Eligibility remains held until evidence is integrated. */
import type { OperationSourceContract } from "./eligibility.ts";
import type { JsonSchema } from "./registry.ts";
import { SQLITE_READ_IDENTITIES } from "./source-sqlite-settings-usage-reads.ts";

const object = (properties: Record<string, JsonSchema>): JsonSchema => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const count: JsonSchema = { type: "integer", minimum: 0 };
const boolean: JsonSchema = { type: "boolean" };
export function sqliteReadIdentity(id: string): readonly [string, string] | undefined {
  return Object.hasOwn(SQLITE_READ_IDENTITIES, id) ? SQLITE_READ_IDENTITIES[id] : undefined;
}

/** These projections do not imply a complete view of settings or usage records. */
export function sqliteReadContract(id: string, template: OperationSourceContract): OperationSourceContract {
  if (!sqliteReadIdentity(id)) throw new Error("unreviewed SQLite read operation");
  const utilization = id === "GET /api/usage/utilization", dates = id === "GET /api/usage/requests-by-provider-date";
  const query: Record<string, JsonSchema> = utilization ? { range: { type: "string", enum: ["24h"] } }
    : dates ? { range: { type: "string", enum: ["all"] } } : {};
  const parameters = Object.entries(query).map(([name, schema]) => ({ name, in: "query" as const, required: (utilization || dates) && name === "range", style: "form", explode: true, allowReserved: false, schema, inputAllowed: true, sourceFile: `src/app${id.slice(4)}/route.ts` }));
  let properties: Record<string, JsonSchema>;
  switch (id) {
    case "GET /api/settings/database": properties = { sectionCount: { type: "integer", const: 6 } }; break;
    case "GET /api/settings/codex-wakeups": properties = { taskCount: count, runCount: count }; break;
    case "GET /api/settings/pii": properties = { requestMaskingEnabled: boolean, responseSanitizationEnabled: boolean, availableTypeCount: count, enabledTypeCount: { type: ["integer", "null"], minimum: 0 }, customPatternCount: count }; break;
    case "GET /api/usage/call-logs/filters": properties = { providerCount: count, modelCount: count, accountCount: count, apiKeyCount: count, configuredKeyCount: count }; break;
    case "GET /api/usage/requests-by-provider-date": properties = { rowCount: count, dateSpecified: boolean }; break;
    case "GET /api/usage/utilization": properties = { timeRange: { type: "string", enum: ["1h", "24h", "7d", "30d"] }, bucketSizeMinutes: { type: "number", exclusiveMinimum: 0 }, providerCount: count, rowCount: count }; break;
    default: throw new Error("unreviewed SQLite read operation");
  }
  const guard = id === "GET /api/settings/database" ? "isAuthenticated" : utilization ? "none" : "requireManagementAuth";
  return {
    ...template,
    request: { ...template.request, pathSchema: object({}), pathParameters: [], querySchema: { type: "object", properties: query, ...((utilization || dates) ? { required: ["range"] } : {}), additionalProperties: false }, parameters, body: null },
    auth: { domain: "management", specificationAlternatives: template.auth.specificationAlternatives, sourcePolicy: {
      status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: false, handlerGuard: guard, bootstrap: "none", alternatives: [{ kind: "dashboard-session" }],
    } },
    response: { ...template.response, schema: object(properties) },
    secrets: { inputFields: [], outputFields: ["password", "token", "apiKey", "location", "connectionMeta", "customPatterns"] },
    sideEffect: "lifecycle", pagination: { mode: "none", parameters: [] }, streaming: { mode: "json", framing: "application/json" },
    confirmation: { required: true, reason: "This read can initialize the database and returns a restricted summary." },
    retry: { allowed: false, maxAttempts: 1, statusCodes: [] }, reconciliation: null,
    mutationSafety: { preflight: { kind: "not-applicable", sourceReason: "No independent read settles database initialization effects." }, reconciliation: { kind: "unknown" }, settlement: { responseComplete: { statusCodes: [] }, definiteRejection: null } },
  };
}
