import { preflightResponse } from "../../scripts/preflight-response.ts";
import { operationContractTemplate } from "../../scripts/generate-contracts.ts";
import { preflightOperation } from "../../src/admin/preflight-operations.ts";
import type { OperationSourceContract } from "../../src/admin/eligibility.ts";

/** Candidate contracts only; eligibility remains closed until the retained ingress is verified. */
export function preflightContract(id: string): OperationSourceContract {
  const entry = preflightOperation(id);
  if (!entry) throw new Error("Unknown preflight operation");
  const template = operationContractTemplate(id) as unknown as OperationSourceContract;
  const sourcePolicy = entry.routeClass === "MANAGEMENT"
    ? { status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: false, handlerGuard: "none", bootstrap: "none", alternatives: [{ kind: "preflight-anonymous" }] } as const
    : entry.routeClass === "CLIENT_API"
      ? { status: "qualified", source: "omniroute-v3.8.54", routeClass: "client-api", localOnly: false, alternatives: [{ kind: "preflight-anonymous" }] } as const
      : { status: "qualified", source: "omniroute-v3.8.54", routeClass: "public", alternatives: [{ kind: "anonymous" }] } as const;
  const domain = entry.routeClass === "MANAGEMENT" ? "management" : entry.routeClass === "CLIENT_API" ? "runtime" : "public";
  return { ...template, auth: { ...template.auth, domain, sourcePolicy },
    response: preflightResponse(),
    secrets: { inputFields: [], outputFields: [] }, sideEffect: "read", pagination: { mode: "none", parameters: [] },
    streaming: { mode: "json", framing: "empty" }, confirmation: { required: false, reason: "The proxy answers preflight before handler dispatch." },
    retry: { allowed: false, maxAttempts: 1, statusCodes: [] }, reconciliation: null, mutationSafety: null };
}
