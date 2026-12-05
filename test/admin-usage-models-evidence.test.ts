import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { validateUsageModelsNativeEvidence } from "../scripts/settings-read-native-evidence.ts";
import { usageModelsIdentity } from "../src/admin/source-usage-models.ts";

// Synthetic validation cases; these are not capture receipts or eligibility evidence.
const root = process.cwd();
const sha = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const sidecar = JSON.parse(readFileSync(resolve(root, "test/pinned-ingress.test.ts.inputs.json"), "utf8"));
const nativeFixture = "test/fixtures/pinned-ingress/usage-models-direct-lifecycle.mjs";
function inputs() {
  const names = ["test/pinned-ingress.test.ts", "test/pinned-ingress.test.ts.inputs.json", ...sidecar.files, nativeFixture] as string[];
  return Object.fromEntries(names.map(name => [name, name === "scripts/pinned-ingress.py" ? "ea5cba42a0a6f832dc3bd1dbcf5b78914a663a5a09515a895927d5dd7c3a8091" : name === "test/pinned-ingress.test.ts.inputs.json" ? sha(`${JSON.stringify({ schemaVersion: 1, files: [...sidecar.files, nativeFixture] }, null, 2)}\n`) : name === nativeFixture ? sha(readFileSync(resolve(root, "test/fixtures/usage-models-native/lifecycle.mjs"))) : sha(readFileSync(resolve(root, name)))]));
}
const oldNative = JSON.parse(readFileSync(resolve(root, "provenance/qualification/stored-usage-direct-native-aa428696df29db6d911bd51836f9418f1d230fd34cca4c83e9e7f9a36b586456.json"), "utf8"));
const source = oldNative.sourceIdentity;
const projection = { usage: { requests: 1, tokens: 12, activeDays: 1 }, history: { entryStatus: "unknown", counts24h: { success: 0, failed: 0, dryRun: 0 } }, inbox: { totalUnseen: 1, returnedModels: 1 } };
const native = { status: "research-observed", qualification: false, boundary: "Original handlers, forwarded synthetic trusted identity and real native core; not an HTTP or authentication test.", inputSha256: inputs(), sourceIdentity: source, observations: ["cold", "warm"].map((phase, i) => ({ phase, beforeImport: Boolean(i), afterImport: true, driver: "node:sqlite", countsUnchanged: true, projection, projectedPrivateTextExcluded: true })) };
test("native validator binds source, phases and exact staged inputs without granting eligibility", () => {
  for (const id of ["GET /api/usage/local-summary", "GET /api/settings/banked-reset-auto/history", "GET /api/models/new"]) {
    const [handlerSha256, handlerGitBlobSha] = usageModelsIdentity(id)!;
    const binding = { handlerSha256, handlerGitBlobSha, sideEffect: "lifecycle", databaseInitializationRequired: true, sourceDerivation: source.sourceDerivation, effectiveTreeSha256: source.effectiveTreeSha256 } as never;
    expect(() => validateUsageModelsNativeEvidence(native, binding, id, root)).not.toThrow();
    const badNative = structuredClone(native); badNative.observations[0]!.countsUnchanged = false;
    const badInput = structuredClone(native); badInput.inputSha256[".github/workflows/qualification.yml"] = "0".repeat(64);
    expect(() => validateUsageModelsNativeEvidence(badInput, binding, id, root)).toThrow();
    expect(() => validateUsageModelsNativeEvidence(badNative, binding, id, root)).toThrow();
    expect(() => validateUsageModelsNativeEvidence(native, binding, "GET /api/other", root)).toThrow();
  }
});

test("replay owner refuses a partial usage-models cohort", async () => {
  const { verifyFreshUsageModels } = await import("../scripts/settings-read-native-verify.ts");
  expect(verifyFreshUsageModels([], root)).toBe(0);
  expect(() => verifyFreshUsageModels([{ status: "verified", operationId: "GET /api/models/new" }], root)).toThrow("Incomplete usage-models qualification");
});

test.skipIf(!process.env.USAGE_FAILURE_RECEIPT)('observed native failures bind the exact seam, source and all three operations', async () => {
  const { validateUsageModelsFailureEvidence } = await import('../scripts/settings-read-native-evidence.ts');
  const receipt = JSON.parse(readFileSync(process.env.USAGE_FAILURE_RECEIPT!, 'utf8'));
  for (const id of ['GET /api/usage/local-summary', 'GET /api/settings/banked-reset-auto/history', 'GET /api/models/new']) {
    const [handlerSha256, handlerGitBlobSha] = usageModelsIdentity(id)!;
    const binding = { handlerSha256, handlerGitBlobSha, sideEffect: 'lifecycle', databaseInitializationRequired: true, sourceDerivation: source.sourceDerivation, effectiveTreeSha256: source.effectiveTreeSha256 } as never;
    expect(() => validateUsageModelsFailureEvidence(receipt,binding,id,root)).not.toThrow();
    const bad=structuredClone(receipt);bad.failures[1].emptyHistory=false;
    expect(() => validateUsageModelsFailureEvidence(bad,binding,id,root)).toThrow();
    const missing=structuredClone(receipt);missing.failures[0].faultCalls=0;
    expect(() => validateUsageModelsFailureEvidence(missing,binding,id,root)).toThrow();
    const sourceDrift=structuredClone(receipt);sourceDrift.sourceIdentity.coreExecutedSha256='0'.repeat(64);
    expect(() => validateUsageModelsFailureEvidence(sourceDrift,binding,id,root)).toThrow();
  }
});
