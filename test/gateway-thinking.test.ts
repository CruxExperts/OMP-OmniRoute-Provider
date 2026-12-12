import { expect, test } from "bun:test";
import { THINKING_EFFORTS } from "@oh-my-pi/pi-ai";
import { projectCatalog } from "../src/catalog.ts";
import { gatewayThinking } from "../src/gateway-thinking.ts";
import type { CatalogMetadataSnapshot } from "../src/catalog-sources.ts";

const metadata: CatalogMetadataSnapshot = {
  source: "models.dev", fetchedAt: 10, expiresAt: 1000, digest: "a".repeat(64),
  entries: [{ id: "vendor/model", owner: "vendor", sourceOwner: "vendor", sourceId: "model", capabilities: {
    reasoning: true, thinking: { mode: "effort", efforts: THINKING_EFFORTS.filter(value => ["low", "medium", "high"].includes(value)) },
  } }],
};

function project(fields: Record<string, unknown>) {
  return projectCatalog({ data: [{ id: "vendor/model", owned_by: "vendor", supported_endpoints: ["chat"], ...fields }] },
    { externalMetadata: [metadata], now: 50 }).models[0]!;
}

test("gateway tiers downgrade richer external metadata and discard unknown tiers", () => {
  const model = project({ capabilities: { effort_tiers: ["high", "unknown", "low", "high", "__proto__"] } });
  expect(model.reasoning).toBe(true);
  expect(model.thinking).toMatchObject({ mode: "effort", efforts: ["low", "high"] });
});

test("explicit reasoning false overrides advertised tiers", () => {
  const model = project({ supportsThinking: false, effort_tiers: ["low", "high"] });
  expect(model.reasoning).toBe(false);
  expect(model.thinking).toBeUndefined();
});

test("present unusable or disjoint tiers suppress reasoning instead of restoring external tiers", () => {
  for (const fields of [
    { effort_tiers: [] }, { effort_tiers: null }, { effort_tiers: ["unknown"] },
    { effort_tiers: ["low"], capabilities: { effort_tiers: ["high"] } },
  ]) {
    const model = project(fields);
    expect(model.reasoning).toBe(false);
    expect(model.thinking).toBeUndefined();
  }
});

test("gateway declarations intersect and keep only a supported explicit default", () => {
  const model = project({ effort_tiers: ["high", "low"], capabilities: {
    effort_tiers: ["medium", "high", "low"], default_effort: "high",
  } });
  expect(model.thinking).toMatchObject({ mode: "effort", efforts: ["low", "high"], defaultLevel: "high" });
  const invalidDefault = project({ effort_tiers: ["low"], default_effort: "high" });
  expect(invalidDefault.thinking?.efforts.join(",")).toBe("low");
  expect(invalidDefault.thinking?.defaultLevel).toBeUndefined();
});

test("missing tiers remain distinct from malformed declarations", () => {
  expect(gatewayThinking(undefined)).toBeUndefined();
  expect(gatewayThinking({ capabilities: {} })).toBeUndefined();
  expect(gatewayThinking({ effort_tiers: false })).toBeNull();
  expect(gatewayThinking({ effort_tiers: ["low"], capabilities: { effort_tiers: false } })).toBeNull();
});

test("typed thinking is restricted to the gateway tier intersection", () => {
  const model = project({ effort_tiers: ["low"], thinking: {
    mode: "effort", efforts: ["low", "medium", "high"], defaultLevel: "high",
  } });
  expect(model.thinking?.efforts.join(",")).toBe("low");
  expect(model.thinking?.defaultLevel).toBeUndefined();
});
