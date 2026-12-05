import { expect, test } from "bun:test";
import { projectManagementConfig } from "./fixtures/management-config-projection.fixture.ts";

test("configuration summaries reject malformed shapes and suppress operator values", () => {
  expect(() => projectManagementConfig("ip-filter", { enabled: true, mode: "unknown", blacklist: [], whitelist: [], tempBans: [] })).toThrow();
  expect(() => projectManagementConfig("tier-config", { providerOverrides: {}, modelOverrides: [], freeProviders: [] })).toThrow();
  expect(() => projectManagementConfig("cli-versions", { items: [{ source: "fixture-secret" }, { source: "default" }] })).toThrow();
  const summaries = [
    projectManagementConfig("task-routing", { enabled: true, detectionEnabled: true, taskModelMap: { coding: "fixture-secret-model" } }),
    projectManagementConfig("background-degradation", { enabled: true, degradationMap: { "fixture-secret-model": "fixture-target" }, detectionPatterns: ["fixture-secret-pattern"] }),
    projectManagementConfig("cli-versions", { items: [{ source: "settings", version: "fixture-secret-version" }, { source: "default" }] }),
    projectManagementConfig("ip-filter", { enabled: true, mode: "blacklist", blacklist: ["192.0.2.42"], whitelist: [], tempBans: [] }),
    projectManagementConfig("tier-config", { providerOverrides: [{ provider: "fixture-secret-provider" }], modelOverrides: [], freeProviders: [] }),
  ];
  expect(JSON.stringify(summaries)).not.toContain("fixture-");
  expect(JSON.stringify(summaries)).not.toContain("192.0.2.42");
});

test("management projection is bound to exact GET handlers and lifecycle confirmation", async () => {
  const { MANAGEMENT_CONFIG_IDENTITIES, projectManagementConfig: projectSource } = await import("../src/admin/source-management-config.ts");
  const { managementConfigContract } = await import("./fixtures/management-config-contract.fixture.ts");
  for (const [id, source] of Object.entries(MANAGEMENT_CONFIG_IDENTITIES)) {
    const name = id.slice("GET /api/settings/".length) as Parameters<typeof managementConfigContract>[0];
    const contract = managementConfigContract(name);
    expect(contract.sideEffect).toBe("lifecycle");
    expect(contract.confirmation.required).toBe(true);
    expect(contract.retry.allowed).toBe(false);
    expect(() => projectSource({ operationId: id, sha256: "0".repeat(64), gitBlobSha: source[1] }, {})).toThrow("unreviewed management source");
    expect(() => projectSource({ operationId: id, sha256: source[0], gitBlobSha: "0".repeat(40) }, {})).toThrow("unreviewed management source");
    expect(() => projectSource({ operationId: id.replace(/^GET/, "HEAD"), sha256: source[0], gitBlobSha: source[1] }, {})).toThrow("unreviewed management source");
  }
});
