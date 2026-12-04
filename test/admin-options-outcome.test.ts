import { expect, test } from "bun:test";
import { validateOptionsAnomaliesObservation } from "../src/admin/options-ingress.ts";
import { validateResponseContract } from "../scripts/generate-contracts.ts";
import { operationRequiresIngressEvidence } from "../src/admin/eligibility.ts";

test("OPTIONS ingress validation accepts only the selected source behavior and removes correlation data", () => {
  const row = { status: 204, body: "", allowOrigin: null, allowMethods: "GET, POST, PUT, DELETE, PATCH, OPTIONS", allowHeaders: "authorization, x-test", routeClass: "MANAGEMENT" };
  const value = { anonymous: row, invalidCredential: { ...row }, allowedOrigin: { ...row, allowOrigin: "https://allowed.example" }, draining: { status: 503, routeClass: "MANAGEMENT", retryAfter: "5", body: { error: { code: "SERVICE_UNAVAILABLE", message: "Server is shutting down", correlationMatchesRequestId: true } } } };
  const result = validateOptionsAnomaliesObservation(value);
  expect(JSON.stringify(result)).not.toContain("fixture-request-id");
  expect(() => validateOptionsAnomaliesObservation({ ...value, anonymous: { ...row, allowOrigin: "https://untrusted.example" } })).toThrow();
  expect(() => validateOptionsAnomaliesObservation({ ...value, draining: { ...value.draining, status: 204 } })).toThrow();
  expect(() => validateOptionsAnomaliesObservation({ ...value, invalidCredential: { ...row, authorization: "secret" } })).toThrow();
  expect(() => validateOptionsAnomaliesObservation({ ...value, allowedOrigin: { ...row, allowOrigin: "*" } })).toThrow();
});

test("OPTIONS response specialization is bound to one immutable handler", () => {
  const id = "OPTIONS /api/gamification/anomalies";
  const source = { file: "src/app/api/gamification/anomalies/route.ts", sha256: "58f5c529d88926c443eb2f4ba854d2c0765ffc15d1db95598bb21a1a733f653d", gitBlobSha: "79c2144be34670f5d6ea5c57a1af6638d791aa8a" };
  const base = { statusCodes: [], mediaType: null, schema: null, variants: [] };
  const response = { statusCodes: ["204", "503"], mediaType: null, schema: null, variants: [{ statusCode: "204", content: [], headers: {}, body: "empty" }, { statusCode: "503", content: [], headers: {} }] };
  expect(() => validateResponseContract(response, base, id, source)).not.toThrow();
  expect(() => validateResponseContract(response, base, id, { ...source, sha256: "0".repeat(64) })).toThrow();
  expect(() => validateResponseContract({ ...response, variants: [{ statusCode: "204", content: [], headers: {} }, response.variants[1]] }, base, id, source)).toThrow();
  expect(() => validateResponseContract(response, base, "OPTIONS /api/gamification/other", source)).toThrow();
  expect(operationRequiresIngressEvidence(id)).toBe(true);
  expect(operationRequiresIngressEvidence("OPTIONS /api/gamification/other")).toBe(false);
});
