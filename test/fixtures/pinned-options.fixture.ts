import { createPinnedManagementAuthorization, loadExtractedPinnedDeclarations, loadPinnedModule } from "./pinned-handler.fixture.ts";
import { operationContractTemplate } from "../../scripts/generate-contracts.ts";
import type { OperationSourceContract } from "../../src/admin/eligibility.ts";

export const OPTIONS_ANOMALIES = "OPTIONS /api/gamification/anomalies";
export function anomaliesOptionsContract(): OperationSourceContract {
  const template = operationContractTemplate(OPTIONS_ANOMALIES) as unknown as OperationSourceContract;
  return { ...template,
    auth: { ...template.auth, domain: "management", sourcePolicy: { status: "qualified", source: "omniroute-v3.8.54", routeClass: "management", localOnly: false, handlerGuard: "none", bootstrap: "none", alternatives: [{ kind: "preflight-anonymous" }] } },
    response: { statusCodes: ["204", "503"], mediaType: null, schema: null, variants: [{ statusCode: "204", content: [], headers: {}, body: "empty" }, { statusCode: "503", content: [], headers: {} }] },
    secrets: { inputFields: [], outputFields: [] }, sideEffect: "read", pagination: { mode: "none", parameters: [] }, streaming: { mode: "json", framing: "empty" },
    confirmation: { required: false, reason: "The source-qualified preflight performs no handler operation." }, retry: { allowed: false, maxAttempts: 1, statusCodes: [] }, reconciliation: null, mutationSafety: null,
  };
}

/** An isolated, source-bound OPTIONS path. The CORS call replaces the shared fixture's no-op CORS edge. */
export function createPinnedOptionsFixture() {
  const origins = loadPinnedModule("src/server/cors/origins.ts", name => { throw new Error(`Unexpected CORS import: ${name}`); });
  const cors = loadPinnedModule("src/shared/utils/cors.ts", name => {
    if (name === "@/server/cors/origins") return origins;
    throw new Error(`Unexpected CORS utility import: ${name}`);
  });
  const route = loadExtractedPinnedDeclarations(["src/app/api/gamification/anomalies/route.ts"], ["OPTIONS"], name => {
    if (name === "@/shared/utils/cors") return cors;
    throw new Error(`Unexpected OPTIONS import: ${name}`);
  }, 'import { handleCorsOptions } from "@/shared/utils/cors";');
  let authCalls = 0;
  const auth = createPinnedManagementAuthorization({
    isDashboardSession: () => { authCalls++; return false; },
    verifyAccessToken: () => { authCalls++; return null; },
    validateApiKey: () => { authCalls++; return false; },
    getApiKeyMetadata: () => { authCalls++; return null; },
  });
  let handlerCalls = 0;
  const direct = route.OPTIONS as () => Promise<Response>;
  const apply = origins.applyCorsHeaders as (response: Response, request: Request, relax: boolean) => void;
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, async fetch(request) {
    if (new URL(request.url).pathname !== "/api/gamification/anomalies" || request.method !== "OPTIONS") return new Response(null, { status: 404 });
    const response = await auth.dispatch(request, { centralAuthRequired: true, handlerAuthRequired: true }, async () => { handlerCalls++; return direct(); });
    apply(response, request, false);
    return response;
  } });
  return { url: server.url, direct, get authCalls() { return authCalls; }, get handlerCalls() { return handlerCalls; }, close() { server.stop(true); } };
}
