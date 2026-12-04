import { expect, test } from "bun:test";
import { payloadRuleCounts, PAYLOAD_RULES_ID } from "../src/admin/source-payload-rules.ts";
import { projectResponse } from "../src/admin/registry.ts";
import { localSettingsReadDescriptor } from "./fixtures/local-settings-read-contract.fixture.ts";

const identity = { operationId: PAYLOAD_RULES_ID, sha256: "08e631a81f9dd1a9e74381eba9f83fb2710f1a8e213df206b6ca26741332c53d", gitBlobSha: "7a632e7e6a614aa54afb17ac4d89009acf905638" };
test("payload rule counts never expose rule keys or values", () => {
  const value = { default: [{ models: [{ name: "fixture-model" }], params: { "fixture-key": "fixture-value" } }], override: [], filter: [{ models: [], params: ["fixture-path"] }], defaultRaw: [] };
  const expected = { defaultCount: 1, overrideCount: 0, filterCount: 1, defaultRawCount: 0 };
  expect(payloadRuleCounts(identity, value)).toEqual(expected);
  const projected = projectResponse(localSettingsReadDescriptor("payload-rules"), value);
  expect(projected).toEqual(expected);
  expect(JSON.stringify(projected)).not.toContain("private");
  expect(() => payloadRuleCounts({ ...identity, sha256: "0".repeat(64) }, value)).toThrow();
  expect(() => payloadRuleCounts(identity, { ...value, default: {} })).toThrow();
  expect(() => payloadRuleCounts(identity, { ...value, extra: [] })).toThrow();
  const descriptor = localSettingsReadDescriptor("payload-rules");
  expect(() => projectResponse({ ...descriptor, source: { ...descriptor.source, sha256: "0".repeat(64) } }, value)).toThrow();
});
