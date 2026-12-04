import schema from "./pinned-pricing-schema.json";
import { operationContractTemplate } from "../../scripts/generate-contracts.ts";
import type { OperationSourceContract } from "../../src/admin/eligibility.ts";
import { getOperation, type JsonSchema, type OperationDescriptor } from "../../src/admin/registry.ts";

export const PRICING_ID = "GET /api/pricing/defaults";
export const PRICING_TEST_ID = "test/admin-pricing-source.test.ts";
export function pricingContract(): OperationSourceContract {
  const template = operationContractTemplate(PRICING_ID) as unknown as OperationSourceContract;
  const view = schema as JsonSchema;
  return { ...template,
    auth: { ...template.auth, domain: "management", sourcePolicy: { status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: false, handlerGuard: "none", bootstrap: "none", alternatives: [{ kind: "auth-disabled", when: "central-and-handler-auth-not-required" }, { kind: "management-api-key", anyOf: ["manage", "admin"] }, { kind: "dashboard-session" }, { kind: "oma-access-token", minimumScope: "read" }] } },
    response: { ...template.response, mediaType: "application/json", schema: view, variants: template.response.variants.map(v => v.statusCode === "200" ? { ...v, content: [{ mediaType: "application/json", schema: view, sourceFile: "src/app/api/pricing/defaults/route.ts" }] } : v) },
    secrets: { inputFields: [], outputFields: [] }, sideEffect: "read", pagination: { mode: "none", parameters: [] },
    streaming: { mode: "json", framing: "application/json" }, confirmation: { required: false, reason: "Returns static default pricing; central management authorization remains enforced." }, retry: { allowed: false, maxAttempts: 1, statusCodes: [] }, reconciliation: null, mutationSafety: null,
  };
}
export function pricingDescriptor(): OperationDescriptor {
  const original = getOperation(PRICING_ID);
  if (!original) throw new Error("Pricing operation missing");
  return { ...original, ...pricingContract() };
}
