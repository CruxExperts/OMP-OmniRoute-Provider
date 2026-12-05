/** Candidate projections for four pinned model-discovery reads. No eligibility is granted. */
export const DISCOVERY_CATALOG_IDENTITIES: Readonly<Record<string, readonly [string, string]>> = {
  "GET /api/models/alias": ["7de16f08dc148b3d50b5e17d726aaa2919b5d7f021bea25ef4ef2416c0389a32", "54523060c735a2c7e5ee34b13c6e80af1785bd3d"],
  "GET /api/models/catalog": ["1251331255bc3fa2037fd267ea75d8a2958e9a70e7011065bae8bb260fc21a0c", "31d3a480ba9181685c2d4fe7b575f5aaeae27f37"],
  "GET /api/pricing/models": ["f7c4eb0458121d3bbc403aca2e80789131cd01e5a84aed585c592e4ef7030b47", "0544a979d64de54630b243f6bc865a8c7b27378b"],
  "GET /api/provider-models": ["994198e6024931590307a89d8f874db9d126e20d5f859b778d7031b9e0ff2cf3", "265d8e7b606e96fac1719aa1f0092a646022fc7d"],
};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("invalid discovery object");
  return value as Record<string, unknown>;
}
function identifier(value: unknown): string {
  if (typeof value !== "string" || !value || value.length > 300 || /^[\\/]|^[A-Za-z]:[\\/]|[\x00-\x1f\x7f]|\.\.|:\/\//.test(value)
    || /(?:password|secret|api[_-]?key|token)[=:]/i.test(value)
    || /(?:^|[/:\s])(?:sk-|oma_|gh[pousr]_|github_pat_|bearer\s|akia[0-9a-z]{16}|AIza[0-9A-Za-z_-]{30,}|eyJ[A-Za-z0-9_-]{10,}\.)/i.test(value)) throw Error("unsafe discovery identifier");
  return value;
}
function models(value: unknown): Array<{ id: string }> {
  if (!Array.isArray(value) || value.length > 1000) throw Error("invalid discovery models");
  return value.map(model => ({ id: identifier(record(model).id) }));
}
function groups(value: unknown): Array<{ provider: string; models: Array<{ id: string }> }> {
  const input = record(value);
  const entries = Object.entries(input);
  if (entries.length > 500) throw Error("invalid discovery providers");
  const output = entries.sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([provider, row]) => ({ provider: identifier(provider), models: models(record(row).models) }));
  if (output.reduce((total, provider) => total + provider.models.length, 0) > 5000) throw Error("too many discovery models");
  return output;
}

export function projectDiscoveryCatalog(identity: { operationId: string; sha256: string; gitBlobSha: string }, value: unknown): Record<string, unknown> {
  const expected = Object.hasOwn(DISCOVERY_CATALOG_IDENTITIES, identity.operationId) ? DISCOVERY_CATALOG_IDENTITIES[identity.operationId] : undefined;
  if (!expected || expected[0] !== identity.sha256 || expected[1] !== identity.gitBlobSha) throw Error("unreviewed discovery source");
  const data = record(value);
  if (identity.operationId === "GET /api/models/alias") {
    const entries = Object.entries(record(data.aliases));
    if (entries.length > 1000) throw Error("invalid discovery aliases");
    return { aliases: entries.sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
      .map(([alias, target]) => ({ alias: identifier(alias), target: identifier(target) })) };
  }
  if (identity.operationId === "GET /api/provider-models") return { models: models(data.models) };
  return { providers: groups(identity.operationId === "GET /api/models/catalog" ? data.catalog : data) };
}
