/** Validate and sanitize the isolated ingress observation for one exact OPTIONS operation. */
type Entry = Record<string, unknown>;
const METHODS = "GET, POST, PUT, DELETE, PATCH, OPTIONS";
function record(value: unknown, label: string, keys: readonly string[]): Entry {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} must be an object`);
  const item = value as Entry;
  if (Object.keys(item).sort().join("\0") !== [...keys].sort().join("\0")) throw new Error(`${label} has unexpected fields`);
  return item;
}
function normal(value: unknown, label: string, expectedOrigin: string | null, expectedHeaders?: string): Entry {
  const row = record(value, label, ["status", "body", "allowOrigin", "allowMethods", "allowHeaders", "routeClass"]);
  if (row.status !== 204 || row.body !== "" || row.allowOrigin !== expectedOrigin || row.allowMethods !== METHODS
    || row.routeClass !== "MANAGEMENT" || typeof row.allowHeaders !== "string" || row.allowHeaders.length > 1024
    || (expectedHeaders !== undefined && row.allowHeaders !== expectedHeaders)) throw new Error(`${label} does not match the pinned preflight behavior`);
  return { ...row };
}
export function validateOptionsAnomaliesObservation(value: unknown): Entry {
  const evidence = record(value, "OPTIONS observation", ["anonymous", "invalidCredential", "allowedOrigin", "draining"]);
  const anonymous = normal(evidence.anonymous, "anonymous", null, "authorization, x-test");
  const invalidCredential = normal(evidence.invalidCredential, "invalidCredential", null, "authorization, x-test");
  const allowedOrigin = normal(evidence.allowedOrigin, "allowedOrigin", "https://allowed.example", "authorization, x-test");
  const draining = record(evidence.draining, "draining", ["status", "body", "routeClass", "retryAfter"]);
  if (draining.status !== 503 || draining.routeClass !== "MANAGEMENT" || draining.retryAfter !== "5") throw new Error("draining response does not match pinned behavior");
  let body: unknown = draining.body;
  if (typeof body === "string") { if (body.length > 4096) throw new Error("draining body exceeds its limit"); try { body = JSON.parse(body) as unknown; } catch { throw new Error("draining body is not JSON"); } }
  const outer = record(body, "draining body", ["error"]);
  const error = record(outer.error, "draining error", ["code", "message", "correlationMatchesRequestId"]);
  if (error.code !== "SERVICE_UNAVAILABLE" || error.message !== "Server is shutting down" || error.correlationMatchesRequestId !== true) throw new Error("draining error does not match pinned behavior");
  return { anonymous, invalidCredential, allowedOrigin, draining: { status: 503, routeClass: "MANAGEMENT", retryAfter: "5", error: { code: error.code, message: error.message, correlationIdPresent: true } } };
}
