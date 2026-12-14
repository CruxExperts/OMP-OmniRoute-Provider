import { expect, test } from "bun:test";
import { projectCatalog } from "../src/catalog.ts";
import type { CatalogMetadataSnapshot } from "../src/catalog-sources.ts";

const external: CatalogMetadataSnapshot = {
  source: "openrouter", fetchedAt: 10, expiresAt: 1000, digest: "a".repeat(64),
  entries: [{ owner: "openrouter", id: "openrouter/vendor/model", sourceOwner: "openrouter", sourceId: "vendor/model", input_modalities: ["text", "image"], capabilities: { supportsTools: true } }],
};
const options = { externalMetadata: [external], now: 50 };
const row = { id: "openrouter/vendor/model", owned_by: "openrouter", supported_endpoints: ["chat"] };

test("combo and direct model capabilities follow each fresh gateway row", () => {
  for (const id of ["openrouter/vendor/model", "combo"]) {
    const initial = projectCatalog({ data: [{ ...row, id, tool_calling: true, vision: true }] }, options).models[0];
    const changed = projectCatalog({ data: [{ ...row, id, tool_calling: false, vision: false }] }, options).models[0];
    expect(initial).toMatchObject({ supportsTools: true, input: ["text", "image"], api: "openai-completions" });
    expect(changed).toMatchObject({ supportsTools: false, input: ["text"] });
  }
});

test("explicit modalities and denials defeat conflicting aliases and weaker metadata", () => {
  const projection = projectCatalog({ data: [{ ...row, input_modalities: ["text"], vision: true, tool_calling: true, supportsTools: false }] }, options);
  expect(projection.models[0]).toMatchObject({ input: ["text"], supportsTools: false });
  expect(projection.diagnostics).toContainEqual(expect.objectContaining({ code: "capability_source_conflict", detail: "vision" }));
  expect(projection.diagnostics).toContainEqual(expect.objectContaining({ code: "capability_source_conflict", detail: "supportsTools" }));
  expect(projectCatalog({ data: [{ ...row, input_modalities: ["text", "image"], vision: false }] }, options).models[0]?.input).toEqual(["text"]);
});

test("live input limits take priority and cannot exceed the context window", () => {
  const metadata = { catalog: { openrouter: [{ id: row.id, context_length: 8000, max_input_tokens: 1000, max_output_tokens: 3000 }] } };
  const model = projectCatalog({ data: [{ ...row, context_length: 12000, max_input_tokens: 9000, max_output_tokens: 10000 }] }, { metadata }).models[0];
  expect(model).toMatchObject({ contextWindow: 9000, maxTokens: 9000 });
  expect(projectCatalog({ data: [{ ...row, context_length: 12000 }] }, { metadata }).models[0]?.contextWindow).toBe(12000);
  expect(projectCatalog({ data: [{ ...row, max_input_tokens: 4000 }] }).models[0]?.contextWindow).toBe(4000);
});

test("lean OmniRoute catalog preserves combo labels, routing IDs and explicit capabilities", () => {
  const data = [
    { id: "team-chat", owned_by: "combo", display_name: "Team chat", capabilities: { effort_tiers: ["low", "high"], vision: false }, input_modalities: ["text", "image", "audio", "pdf", "video"] },
    { id: "blank-label", owned_by: "combo", display_name: "  " },
    { id: "vendor/direct", owned_by: "vendor", name: "Direct model", display_name: "Not a combo label" },
  ];
  const { models } = projectCatalog({ object: "list", data });
  expect(models[0]).toMatchObject({ id: "team-chat", name: "Team chat", input: ["text"], thinking: { efforts: ["low", "high"] } });
  expect(models[1]).toMatchObject({ id: "blank-label", name: "blank-label" });
  expect(models[2]).toMatchObject({ id: "vendor/direct", name: "Direct model" });
});