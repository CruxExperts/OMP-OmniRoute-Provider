/** Annotation-only repairs bound to the exact reviewed OpenAPI document. */
export function reviewedOpenApiAnnotation(value: unknown, label: string, source: { commit: string; sha256: string }): unknown {
  if (source.commit !== "1c880c5c95b3f0240d5e4c6c8f0947ec46b5d25e"
    || source.sha256 !== "3689931b308b50d01b396c8985a99d7e6da36335578c8f766353dcf6b43a532a") return value;
  if (value === null || typeof value !== "object" || Array.isArray(value)) return value;
  const schema = value as Record<string, unknown>;
  if (label === "GET /api/system/version.responses.200.application/json.schema.properties.news"
    && Object.keys(schema).sort().join(",") === "description,or null."
    && schema.description === "Active release-news payload" && schema["or null."] === null) {
    // The unquoted comma split prose into a YAML key; no type is inferred.
    return { description: "Active release-news payload, or null." };
  }
  const tokenPrefixes = [
    "GET /api/v1/me/sessions/{id}.responses.200.application/json.schema.properties.session.properties.tokens.properties.",
    "GET /api/v1/me/sessions/{id}.responses.200.application/json.schema.properties.recentRequests.items.properties.tokens.properties.",
    "GET /api/v1/me/sessions.responses.200.application/json.schema.properties.sessions.items.properties.tokens.properties.",
  ];
  if (tokenPrefixes.some(prefix => label === `${prefix}output`) && Object.keys(schema).sort().join(",") === "description,reasoning included.,type"
    && schema.type === "integer" && schema.description === "Output tokens" && schema["reasoning included."] === null) {
    return { type: "integer", description: "Output tokens, reasoning included." };
  }
  if (tokenPrefixes.some(prefix => label === `${prefix}reasoning`) && Object.keys(schema).sort().join(",") === "already part of output.,description,type"
    && schema.type === "integer" && schema.description === "Reasoning tokens" && schema["already part of output."] === null) {
    return { type: "integer", description: "Reasoning tokens, already part of output." };
  }
  return value;
}
