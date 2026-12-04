/**
 * Count-only view reviewed against the v3.8.54 payload-rules route and
 * open-sse/services/payloadRules.ts (SHA-256 978a7cc9b43cc2382a10511f749c4af3d2ca991daf519ae8b711bab6f73901f6).
 * Rule contents and parameter names never leave the adapter.
 */
export const PAYLOAD_RULES_ID = "GET /api/settings/payload-rules";
const ROUTE_SHA256 = "08e631a81f9dd1a9e74381eba9f83fb2710f1a8e213df206b6ca26741332c53d";
const ROUTE_GIT_BLOB = "7a632e7e6a614aa54afb17ac4d89009acf905638";

export function payloadRuleCounts(identity: { operationId: string; sha256: string; gitBlobSha: string }, value: unknown): { defaultCount: number; overrideCount: number; filterCount: number; defaultRawCount: number } {
  if (identity.operationId !== PAYLOAD_RULES_ID || identity.sha256 !== ROUTE_SHA256 || identity.gitBlobSha !== ROUTE_GIT_BLOB
    || !value || typeof value !== "object" || Array.isArray(value)) throw new TypeError("Invalid payload rules response source");
  const record = value as Record<string, unknown>;
  if (Object.keys(record).sort().join(",") !== "default,defaultRaw,filter,override"
    || !Array.isArray(record.default) || !Array.isArray(record.override) || !Array.isArray(record.filter) || !Array.isArray(record.defaultRaw)) {
    throw new TypeError("Invalid payload rules response");
  }
  return { defaultCount: record.default.length, overrideCount: record.override.length, filterCount: record.filter.length, defaultRawCount: record.defaultRaw.length };
}
