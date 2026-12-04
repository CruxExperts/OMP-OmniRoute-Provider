import { operationContractTemplate } from "../../scripts/generate-contracts.ts";
import type { OperationSourceContract } from "../../src/admin/eligibility.ts";
import { healthzResponse } from "../../scripts/healthz-response.ts";

export const HEALTHZ_IDS = ["GET /healthz", "HEAD /healthz"] as const;
export type HealthzId = (typeof HEALTHZ_IDS)[number];

/** Candidate read contracts; GET's process-local lag telemetry is disclosed in the reason. */
export function healthzContract(id: HealthzId): OperationSourceContract {
  const template = operationContractTemplate(id) as unknown as OperationSourceContract;
  const get = id === "GET /healthz";
  return {
    ...template,
    auth: { ...template.auth, domain: "public", sourcePolicy: { status: "qualified", source: "omniroute-v3.8.54", routeClass: "public", alternatives: [{ kind: "anonymous" }] } },
    response: healthzResponse(get ? "GET" : "HEAD"),
    secrets: { inputFields: [], outputFields: [] }, sideEffect: "read", pagination: { mode: "none", parameters: [] },
    streaming: { mode: "text", framing: "text/plain" },
    confirmation: { required: false, reason: get ? "Reads lifecycle state and samples process-local event-loop lag; sampling may initialize or reset the histogram and log a warning." : "Reads lifecycle state and returns headers without sampling event-loop lag." },
    retry: { allowed: false, maxAttempts: 1, statusCodes: [] }, reconciliation: null, mutationSafety: null,
  };
}
