/** Source-bound compression reads. Qualification remains governed by evidence owners. */
import type { OperationSourceContract } from "./eligibility.ts";
import type { JsonSchema } from "./registry.ts";
export const COMPRESSION_CONFIG_IDENTITIES: Readonly<Record<string, readonly [string, string]>> = {
  "GET /api/settings/compression": ["f9dca3413ee8f2898415c8498e38eea811d25a429e03c05f76df8e31818f1157", "a19ab6bfd0a0c82b9a6a52d41b868a5fd4cdb142"],
  "GET /api/settings/compression/mcp-accessibility": ["0a3ae2f0152368bd6a860c2a6bfb40420bfa7e0f8c64f3c45d054711993477e4", "23f1731aa782450e8c629fa356fc1aa8a22d64db"],
  "GET /api/settings/compression/run-telemetry": ["776ceaab35b114d7a8c5d7540b4b16c4287ca1b8a40405872b02233260c4a3ca", "d5e797a75fd8f4fd6bff5b56e62f52aa08e174c1"],
};
export function compressionConfigIdentity(id: string): readonly [string, string] | undefined {
  return Object.hasOwn(COMPRESSION_CONFIG_IDENTITIES, id) ? COMPRESSION_CONFIG_IDENTITIES[id] : undefined;
}
const fields: Record<string, readonly string[]> = {
  "GET /api/settings/compression": ["enabled", "defaultMode", "autoTriggerMode", "autoTriggerTokens", "cacheMinutes", "preserveSystemPrompt", "preserveSystemPromptMode", "ultraEngine", "ultraSlmPrewarm", "aggressive"],
  "GET /api/settings/compression/mcp-accessibility": ["enabled", "maxTextChars", "collapseThreshold", "collapseKeepHead", "collapseKeepTail", "minLengthToProcess"],
  "GET /api/settings/compression/run-telemetry": ["totalRuns", "totalTokensSaved", "runsWithStyles", "bypassCount", "totalOutputTokens"],
};
const object = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("invalid compression object");
  return value as Record<string, unknown>;
};
export function projectCompressionConfig(identity: { operationId: string; sha256: string; gitBlobSha: string }, value: unknown): Record<string, unknown> {
  const expected = compressionConfigIdentity(identity.operationId);
  if (!expected || identity.sha256 !== expected[0] || identity.gitBlobSha !== expected[1]) throw Error("unreviewed compression source");
  const source = object(value);
  const result: Record<string, unknown> = {};
  const modes = ["off", "lite", "standard", "aggressive", "ultra", "rtk", "codex-responses", "omniglyph", "stacked"];
  const enums: Record<string, readonly string[]> = { defaultMode: modes, autoTriggerMode: modes, preserveSystemPromptMode: ["always", "whenNoCache", "never"], ultraEngine: ["heuristic", "slm"] };
  for (const field of fields[identity.operationId]!) {
    const item = source[field];
    if (field === "aggressive") {
      const count = object(item).maxTokensPerMessage;
      if (typeof count !== "number" || !Number.isInteger(count) || count < 256 || count > 32768) throw Error("invalid aggressive limit");
      result.aggressive = { maxTokensPerMessage: count };
    } else if (["enabled", "preserveSystemPrompt", "ultraSlmPrewarm"].includes(field)) {
      if (typeof item !== "boolean") throw Error("invalid compression flag");
      result[field] = item;
    } else if (enums[field]) {
      if (typeof item !== "string" || !enums[field]!.includes(item)) throw Error("invalid compression enum");
      result[field] = item;
    } else {
      if (typeof item !== "number" || !Number.isFinite(item)) throw Error("invalid compression number");
      if (field === "autoTriggerTokens" && (!Number.isInteger(item) || item < 0) || field === "cacheMinutes" && (!Number.isInteger(item) || item < 1)) throw Error("invalid compression bound");
      result[field] = item;
    }
  }
  if (identity.operationId.endsWith("/run-telemetry")) result.availability = "unknown";
  return result;
}
export function compressionConfigContract(id: string, template: OperationSourceContract): OperationSourceContract {
  if (!compressionConfigIdentity(id)) throw Error("unreviewed compression route");
  const telemetry = id.endsWith("/run-telemetry");
  const properties: Record<string, JsonSchema> = Object.fromEntries(fields[id]!.map(field => [field, { type: field === "enabled" ? "boolean" : "number" }]));
  if (id === "GET /api/settings/compression") {
    const mode: JsonSchema = { type: "string", enum: ["off", "lite", "standard", "aggressive", "ultra", "rtk", "codex-responses", "omniglyph", "stacked"] };
    Object.assign(properties, { defaultMode: mode, autoTriggerMode: mode, autoTriggerTokens: { type: "integer", minimum: 0 }, cacheMinutes: { type: "integer", minimum: 1 }, preserveSystemPrompt: { type: "boolean" }, preserveSystemPromptMode: { type: "string", enum: ["always", "whenNoCache", "never"] }, ultraEngine: { type: "string", enum: ["heuristic", "slm"] }, ultraSlmPrewarm: { type: "boolean" }, aggressive: { type: "object", properties: { maxTokensPerMessage: { type: "integer", minimum: 256, maximum: 32768 } }, required: ["maxTokensPerMessage"], additionalProperties: false } });
  }
  if (telemetry) properties.availability = { type: "string", const: "unknown" };
  return { ...template,
    auth: { domain: "management", specificationAlternatives: template.auth.specificationAlternatives, sourcePolicy: { status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: false, handlerGuard: "isAuthenticated", bootstrap: "none", alternatives: [{ kind: "management-api-key", anyOf: ["manage", "admin"] }, { kind: "dashboard-session" }, { kind: "auth-disabled", when: "central-and-handler-auth-not-required" }] } },
    response: { ...template.response, schema: { type: "object", properties, required: Object.keys(properties), additionalProperties: false } },
    secrets: { inputFields: [], outputFields: telemetry ? ["appliedStyleCounts"] : [] },
    sideEffect: "lifecycle", pagination: { mode: "none", parameters: [] }, streaming: { mode: "json", framing: "application/json" },
    confirmation: { required: true, reason: telemetry ? "A cold read initializes the database and telemetry table. Empty telemetry and storage failure have the same response." : "A cold read initializes the database, can seed compression defaults and may trigger optional model prewarming; cached values can lag changes." },
    retry: { allowed: false, maxAttempts: 1, statusCodes: [] }, reconciliation: null,
    mutationSafety: { preflight: { kind: "not-applicable", sourceReason: "No independent read settles initialization, caching or optional background effects." }, reconciliation: { kind: "unknown" }, settlement: { responseComplete: { statusCodes: [] }, definiteRejection: null } },
  };
}
