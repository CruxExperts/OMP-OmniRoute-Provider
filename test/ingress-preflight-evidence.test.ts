import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import profile from "./fixtures/ingress-cohorts/api-preflight.json";
import { validatePreflightCohortReceipt } from "../scripts/ingress-preflight-evidence.ts";
import { preflightOperation } from "../src/admin/preflight-operations.ts";
import type { OperationEvidenceBinding } from "../src/admin/eligibility.ts";

const root = resolve(process.env.PREFLIGHT_TEST_ROOT ?? process.cwd());
function receipt() {
  const declared: string[] = JSON.parse(readFileSync(resolve(root, "test/pinned-ingress.test.ts.inputs.json"), "utf8")).files;
  const cohort = ["scripts/ingress-cohort.py", "scripts/ingress-cohort-driver.mjs", "scripts/ingress-cohort-bootstrap.mjs", "test/fixtures/ingress-cohorts/catalog.json", "test/fixtures/ingress-cohorts/owner.patch"];
  const extra = ["scripts/ingress-preflight-sources.ts", "scripts/route-source-store.ts", "scripts/ingress_cohort_preflight.py", "scripts/ingress-cohort-preflight-driver.mjs", "test/fixtures/ingress-cohorts/preflight-owner.patch"];
  const paths = [...new Set(["test/pinned-ingress.test.ts", "test/pinned-ingress.test.ts.inputs.json", ...declared, ...cohort, ...extra, "test/fixtures/ingress-cohorts/api-preflight.json"])];
  const inputs = Object.fromEntries(paths.map(path => [path, createHash("sha256").update(readFileSync(resolve(root, path))).digest("hex")]));
  const baseline = Object.fromEntries(paths.filter(path => !cohort.includes(path) && !extra.includes(path) && !path.startsWith("test/fixtures/ingress-cohorts/")).map(path => [path, inputs[path]]));
  baseline["scripts/pinned-ingress.py"] = "7d69baf29a20969772422c9050c744af117cee0a4314a26603b995dabeb13669";
  const normal = (routeClass: string, allowOrigin: string | null, allowHeaders = "authorization, x-test") => ({ status: 204, body: "", routeClass, allowOrigin, allowMethods: "GET, POST, PUT, DELETE, PATCH, OPTIONS", allowHeaders, retryAfter: null });
  const operations = profile.operations.map(op => {
    const client = op.routeClass === "CLIENT_API", base = client ? "*" : null, blocked = client ? "https://blocked.example" : null;
    return { operationId: op.operationId, path: op.path, cases: {
      anonymous: normal(op.routeClass, base), invalidCredential: normal(op.routeClass, base),
      allowedOrigin: normal(op.routeClass, "https://allowed.example"), blockedOrigin: normal(op.routeClass, blocked),
      requestedHeaders: normal(op.routeClass, blocked, "x-requested-with, content-type"),
      draining: { status: 503, routeClass: op.routeClass, retryAfter: "5", allowOrigin: blocked,
        allowMethods: "GET, POST, PUT, DELETE, PATCH, OPTIONS", allowHeaders: "authorization, x-test",
        error: { code: "SERVICE_UNAVAILABLE", message: "Server is shutting down", correlationMatchesRequestId: true } },
    } };
  });
  return { schemaVersion: 1, classification: "research-only-not-qualification", producer: "ingress-cohort", profile: "api-preflight", inputs,
    export: { inputs: baseline, sourceIdentity: structuredClone(profile.sources), observation: { schemaVersion: 1, classification: "research-only-not-qualification", profile: "api-preflight", lane: "preflight", matcher: "matched", routeDispatch: "proxy-short-circuit; handlers not exercised", control: { path: profile.controlPath, fixtureRoutePresent: false, normal: normal("MANAGEMENT", null) }, operations } } };
}

test("direct preflight receipt binds all source identities, cases and the nonexistent path", () => {
  const original = receipt(), id = profile.operations[0]!.operationId, entry = preflightOperation(id)!;
  const binding = { handlerSha256: entry.source.sha256, handlerGitBlobSha: entry.source.gitBlobSha, sideEffect: "read" } as OperationEvidenceBinding;
  expect(() => validatePreflightCohortReceipt(original, binding, id, root)).not.toThrow();
  for (const mutation of ["input", "owner", "source", "missing", "extra", "credential", "drain", "control", "dispatch"] as const) {
    const changed = structuredClone(original);
    if (mutation === "input") changed.inputs["scripts/ingress-cohort.py"] = "0".repeat(64);
    if (mutation === "owner") changed.export.inputs["scripts/pinned-ingress.py"] = "0".repeat(64);
    if (mutation === "source") (Object.values(changed.export.sourceIdentity)[0] as string[])[0] = "0".repeat(64);
    if (mutation === "missing") changed.export.observation.operations.pop();
    if (mutation === "extra") changed.export.observation.operations.push(changed.export.observation.operations[0]!);
    if (mutation === "credential") changed.export.observation.operations[0]!.cases.invalidCredential.status = 401;
    if (mutation === "drain") changed.export.observation.operations[0]!.cases.draining.status = 204;
    if (mutation === "control") changed.export.observation.control.fixtureRoutePresent = true;
    if (mutation === "dispatch") changed.export.observation.routeDispatch = "handlers executed";
    expect(() => validatePreflightCohortReceipt(changed, binding, id, root)).toThrow();
  }
}, 30_000);
