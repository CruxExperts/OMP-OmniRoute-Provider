export function reviewedOmpHostRelease(pin: Record<string, unknown>): { tag: string; version: string } {
  const release = pin.release;
  const review = pin.compatibility_review;
  if (!release || typeof release !== "object" || Array.isArray(release)
    || !review || typeof review !== "object" || Array.isArray(review)) throw new Error("OMP host compatibility review is missing");
  const source = release as Record<string, unknown>;
  const decision = review as Record<string, unknown>;
  const tag = decision.latest_tag;
  if (typeof source.tag !== "string" || typeof source.version !== "string" || source.tag !== `v${source.version}`
    || decision.source_tag !== source.tag || decision.decision !== "retain-source-pin"
    || typeof tag !== "string" || !/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error("OMP host compatibility review does not match the retained source pin");
  return { tag, version: tag.slice(1) };
}
