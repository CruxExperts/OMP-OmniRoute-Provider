import { expect, test } from "bun:test";
import { reviewedOpenApiAnnotation } from "../scripts/openapi-annotations.ts";

test("only exact pinned malformed prose receives an annotation-only repair", () => {
  const source = { commit: "1c880c5c95b3f0240d5e4c6c8f0947ec46b5d25e", sha256: "3689931b308b50d01b396c8985a99d7e6da36335578c8f766353dcf6b43a532a" };
  const label = "GET /api/system/version.responses.200.application/json.schema.properties.news";
  const malformed = { description: "Active release-news payload", "or null.": null };
  expect(reviewedOpenApiAnnotation(malformed, label, source)).toEqual({ description: "Active release-news payload, or null." });
  expect(reviewedOpenApiAnnotation(malformed, label, { ...source, sha256: "0".repeat(64) })).toBe(malformed);
  expect(reviewedOpenApiAnnotation(malformed, "another response", source)).toBe(malformed);
  const extra = { ...malformed, invented: true };
  expect(reviewedOpenApiAnnotation(extra, label, source)).toBe(extra);
});

test("repairs only the reviewed session token annotation shapes", () => {
  const source = { commit: "1c880c5c95b3f0240d5e4c6c8f0947ec46b5d25e", sha256: "3689931b308b50d01b396c8985a99d7e6da36335578c8f766353dcf6b43a532a" };
  const prefixes = [
    "GET /api/v1/me/sessions/{id}.responses.200.application/json.schema.properties.session.properties.tokens.properties.",
    "GET /api/v1/me/sessions/{id}.responses.200.application/json.schema.properties.recentRequests.items.properties.tokens.properties.",
    "GET /api/v1/me/sessions.responses.200.application/json.schema.properties.sessions.items.properties.tokens.properties.",
  ];
  const output = { type: "integer", description: "Output tokens", "reasoning included.": null };
  const reasoning = { type: "integer", description: "Reasoning tokens", "already part of output.": null };
  for (const prefix of prefixes) {
    expect(reviewedOpenApiAnnotation(output, `${prefix}output`, source)).toEqual({ type: "integer", description: "Output tokens, reasoning included." });
    expect(reviewedOpenApiAnnotation(reasoning, `${prefix}reasoning`, source)).toEqual({ type: "integer", description: "Reasoning tokens, already part of output." });
    expect(reviewedOpenApiAnnotation(output, `${prefix}output`, { ...source, commit: "0".repeat(40) })).toBe(output);
    expect(reviewedOpenApiAnnotation(output, `${prefix}output`, { ...source, sha256: "0".repeat(64) })).toBe(output);
    expect(reviewedOpenApiAnnotation(output, `${prefix}reasoning`, source)).toBe(output);
    const changed = { ...output, type: "number" };
    expect(reviewedOpenApiAnnotation(changed, `${prefix}output`, source)).toBe(changed);
    const extra = { ...reasoning, additionalProperties: true };
    expect(reviewedOpenApiAnnotation(extra, `${prefix}reasoning`, source)).toBe(extra);
  }
});
