/** Pinned source identities for the five reviewed management reads. */
export const MANAGEMENT_CONFIG_IDENTITIES: Readonly<Record<string, readonly [string, string]>> = {
  "GET /api/settings/task-routing": ["12f9666924b15d7df470e5d711ae487cbf828cef6a7b57219867093fcd9e84ec", "0b06c033f62f8259240c787ebc7d165703912aa0"],
  "GET /api/settings/background-degradation": ["cd06809c2aadd96d54f72386c7bc1fc69bcd05adf6318e0fee9e5e02064856d0", "87744edd98977f9e0fc5561555af675440bf7e66"],
  "GET /api/settings/cli-versions": ["5588a47f67c3c3ab25d9000554124007917f56077f2e4310dabf2a2412562796", "62260fe1b5d3fc4ebdce9905cc871c3b651982d9"],
  "GET /api/settings/ip-filter": ["38186854541ce8ab88b35f73fb7915908b6cc0ab23cd3c8ef996eea487161011", "0eda32bc886fc52f54b2c2fec55f0eb0dc2f0826"],
  "GET /api/settings/tier-config": ["22d815e0abb9271d3f2ac2b34ff15fe49a71acf66f0ff0e3f2c42372dfdd24aa", "668cc919f24a44653fb70e2adae0191ad5c39ad2"],
};
export function managementConfigIdentity(id: string): readonly [string, string] | undefined {
  return Object.hasOwn(MANAGEMENT_CONFIG_IDENTITIES, id) ? MANAGEMENT_CONFIG_IDENTITIES[id] : undefined;
}

/** Count-only view; never export operator model names, patterns or IP addresses. */
export function projectManagementConfig(identity: { operationId: string; sha256: string; gitBlobSha: string }, value: unknown): Record<string, unknown> {
  const expected = managementConfigIdentity(identity.operationId);
  if (!expected || expected[0] !== identity.sha256 || expected[1] !== identity.gitBlobSha) throw new Error("unreviewed management source");
  const name = identity.operationId.slice("GET /api/settings/".length);
  const object = (item: unknown): Record<string, unknown> => {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("invalid config object");
    return item as Record<string, unknown>;
  };
  const count = (item: unknown) => { if (!Array.isArray(item)) throw new Error("invalid config list"); return item.length; };
  const boolean = (item: unknown) => { if (typeof item !== "boolean") throw new Error("invalid config flag"); return item; };
  const record = object(value);
  switch (name) {
    case "task-routing": return { enabled: boolean(record.enabled), detectionEnabled: boolean(record.detectionEnabled), taskModelCount: Object.keys(object(record.taskModelMap)).length };
    case "background-degradation": return { enabled: boolean(record.enabled), mappingCount: Object.keys(object(record.degradationMap)).length, patternCount: count(record.detectionPatterns) };
    case "cli-versions": {
      if (!Array.isArray(record.items) || record.items.length !== 2) throw new Error("invalid CLI items");
      const sources = record.items.map(item => object(item).source);
      if (sources.some(source => !["default", "settings", "env", "discovered"].includes(String(source)))) throw new Error("invalid CLI source");
      return { sources };
    }
    case "ip-filter": {
      if (record.mode !== "blacklist" && record.mode !== "whitelist") throw new Error("invalid IP mode");
      return { enabled: boolean(record.enabled), mode: record.mode, blacklistCount: count(record.blacklist), whitelistCount: count(record.whitelist), tempBanCount: count(record.tempBans) };
    }
    case "tier-config": return { providerOverrideCount: count(record.providerOverrides), modelOverrideCount: count(record.modelOverrides), freeProviderCount: count(record.freeProviders) };
  }
  throw new Error("unreviewed management operation");
}
