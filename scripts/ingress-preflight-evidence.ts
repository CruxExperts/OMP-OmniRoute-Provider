import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { resolve, sep } from "node:path";
import type { OperationEvidenceBinding } from "../src/admin/eligibility.ts";
import { preflightOperation } from "../src/admin/preflight-operations.ts";
import { readRouteSources } from "./route-source-store.ts";

const PROFILE = "test/fixtures/ingress-cohorts/api-preflight.json";
const PATCHED = "7d69baf29a20969772422c9050c744af117cee0a4314a26603b995dabeb13669";
const TRUSTED: Record<string, string> = {
  [PROFILE]: "703e0d6117ed79e56b716a27a316db64234c2710052fbb28fc896f733e4ee1ec",
  "scripts/ingress-cohort.py": "109904767dbfc98be08270ef8fed2d4e501e7ee71eda2e4d89ec5a88c275e2ec",
  "scripts/pinned-ingress.py": "903a27bceb8cc358cae5ccc764b1888f96c6aa17f7e1facfce80c7a883a24c63",
  "scripts/ingress-cohort-driver.mjs": "b693887efeaab2599579fa7c5d6eb5b7fb00dc4aca097820a97ac536da330f09",
  "scripts/ingress-cohort-bootstrap.mjs": "cf171b569f70f0b0273fbdb843359f8b7411ef4450865ec9b1e53b2af80b8575",
  "scripts/ingress-cohort-preflight-driver.mjs": "16ef2df979e50f7f405ac716fa2dee9916361cc14019b2aad2499c1df21cf594",
  "scripts/ingress_cohort_preflight.py": "9969d2442a27d347e90dabc3dc78b51b7ed833ea0fc1a04de625c29adbc48060",
  "scripts/ingress-preflight-sources.ts": "966d2a6104faf6c2e09229d08fa1f1c5f526c56e93b25e8256111aac667b27a9",
  "scripts/route-source-store.ts": "b5552ad9ed411597795719857b728883e14106d6b9f81050f8aebadd505362e7",
  "provenance/route-sources.json": "287b346b447f446224ac8cbbd23c360375c5c8de849a214f40517a4a60f38d29",
  "test/fixtures/ingress-cohorts/owner.patch": "23dafcfe0c2a6e125081ab9f99bd734a5760de2a9791d0b0645739065ab85245",
  "test/fixtures/ingress-cohorts/preflight-owner.patch": "8a167ea4b6769ad19164e9d36b0acc6b908ffaf5432e4bc8b4198cef6ab5b9af",
};
type Obj = Record<string, unknown>;
function check(value: unknown, message: string): asserts value { if (!value) throw new Error(`preflight evidence ${message}`); }
function object(value: unknown): Obj { check(value && typeof value === "object" && !Array.isArray(value), "invalid object"); return value as Obj; }
function keys(value: unknown, expected: readonly string[]): asserts value is Obj {
  check(Object.keys(object(value)).sort().join("\0") === [...expected].sort().join("\0"), "unexpected fields");
}
function normalized(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalized);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, normalized(v)]));
  return value;
}
function equal(a: unknown, b: unknown): boolean { return JSON.stringify(normalized(a)) === JSON.stringify(normalized(b)); }
function hashFile(root: string, name: string): string {
  check(name && !name.startsWith("/") && !name.includes("\\") && !name.split("/").includes(".."), "unsafe input path");
  const path = resolve(root, name), info = lstatSync(path);
  check(path.startsWith(`${root}${sep}`) && info.isFile() && !info.isSymbolicLink() && realpathSync(path) === path, "invalid input file");
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}
function expectedNormal(routeClass: string, origin: string | null, headers = "authorization, x-test"): Obj {
  return { status: 204, body: "", routeClass, allowOrigin: origin, allowMethods: "GET, POST, PUT, DELETE, PATCH, OPTIONS", allowHeaders: headers, retryAfter: null };
}
function expectedCases(routeClass: string): Obj {
  const client = routeClass === "CLIENT_API", base = client ? "*" : null, blocked = client ? "https://blocked.example" : null;
  return { anonymous: expectedNormal(routeClass, base), invalidCredential: expectedNormal(routeClass, base),
    allowedOrigin: expectedNormal(routeClass, "https://allowed.example"), blockedOrigin: expectedNormal(routeClass, blocked),
    requestedHeaders: expectedNormal(routeClass, blocked, "x-requested-with, content-type"),
    draining: { status: 503, routeClass, retryAfter: "5", allowOrigin: blocked, allowMethods: "GET, POST, PUT, DELETE, PATCH, OPTIONS",
      allowHeaders: "authorization, x-test", error: { code: "SERVICE_UNAVAILABLE", message: "Server is shutting down", correlationMatchesRequestId: true } } };
}

/** Independently validate a retained cohort, including every route and observed case. */
export function validatePreflightCohortReceipt(value: unknown, binding: OperationEvidenceBinding, operationId: string, root: string): void {
  root = realpathSync(root);
  keys(value, ["schemaVersion", "classification", "producer", "profile", "inputs", "export"]);
  check(value.schemaVersion === 1 && value.classification === "research-only-not-qualification" && value.producer === "ingress-cohort" && value.profile === "api-preflight", "receipt identity");
  const sidecar = object(JSON.parse(readFileSync(resolve(root, "test/pinned-ingress.test.ts.inputs.json"), "utf8")));
  check(Array.isArray(sidecar.files) && sidecar.files.every(name => typeof name === "string"), "input declaration");
  const cohortInputs = ["scripts/ingress-cohort.py", "scripts/ingress-cohort-driver.mjs", "scripts/ingress-cohort-bootstrap.mjs", "test/fixtures/ingress-cohorts/catalog.json", "test/fixtures/ingress-cohorts/owner.patch"];
  const extra = ["scripts/ingress-preflight-sources.ts", "scripts/route-source-store.ts", "scripts/ingress_cohort_preflight.py", "scripts/ingress-cohort-preflight-driver.mjs", "test/fixtures/ingress-cohorts/preflight-owner.patch"];
  const names = [...new Set(["test/pinned-ingress.test.ts", "test/pinned-ingress.test.ts.inputs.json", ...sidecar.files as string[], ...cohortInputs, ...extra, PROFILE])];
  keys(value.inputs, names);
  for (const name of names) {
    const hash = hashFile(root, name);
    check(value.inputs[name] === hash && (!TRUSTED[name] || TRUSTED[name] === hash), `stale input ${name}`);
  }
  const profile = object(JSON.parse(readFileSync(resolve(root, PROFILE), "utf8")));
  check(profile.id === "api-preflight" && profile.lane === "preflight" && profile.sourceCommit === "1c880c5c95b3f0240d5e4c6c8f0947ec46b5d25e" && Array.isArray(profile.operations) && profile.operations.length === 142, "profile identity");
  const sources = object(profile.sources);
  const sourceManifest = object(readRouteSources(resolve(root, "provenance/route-sources.json")));
  check(object(sourceManifest.release).commit === profile.sourceCommit && Array.isArray(sourceManifest.routeFiles), "source manifest identity");
  const rows = profile.operations.map(item => {
    const op = object(item);
    check(typeof op.operationId === "string" && typeof op.template === "string" && typeof op.path === "string" && typeof op.source === "string" && typeof op.routeClass === "string", "operation identity");
    const escaped = op.template.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\{[A-Za-z][A-Za-z0-9]*\\\}/g, "[^/]+");
    const expectedClass = op.path === "/api/v1" || op.path.startsWith("/api/v1/") || op.path.startsWith("/api/v1beta/")
      ? "CLIENT_API" : op.path === "/api/usage/om-usage" ? "PUBLIC" : "MANAGEMENT";
    check(/^\/api\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/.test(op.path)
      && new RegExp(`^${escaped}$`).test(op.path) && op.routeClass === expectedClass, "route witness mismatch");
    const entry = preflightOperation(op.operationId);
    check(entry && entry.pathTemplate === op.template && entry.routeClass === op.routeClass && entry.source.file === op.source
      && equal(sources[op.source], [entry.source.sha256, entry.source.gitBlobSha]), "source binding");
    const matching = (sourceManifest.routeFiles as unknown[]).map(object).filter(route => route.sourceFile === op.source && route.classification === "external"
      && typeof route.routeTemplate === "string" && route.routeTemplate.replace(/\*([A-Za-z0-9._~-]+)/g, "{$1}") === op.template
      && Array.isArray(object(route.exports).resolved) && (object(route.exports).resolved as unknown[]).includes("OPTIONS"));
    check(matching.length === 1 && matching[0]!.sha256 === entry.source.sha256 && matching[0]!.gitBlobSha === entry.source.gitBlobSha, "upstream route identity");
    return { operationId: op.operationId, path: op.path, cases: expectedCases(op.routeClass) };
  });
  check(new Set(rows.map(row => row.operationId)).size === 142 && new Set(rows.map(row => row.path)).size === 142, "duplicate operation or witness");
  const entry = preflightOperation(operationId);
  check(entry && rows.some(row => row.operationId === operationId) && binding.sideEffect === "read"
    && entry.source.sha256 === binding.handlerSha256 && entry.source.gitBlobSha === binding.handlerGitBlobSha, "operation binding");
  keys(value.export, ["inputs", "sourceIdentity", "observation"]);
  check(equal(value.export.sourceIdentity, sources), "source capture");
  const baseline = names.filter(name => !cohortInputs.includes(name) && !extra.includes(name) && !name.startsWith("test/fixtures/ingress-cohorts/"));
  keys(value.export.inputs, baseline);
  for (const name of baseline) check(value.export.inputs[name] === (name === "scripts/pinned-ingress.py" ? PATCHED : value.inputs[name]), `capture input ${name}`);
  const observed = object(value.export.observation);
  keys(observed, ["schemaVersion", "classification", "profile", "lane", "matcher", "routeDispatch", "control", "operations"]);
  check(observed.schemaVersion === 1 && observed.classification === "research-only-not-qualification" && observed.profile === "api-preflight"
    && observed.lane === "preflight" && observed.matcher === "matched" && observed.routeDispatch === "proxy-short-circuit; handlers not exercised"
    && equal(observed.operations, rows) && equal(observed.control, { path: "/api/fixture-preflight-nonexistent-control", fixtureRoutePresent: false, normal: expectedNormal("MANAGEMENT", null) }), "observation mismatch");
}
