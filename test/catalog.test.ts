import { expect, test } from "bun:test";
import { THINKING_EFFORTS, type ThinkingConfig } from "@oh-my-pi/pi-ai";
import { projectCatalog } from "../src/catalog.ts";
import type { CatalogMetadataEntry, CatalogMetadataSnapshot, CatalogSourceId } from "../src/catalog-sources.ts";

function snapshot(source: CatalogSourceId, entries: CatalogMetadataEntry[], expiresAt = 1_000): CatalogMetadataSnapshot {
  return { source, fetchedAt: 10, expiresAt, digest: "a".repeat(64), entries };
}
const syntheticThinking: ThinkingConfig = {
  mode: "effort",
  efforts: THINKING_EFFORTS.filter(effort => effort === "low" || effort === "medium" || effort === "high"),
};

test("live false capability values override exact external metadata and partial fields merge independently", () => {
  const metadata = snapshot("openrouter", [{
    owner: "openrouter",
    id: "openrouter/vendor/synthetic-chat",
    sourceOwner: "openrouter",
    sourceId: "vendor/synthetic-chat",
    name: "Synthetic external name",
    context_length: 32_000,
    max_output_tokens: 4096,
    input_modalities: ["text", "image"],
    capabilities: {
      reasoning: true,
      supportsTools: true,
      thinking: syntheticThinking,
    },
  }]);
  const projection = projectCatalog({ data: [{
    id: "openrouter/vendor/synthetic-chat",
    owned_by: "openrouter",
    supported_endpoints: ["chat"],
    supportsTools: false,
    context_length: 8192,
    capabilities: { reasoning: false },
  }] }, { externalMetadata: [metadata], now: 50 });
  const model = projection.models[0];
  expect(model).toMatchObject({
    id: "openrouter/vendor/synthetic-chat",
    name: "Synthetic external name",
    contextWindow: 8192,
    maxTokens: 4096,
    reasoning: false,
    supportsTools: false,
    input: ["text", "image"],
  });
  expect(model?.thinking).toBeUndefined();
  expect(projection.diagnostics).toContainEqual(expect.objectContaining({ code: "capability_source_conflict", detail: "supportsTools" }));
});

test("conflicting optional source fields are omitted instead of selected by arrival order", () => {
  const modelsDev = snapshot("models.dev", [{
    owner: "openrouter", id: "openrouter/vendor/model", sourceOwner: "openrouter", sourceId: "vendor/model",
    context_length: 4096, max_output_tokens: 1024, input_modalities: ["text"],
    capabilities: { supportsTools: true },
  }]);
  const openRouter = snapshot("openrouter", [{
    owner: "openrouter", id: "openrouter/vendor/model", sourceOwner: "openrouter", sourceId: "vendor/model",
    context_length: 8192, max_output_tokens: 1024, input_modalities: ["image"],
    capabilities: { supportsTools: false },
  }]);
  const projection = projectCatalog({ data: [{ id: "openrouter/vendor/model", owned_by: "openrouter", supported_endpoints: ["chat"] }] }, {
    externalMetadata: [modelsDev, openRouter],
    now: 50,
  });
  expect(projection.models[0]?.contextWindow).toBe(128_000);
  expect(projection.models[0]?.maxTokens).toBe(1024);
  expect(projection.models[0]?.input).toEqual(["text"]);
  expect(projection.models[0]?.supportsTools).toBe(false);
  expect(projection.pricing.get("openrouter/vendor/model")?.state).toBe("unknown");
  expect(projection.diagnostics).toContainEqual(expect.objectContaining({ code: "external_field_conflict", modelId: "openrouter/vendor/model", detail: "context_length" }));
  expect(projection.diagnostics).toContainEqual(expect.objectContaining({ code: "capability_source_conflict", modelId: "openrouter/vendor/model", detail: "tool_calling" }));
  expect(projection.diagnostics).toContainEqual(expect.objectContaining({ code: "context_limit_unverified", modelId: "openrouter/vendor/model" }));
  expect(projection.diagnostics).not.toContainEqual(expect.objectContaining({ code: "tools_unverified", modelId: "openrouter/vendor/model" }));
});

test("OpenRouter metadata must follow its pinned live-ID qualification before joining", () => {
  const unqualified = snapshot("openrouter", [{
    owner: "openrouter",
    id: "vendor/model",
    sourceOwner: "openrouter",
    sourceId: "vendor/model",
    name: "Misdirected external name",
  }]);
  const projection = projectCatalog({ data: [{
    id: "openrouter/vendor/model",
    owned_by: "openrouter",
    name: "Live name",
    supported_endpoints: ["chat"],
  }] }, { externalMetadata: [unqualified], now: 50 });
  expect(projection.models[0]?.name).toBe("Live name");
  expect(projection.diagnostics).toContainEqual({ code: "metadata_entry_invalid", source: "openrouter" });
});

test("optional catalog-only identities never become runnable and expired snapshots are diagnostic-only", () => {
  const expired = snapshot("openrouter", [{
    owner: "openrouter", id: "openrouter/vendor/catalog-only", sourceOwner: "openrouter", sourceId: "vendor/catalog-only",
    name: "Expired label",
  }], 49);
  const catalogOnly = projectCatalog({ data: [] }, { externalMetadata: [expired], now: 50 });
  expect(catalogOnly.models).toEqual([]);
  expect(catalogOnly.rows.size).toBe(0);
  const live = projectCatalog({ data: [{ id: "openrouter/vendor/catalog-only", owned_by: "openrouter", supported_endpoints: ["chat"] }] }, {
    externalMetadata: [expired], now: 50,
  });
  expect(live.models[0]?.name).toBe("openrouter/vendor/catalog-only");
  expect(live.diagnostics).toContainEqual({ code: "metadata_source_stale", source: "openrouter" });
});

test("specialty kinds and unknown kinds are not relabeled as chat models", () => {
  const projection = projectCatalog({ data: [
    { id: "image-generator", owned_by: "openrouter", kind: "image", supported_endpoints: ["chat"] },
    { id: "unknown-kind", owned_by: "openrouter", kind: "future-kind", supported_endpoints: ["chat"] },
  ] });
  expect(projection.models).toEqual([]);
  expect(projection.diagnostics).toContainEqual({ code: "specialty_only_route", modelId: "image-generator" });
  expect(projection.diagnostics).toContainEqual({ code: "unsupported_model_kind", modelId: "unknown-kind" });
});


test("live route evidence is exact, per ID and independent from optional metadata", () => {
  const audio = { id: "a", owned_by: "o", type: "audio", subtype: "speech" };
  const result = projectCatalog({ data: [
    { id: "auto/a+b", supported_endpoints: ["chat"], api_format: "responses", max_input_tokens: 8192, max_output_tokens: 1024,
      capabilities: { tool_calling: false, vision: true, reasoning: true, effort_tiers: ["high", "none", "low"] } },
    { id: "p/e", type: "embedding" }, audio, { ...audio, subtype: "transcription" },
    { id: "mix", endpoints: { chat: true, embeddings: true, responses: {} } },
    { id: "disabled", supported_in_api: false }, { id: "empty", endpoints: [] }, { id: "url", api: "https://x/responses" },
    { id: "bad", type: "embedding", endpoints: ["chat"] }, { id: "bad2", output_modalities: ["audio"] },
    { id: "hidden\u202e" }, { id: "\ud800" }, { id: "a".repeat(513) },
  ] });
  expect(result.models.map(m => m.id)).toEqual(["auto/a+b", "mix"]);
  expect(result.capabilities.get("auto/a+b")?.chat).toBe(result.models[0]);
  expect(result.models[0]).toMatchObject({ api: "openai-responses", contextWindow: 8192, maxTokens: 1024, supportsTools: false, input: ["text", "image"], thinking: { efforts: ["low", "high"] } });
  expect(result.capabilities.get("mix")?.actions).toEqual(["embed", "tokens"]);
  expect(result.capabilities.get("p/e")?.actions).toEqual(["embed"]);
  expect(result.capabilities.get("a")?.actions).toEqual(["speech", "transcribe"]);
  expect(result.pricing.size).toBe(4);
  expect(result.rows.size).toBe(9);
  expect(result.rows.get("a")).toBe(audio);
  expect(() => projectCatalog({ data: [audio, { ...audio, owned_by: "x", subtype: "transcription" }] })).toThrow("duplicate_identity_conflict");
  expect(() => projectCatalog({ data: [{ id: "\n" }] })).toThrow("invalid_live_data");
});

test("media uploads need an affirmative specialty type as well as a modality", () => {
  const projection = projectCatalog({ data: [
    { id: "untyped", supported_endpoints: ["embeddings", "images-edits"], input_modalities: ["image"] },
    { id: "embedding", type: "embedding", input_modalities: ["pdf"] },
    { id: "image", type: "image", input_modalities: ["text", "image"] },
  ] });
  expect(projection.capabilities.get("untyped")?.actions).toEqual(["embed"]);
  expect(projection.capabilities.get("embedding")?.actions).toEqual(["embed", "embed-media"]);
  expect(projection.capabilities.get("image")?.actions).toEqual(["image", "edit-image"]);
});
