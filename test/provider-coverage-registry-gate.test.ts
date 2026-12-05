import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { PROVIDER_INFERENCE_ROUTES, type ProviderInferenceRoute } from "../src/inference-routes.ts";
import { OperationRegistry, type OperationDescriptor } from "../src/admin/registry.ts";
import { validateOperationCoverage } from "../scripts/release-gate.ts";

const operations = JSON.parse(readFileSync(new URL("../contracts/operations.json", import.meta.url), "utf8"));
const eligibility = JSON.parse(readFileSync(new URL("../contracts/release-eligibility.json", import.meta.url), "utf8"));
const clone = <T>(value: T): T => structuredClone(value);
const digest = "a".repeat(64);
function fixture(route: ProviderInferenceRoute = PROVIDER_INFERENCE_ROUTES[0]!) {
  const source = operations.operations.find((o: OperationDescriptor) => o.operationId === route.operationId);
  if (!source) throw new Error("missing pinned source operation");
  return { ...clone(source), coverage: { status: "invokable", adapterId: null, reason: null, execution: { kind: "provider", providerId: "omniroute", ...route } } } as OperationDescriptor;
}

test("provider mappings are closed and never produce admin adapters", () => {
  for (const route of PROVIDER_INFERENCE_ROUTES) {
    const descriptor = fixture(route);
    const registry = new OperationRegistry([descriptor], { records: [] });
    expect(registry.size).toBe(0);
    expect(registry.lookup(route.operationId)).toBeUndefined();
    expect(() => registry.require(route.operationId)).toThrow();
    for (const [field, value] of [["requestPath", "/v1/wrong"], ["sourcePathTemplate", "/wrong"], ["protocol", "invalid"], ["selector", "invalid"], ["providerId", "other"], ["method", "GET"]] as const) {
      const bad = clone(descriptor) as any; bad.coverage.execution[field] = value;
      expect(() => new OperationRegistry([bad], { records: [] })).toThrow();
    }
    const badAdapter = clone(descriptor) as any; badAdapter.coverage.adapterId = "typed.fake";
    expect(() => new OperationRegistry([badAdapter], { records: [] })).toThrow();
    const admin = clone(descriptor) as any; delete admin.coverage.execution; admin.coverage.adapterId = "typed.fake";
    expect(() => new OperationRegistry([admin], { records: [] })).toThrow();
    expect(() => new OperationRegistry([descriptor, descriptor], { records: [] })).toThrow();
  }
});

test("mixed gate coverage counts provider once and requires the exact provider receipt", () => {
  const adminEvidence = eligibility.operations.find((r: any) => r.operationId === "GET /api/health");
  const admin = operations.operations.find((r: any) => r.operationId === "GET /api/health");
  const provider = fixture();
  const evidence = { ...clone(adminEvidence), operationId: provider.operationId, source: clone(provider.source), executionEvidence: { artifact: `provenance/qualification/provider-inference-${digest}.json`, sha256: digest } };
  (provider as any).qualification = { ...clone(admin.qualification), executionSha256: digest };
  const root = { operations: [admin, provider] };
  const elig = { schemaVersion: 3, recordKind: "omniroute-release-eligibility", operations: [adminEvidence, evidence] };
  expect(validateOperationCoverage(root, elig)).toEqual({ invokable: 2, nonInvokable: 0, unqualified: [] });
  const bad = clone(root); bad.operations[1].qualification.executionSha256 = "b".repeat(64);
  expect(() => validateOperationCoverage(bad, elig)).toThrow();
  const wrong = clone(root); wrong.operations[1].coverage.execution.requestPath = "/elsewhere";
  expect(() => validateOperationCoverage(wrong, elig)).toThrow();
  expect(() => validateOperationCoverage({ operations: [provider, provider] }, elig)).toThrow();
  expect(() => validateOperationCoverage(root, { ...elig, operations: [adminEvidence, evidence, evidence] })).toThrow();
});

test("provider contract bindings preserve the separate provider retry limit", async () => {
  const { operationEvidenceBinding } = await import("../scripts/generate-contracts.ts");
  const { operationSourceContract } = await import("../src/admin/registry.ts");
  const { providerInferenceContract } = await import("../src/admin/source-provider-inference-contract.ts");
  for (const route of [PROVIDER_INFERENCE_ROUTES[0]!, PROVIDER_INFERENCE_ROUTES[2]!]) {
    const contract = providerInferenceContract(route.operationId, operationSourceContract(fixture(route)));
    expect(() => operationEvidenceBinding(route.operationId, contract)).not.toThrow();
    const bad = clone(contract) as any; bad.retry.maxAttempts = 21;
    expect(() => operationEvidenceBinding(route.operationId, bad)).toThrow();
  }
});
