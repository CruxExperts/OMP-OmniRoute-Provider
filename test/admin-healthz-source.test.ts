import { afterAll, expect, test } from "bun:test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from "../scripts/generate-contracts.ts";
import { canonicalizeJson } from "../src/admin/registry.ts";
import { HEALTHZ_IDS, healthzContract, type HealthzId } from "./fixtures/pinned-healthz-contract.fixture.ts";
import ts from "typescript";
import { createHealthzOnlyFixture } from "./fixtures/pinned-healthz-only.fixture.ts";
import { readPinnedSource } from "./fixtures/pinned-handler.fixture.ts";

type Observation = { before: { lagSamples: number }; after: { lagSamples: number }; result: { status: number; body: string } };
const observations: Partial<Record<HealthzId, Observation>> = {};
let matcherObserved = false, lagObserved = false;
afterAll(async () => {
  if (!matcherObserved || !lagObserved) return;
  const testId = "test/admin-healthz-source.test.ts";
  const caseSha256 = testCaseSourceHash(testId);
  for (const id of HEALTHZ_IDS) {
    const observation = observations[id];
    if (!observation) throw new Error(`Missing healthz observation: ${id}`);
    const contract = healthzContract(id), binding = operationEvidenceBinding(id, contract), artifact = outcomeArtifactPath(id);
    await mkdir(resolve(process.cwd(), ".agents/state/omp-provider-release/qualification-observations"), { recursive: true, mode: 0o700 });
    await writeFile(resolve(process.cwd(), artifact), `${canonicalizeJson({ operationId: id, testId, caseSha256, binding, observation })}\n`, { mode: 0o600 });
    testOutcomeHash(id, testId, caseSha256, binding, contract, artifact);
  }
});

test("pinned healthz handler follows lifecycle and samples lag only on GET", async () => {
  const state = globalThis as typeof globalThis & { __omnirouteServerLifecycle?: "starting" | "ready" | "stopping" };
  const previous = state.__omnirouteServerLifecycle;
  const fixture = createHealthzOnlyFixture();
  try {
    delete state.__omnirouteServerLifecycle;
    expect(fixture.handler.dynamic).toBe("force-dynamic");
    for (const [phase, status, body] of [["starting", 503, "starting\n"], ["ready", 200, "ok\n"], ["stopping", 503, "stopping\n"]] as const) {
      if (phase === "ready") fixture.lifecycle.markServerReady();
      if (phase === "stopping") fixture.lifecycle.markServerStopping();
      expect(state.__omnirouteServerLifecycle ?? "starting").toBe(phase);
      const before = fixture.lagSamples();
      const head = fixture.handler.HEAD();
      expect(fixture.lagSamples()).toBe(before);
      const get = fixture.handler.GET();
      expect(fixture.lagSamples()).toBe(before + 1);
      for (const response of [get, head]) {
        expect(response.status).toBe(status);
        expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
        expect(response.headers.get("cache-control")).toBe("no-store");
        expect(response.headers.get("content-length")).toBe(String(body.length));
      }
      expect(head.body).toBeNull();
      const headBody = await head.text(), getBody = await get.text();
      expect(headBody).toBe("");
      expect(getBody).toBe(body);
      if (phase === "ready") {
        observations["HEAD /healthz"] = { before: { lagSamples: before }, after: { lagSamples: before }, result: { status: head.status, body: headBody } };
        observations["GET /healthz"] = { before: { lagSamples: before }, after: { lagSamples: before + 1 }, result: { status: get.status, body: getBody } };
      }
    }
    fixture.lifecycle.markServerReady();
    expect(fixture.handler.GET().status).toBe(503);
    expect(String(state.__omnirouteServerLifecycle)).toBe("stopping");
  } finally {
    if (previous === undefined) delete state.__omnirouteServerLifecycle;
    else state.__omnirouteServerLifecycle = previous;
  }
});

test("pinned proxy matcher does not route the exact healthz endpoint through auth", () => {
  const source = ts.createSourceFile("src/proxy.ts", readPinnedSource("src/proxy.ts"), ts.ScriptTarget.Latest, true);
  const declaration = source.statements.filter(ts.isVariableStatement).flatMap(s => [...s.declarationList.declarations]).find(d => ts.isIdentifier(d.name) && d.name.text === "config");
  if (!declaration?.initializer || !ts.isObjectLiteralExpression(declaration.initializer)) throw new Error("Missing proxy config");
  const matcher = declaration.initializer.properties.find(p => ts.isPropertyAssignment(p) && p.name.getText(source) === "matcher");
  if (!matcher || !ts.isPropertyAssignment(matcher) || !ts.isArrayLiteralExpression(matcher.initializer)) throw new Error("Missing matcher");
  const entries = matcher.initializer.elements.map(e => { if (!ts.isStringLiteral(e)) throw new Error("Nonliteral matcher"); return e.text; });
  expect(entries).toEqual([
    "/", "/dashboard/:path*", "/home", "/home/:path*", "/api/:path*",
    "/:v1seg([vV]1)/:path*", "/:v1seg([vV]1)", "/:v1betaseg([vV]1[bB][eE][tT][aA])/:path*", "/:v1betaseg([vV]1[bB][eE][tT][aA])",
    "/:chatseg([cC][hH][aA][tT])/:path*", "/:respseg([rR][eE][sS][pP][oO][nN][sS][eE][sS])/:path*", "/:respseg([rR][eE][sS][pP][oO][nN][sS][eE][sS])",
    "/:codexseg([cC][oO][dD][eE][xX])/:path*", "/:codexseg([cC][oO][dD][eE][xX])", "/:modelsseg([mM][oO][dD][eE][lL][sS])", "/:v0seg([vV]0)/:path*",
  ]);
  matcherObserved = true;
});

test("pinned lag sampler initializes lazily and consumes the measured peak", async () => {
  const { loadPinnedModule } = await import("./fixtures/pinned-handler.fixture.ts");
  let started = 0, enabled = 0, reset = 0;
  const histogram = { max: 250_000_000, enable() { enabled++; }, reset() { reset++; } };
  const lag = loadPinnedModule("src/lib/healthzLag.ts", (name) => {
    if (name === "node:perf_hooks") return { monitorEventLoopDelay: () => { started++; return histogram; } };
    if (name === "node:v8") return { getHeapSpaceStatistics: () => [] };
    throw new Error(`Unexpected lag import: ${name}`);
  }) as { getEventLoopLagMs(): number; observeHealthzEventLoopLag(log: (message: string) => void, lag: number): boolean };
  expect(started).toBe(0);
  expect(lag.getEventLoopLagMs()).toBe(250);
  expect([started, enabled, reset]).toEqual([1, 1, 1]);
  expect(lag.getEventLoopLagMs()).toBe(250);
  expect([started, enabled, reset]).toEqual([1, 1, 2]);
  const warnings: string[] = [];
  expect(lag.observeHealthzEventLoopLag(message => warnings.push(message), 250)).toBe(true);
  expect(warnings).toEqual(["[HEALTHZ] GET /healthz event-loop lag 250ms (HTTP 200 is not healthy; busy != ready)"]);
  lagObserved = true;
});
