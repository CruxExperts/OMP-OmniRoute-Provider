import { afterAll, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { anomaliesOptionsContract, createPinnedOptionsFixture, OPTIONS_ANOMALIES } from "./fixtures/pinned-options.fixture.ts";
import { readPinnedSource } from "./fixtures/pinned-handler.fixture.ts";
import { operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from "../scripts/generate-contracts.ts";
import { canonicalizeJson } from "../src/admin/registry.ts";

let observed = false;
afterAll(async () => {
  if (!observed) return;
  const testId = "test/admin-options-source.test.ts";
  const contract = anomaliesOptionsContract();
  const binding = operationEvidenceBinding(OPTIONS_ANOMALIES, contract);
  const caseSha256 = testCaseSourceHash(testId);
  const artifact = outcomeArtifactPath(OPTIONS_ANOMALIES);
  await mkdir(resolve(artifact, ".."), { recursive: true, mode: 0o700 });
  await writeFile(resolve(artifact), `${canonicalizeJson({ operationId: OPTIONS_ANOMALIES, testId, caseSha256, binding, observation: { before: null, after: null, result: { status: 204, body: null } } })}\n`, { mode: 0o600 });
  testOutcomeHash(OPTIONS_ANOMALIES, testId, caseSha256, binding, contract, artifact);
});

test("anomaly OPTIONS is intercepted before authentication and route dispatch", async () => {
  const names = ["CORS_ALLOW_ALL", "CORS_ALLOWED_ORIGINS", "CORS_ORIGIN"] as const;
  const prior = names.map(name => process.env[name]);
  for (const name of names) delete process.env[name];
  let fixture: ReturnType<typeof createPinnedOptionsFixture> | undefined;
  try {
    fixture = createPinnedOptionsFixture();
    const direct = await fixture.direct();
    expect(direct.status).toBe(204);
    expect(await direct.text()).toBe("");
    expect(direct.headers.get("access-control-allow-origin")).toBeNull();
    expect(direct.headers.get("access-control-allow-methods")).toBe("GET, POST, PUT, DELETE, PATCH, OPTIONS");
    const observations = [];
    for (const authorization of [undefined, "Bearer invalid-fixture-key"]) {
      const headers = new Headers({ origin: "https://untrusted.example", "access-control-request-method": "GET", "access-control-request-headers": "authorization, x-test" });
      if (authorization) headers.set("authorization", authorization);
      const response = await fetch(new URL("/api/gamification/anomalies", fixture.url), { method: "OPTIONS", headers });
      expect(response.status).toBe(204);
      const body = await response.text();
      expect(body).toBe("");
      expect(response.headers.get("access-control-allow-origin")).toBeNull();
      expect(response.headers.get("access-control-allow-methods")).toBe("GET, POST, PUT, DELETE, PATCH, OPTIONS");
      expect(response.headers.get("access-control-allow-headers")).toBe("authorization, x-test");
      expect(response.headers.get("x-omniroute-route-class")).toBe("MANAGEMENT");
      observations.push({ credential: authorization ? "invalid-fixture" : "absent", status: response.status, body, allowOrigin: response.headers.get("access-control-allow-origin"), allowMethods: response.headers.get("access-control-allow-methods"), allowHeaders: response.headers.get("access-control-allow-headers"), routeClass: response.headers.get("x-omniroute-route-class") });
    }
    expect(fixture.handlerCalls).toBe(0);
    expect(fixture.authCalls).toBe(0);
    process.env.CORS_ALLOWED_ORIGINS = "https://allowed.example";
    const allowed = await fetch(new URL("/api/gamification/anomalies", fixture.url), { method: "OPTIONS", headers: { origin: "https://allowed.example" } });
    expect(allowed.status).toBe(204);
    expect(await allowed.text()).toBe("");
    expect(allowed.headers.get("access-control-allow-origin")).toBe("https://allowed.example");
    expect(allowed.headers.get("vary")).toContain("Origin");
    observations.push({ credential: "absent-allowed-origin", status: allowed.status, body: "", allowOrigin: allowed.headers.get("access-control-allow-origin"), allowMethods: allowed.headers.get("access-control-allow-methods"), allowHeaders: allowed.headers.get("access-control-allow-headers"), routeClass: allowed.headers.get("x-omniroute-route-class") });
    const sourceFiles = ["src/app/api/gamification/anomalies/route.ts", "src/shared/utils/cors.ts", "src/server/cors/origins.ts", "src/server/authz/pipeline.ts"];
    const sources = Object.fromEntries(sourceFiles.map(path => [path, createHash("sha256").update(readPinnedSource(path)).digest("hex")]));
    const directory = resolve(".agents/state/omp-provider-release/qualification-observations");
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await writeFile(resolve(directory, "options-gamification-anomalies-research.json"), `${JSON.stringify({ operationId: "OPTIONS /api/gamification/anomalies", sourceRelease: "3.8.54", sources, observations, directRouteStatus: direct.status, handlerCalls: fixture.handlerCalls, authCalls: fixture.authCalls, limitation: "Source fixture composes pinned CORS after a mocked CORS middleware edge; real isolated Next ingress and draining behavior are not observed." }, null, 2)}\n`, { mode: 0o600 });
    observed = true;
  } finally {
    fixture?.close();
    for (let i = 0; i < names.length; i++) { const value = prior[i]; if (value === undefined) delete process.env[names[i]!]; else process.env[names[i]!] = value; }
  }
});
