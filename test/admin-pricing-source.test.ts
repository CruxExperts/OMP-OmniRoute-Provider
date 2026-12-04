import { afterAll, expect, spyOn, test } from "bun:test";
import { createHash } from "node:crypto";
import pricingIngress from "./fixtures/ingress-cohorts/local-pricing-defaults.json";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from "../scripts/generate-contracts.ts";
import { operationRequiresIngressEvidence } from "../src/admin/eligibility.ts";
import { canonicalizeJson, projectResponse } from "../src/admin/registry.ts";
import { sourceGraph } from "./fixtures/local-metadata-graph.fixture.ts";
import { PRICING_ID, PRICING_TEST_ID, pricingContract, pricingDescriptor } from "./fixtures/pinned-pricing-contract.fixture.ts";

let observation: { before: null; after: null; result: { status: number; body: unknown } } | undefined;
let rejectedFailure = false;
afterAll(async () => {
  if (!observation || !rejectedFailure) return;
  const contract = pricingContract(), binding = operationEvidenceBinding(PRICING_ID, contract);
  const caseSha256 = testCaseSourceHash(PRICING_TEST_ID), artifact = outcomeArtifactPath(PRICING_ID);
  await mkdir(resolve(process.cwd(), ".agents/state/omp-provider-release/qualification-observations"), { recursive: true, mode: 0o700 });
  await writeFile(resolve(process.cwd(), artifact), `${canonicalizeJson({ operationId: PRICING_ID, testId: PRICING_TEST_ID, caseSha256, binding, observation })}\n`, { mode: 0o600 });
  testOutcomeHash(PRICING_ID, PRICING_TEST_ID, caseSha256, binding, contract, artifact);
});

test("pinned pricing handler and closed projection return the complete reviewed static table", async () => {
  let fail = false;
  const log = spyOn(console, "error").mockImplementation(() => {});
  try {
    const load = sourceGraph({ "next/server": { NextResponse: { json: (body: unknown, init?: ResponseInit) => {
      if (fail) { fail = false; throw new Error("fixture private error"); }
      return Response.json(body, init);
    } } } });
    const route = load("src/app/api/pricing/defaults/route.ts") as { GET(): Promise<Response> };
    const pricing = load("src/shared/constants/pricing.ts");
    const response = await route.GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^application\/json\b/);
    const body = await response.json() as Record<string, Record<string, Record<string, unknown>>>;
    expect(body).toEqual((pricing.getDefaultPricing as () => typeof body)());
    const serialized = JSON.stringify(body);
    expect(Buffer.byteLength(serialized)).toBe(79381);
    expect(createHash("sha256").update(serialized).digest("hex")).toBe("8a008c79e1068c63add66ecf22ff6135663c7cf97be229507c40b5d5b9ece96c");
    const session = pricingIngress.cases.find(item => item.credential === "session");
    expect(session?.result.bodySha256).toBe(createHash("sha256").update(serialized).digest("hex"));
    expect(operationRequiresIngressEvidence(PRICING_ID)).toBe(true);
    expect(operationRequiresIngressEvidence("HEAD /api/pricing/defaults")).toBe(false);
    const descriptor = pricingDescriptor();
    expect(projectResponse(descriptor, body)).toEqual(body);
    const modified = structuredClone(body);
    const provider = Object.keys(modified)[0]!, model = Object.keys(modified[provider]!)[0]!;
    modified[provider]![model]!.apiKey = "fixture private secret";
    modified.unreviewed = { unknown: { input: 1 } };
    expect(projectResponse(descriptor, modified)).toEqual(body);
    fail = true;
    const failure = await route.GET();
    expect(failure.status).toBe(500);
    expect(await failure.json()).toEqual({ error: "Failed to fetch default pricing" });
    rejectedFailure = true;
    observation = { before: null, after: null, result: { status: response.status, body } };
  } finally { log.mockRestore(); }
});
