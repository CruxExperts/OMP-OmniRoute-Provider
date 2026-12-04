import type { OperationSourceContract } from "../src/admin/eligibility.ts";

/** Source response contract; the client discards error bodies after transport. */
export function preflightResponse(): OperationSourceContract["response"] {
  const headers = {
    "access-control-allow-origin": { required: false, schema: { type: "string" } },
    "access-control-allow-methods": { required: true, schema: { type: "string" } },
    "access-control-allow-headers": { required: true, schema: { type: "string" } },
    "x-omniroute-route-class": { required: true, schema: { type: "string" } },
    "x-request-id": { required: true, schema: { type: "string" } },
  } as const;
  return { statusCodes: ["204", "503"], mediaType: null, schema: null, variants: [
    { statusCode: "204", content: [], headers, body: "empty" },
    { statusCode: "503", headers: { ...headers, "retry-after": { required: true, schema: { type: "string", const: "5" } } },
      content: [{ mediaType: "application/json", sourceFile: "src/server/authz/pipeline.ts", schema: {
        type: "object", required: ["error"], properties: { error: { type: "object", required: ["code", "message", "correlation_id"],
          properties: { code: { type: "string", const: "SERVICE_UNAVAILABLE" }, message: { type: "string", const: "Server is shutting down" }, correlation_id: { type: "string" } } } },
      } }] },
  ] };
}
