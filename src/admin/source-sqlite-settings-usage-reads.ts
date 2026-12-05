/** Source-bound, count-only views for proposed SQLite-backed read operations. */
export const SQLITE_READ_IDENTITIES: Readonly<Record<string, readonly [string, string]>> = {
  "GET /api/settings/codex-wakeups": ["d4cdb1aa43c97f7f8b160c1a2c740e20b7e9c03b396067f40e653749da7a15dc", "9ec1a44d9c988efe53e4c8a61ec80aad1b19daa8"],
  "GET /api/settings/database": ["3bd48156969766accdb46b376afc345a43238b56d8ad968fa4242587265787f9", "f7e225e01563caf21e6c57c2a77056398be5d791"],
  "GET /api/settings/pii": ["92392e895a6bed5922eaa27b174d3eef70ac4aa0dba529a2ae1bc61b39120b67", "06db0851569d30e0a69246982c9ae9bb8dd1e81b"],
  "GET /api/usage/call-logs/filters": ["3d0411e816377825291591a392168d57bdf4163e2f131394a78b5432014ab13d", "0471ab06303066d1b73e2fd9d7cad2861143ce77"],
  "GET /api/usage/requests-by-provider-date": ["1345dc531a8bb90a97efec6bf5b41722294d9b92da6a97d3346d52c70dfbecef", "bdab6bf005b33d1e40bc39b01e23fb3988c7b106"],
  "GET /api/usage/utilization": ["48674667a2e6eab2a6634e0bb8d7e23acc9355f6722a38700ce202a1c000b3e9", "23ce913ac33065f8812e5beac90e1b00d44a5444"],
};

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid SQLite read response object");
  return value as Record<string, unknown>;
}
function count(value: unknown): number {
  if (!Array.isArray(value)) throw new Error("invalid SQLite read response list");
  return value.length;
}
function flag(value: unknown): boolean {
  if (typeof value !== "boolean") throw new Error("invalid SQLite read response flag");
  return value;
}

/** Drop identifiers, operator configuration, patterns, paths, credentials and row contents. */
export function projectSqliteRead(identity: { operationId: string; sha256: string; gitBlobSha: string }, value: unknown): Record<string, unknown> {
  const expected = Object.hasOwn(SQLITE_READ_IDENTITIES, identity.operationId) ? SQLITE_READ_IDENTITIES[identity.operationId] : undefined;
  if (!expected || expected[0] !== identity.sha256 || expected[1] !== identity.gitBlobSha) throw new Error("unreviewed SQLite read source");
  const result = object(value);
  switch (identity.operationId) {
    case "GET /api/settings/database": {
      const sections = ["logs", "backup", "cache", "retention", "aggregation", "optimization"];
      for (const name of sections) object(result[name]);
      return { sectionCount: sections.length };
    }
    case "GET /api/settings/codex-wakeups": return { taskCount: count(result.tasks), runCount: count(result.runs) };
    case "GET /api/settings/pii": return {
      requestMaskingEnabled: flag(result.requestMaskingEnabled), responseSanitizationEnabled: flag(result.responseSanitizationEnabled),
      availableTypeCount: count(result.availableTypes), enabledTypeCount: result.enabledTypes === null ? null : count(result.enabledTypes), customPatternCount: count(result.customPatterns),
    };
    case "GET /api/usage/call-logs/filters": return {
      providerCount: count(result.providers), modelCount: count(result.models), accountCount: count(result.accounts),
      apiKeyCount: count(result.apiKeys), configuredKeyCount: count(result.configuredKeys),
    };
    case "GET /api/usage/requests-by-provider-date": {
      if (typeof result.range !== "string" || (result.date !== null && typeof result.date !== "string")) throw new Error("invalid usage window");
      return { rowCount: count(result.rows), dateSpecified: result.date !== null };
    }
    case "GET /api/usage/utilization": {
      if (!["1h", "24h", "7d", "30d"].includes(String(result.timeRange)) || typeof result.bucketSizeMinutes !== "number" || !Number.isFinite(result.bucketSizeMinutes) || result.bucketSizeMinutes <= 0) throw new Error("invalid utilization window");
      return { timeRange: result.timeRange, bucketSizeMinutes: result.bucketSizeMinutes, providerCount: count(result.providers), rowCount: count(result.data) };
    }
  }
  throw new Error("unreviewed SQLite read operation");
}
