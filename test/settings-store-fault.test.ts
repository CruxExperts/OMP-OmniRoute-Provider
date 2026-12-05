import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { stageSettingsStoreFault, validateSettingsStoreFault } from "../scripts/settings-store-fault-replay.ts";

test("retained settings faults bind the exact owner, inputs and each recovery", () => {
  const root = process.cwd();
  const parent = mkdtempSync(resolve(tmpdir(), "settings-fault-test-"));
  try {
    const { stage } = stageSettingsStoreFault(root, parent);
    const receipt = JSON.parse(readFileSync("provenance/qualification/settings-store-failure-6f8a053a33d8cd1a59103b6a249acfc12f59b56c8606751e49400b402bb19f04.json", "utf8"));
    expect(() => validateSettingsStoreFault(receipt, stage)).not.toThrow();
    for (const name of ["memory", "qdrant", "quota-store"]) {
      const changed = structuredClone(receipt);
      changed.cases[name].recoveryUnchanged = false;
      expect(() => validateSettingsStoreFault(changed, stage)).toThrow("fault observation");
      const missingFault = structuredClone(receipt);
      missingFault.cases[name].faultCalls = 0;
      expect(() => validateSettingsStoreFault(missingFault, stage)).toThrow("fault observation");
    }
    const forged = structuredClone(receipt);
    forged.inputSha256["test/fixtures/pinned-ingress/sqlite-read-native-failure.mjs"] = "0".repeat(64);
    expect(() => validateSettingsStoreFault(forged, stage)).toThrow("input mismatch");
  } finally { rmSync(parent, { recursive: true, force: true }); }
});
