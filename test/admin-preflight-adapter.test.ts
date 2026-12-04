import { expect, test } from "bun:test";
import profile from "./fixtures/ingress-cohorts/api-preflight.json";
import { preflightContract } from "./fixtures/pinned-preflight-contract.fixture.ts";
import { fixtureRegistry } from "./fixtures/admin-qualification.fixture.ts";
import { getOperation } from "../src/admin/registry.ts";
import { createAdminExecutor } from "../src/admin/executor.ts";
import { isQualifiedCohortPreflight, preflightOperation } from "../src/admin/preflight-operations.ts";

test("only exact reviewed OPTIONS identities receive class-specific preflight authority", async () => {
  for (const routeClass of ["MANAGEMENT", "CLIENT_API", "PUBLIC"]) {
    const op = profile.operations.find(item => item.routeClass === routeClass && !item.template.includes("{"));
    if (!op) throw new Error(`Missing test operation: ${routeClass}`);
    const original = getOperation(op.operationId);
    if (!original) throw new Error(`Missing inventory operation: ${op.operationId}`);
    const descriptor = { ...original, ...preflightContract(op.operationId), mediaType: { request: null, response: null },
      coverage: { status: "invokable" as const, adapterId: "typed.fixture.preflight", reason: null } };
    const registry = fixtureRegistry([descriptor]);
    let dispatched = false;
    const executor = createAdminExecutor({ registry, readTarget: async () => { throw new Error("unexpected read target"); },
      dispatch: async (request, context) => {
        expect(request.method).toBe("OPTIONS"); expect(context.auth.credential).toBeUndefined();
        expect(context.auth.authority).toEqual({ kind: "uncredentialed", boundary: "preflight" }); dispatched = true; return undefined;
      } });
    executor.setAdminBinding({ profileId: "omniroute", endpoint: "http://127.0.0.1:20128" });
    await executor.read(op.operationId, {});
    expect(dispatched).toBe(true);
    expect(isQualifiedCohortPreflight({ ...descriptor, method: "GET" })).toBe(false);
    expect(isQualifiedCohortPreflight({ ...descriptor, source: { ...descriptor.source, sha256: "0".repeat(64) } })).toBe(false);
    expect(() => fixtureRegistry([{ ...descriptor, method: "GET" }])).toThrow();
    expect(() => fixtureRegistry([{ ...descriptor, source: { ...descriptor.source, sha256: "0".repeat(64) } }])).toThrow();
    expect(preflightOperation("OPTIONS /api/gamification/anomalies")).toBeUndefined();
  }
}, 60_000);

test("source response contract records JSON shutdown and observed CORS headers", async () => {
  const { validateResponseContract } = await import("../scripts/generate-contracts.ts");
  const op = profile.operations[0]!;
  const entry = preflightOperation(op.operationId)!;
  const contract = preflightContract(op.operationId);
  const base = { statusCodes: [], mediaType: null, schema: null, variants: [] };
  expect(() => validateResponseContract(contract.response, base, op.operationId, entry.source)).not.toThrow();
  const [success, draining] = contract.response.variants;
  expect(success?.body).toBe("empty");
  expect(success?.headers["access-control-allow-methods"]?.required).toBe(true);
  expect(draining?.content[0]?.mediaType).toBe("application/json");
  expect(draining?.headers["retry-after"]?.required).toBe(true);
  const changed = structuredClone(contract.response);
  (changed.variants[1]!.content as unknown[]).length = 0;
  expect(() => validateResponseContract(changed, base, op.operationId, entry.source)).toThrow();
});
