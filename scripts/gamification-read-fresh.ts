/** Re-execute the complete admitted family; a partial group never qualifies. */
import { readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { canonicalizeJson } from "../src/admin/registry.ts";
import { gamificationReadIdentity } from "../src/admin/source-gamification-reads.ts";
import { GAMIFICATION_FAULT_SHA256, GAMIFICATION_NATIVE_SHA256, validateGamificationReadReferences } from "./gamification-read-evidence.ts";
import { replayGamificationRead, replayGamificationReadImage } from "./gamification-read-replay.ts";
import { operationEvidenceBinding } from "./generate-contracts.ts";

function object(value: unknown): Record<string, any> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw Error("Invalid gamification qualification");
  }
  return value as Record<string, any>;
}

export function verifyFreshGamificationReads(entries: readonly unknown[], root: string): number {
  const selected = entries.map(object).filter(entry =>
    typeof entry.operationId === "string" && gamificationReadIdentity(entry.operationId));
  if (!selected.length) return 0;
  if (selected.length !== 5 || new Set(selected.map(entry => entry.operationId)).size !== 5
    || selected.some(entry => entry.status !== "verified")) {
    throw Error("Incomplete gamification qualification group");
  }

  const base = realpathSync(root);
  if (base !== root) throw Error("Invalid gamification source root");
  for (const entry of selected) {
    const binding = operationEvidenceBinding(entry.operationId, entry.contract);
    validateGamificationReadReferences(
      entry.effectEvidence, entry.ingressEvidence, entry.operationId,
      binding, entry.test.observedOutcome, base,
    );
  }

  const nativePath = `provenance/qualification/gamification-read-native-${GAMIFICATION_NATIVE_SHA256}.json`;
  const faultPath = `provenance/qualification/gamification-read-failure-${GAMIFICATION_FAULT_SHA256}.json`;
  const retainedNative = JSON.parse(readFileSync(resolve(base, nativePath), "utf8"));
  const retainedFault = JSON.parse(readFileSync(resolve(base, faultPath), "utf8"));
  const replay = replayGamificationRead(base);
  if (canonicalizeJson(replay.native) !== canonicalizeJson(retainedNative)
    || canonicalizeJson(replay.failure) !== canonicalizeJson(retainedFault)) {
    throw Error("Gamification native evidence changed");
  }

  const image = replayGamificationReadImage(base, nativePath);
  const resultPath = "provenance/qualification/gamification-read-http-753d6304e396b644f9cc93bc869e582281178ee32d6f0acd3377659c85b983af.json";
  const retainedResult = JSON.parse(readFileSync(resolve(base, resultPath), "utf8"));
  const freshResult = JSON.parse(image.resultBytes.toString());
  if (canonicalizeJson(freshResult) !== canonicalizeJson(retainedResult)) {
    throw Error("Gamification image evidence changed");
  }
  return selected.length;
}
