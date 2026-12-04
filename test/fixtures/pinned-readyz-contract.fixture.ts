import { operationContractTemplate } from "../../scripts/generate-contracts.ts";
import { healthzResponse } from "../../scripts/healthz-response.ts";
import type { OperationSourceContract } from "../../src/admin/eligibility.ts";

export const READYZ_IDS = ["GET /readyz", "HEAD /readyz"] as const;
export type ReadyzId = (typeof READYZ_IDS)[number];

export function readyzContract(id: ReadyzId): OperationSourceContract {
  const template = operationContractTemplate(id) as unknown as OperationSourceContract;
  const get = id === "GET /readyz";
  return {
    ...template,
    auth: { ...template.auth, domain: "public", sourcePolicy: { status: "qualified", source: "omniroute-v3.8.54", routeClass: "public", alternatives: [{ kind: "anonymous" }] } },
    response: healthzResponse(get ? "GET" : "HEAD", "src/app/readyz/route.ts"),
    secrets: { inputFields: [], outputFields: [] }, sideEffect: "read", pagination: { mode: "none", parameters: [] },
    streaming: { mode: "text", framing: "text/plain" },
    confirmation: { required: false, reason: get ? "Reads lifecycle state and samples process-local event-loop lag; sampling may initialize or reset the histogram and log a warning." : "Reads lifecycle state and returns headers without sampling event-loop lag." },
    retry: { allowed: false, maxAttempts: 1, statusCodes: [] }, reconciliation: null, mutationSafety: null,
  };
}
