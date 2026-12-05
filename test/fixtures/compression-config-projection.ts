// Research-only closed summaries. Stored labels, style IDs and raw errors never leave the fixture.
function numeric(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw Error("invalid numeric field");
  return value;
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("invalid response");
  return value as Record<string, unknown>;
}
export function projectCompression(value: unknown) {
  const source = record(value), aggressive = record(source.aggressive);
  if (typeof source.enabled !== "boolean") throw Error("invalid enabled field");
  return { enabled: source.enabled, maxTokensPerMessage: numeric(aggressive.maxTokensPerMessage) };
}
export function projectMcp(value: unknown) {
  const source = record(value);
  if (typeof source.enabled !== "boolean") throw Error("invalid enabled field");
  return { enabled: source.enabled, maxTextChars: numeric(source.maxTextChars), collapseThreshold: numeric(source.collapseThreshold), collapseKeepHead: numeric(source.collapseKeepHead), collapseKeepTail: numeric(source.collapseKeepTail), minLengthToProcess: numeric(source.minLengthToProcess) };
}
export function projectTelemetry(value: unknown) {
  const source = record(value);
  return { totalRuns: numeric(source.totalRuns), totalTokensSaved: numeric(source.totalTokensSaved), runsWithStyles: numeric(source.runsWithStyles), bypassCount: numeric(source.bypassCount), totalOutputTokens: numeric(source.totalOutputTokens) };
}
