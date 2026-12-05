import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { projectSqliteRead, SQLITE_READ_IDENTITIES } from "../src/admin/source-sqlite-settings-usage-reads.ts";

const project = (operationId: string, value: unknown) => {
  const identity = SQLITE_READ_IDENTITIES[operationId];
  if (!identity) throw new Error("missing test identity");
  return projectSqliteRead({ operationId, sha256: identity[0], gitBlobSha: identity[1] }, value);
};

describe("proposed SQLite read projections", () => {
  test("binds each operation to the reviewed source manifest", () => {
    const source = JSON.parse(readFileSync(new URL("../provenance/route-sources.json", import.meta.url), "utf8")).root;
    for (const [id, identity] of Object.entries(SQLITE_READ_IDENTITIES)) {
      const path = `src/app${id.slice(4)}/route.ts`;
      const route = source.routeFiles.find((row: { sourceFile: string }) => row.sourceFile === path);
      expect([route?.sha256, route?.gitBlobSha]).toEqual([...identity]);
      expect(() => projectSqliteRead({ operationId: id, sha256: "0".repeat(64), gitBlobSha: identity[1] }, {})).toThrow("unreviewed");
    }
    expect(() => project("GET /api/settings/model-aliases", {})).toThrow();
  });
  test("omits database values, paths and credentials", () => {
    const section = { path: "/private/path", redisUrl: "redis://user:secret@host", password: "secret", enabled: true };
    const projected = project("GET /api/settings/database", { logs: section, backup: section, cache: section, retention: section, aggregation: section, optimization: section, secret: "private" });
    expect(projected).toEqual({ sectionCount: 6 });
    expect(JSON.stringify(projected)).not.toMatch(/private|redis|secret/);
    expect(() => project("GET /api/settings/database", { cache: section })).toThrow();
  });
  test("reports only counts and safe flags for settings and filters", () => {
    expect(project("GET /api/settings/codex-wakeups", { tasks: [{ prompt: "private" }], runs: [{ account: "secret" }] })).toEqual({ taskCount: 1, runCount: 1 });
    expect(project("GET /api/settings/pii", { requestMaskingEnabled: true, responseSanitizationEnabled: false, availableTypes: ["email"], enabledTypes: null, customPatterns: [{ regex: "secret" }], stats: { key: "private" } })).toEqual({ requestMaskingEnabled: true, responseSanitizationEnabled: false, availableTypeCount: 1, enabledTypeCount: null, customPatternCount: 1 });
    expect(project("GET /api/usage/call-logs/filters", { providers: ["private"], models: [], accounts: ["secret"], apiKeys: [{ id: "secret" }], configuredKeys: [] })).toEqual({ providerCount: 1, modelCount: 0, accountCount: 1, apiKeyCount: 1, configuredKeyCount: 0 });
    expect(() => project("GET /api/settings/pii", { requestMaskingEnabled: "yes" })).toThrow();
  });
  test("retains a source-bound sanitized offline HTTP observation", () => {
    const root = new URL("./fixtures/ingress-cohorts/sqlite-read-projections/", import.meta.url);
    const bytes = (name: string) => readFileSync(new URL(name, root));
    const digest = (value: Buffer) => createHash("sha256").update(value).digest("hex");
    const controller = JSON.parse(readFileSync(new URL("../provenance/qualification/sqlite-read-http-controller-14a80de9b9de786040ab8e28c5bd5beb397c459dbfe15b2c45662bf1244f7bb8.json", import.meta.url), "utf8"));
    const result = JSON.parse(readFileSync(new URL("../provenance/qualification/sqlite-read-http-result-67cdb9bbfcc33ae75858ef47a457c7d0efeecbd6c67de263d1dc3e025a6ae43d.json", import.meta.url), "utf8"));
    const nativeBytes = readFileSync(new URL("../provenance/qualification/sqlite-read-native-a2a12f8b1c45a98759b615b95fd29afccb26b06c4926e4ecd641a9ac4c8a76f0.json", import.meta.url));
    const native = JSON.parse(nativeBytes.toString());
    expect(controller.driverSha256).toBe(digest(bytes("http-driver.mjs")));
    expect(controller.nativeCapsuleSha256).toBe(digest(nativeBytes));
    expect(native).toMatchObject({ status: "research-observed", qualification: false });
    expect(native.inputSha256["test/fixtures/pinned-ingress/sqlite-read-projection.ts"]).toBe(digest(readFileSync(new URL("../src/admin/source-sqlite-settings-usage-reads.ts", import.meta.url))));
    expect(native.inputSha256["test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs"]).toBe(digest(readFileSync(new URL("./fixtures/sqlite-read-native/lifecycle.mjs", import.meta.url))));
    expect(controller.resultSha256).toBe(digest(readFileSync(new URL("../provenance/qualification/sqlite-read-http-result-67cdb9bbfcc33ae75858ef47a457c7d0efeecbd6c67de263d1dc3e025a6ae43d.json", import.meta.url))));
    expect(controller).toMatchObject({ backend: "rootless-podman", readonlyBind: true, readonlyRoot: true, network: "none", removed: true, isolatedNamespaceChecksPassed: true });
    expect(result).toMatchObject({ classification: "research-only-not-qualification", stage: "complete", invalidRangeStatus: 400, rowsUnchanged: true });
    expect(Object.values(result.cases)).toHaveLength(6);
    const names = ["database", "wakeups", "pii", "filters", "dates", "utilization"];
    for (const [index, name] of names.entries()) {
      const row = result.cases[String(index)];
      expect([row.anonymousStatus, row.invalidStatus, row.seededStatus]).toEqual([401, 403, 200]);
      expect(row.stateChecks).toMatchObject({ anonymous: true, invalid: true, seeded: true });
      expect(row.seeded).toEqual(native.observations[0].cases[name].projection);
      expect(row.nativeColdMatched).toBe(true);
      if (name === "utilization") expect(row.nativeWarmMatched).toBeNull();
      else { expect(row.nativeWarmMatched).toBe(true); expect(row.seeded).toEqual(native.observations[1].cases[name].projection); }
    }
    expect(result.cases["3"]).toMatchObject({ rawContainedSyntheticPrivateValues: true, modelProjectionExcludedSyntheticPrivateValues: true, stateChecks: { cachedAfterUpdate: true }, cache: { seededBeforeFirstRead: true, updateObservedInDatabase: true, cachedResponseBeforeExpiry: true, syntheticUpdateRestored: true } });
    expect(result.cases["5"].stateChecks.invalidRange).toBe(true);
    expect(JSON.stringify(result)).not.toMatch(/fixture-private|Bearer |redis:\/\/|\/home\//);
  });
  test("does not disclose usage rows, provider names or free-form windows", () => {
    expect(project("GET /api/usage/requests-by-provider-date", { rows: [{ provider: "secret" }], range: "private", date: "private" })).toEqual({ rowCount: 1, dateSpecified: true });
    expect(project("GET /api/usage/utilization", { timeRange: "1h", bucketSizeMinutes: 5, providers: ["private"], data: [{ email: "secret" }], connectionMeta: { private: {} } })).toEqual({ timeRange: "1h", bucketSizeMinutes: 5, providerCount: 1, rowCount: 1 });
    expect(() => project("GET /api/usage/utilization", { timeRange: "private", bucketSizeMinutes: 5, providers: [], data: [] })).toThrow();
  });
});
