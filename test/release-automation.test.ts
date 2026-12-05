import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { ChildProcess, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstat, mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { exportRelease, releaseContentRejected } from "../scripts/export-release.ts";
import { cleanupNativeQualification, createQualificationSourceSnapshot, DockerCommandError, fetchPinned, nativeSmokeTimeoutMs, prepareQualificationDependencyMount, runBoundedQualificationCommand, runOwnedMuslDockerTask, validateNativeSmokeOutput, validateRegressionSmokeEvidence, writeNativeQualificationEvidence, type OwnedMuslDockerResources } from "../scripts/qualify-release.ts";
import { validateMuslRuntimeEvidence } from "../scripts/musl-runtime.ts";
import { createReleaseApprovalReceipt, publishApprovedRelease, readAcpEvidenceArchive, recoverPublication, validateAcpNativeReceipt, validateAcpRunMetadata, validateAcpStage, verifyAcpArchiveDigest, verifyQualificationRunMetadata, verifyReleaseApproval, verifyReleaseEnvironmentMetadata, type AcpNativeInputs } from "../scripts/release-gate.ts";
import { cleanEnvironment, nativeAdminIoTimeoutMs, nativeInferenceTimeoutMs, portableConcurrencyObservation } from "../scripts/smoke.ts";
import { reviewedOmpHostRelease } from "../scripts/omp-host-release.ts";
import { checkVersion, planVersion, setVersion } from "../scripts/version.ts";
import type { PackageVerificationResult } from "../scripts/verify-package.ts";

const temporaryRoots: string[] = [];
const projectName = "@cruxexperts/cruxomni-omp-client";
const hashA = "a".repeat(64);
const hashB = "b".repeat(64);
const gitHash = "c".repeat(40);
const qualificationTargetIds = [
  "linux-x64-glibc",
  "linux-arm64-glibc",
  "linux-x64-musl",
  "linux-arm64-musl",
  "darwin-x64",
  "darwin-arm64",
  "windows-x64",
  "windows-arm64",
] as const;
const targetHosts: Record<(typeof qualificationTargetIds)[number], { os: string; architecture: string; libc: string | null }> = {
  "linux-x64-glibc": { os: "linux", architecture: "x64", libc: "glibc" },
  "linux-arm64-glibc": { os: "linux", architecture: "arm64", libc: "glibc" },
  "linux-x64-musl": { os: "linux", architecture: "x64", libc: "musl" },
  "linux-arm64-musl": { os: "linux", architecture: "arm64", libc: "musl" },
  "darwin-x64": { os: "darwin", architecture: "x64", libc: null },
  "darwin-arm64": { os: "darwin", architecture: "arm64", libc: null },
  "windows-x64": { os: "windows", architecture: "x64", libc: null },
  "windows-arm64": { os: "windows", architecture: "arm64", libc: null },
};

async function temporaryDirectory(prefix: string): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), prefix));
  temporaryRoots.push(path);
  return path;
}

async function commandFailure(promise: Promise<string>): Promise<DockerCommandError> {
  try {
    await promise;
    throw new Error("qualification command unexpectedly succeeded");
  } catch (error) {
    if (!(error instanceof DockerCommandError)) throw error;
    return error;
  }
}

function git(root: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

async function muslRuntimeFixture(targetId: "linux-x64-musl" | "linux-arm64-musl", archiveSha256 = hashA, sourceRevision = gitHash): Promise<Record<string, unknown>> {
  const provenance = JSON.parse(await readFile(join(import.meta.dir, "../provenance/musl-runtime.json"), "utf8")) as {
    baseImage: { targets: Record<string, { baseManifestDigest: string; dockerPlatform: string; dockerArchitecture: string; apkIndex: { sha256: string; signerKeySha256: string }; finalInstalledInventory: Array<{ name: string; version: string; architecture: string }> }> };
  };
  const target = provenance.baseImage.targets[targetId]!;
  const inventory = [...target.finalInstalledInventory].sort((left, right) => left.name.localeCompare(right.name));
  const provenanceSha256 = createHash("sha256").update(await readFile(join(import.meta.dir, "../provenance/musl-runtime.json"))).digest("hex");
  const architecture = targetId.includes("x64") ? "x64" : "arm64";
  return {
    schemaVersion: 1,
    recordKind: "cruxomni-musl-runtime-verification",
    status: "verified",
    targetId,
    sourceRevision,
    archiveSha256,
    provenanceSha256,
    baseImageReference: `oven/bun@${target.baseManifestDigest}`,
    baseManifestDigest: target.baseManifestDigest,
    dockerPlatform: target.dockerPlatform,
    runnerArchitecture: architecture,
    daemonArchitecture: architecture,
    imageId: `sha256:${"d".repeat(64)}`,
    imageArchitecture: target.dockerArchitecture,
    buildNetwork: "none",
    apkInstallNetwork: "none",
    apkScripts: false,
    repositories: [],
    signedIndexSha256: target.apkIndex.sha256,
    signerKeySha256: target.apkIndex.signerKeySha256,
    verifiedApkCount: 26,
    installedDatabaseSha256: hashB,
    installedInventorySha256: createHash("sha256").update(JSON.stringify(inventory)).digest("hex"),
    installedPackageCount: inventory.length,
    installedInventory: inventory,
  };
}

function unsignedCommit(root: string, message: string): string {
  git(root, "add", "--all");
  git(root, "-c", "commit.gpgsign=false", "commit", "-m", message);
  return git(root, "rev-parse", "HEAD");
}

async function put(root: string, path: string, content: string): Promise<void> {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), content);
}

function qualificationOperation(id: string): Record<string, unknown> {
  const binding = Object.fromEntries([
    "requestSchemaSha256",
    "authSha256",
    "responseProjectionSha256",
    "operationSemanticsSha256",
    "routeImportsSha256",
    "frameworkContextSha256",
    "mutationSafetySha256",
  ].map(field => [field, hashB]));
  return {
    operationId: id,
    status: "verified",
    reason: "Synthetic test fixture only.",
    source: { file: "src/index.ts", sha256: hashA, gitBlobSha: gitHash },
    binding: { ...binding, sideEffect: "read" },
    test: { id: "test/fixture.test.ts", observedOutcome: `provenance/qualification/${hashA}.json`, caseSha256: hashA, outcomeSha256: hashB },
    evidence: [{ kind: "fixture", detail: "Synthetic test fixture only." }],
  };
}

async function fixtureRepo(options: { secondInvokable?: boolean; missingQualificationWorkflow?: boolean; eligibilitySchemaVersion?: number; derivedMismatch?: boolean } = {}): Promise<string> {
  const root = await temporaryDirectory("cruxomni-release-repo-");
  git(root, "init", "-b", "main");
  git(root, "config", "user.name", "Unsigned Fixture");
  git(root, "config", "user.email", "fixture@example.invalid");
  const packageJson = { name: projectName, version: "0.1.1", packageManager: "bun@1.4.2" };
  const marketplace = { id: "cruxomni-omp-client", version: "0.1.1" };
  const invokableId = "GET /api/fixture";
  const capsule = "synthetic signed-source record for validation only\n";
  const derivation = { record: "provenance/derivations/omniroute-3.8.54-startup/manifest.json", sha256: createHash("sha256").update(capsule).digest("hex") };
  const identity = options.derivedMismatch ? { sourceDerivation: derivation, effectiveTreeSha256: hashA } : {};
  const proof = qualificationOperation(invokableId);
  const invokable = {
    operationId: invokableId,
    source: { file: "src/index.ts", sha256: hashA, gitBlobSha: gitHash },
    qualification: { binding: { ...(proof.binding as Record<string, unknown>), ...identity } },
    coverage: { adapterId: "fixture.get", reason: null, status: "invokable" },
  };
  const nonInvokable = {
    operationId: "OPTIONS /api/fixture",
    source: { file: "src/index.ts", sha256: hashA, gitBlobSha: gitHash },
    coverage: { adapterId: null, reason: "Fixture source confirms the route is not invokable.", status: "non-invokable" },
  };
  const operations = [invokable, nonInvokable];
  if (options.secondInvokable) operations.push({ ...invokable, operationId: "POST /api/fixture" });

  const files: Record<string, string> = {
    ".gitignore": "release/\n",
    "ASSET_LICENSE.md": "fixture license\n",
    "CHANGELOG.md": "fixture changelog\n",
    "CONTRIBUTING.md": "fixture guide\n",
    "LICENSE": "fixture license text\n",
    "README.md": "fixture package\n",
    "SECURITY.md": "fixture security\n",
    "SUPPORT.md": "fixture support\n",
    "THIRD_PARTY_NOTICES.md": "fixture notices\n",
    ".github/workflows/qualification.yml": "name: release-qualification\non:\n  workflow_dispatch:\njobs: {}\n",
    "VERSION": "0.1.1\n",
    "bun.lock": "{}\n",
    "package.json": `${JSON.stringify(packageJson, null, 2)}\n`,
    "tsconfig.json": "{}\n",
    ".omp-plugin/marketplace.json": `${JSON.stringify(marketplace, null, 2)}\n`,
    "provenance/upstreams.json": JSON.stringify({ upstreams: [{ id: "omniroute", release: { version: "3.8.53" }, ...(options.derivedMismatch ? { qualification_source: { kind: "signed-derivation", ...derivation } } : {}) }] }),
    "contracts/operations.json": `${JSON.stringify({ sourceContext: identity, operations }, null, 2)}\n`,
    "contracts/release-eligibility.json": `${JSON.stringify({ schemaVersion: options.eligibilitySchemaVersion ?? 3, recordKind: "omniroute-release-eligibility", ...identity, operations: [{ ...proof, binding: { ...(proof.binding as Record<string, unknown>), ...identity, ...(options.derivedMismatch ? { effectiveTreeSha256: hashB } : {}) } }] }, null, 2)}\n`,
    "src/index.ts": "export {};\n",
  };
  if (options.derivedMismatch) files[derivation.record] = capsule;
  if (options.missingQualificationWorkflow) delete files[".github/workflows/qualification.yml"];
  for (const [path, content] of Object.entries(files)) await put(root, path, content);
  unsignedCommit(root, "chore: fixture baseline");
  git(root, "tag", "v0.1.1");
  return root;
}

async function fakePackageEvidence(root: string): Promise<PackageVerificationResult> {
  const directory = await temporaryDirectory("cruxomni-package-fixture-");
  const archive = join(directory, "package.tgz");
  await writeFile(archive, "synthetic npm archive\n");
  return {
    status: "verified",
    archiveSha256: hashA,
    archive,
    extractedRoot: join(directory, "extract", "package"),
    entries: [],
    fileSha256: {},
    lockfile: { path: "bun.lock", sha256: hashA, lockfileVersion: 1, packages: [] },
    sbom: { synthetic: true },
  } as unknown as PackageVerificationResult;
}

async function exportFixture(root: string, output: string): Promise<void> {
  await exportRelease({ root, outputDirectory: output, packageVerifier: () => fakePackageEvidence(root) });
}

async function syntheticNativeSmoke(id: typeof qualificationTargetIds[number], archiveSha256: string, version = "0.1.1", hostVersion?: string) {
  const provenance = JSON.parse(await readFile(join(import.meta.dir, "../provenance/release-artifacts.json"), "utf8")) as {
    artifacts: Array<{ upstream: string; release_tag: string; url: string; sha256: string; peeled_commit: string }>;
  };
  const pins = JSON.parse(await readFile(join(import.meta.dir, "../provenance/upstreams.json"), "utf8")) as {
    upstreams: Array<{ id: string; release: { version: string; tag: string } }>;
  };
  const omp = hostVersion ? { tag: `v${hostVersion}`, version: hostVersion } : reviewedOmpHostRelease(pins.upstreams.find(item => item.id === "omp")!);
  const assetNames: Record<typeof qualificationTargetIds[number], string> = {
    "linux-x64-glibc": "omp-linux-x64", "linux-arm64-glibc": "omp-linux-arm64",
    "linux-x64-musl": "omp-linux-musl-x64", "linux-arm64-musl": "omp-linux-musl-arm64",
    "darwin-x64": "omp-darwin-x64", "darwin-arm64": "omp-darwin-arm64",
    "windows-x64": "omp-windows-x64.exe", "windows-arm64": "omp-windows-arm64.exe",
  };
  const asset = provenance.artifacts.find(item => item.upstream === "omp" && item.release_tag === omp.tag && item.url.endsWith(`/${assetNames[id]}`))!;
  const inference = { modelId: "fixture-model", api: "openai-responses", path: "/v1/responses", postCount: 1, streamedText: true, usageObserved: true };
  return {
    status: "verified",
    platform: { targetId: id, ...targetHosts[id] },
    host: { mode: "release-asset", version: omp.version, digest: asset.sha256, supportedRange: ">=18.12.2 <19" },
    upstream: { version: omp.version, commit: asset.peeled_commit, asset: asset.url, digest: asset.sha256 },
    fixture: { baseUrl: "http://127.0.0.1:12345", requests: 21, failedDiscoveryGets: 1, responsesPosts: 2, chatCompletionsPosts: 2, loopbackOnly: true },
    installation: { method: "npm", version, archiveSha256, metadataGets: 1, tarballGets: 1, installedFiles: 5, ordinaryDirectory: true, fileDigestsMatched: true, noInstalledHostSdk: true, credentialFreeRegistry: true },
    pluginLifecycle: { installed: true, disabled: true, enabled: true, uninstalled: true },
    concurrency: {
      empty: { rateLimits: 0, comboQueues: 0, semaphores: 0 },
      populated: { rateLimits: 1, comboQueues: 1, semaphores: 1 },
      cleaned: { rateLimits: 0, comboQueues: 0, semaphores: 0 },
      readOnly: true, expiryObserved: true, cleanupObserved: true, networkDispatches: 0,
      auxiliarySha256: "a62dcc8a1260148fde067d36acc601a20532a34626e3b862b5f9eea140d97060",
      fixtureInputSha256: "c1e231bdfd89314dcd7c0cf4e33efa2fed993ec44ac71db403417c7428c5e85b",
    },
    native: {
      prompt: true, cancellation: true, wizardRendered: true, wizardCancellation: true, maskedPrompt: true, persisted: true,
      inference: { startupResponses: inference, startupChatCompletions: inference, persistedChatCompletions: inference },
      legacyCache: { seeded: true, seederUninstalled: true, modelId: "fixture-legacy-model", api: "openai-responses", liveDiscoveryStatus: 503, selectable: false, inferencePosts: 0 },
      toolContinuation: { modelId: "fixture-model", api: "openai-completions", postCount: 2, tool: "read", fileResultObserved: true, streamedContinuation: true },
      administration: {
        family: "model-combo-mappings", route: "/api/model-combo-mappings",
        readOperationId: "GET /api/model-combo-mappings", mutationOperationId: "POST /api/model-combo-mappings", cleanupOperationId: "DELETE /api/model-combo-mappings/{id}",
        readRequests: 7, mutationRequests: 1, cleanupRequests: 1, confirmedMutationAttempts: 2,
        unknownOutcomes: 2, durability: "unverified", injectedAcknowledgementLoss: true, incompleteAcknowledgementBody: true,
        fixtureAuthorization: true, exactMutationBodies: true, baselineAbsent: true,
        runtimeReadBack: true, cleanupRead: true, noUnexpectedAdminRequests: true,
      },
    },
  };
}

async function qualificationFor(output: string, root: string, skipGateHash = false): Promise<{ path: string; hash: string }> {
  const manifest = JSON.parse(await readFile(join(output, "release-manifest.json"), "utf8")) as { version: string; sourceRevision: string; artifacts: Array<{ name: string; sha256: string }> };
  const packageArchive = manifest.artifacts.find(item => item.name.endsWith(".tgz"))!;
  const packageArchiveSha256 = packageArchive.sha256;
  const workflowPath = ".github/workflows/qualification.yml";
  const workflowBytes = await readFile(join(root, workflowPath)).catch(() => Buffer.alloc(0));
  const producer = {
    repository: "CruxExperts/OMP-OmniRoute-Provider",
    runId: "90000001",
    workflowPath,
    workflowName: "release-qualification",
    workflowSha256: createHash("sha256").update(workflowBytes).digest("hex"),
  };
  const bundle = join(dirname(root), `${basename(root)}-qualification`);
  await mkdir(join(bundle, "evidence"), { recursive: true });
  const targetEvidence = await Promise.all(qualificationTargetIds.map(async id => {
    const nativeSmoke = await syntheticNativeSmoke(id, packageArchiveSha256, manifest.version);
    const installOutput = JSON.stringify(nativeSmoke.installation);
    const smokeCheckOutput = JSON.stringify({
      status: nativeSmoke.status, platform: nativeSmoke.platform, host: nativeSmoke.host,
      upstream: nativeSmoke.upstream, fixture: nativeSmoke.fixture,
      concurrency: nativeSmoke.concurrency, native: nativeSmoke.native,
      pluginLifecycle: nativeSmoke.pluginLifecycle,
    });
    const checks = [
      { id: "install-package", status: "passed", output: installOutput, outputSha256: createHash("sha256").update(installOutput).digest("hex") },
      { id: "package-smoke", status: "passed", output: smokeCheckOutput, outputSha256: createHash("sha256").update(smokeCheckOutput).digest("hex") },
    ];
    const smokeOutput = JSON.stringify(nativeSmoke);
    const regressionOutput = JSON.stringify(await syntheticNativeSmoke(id, packageArchiveSha256, manifest.version, "19.4.3"));
    const evidence = {
      schemaVersion: 1,
      recordKind: "omniroute-target-qualification",
      id,
      status: "passed",
      version: manifest.version,
      sourceRevision: manifest.sourceRevision,
      archiveSha256: packageArchiveSha256,
      auxiliary: { archiveSha256: "a62dcc8a1260148fde067d36acc601a20532a34626e3b862b5f9eea140d97060", inventorySha256: hashA, fileCount: 1 },
      sourceArchiveSha256: "263fc515823b2e99e7694e4ae5294ce4c284da774ce8471061744cff7fffbca0",
      sourceDerivationSha256: "f2b898a24644ee6f08fb08d06a1246bba31aeaa85577af233aa4097fe1d39f07",
      sourceTreeSha256: "1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4",
      producer: { ...producer, jobName: id },
      host: targetHosts[id],
      regressionSmoke: { hostVersion: "19.4.3", command: `bun run scripts/smoke.ts -- --package ${packageArchive.name}`, exitCode: 0, output: regressionOutput, outputSha256: createHash("sha256").update(regressionOutput).digest("hex") },
      ...(id === "linux-x64-musl" || id === "linux-arm64-musl"
        ? { runtime: await muslRuntimeFixture(id, packageArchiveSha256, manifest.sourceRevision) }
        : {}),
      smoke: {
        command: `bun run qualification:target --package ${packageArchive.name}`,
        exitCode: 0,
        output: smokeOutput,
        outputSha256: createHash("sha256").update(smokeOutput).digest("hex"),
        checks,
      },
    };
    const bytes = Buffer.from(`${JSON.stringify(evidence, null, 2)}\n`);
    const evidenceRef = `evidence/${id}.json`;
    await writeFile(join(bundle, evidenceRef), bytes);
    return {
      id,
      status: "passed",
      version: manifest.version,
      sourceRevision: manifest.sourceRevision,
      archiveSha256: packageArchiveSha256,
      evidenceRef,
      evidenceSha256: createHash("sha256").update(bytes).digest("hex"),
    };
  }));
  const path = join(bundle, "qualification-receipt.json");
  await writeFile(path, `${JSON.stringify({ schemaVersion: 1, release: { version: manifest.version, sourceRevision: manifest.sourceRevision }, producer, packageArchiveSha256, targets: targetEvidence }, null, 2)}\n`);
  if (skipGateHash) return { path, hash: hashA };
  const receipt = await createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: path });
  return { path, hash: receipt.approvalReceiptSha256 };
}

function qualificationRunMetadata() {
  const runId = "90000001";
  const repository = "CruxExperts/OMP-OmniRoute-Provider";
  const sourceRevision = gitHash;
  const run = {
    id: Number(runId),
    repository: { full_name: repository },
    event: "workflow_dispatch",
    head_sha: sourceRevision,
    path: ".github/workflows/qualification.yml",
    name: "release-qualification",
    status: "completed",
    conclusion: "success",
  };
  const jobs = {
    total_count: qualificationTargetIds.length,
    jobs: qualificationTargetIds.map(name => ({
      name,
      run_id: Number(runId),
      head_sha: sourceRevision,
      status: "completed",
      conclusion: "success",
    })),
  };
  return { run, jobs, repository, runId, sourceRevision };
}

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map(path => rm(path, { recursive: true, force: true })));
});

describe("release automation", () => {
  it("stages one verified Bottleneck fixture for both qualification and Windows diagnostics", async () => {
    const packageRoot = join(import.meta.dir, "..");
    const manifest = JSON.parse(await readFile(join(packageRoot, "test/fixtures/pinned-ingress/dependencies.json"), "utf8")) as { packages: Array<{ location: string; file: string }> };
    const pinned = manifest.packages.filter(item => item.location === "node_modules/bottleneck");
    expect(pinned).toHaveLength(1);
    const root = await temporaryDirectory("qualification-invalid-fixture-");
    await writeFile(join(root, pinned[0]!.file), "tampered fixture");
    const output = join(root, "qualification-bottleneck.tgz");
    expect(() => execFileSync(process.platform === "win32" ? "python" : "python3", [join(packageRoot, "scripts/stage-qualification-inputs.py"), "bottleneck", "--dependency-dir", root, "--output", output], { cwd: packageRoot, stdio: "pipe" })).toThrow();
    await expect(lstat(output)).rejects.toThrow();
    const qualification = await readFile(join(packageRoot, ".github/workflows/qualification.yml"), "utf8");
    const diagnostic = await readFile(join(packageRoot, ".github/workflows/windows-input-diagnostic.yml"), "utf8");
    expect(qualification).toContain("stage-qualification-inputs.py bottleneck");
    expect(qualification.match(/qualification-auxiliary\/qualification-bottleneck\.tgz/g)).toHaveLength(3);
    expect(diagnostic).toContain("stage-qualification-inputs.py diagnostic");
    expect(diagnostic).toContain("OMP_QUALIFICATION_AUXILIARY_ARCHIVE: ${{ runner.temp }}/qualification-auxiliary/qualification-bottleneck.tgz");
    expect(diagnostic).toContain("OMP_QUALIFICATION_SOURCE_ARCHIVE: ${{ runner.temp }}/qualification-source/source.tar.gz");
    expect(diagnostic).toContain("OMP_QUALIFICATION_EFFECTIVE_SOURCE: ${{ runner.temp }}/qualification-effective");
    expect(diagnostic).toContain("include-hidden-files: true");
  });

  it("selects the reviewed host only when the retained SDK source pin matches", () => {
    const pin = { release: { tag: "v18.12.5", version: "18.12.5" }, compatibility_review: { source_tag: "v18.12.5", latest_tag: "v19.4.3", decision: "retain-source-pin" } };
    expect(reviewedOmpHostRelease(pin)).toEqual({ tag: "v19.4.3", version: "19.4.3" });
    expect(reviewedOmpHostRelease({ ...pin, compatibility_review: { ...pin.compatibility_review, latest_tag: "v19.4.4" } })).toEqual({ tag: "v19.4.4", version: "19.4.4" });
    expect(() => reviewedOmpHostRelease({ ...pin, compatibility_review: { ...pin.compatibility_review, source_tag: "v18.12.6" } })).toThrow("retained source pin");
    expect(() => reviewedOmpHostRelease({ ...pin, compatibility_review: { ...pin.compatibility_review, decision: "unreviewed" } })).toThrow("retained source pin");
  });

  it("records exact sizes and checksums for every reviewed native host", async () => {
    const provenance = JSON.parse(await readFile(join(import.meta.dir, "../provenance/release-artifacts.json"), "utf8")) as { artifacts: Array<{ release_tag: string; url: string; size_bytes?: number; sha256: string; checksums_sha256: string }> };
    const sizes: Record<string, number> = {
      "omp-linux-x64": 316278960, "omp-linux-arm64": 313379832,
      "omp-linux-musl-x64": 309868056, "omp-linux-musl-arm64": 305601752,
      "omp-darwin-x64": 305754784, "omp-darwin-arm64": 292340016,
      "omp-windows-x64.exe": 321171712, "omp-windows-arm64.exe": 303284992,
    };
    for (const [name, size] of Object.entries(sizes)) {
      const matches = provenance.artifacts.filter(asset => asset.release_tag === "v19.4.3" && asset.url.endsWith(`/${name}`));
      expect(matches).toHaveLength(1);
      expect(matches[0]!.size_bytes).toBe(size);
      expect(matches[0]!.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(matches[0]!.checksums_sha256).toBe("a523de731a88506b2386c972c62e023a36611eab3613d18b3a956a3b85bc7175");
    }
  });

  it("records exact 19.4.4 sizes and checksums for every reviewed native host", async () => {
    const provenance = JSON.parse(await readFile(join(import.meta.dir, "../provenance/release-artifacts.json"), "utf8")) as { artifacts: Array<{ release_tag: string; url: string; size_bytes?: number; sha256: string; checksums_sha256: string }> };
    const sizes: Record<string, number> = {
      "omp-linux-x64": 316377264, "omp-linux-arm64": 313641976,
      "omp-linux-musl-x64": 310113816, "omp-linux-musl-arm64": 305798360,
      "omp-darwin-x64": 305919648, "omp-darwin-arm64": 292505904,
      "omp-windows-x64.exe": 321485568, "omp-windows-arm64.exe": 303520512,
    };
    for (const [name, size] of Object.entries(sizes)) {
      const matches = provenance.artifacts.filter(asset => asset.release_tag === "v19.4.4" && asset.url.endsWith(`/${name}`));
      expect(matches).toHaveLength(1);
      expect(matches[0]!.size_bytes).toBe(size);
      expect(matches[0]!.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(matches[0]!.checksums_sha256).toBe("14bbf9dfc7bf10aef077bafad5276132f41651780df957a46007cbb151e681ba");
    }
  });

  it("requires the exact pinned size even without a content-length header", async () => {
    const fetchMock = spyOn(globalThis, "fetch");
    try {
      fetchMock.mockImplementation(Object.assign(async () => new Response("abc"), { preconnect: fetch.preconnect }));
      expect((await fetchPinned("https://example.invalid/asset", 3, 3)).toString()).toBe("abc");
      await expect(fetchPinned("https://example.invalid/asset", 4, 4)).rejects.toThrow("exact size");
      await expect(fetchPinned("https://example.invalid/asset", 2, 2)).rejects.toThrow("byte limit");
      fetchMock.mockImplementation(Object.assign(async () => new Response("abc", { headers: { "content-length": "4" } }), { preconnect: fetch.preconnect }));
      await expect(fetchPinned("https://example.invalid/asset", 4, 3)).rejects.toThrow("exact size");
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("rejects forged or incomplete native ACP metadata and input drift", () => {
    const runId = "12345";
    const repository = "CruxExperts/OMP-OmniRoute-Provider";
    const run = { id: 12345, repository: { full_name: repository }, head_sha: gitHash, path: ".github/workflows/windows-input-diagnostic.yml", name: "windows-input-diagnostic", event: "workflow_dispatch", status: "completed", conclusion: "success", run_attempt: 1 };
    const targets = ["windows-x64", "windows-arm64"] as const;
    const jobs = { total_count: 2, jobs: targets.map(target => ({ name: `native-owned-acp-${target}`, run_id: 12345, status: "completed", conclusion: "success", head_sha: gitHash })) };
    const artifacts = { total_count: 2, artifacts: targets.map((target, index) => ({ name: `windows-owned-acp-${target}`, id: index + 1, expired: false, digest: `sha256:${hashA}`, workflow_run: { id: 12345, head_sha: gitHash } })) };
    const metadata = { run, jobs, artifacts, repository, runId, sourceRevision: gitHash };
    expect(validateAcpRunMetadata(metadata).attempt).toBe(1);
    expect(() => validateAcpRunMetadata({ ...metadata, run: { ...run, head_sha: "0".repeat(40) } })).toThrow();
    expect(() => validateAcpRunMetadata({ ...metadata, run: { ...run, path: ".github/workflows/other.yml" } })).toThrow();
    expect(() => validateAcpRunMetadata({ ...metadata, run: { ...run, run_attempt: 2 } })).toThrow();
    expect(() => validateAcpRunMetadata({ ...metadata, jobs: { ...jobs, total_count: 3 } })).toThrow();
    expect(() => validateAcpRunMetadata({ ...metadata, jobs: { total_count: 1, jobs: jobs.jobs.slice(0, 1) } })).toThrow();
    expect(() => validateAcpRunMetadata({ ...metadata, artifacts: { ...artifacts, artifacts: [{ ...artifacts.artifacts[0]!, digest: "sha256:bad" }, artifacts.artifacts[1]!] } })).toThrow();
    expect(() => validateAcpRunMetadata({ ...metadata, jobs: { total_count: 3, jobs: [...jobs.jobs, jobs.jobs[0]!] } })).toThrow();
    expect(() => validateAcpRunMetadata({ ...metadata, artifacts: { ...artifacts, total_count: 3 } })).toThrow();
    expect(() => validateAcpRunMetadata({ ...metadata, artifacts: { ...artifacts, artifacts: [{ ...artifacts.artifacts[0]!, expired: true }, artifacts.artifacts[1]!] } })).toThrow();
    expect(() => validateAcpRunMetadata({ ...metadata, artifacts: { ...artifacts, artifacts: [{ ...artifacts.artifacts[0]!, workflow_run: { id: 999 } }, artifacts.artifacts[1]!] } })).toThrow();
    const archive = Buffer.from("independent native archive fixture");
    const digest = createHash("sha256").update(archive).digest("hex");
    expect(verifyAcpArchiveDigest(archive, digest)).toBe(digest);
    expect(() => verifyAcpArchiveDigest(Buffer.from("changed"), digest)).toThrow("artifact digest mismatch");
    const inputs: AcpNativeInputs = { caseSha256: hashA, lockfileSha256: hashA, packageSha256: hashA, compilerPackageSha256: hashA, compilerSha256: hashA, compilerVersion: "5.9.0", workflowSha256: hashA, upstreamManifestSha256: hashA, sourceManifestSha256: hashA, fixtureSha256: hashA, testSha256: hashA, sourceDerivation: { record: "provenance/derivation.json", sha256: hashA }, effectiveTreeSha256: hashA };
    const receipt = { schemaVersion: 2, target: "windows-x64", commit: gitHash, os: "Windows", architecture: "X64", bun: "1.4.2", bunArchitecture: "x64", outcome: "passed", ...inputs };
    expect(() => validateAcpNativeReceipt(receipt, "windows-x64", gitHash, inputs)).not.toThrow();
    const armReceipt = { ...receipt, target: "windows-arm64", architecture: "ARM64", bunArchitecture: "arm64" };
    expect(() => validateAcpNativeReceipt(armReceipt, "windows-arm64", gitHash, inputs)).not.toThrow();
    expect(() => validateAcpNativeReceipt({ ...armReceipt, architecture: "Arm64" }, "windows-arm64", gitHash, inputs)).toThrow();
    expect(() => validateAcpNativeReceipt({ ...armReceipt, architecture: "X64" }, "windows-arm64", gitHash, inputs)).toThrow();
    expect(() => validateAcpNativeReceipt({ ...receipt, caseSha256: hashB }, "windows-x64", gitHash, inputs)).toThrow();
    expect(() => validateAcpNativeReceipt({ ...receipt, target: "windows-arm64" }, "windows-x64", gitHash, inputs)).toThrow();
    expect(() => validateAcpNativeReceipt({ ...receipt, workflowSha256: hashB }, "windows-x64", gitHash, inputs)).toThrow();
    expect(() => validateAcpNativeReceipt({ ...receipt, effectiveTreeSha256: hashB }, "windows-x64", gitHash, inputs)).toThrow();
    expect(() => validateAcpNativeReceipt({ ...receipt, compilerSha256: hashB }, "windows-x64", gitHash, inputs)).toThrow();
    expect(() => validateAcpNativeReceipt({ ...receipt, outcome: "failed" }, "windows-x64", gitHash, inputs)).toThrow();
    for (const field of ["lockfileSha256", "packageSha256", "compilerPackageSha256", "sourceManifestSha256", "fixtureSha256", "testSha256", "upstreamManifestSha256"] as const) {
      expect(() => validateAcpNativeReceipt({ ...receipt, [field]: hashB }, "windows-x64", gitHash, inputs)).toThrow();
    }
    expect(() => validateAcpNativeReceipt({ ...receipt, sourceDerivation: { ...inputs.sourceDerivation, sha256: hashB } }, "windows-x64", gitHash, inputs)).toThrow();
    expect(() => validateAcpNativeReceipt({ ...receipt, extra: true }, "windows-x64", gitHash, inputs)).toThrow();
  });
  it.skipIf(process.platform === "win32")("rejects malformed native archive content and incomplete stages", async () => {
    const directory = await temporaryDirectory("cruxomni-native-archive-");
    const archive = join(directory, "artifact.zip");
    await writeFile(archive, "not a zip");
    await expect(readAcpEvidenceArchive(archive)).rejects.toThrow();
    execFileSync("python3", ["-c", "import sys,zipfile; z=zipfile.ZipFile(sys.argv[1], 'w'); [z.writestr(n, '{}') for n in ('../escape','windows-acp-result.json','windows-acp-stage.json')]; z.close()", archive]);
    await expect(readAcpEvidenceArchive(archive)).rejects.toThrow("artifact contents mismatch");
    execFileSync("python3", ["-c", "import sys,zipfile,json; z=zipfile.ZipFile(sys.argv[1], 'w'); z.writestr('windows-acp-result.json', json.dumps(dict(schemaVersion=2))); z.writestr('windows-acp-stage.json', json.dumps(dict(category='passed'))); z.close()", archive]);
    const valid = await readAcpEvidenceArchive(archive);
    expect(JSON.parse(valid.receiptBytes.toString()).schemaVersion).toBe(2);
    const stage = {
      stage: "cleanup", category: "passed", tempForbiddenCodes: [126], parentForbiddenCodes: [],
      environment: {
        supplied: { HOME: { present: true, matches: true }, TMPDIR: { present: true, matches: true }, BUN_DISABLE_TRANSPILER_CACHE: { present: true, matches: true }, SYSTEMROOT: { present: true, matches: true }, COMSPEC: { present: true, matches: true } },
        extras: { PATHEXT: false, COMSPEC: false, SYSTEMROOT: false, TEMP: false, TMP: false, PROMPT: false, SYSTEMDRIVE: false, WINDIR: false, PROCESSOR_ARCHITECTURE: false, PROCESSOR_ARCHITEW6432: false, BUN_JSC_FORCERAMSIZE: false, BUN_RUNTIME_TRANSPILER_CACHE_PATH: false, __COMPAT_LAYER: false },
        unknownCount: 0, unknownPrefixes: { BUN_: 0, JSC_: 0, OMP_: 0, ACP_: 0, PROCESSOR_: 0, NODE_: 0, NPM_: 0, CI_: 0, GITHUB_: 0, RUNNER_: 0, __: 0 }, unknownLengths: [], unknownHasNonIdentifier: false, processorArchitecture: "absent", duplicateCount: 0,
      },
      processes: {
        recordCount: 3, outcomeCount: 3, probeCount: 18, successProbeCount: 1, normalizedProbeCount: 1, caseInsensitiveProbeCount: 1,
        sourceProbes: Object.fromEntries(["success", "failure", "stall"].map(name => [name, { resolved: true, exact: true, normalized: true, caseInsensitive: true, shell: true, shellSafe: true, hasWhitespace: false }])),
        sourceShell: true, rejections: { ownership: 15, integrity: 0, options: 0, "windows-shell": 0, execute: 2 }, successPathShellSafe: true, successPreflight: "execute",
        success: { status: 0, code: "none", signal: "none", stdout: "success", error: "none" }, failure: { status: 17, code: "none", signal: "none", stdout: "failure", error: "other" }, stall: { status: null, code: "ETIMEDOUT", signal: "SIGKILL", stdout: "empty", error: "timeout" },
      },
    };
    expect(validateAcpStage(stage, "windows-x64")).toMatchObject({ recordCount: 3, unknownEnvironmentCount: 0, sentinelAssertionPassed: true });
    const armStage = { ...stage, environment: { ...stage.environment, supplied: { ...stage.environment.supplied, PROCESSOR_ARCHITECTURE: { present: true, matches: true } }, processorArchitecture: "ARM64" } };
    expect(validateAcpStage(armStage, "windows-arm64")).toMatchObject({ recordCount: 3, environmentMatches: true });
    expect(() => validateAcpStage({ ...armStage, environment: { ...armStage.environment, processorArchitecture: "AMD64" } }, "windows-arm64")).toThrow();
    expect(() => validateAcpStage({ ...stage, privatePath: "private" }, "windows-x64")).toThrow();
    expect(() => validateAcpStage({ ...stage, category: "assertion" }, "windows-x64")).toThrow();
    expect(() => validateAcpStage({ ...stage, environment: { ...stage.environment, unknownCount: 1 } }, "windows-x64")).toThrow();
    expect(() => validateAcpStage({ ...stage, processes: { ...stage.processes, success: { ...stage.processes.success, status: 1 } } }, "windows-x64")).toThrow();
    expect(() => validateAcpStage({ ...stage, processes: { ...stage.processes, stall: { ...stage.processes.stall, code: "other" } } }, "windows-x64")).toThrow();
    expect(() => validateAcpStage({}, "windows-x64")).toThrow();
  });


  it("binds explicit publication destination into the prepared manifest", async () => {
    const root = await fixtureRepo();
    for (const destination of ["github-only", "github-and-npm"] as const) {
      const output = join(await temporaryDirectory("cruxomni-target-"), "release");
      await exportRelease({ root, outputDirectory: output, destination, packageVerifier: () => fakePackageEvidence(root) });
      const manifest = JSON.parse(await readFile(join(output, "release-manifest.json"), "utf8")) as { publication: { target: string } };
      expect(manifest.publication.target).toBe(destination);
      const wrongDestination = destination === "github-only" ? "github-and-npm" : "github-only";
      await expect(createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: join(output, "not-read.json"), destination: wrongDestination })).rejects.toThrow("destination differs from qualified manifest");
    }
    let called = false;
    await expect(exportRelease({ root, destination: "invalid" as "github-only", packageVerifier: async () => { called = true; return fakePackageEvidence(root); } })).rejects.toThrow("invalid publication destination");
    expect(called).toBe(false);
  });

  it("checks remote bytes and authenticated readback before publication effects", async () => {
    const dir = await temporaryDirectory("cruxomni-publication-readback-");
    const archive = Buffer.from("approved package");
    const notes = "reviewed notes\n";
    const assets = new Map<string, Buffer>([
      ["package.tgz", archive], ["review-release-notes.md", Buffer.from(notes)],
      ["SHA256SUMS.txt", Buffer.from("checksums")], ["release-qualification-receipt.json", Buffer.from("receipt")],
      ["release-approval.json", Buffer.from("approval")], ["release-qualification-evidence.tar.gz", Buffer.from("evidence")],
    ]);
    const manifest = JSON.stringify({ package: projectName, version: "0.1.1", publication: { target: "github-and-npm" }, artifacts: [{ name: "package.tgz" }, { name: "review-release-notes.md" }] });
    assets.set("release-manifest.json", Buffer.from(manifest));
    for (const [name, bytes] of assets) await writeFile(join(dir, name), bytes);
    await expect(publishApprovedRelease(dir, dir, "v0.1.1", "owner/repo", "github-token", "", {
      fetch: Object.assign(async () => { throw new Error("network must not be reached"); }, { preconnect: fetch.preconnect }),
    }, "github-only")).rejects.toThrow("destination differs from qualified manifest");
    const sha = createHash("sha512").update(archive).digest("base64");
    for (const fault of ["none", "chunked", "npm-absent", "first-package", "first-package-publish-error", "npm-package-missing-version-present", "github-auth", "npm-auth", "npm-auth-missing", "npm-package-unauthorized", "npm-package-forbidden", "npm-package-error", "asset", "asset-oversized", "asset-short", "notes", "integrity", "tarball", "tarball-oversized", "tarball-short", "metadata-tag-oversized", "metadata-releases-oversized", "metadata-package-oversized", "metadata-version-oversized", "npm-version-error", "npm-version-unauthorized", "npm-inconsistent", "redirect-untrusted", "redirect-trusted"] as const) {
      const effects: string[] = [];
      let npmPublished = fault !== "npm-absent" && !fault.startsWith("first-package");
      let draft = !fault.startsWith("first-package");
      const entries = [...assets.entries()];
      let cancelled = false;
      const streamed = (chunks: Uint8Array[]) => {
        let index = 0;
        return new Response(new ReadableStream<Uint8Array>({
          pull(controller) { if (index < chunks.length) controller.enqueue(chunks[index++]!); else controller.close(); },
          cancel() { cancelled = true; },
        }, { highWaterMark: 0 }));
      };
      const oversizedMetadata = () => streamed([new Uint8Array(8 * 1024 * 1024), new Uint8Array(1), new Uint8Array(1)]);
      const chunked = (bytes: Buffer) => streamed([bytes.subarray(0, 3), bytes.subarray(3)]);
      const fetcher = async (input: string | URL | Request): Promise<Response> => {
        const url = String(input);
        const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
        if (url.endsWith("/repos/owner/repo")) return json({}, fault === "github-auth" ? 403 : 200);
        if (url.endsWith("/-/whoami")) return json({}, fault === "npm-auth" ? 401 : fault === "npm-auth-missing" ? 404 : 200);
        if (url.includes("/git/ref/tags/")) return fault === "metadata-tag-oversized" ? oversizedMetadata() : json({ object: { type: "tag", sha: gitHash } });
        if (url.includes("/releases?")) return fault === "metadata-releases-oversized" ? oversizedMetadata() : json(draft ? [{ tag_name: "v0.1.1", name: "OMP OmniRoute Provider 0.1.1", draft: true, prerelease: false, body: fault === "notes" ? "different" : notes, assets: entries.map(([name], index) => ({ name, id: index + 1, state: "uploaded" })) }] : []);
        if (url.includes("/releases/assets/")) {
          const index = Number(url.split("/").pop()) - 1;
          if (index === 0 && (fault === "redirect-untrusted" || fault === "redirect-trusted")) return new Response(null, { status: 302, headers: { location: fault === "redirect-trusted" ? "https://release-assets.githubusercontent.com/asset" : "https://evil.example/asset" } });
          if (index === 0 && fault === "asset-oversized") return streamed([entries[index]![1], new Uint8Array(1), new Uint8Array(1)]);
          if (index === 0 && fault === "asset-short") return streamed([entries[index]![1].subarray(0, 3)]);
          if (fault === "chunked") return chunked(entries[index]![1]);
          return new Response(fault === "asset" && index === 0 ? "changed" : new Uint8Array(entries[index]![1]));
        }
        if (url === "https://release-assets.githubusercontent.com/asset") return new Response(new Uint8Array(entries[0]![1]));
        if (url.endsWith("/%40cruxexperts%2Fcruxomni-omp-client")) {
          if (fault === "npm-package-unauthorized") return json({}, 401);
          if (fault === "npm-package-forbidden") return json({}, 403);
          if (fault === "npm-package-error") return json({}, 500);
          if ((fault.startsWith("first-package") && !npmPublished) || fault === "npm-package-missing-version-present") return json({}, 404);
          return fault === "metadata-package-oversized" ? oversizedMetadata() : json({ name: projectName, versions: npmPublished || fault === "npm-inconsistent" ? { "0.1.1": {} } : {} });
        }
        if (url.endsWith("/%40cruxexperts%2Fcruxomni-omp-client/0.1.1")) {
          if (fault === "metadata-version-oversized") return oversizedMetadata();
          if (fault === "npm-version-error") return json({}, 500);
          if (fault === "npm-version-unauthorized") return json({}, 401);
          if (!npmPublished || fault === "npm-inconsistent") return json({}, 404);
          return json({ name: projectName, version: "0.1.1", dist: { integrity: fault === "integrity" ? "sha512-wrong" : `sha512-${sha}`, tarball: "https://registry.npmjs.org/pkg.tgz" } });
        }
        if (url.endsWith("/pkg.tgz")) {
          if (fault === "tarball-oversized") return streamed([archive, new Uint8Array(1), new Uint8Array(1)]);
          if (fault === "tarball-short") return streamed([archive.subarray(0, 3)]);
          return fault === "chunked" ? chunked(archive) : new Response(fault === "tarball" ? "changed" : new Uint8Array(archive));
        }
        throw new Error(`unexpected fixture URL ${url}`);
      };
      let published = false;
      const request = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
        if (String(input).startsWith("https://release-assets.githubusercontent.com/")) expect(init?.headers).toBeUndefined();
        const response = await fetcher(input);
        if (published && String(input).includes("/releases?")) {
          const releases = await response.json() as Array<Record<string, unknown>>;
          releases[0]!.draft = false;
          return new Response(JSON.stringify(releases));
        }
        return response;
      };
      const operation = publishApprovedRelease(dir, dir, "v0.1.1", "owner/repo", "github-token", "npm-token", {
        fetch: request as unknown as typeof fetch,
        command: async (name, args) => {
          if (name === "git") return { stdout: gitHash };
          effects.push(name === "gh" && args[1] === "create" ? "draft" : name);
          if (name === "npm") {
            expect(args).toContain("--fetch-retries=0");
            if (fault === "first-package-publish-error") throw new Error("publish failed");
            npmPublished = true;
          } else if (args[1] === "create") draft = true;
          else published = true;
          return { stdout: "" };
        },
      });
      if (fault === "none" || fault === "chunked" || fault === "redirect-trusted") { await operation; expect(effects).toEqual(["gh"]); }
      else if (fault === "npm-absent") { await operation; expect(effects).toEqual(["npm", "gh"]); }
      else if (fault === "first-package") { await operation; expect(effects).toEqual(["draft", "npm", "gh"]); }
      else if (fault === "first-package-publish-error") { await expect(operation).rejects.toThrow("publication outcome is uncertain"); expect(effects).toEqual(["draft", "npm"]); }
      else if (fault === "npm-package-missing-version-present") { await expect(operation).rejects.toThrow("npm version readback is inconsistent"); expect(effects).toEqual([]); }
      else { await expect(operation).rejects.toThrow(); expect(effects).toEqual([]); }
      if (fault.includes("oversized")) expect(cancelled).toBe(true);
    }
  });

  it("reconciles GitHub-only releases without npm access and stops on uncertain outcomes", async () => {
    const dir = await temporaryDirectory("cruxomni-github-only-");
    const notes = "reviewed notes\n";
    const assets = new Map<string, Buffer>([
      ["package.tgz", Buffer.from("approved package")], ["review-release-notes.md", Buffer.from(notes)],
      ["SHA256SUMS.txt", Buffer.from("checksums")], ["release-qualification-receipt.json", Buffer.from("receipt")],
      ["release-approval.json", Buffer.from("approval")], ["release-qualification-evidence.tar.gz", Buffer.from("evidence")],
      ["release-manifest.json", Buffer.from(JSON.stringify({ package: projectName, version: "0.1.1", publication: { target: "github-only" }, artifacts: [{ name: "package.tgz" }, { name: "review-release-notes.md" }] }))],
    ]);
    for (const [name, bytes] of assets) await writeFile(join(dir, name), bytes);
    await expect(publishApprovedRelease(dir, dir, "v0.1.1", "owner/repo", "github-token", "npm-token", {
      fetch: Object.assign(async () => { throw new Error("network must not be reached"); }, { preconnect: fetch.preconnect }),
    }, "github-and-npm")).rejects.toThrow("destination differs from qualified manifest");
    const entries = [...assets.entries()];
    for (const scenario of ["absent", "draft", "published", "mismatch", "read-failure", "draft-unknown", "publish-unknown", "post-draft-read-failure"] as const) {
      let state: "absent" | "draft" | "published" = scenario === "draft" || scenario === "mismatch" || scenario === "publish-unknown" ? "draft" : scenario === "published" ? "published" : "absent";
      const effects: string[] = [];
      let inspections = 0;
      const request = async (input: string | URL | Request): Promise<Response> => {
        const url = String(input);
        expect(url).not.toContain("registry.npmjs.org");
        const json = (value: unknown) => new Response(JSON.stringify(value));
        if (url.endsWith("/repos/owner/repo")) {
          inspections++;
          if (scenario === "read-failure" || (scenario === "post-draft-read-failure" && inspections === 2)) throw new Error("transport unavailable");
          return json({});
        }
        if (url.includes("/git/ref/tags/")) return json({ object: { type: "tag", sha: gitHash } });
        if (url.includes("/releases?")) return json(state === "absent" ? [] : [{ tag_name: "v0.1.1", name: "OMP OmniRoute Provider 0.1.1", draft: state === "draft", prerelease: false, body: scenario === "mismatch" ? "wrong" : notes, assets: entries.map(([name], index) => ({ name, id: index + 1, state: "uploaded" })) }]);
        if (url.includes("/releases/assets/")) return new Response(new Uint8Array(entries[Number(url.split("/").pop()) - 1]![1]));
        throw new Error(`unexpected fixture URL ${url}`);
      };
      const operation = publishApprovedRelease(dir, dir, "v0.1.1", "owner/repo", "github-token", "", {
        fetch: request as unknown as typeof fetch,
        command: async (name, args) => {
          if (name === "git") return { stdout: gitHash };
          expect(name).toBe("gh");
          const effect = args[1] === "create" ? "draft" : "publish";
          effects.push(effect);
          if ((scenario === "draft-unknown" && effect === "draft") || (scenario === "publish-unknown" && effect === "publish")) throw new Error("transport unavailable");
          state = effect === "draft" ? "draft" : "published";
          return { stdout: "" };
        },
      }, "github-only");
      if (scenario === "absent" || scenario === "draft" || scenario === "published") {
        await operation;
        expect(effects).toEqual(scenario === "absent" ? ["draft", "publish"] : scenario === "draft" ? ["publish"] : []);
        expect(inspections).toBe(effects.length + 1);
      } else {
        await expect(operation).rejects.toThrow();
        expect(effects).toEqual(scenario === "draft-unknown" || scenario === "post-draft-read-failure" ? ["draft"] : scenario === "publish-unknown" ? ["publish"] : []);
      }
    }
  });

  it("executes only missing protected publication effects and reconciles after each", async () => {
    for (const [initialGithub, initialNpm, expected] of [
      ["absent", "absent", ["draft", "npm", "github"]],
      ["draft", "absent", ["npm", "github"]],
      ["draft", "published", ["github"]],
      ["published", "published", []],
    ] as const) {
      let github: "absent" | "draft" | "published" = initialGithub;
      let npm: "absent" | "published" = initialNpm;
      const effects: string[] = [];
      let reads = 0;
      await recoverPublication({
        inspect: async () => { reads++; return { github, npm }; },
        createDraft: async () => { effects.push("draft"); github = "draft"; },
        publishNpm: async () => { effects.push("npm"); npm = "published"; },
        publishGithub: async () => { effects.push("github"); github = "published"; },
      });
      expect(effects).toEqual([...expected]);
      expect(reads).toBe(expected.length + 1);
    }
  });

  it("stops on uncertain reads, failed effects, and inconsistent destination states", async () => {
    for (const failure of ["initial-read", "draft", "post-draft-read", "npm", "post-npm-read", "github", "post-github-read"] as const) {
      let github: "absent" | "draft" | "published" = "absent";
      let npm: "absent" | "published" = "absent";
      const effects: string[] = [];
      let reads = 0;
      const failRead = failure === "initial-read" ? 1 : failure === "post-draft-read" ? 2 : failure === "post-npm-read" ? 3 : failure === "post-github-read" ? 4 : 0;
      await expect(recoverPublication({
        inspect: async () => { if (++reads === failRead) throw new Error("readback unavailable"); return { github, npm }; },
        createDraft: async () => { effects.push("draft"); if (failure === "draft") throw new Error("uncertain draft"); github = "draft"; },
        publishNpm: async () => { effects.push("npm"); if (failure === "npm") throw new Error("uncertain npm"); npm = "published"; },
        publishGithub: async () => { effects.push("github"); if (failure === "github") throw new Error("uncertain github"); github = "published"; },
      })).rejects.toThrow();
      const expectedCount = failure === "initial-read" ? 0 : failure === "draft" || failure === "post-draft-read" ? 1 : failure === "npm" || failure === "post-npm-read" ? 2 : 3;
      expect(effects).toEqual(["draft", "npm", "github"].slice(0, expectedCount));
    }
    for (const state of [{ github: "absent", npm: "published" }, { github: "published", npm: "absent" }] as const) {
      const effects: string[] = [];
      await expect(recoverPublication({ inspect: async () => state, createDraft: async () => { effects.push("draft"); }, publishNpm: async () => { effects.push("npm"); }, publishGithub: async () => { effects.push("github"); } })).rejects.toThrow("inconsistent");
      expect(effects).toEqual([]);
    }
  });

  it("builds a shallow source snapshot from the exact commit without checkout-local state", async () => {
    const source = await temporaryDirectory("cruxomni-musl-snapshot-source-");
    git(source, "init", "-b", "main");
    git(source, "config", "user.name", "Unsigned Snapshot Fixture");
    git(source, "config", "user.email", "snapshot@example.invalid");
    await put(source, ".gitignore", ".agents/\n.env\n.gitconfig\n.bash_history\n");
    await put(source, "tracked.txt", "first committed bytes\n");
    const olderRevision = unsignedCommit(source, "chore: snapshot fixture baseline");
    await put(source, "tracked.txt", "exact committed bytes\n");
    await put(source, "src/index.ts", "export const fixture = true;\n");
    const expectedRevision = unsignedCommit(source, "chore: snapshot fixture update");
    expect(expectedRevision).not.toBe(olderRevision);
    git(source, "config", "remote.origin.url", "https://private.invalid/checkout.git");
    git(source, "config", "core.hooksPath", "/private/hooks");
    git(source, "checkout", "--detach", expectedRevision);
    await put(source, ".agents/state/private.json", "private ignored state\n");
    await put(source, ".env", "PRIVATE_SENTINEL=do-not-copy\n");
    await put(source, ".gitconfig", "[credential]\n\thelper = store\n");
    await put(source, ".bash_history", "private shell history\n");

    const destination = join(await temporaryDirectory("cruxomni-musl-snapshot-output-"), "workspace");
    await createQualificationSourceSnapshot(source, expectedRevision, destination);
    expect(git(destination, "rev-parse", "HEAD")).toBe(expectedRevision);
    expect(git(destination, "rev-parse", "--is-shallow-repository")).toBe("true");
    expect(git(destination, "rev-list", "--count", "HEAD")).toBe("1");
    expect(() => git(destination, "rev-parse", "HEAD^" )).toThrow();
    expect(git(destination, "remote")).toBe("");
    expect(git(destination, "config", "--local", "--name-only", "--list").split(/\r?\n/).sort()).toEqual([
      "core.bare",
      "core.filemode",
      "core.logallrefupdates",
      "core.repositoryformatversion",
    ]);
    expect(await lstat(join(destination, ".git", "objects", "info", "alternates")).catch(() => undefined)).toBeUndefined();
    expect(await readFile(join(destination, "tracked.txt"), "utf8")).toBe("exact committed bytes\n");
    expect(await readFile(join(destination, "src/index.ts"), "utf8")).toBe("export const fixture = true;\n");
    for (const privatePath of [".agents", ".env", ".gitconfig", ".bash_history"]) {
      expect(await lstat(join(destination, privatePath)).catch(() => undefined)).toBeUndefined();
    }

    const objectFiles = async (directory: string): Promise<Array<{ dev: number; ino: number }>> => {
      const result: Array<{ dev: number; ino: number }> = [];
      const visit = async (current: string): Promise<void> => {
        for (const entry of await readdir(current, { withFileTypes: true })) {
          const path = join(current, entry.name);
          const info = await lstat(path);
          if (info.isDirectory()) await visit(path);
          else if (info.isFile()) result.push({ dev: info.dev, ino: info.ino });
          else throw new Error("fixture object directory contains an unsupported entry");
        }
      };
      await visit(directory);
      return result;
    };
    const sourceObjects = await objectFiles(join(source, ".git/objects"));
    const snapshotObjects = await objectFiles(join(destination, ".git/objects"));
    expect(snapshotObjects.length).toBeGreaterThan(0);
    expect(snapshotObjects.some(snapshot => sourceObjects.some(original => original.dev === snapshot.dev && original.ino === snapshot.ino))).toBe(false);
    const dependencyMount = await prepareQualificationDependencyMount(destination);
    expect(dependencyMount).toBe(join(destination, "node_modules"));
    expect((await lstat(dependencyMount)).isDirectory()).toBe(true);
    expect(await readdir(dependencyMount)).toEqual([]);
    await expect(prepareQualificationDependencyMount(destination)).rejects.toThrow("already contains a node_modules path");
    await expect(createQualificationSourceSnapshot(source, olderRevision, join(await temporaryDirectory("cruxomni-musl-snapshot-wrong-") , "workspace"))).rejects.toThrow("checkout HEAD does not match");
  });

  it("cleans only the task-owned musl container and image tag after timeout or interruption", async () => {
    for (const termination of ["timeout", "interrupted"] as const) {
      const root = await temporaryDirectory(`cruxomni-musl-lifecycle-${termination}-`);
      const ownerToken = "123e4567-e89b-42d3-a456-426614174000";
      const containerName = `cruxomni-musl-x64-${ownerToken}`;
      const imageTag = `cruxomni-musl-x64:${ownerToken}`;
      const containerId = "a".repeat(64);
      const imageId = `sha256:${"b".repeat(64)}`;
      const unrelatedImageTag = "unrelated-application:kept";
      const resources: OwnedMuslDockerResources = {
        containerName,
        ownerToken,
        cidFile: join(root, "container.cid"),
        imageTag,
        imageId,
        imageTagOwned: true,
      };
      await writeFile(resources.cidFile, `${containerId}\n`);
      let containerPresent = true;
      let containerRunning = true;
      const imageTags = new Map([[imageTag, imageId], [unrelatedImageTag, imageId]]);
      const events: string[] = [];
      const fakeDocker = async (args: string[]): Promise<string> => {
        const [category, action, ...rest] = args;
        if (category === "container" && action === "ls") {
          events.push("container-list");
          return containerPresent ? containerId : "";
        }
        if (category === "container" && action === "inspect") {
          events.push("container-inspect");
          return `${containerId}|/${containerName}|${containerRunning}|${ownerToken}`;
        }
        if (category === "container" && action === "stop") {
          events.push("container-stop");
          if (termination === "timeout") throw new Error("simulated stop timeout");
          containerRunning = false;
          return containerId;
        }
        if (category === "container" && action === "kill") {
          events.push("container-kill");
          containerRunning = false;
          return containerId;
        }
        if (category === "container" && action === "rm") {
          expect(rest).toContain(containerId);
          events.push("container-remove");
          containerPresent = false;
          containerRunning = false;
          return containerId;
        }
        if (category === "image" && action === "ls") {
          const tag = rest.at(-1)!;
          events.push(`image-list:${tag}`);
          return imageTags.get(tag) ?? "";
        }
        if (category === "image" && action === "rm") {
          const tag = rest[0]!;
          events.push(`image-remove:${tag}`);
          if (tag === imageId || tag !== imageTag) throw new Error("cleanup attempted to remove a non-owned image reference");
          imageTags.delete(tag);
          return "Untagged: ";
        }
        throw new Error(`unexpected fake docker command: ${args.join(" ")}`);
      };
      const failure = new DockerCommandError(`simulated ${termination}`, "smoke output", "smoke error", null, termination);
      await expect(runOwnedMuslDockerTask(resources, async () => { throw failure; }, fakeDocker, async () => { events.push("release-mounts"); })).rejects.toBe(failure);
      expect(events.indexOf("container-remove")).toBeGreaterThan(-1);
      expect(events.indexOf("container-remove")).toBeLessThan(events.indexOf(`image-remove:${imageTag}`));
      expect(events.indexOf(`image-remove:${imageTag}`)).toBeLessThan(events.indexOf("release-mounts"));
      expect(imageTags.get(unrelatedImageTag)).toBe(imageId);
      expect(events.some(event => event === `image-remove:${imageId}`)).toBe(false);
      if (termination === "timeout") expect(events).toContain("container-kill");
      else expect(events).not.toContain("container-kill");
    }
  });

  it("reconciles an absent tag before build and a created tag after a failed build", async () => {
    for (const imageCreated of [false, true]) {
      const root = await temporaryDirectory("cruxomni-musl-build-cleanup-");
      const ownerToken = "123e4567-e89b-42d3-a456-426614174000";
      const imageId = `sha256:${"b".repeat(64)}`;
      const resources: OwnedMuslDockerResources = {
        containerName: `cruxomni-musl-x64-${ownerToken}`,
        ownerToken,
        cidFile: join(root, "container.cid"),
        imageTag: `cruxomni-musl-x64:${ownerToken}`,
        imageTagOwned: true,
      };
      let tagPresent = imageCreated;
      let mountsReleased = false;
      const commands: string[] = [];
      const fakeDocker = async (args: string[]): Promise<string> => {
        commands.push(args.join(" "));
        if (args[0] === "container" && args[1] === "ls") return "";
        if (args[0] === "image" && args[1] === "ls") return tagPresent ? imageId : "";
        if (args[0] === "image" && args[1] === "rm" && args[2] === resources.imageTag) {
          tagPresent = false;
          return resources.imageTag;
        }
        throw new Error(`unexpected cleanup command: ${args.join(" ")}`);
      };
      const failedBuild = new Error(imageCreated ? "build failed after image creation" : "download failed before build");
      await expect(runOwnedMuslDockerTask(resources, async () => { throw failedBuild; }, fakeDocker, async () => { mountsReleased = true; })).rejects.toBe(failedBuild);
      expect(mountsReleased).toBe(true);
      expect(tagPresent).toBe(false);
      expect(resources.imageId).toBe(imageCreated ? imageId : undefined);
      expect(commands.some(command => command.startsWith("image rm "))).toBe(imageCreated);
      expect(commands.some(command => command.includes(`image rm ${imageId}`))).toBe(false);
    }
  });

  it("reclaims a named verifier container after interruption before any image build", async () => {
    const root = await temporaryDirectory("cruxomni-musl-verifier-cleanup-");
    const ownerToken = "123e4567-e89b-42d3-a456-426614174000";
    const containerId = "c".repeat(64);
    const resources: OwnedMuslDockerResources = {
      containerName: `cruxomni-musl-x64-${ownerToken}`,
      ownerToken,
      cidFile: join(root, "container.cid"),
      imageTag: `cruxomni-musl-x64:${ownerToken}`,
      imageTagOwned: true,
    };
    await writeFile(resources.cidFile, `${containerId}\n`);
    let containerPresent = true;
    let containerRunning = true;
    let released = false;
    const events: string[] = [];
    const fakeDocker = async (args: string[]): Promise<string> => {
      const [category, action] = args;
      if (category === "container" && action === "ls") return containerPresent ? containerId : "";
      if (category === "container" && action === "inspect") return `${containerId}|/${resources.containerName}|${containerRunning}|${ownerToken}`;
      if (category === "container" && action === "stop") {
        events.push("stop");
        containerRunning = false;
        return containerId;
      }
      if (category === "container" && action === "rm") {
        events.push("remove");
        containerPresent = false;
        return containerId;
      }
      if (category === "image" && action === "ls") return "";
      throw new Error(`unexpected verifier cleanup command: ${args.join(" ")}`);
    };
    const interrupted = new DockerCommandError("verifier interrupted", "", "", null, "interrupted");
    await expect(runOwnedMuslDockerTask(resources, async () => { throw interrupted; }, fakeDocker, async () => { events.push("release"); released = true; })).rejects.toBe(interrupted);
    expect(events).toEqual(["stop", "remove", "release"]);
    expect(released).toBe(true);
  });

  it("bounds real child-process output and handles timeout and abort", async () => {
    const outputChunks: Buffer[] = [];
    const overLimit = runBoundedQualificationCommand(process.execPath, ["-e", "process.stdout.write('x'.repeat(200000)); process.stderr.write('y'.repeat(200000))"], {
      maxBuffer: 4096,
      timeout: 10_000,
      onOutput: (_stream, chunk) => outputChunks.push(chunk),
    });
    const overflow = await commandFailure(overLimit);
    expect(overflow).toBeInstanceOf(DockerCommandError);
    expect(overflow.termination).toBe("output-limit");
    expect(Buffer.byteLength(overflow.stdout) + Buffer.byteLength(overflow.stderr)).toBeLessThanOrEqual(4096);
    expect(outputChunks.reduce((total, chunk) => total + chunk.byteLength, 0)).toBeLessThanOrEqual(4096);

    const timeout = await commandFailure(runBoundedQualificationCommand(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { timeout: 100, maxBuffer: 1024 }));
    expect(timeout).toBeInstanceOf(DockerCommandError);
    expect(timeout.termination).toBe("timeout");

    const controller = new AbortController();
    const interruption = await commandFailure(runBoundedQualificationCommand(process.execPath, ["-e", "process.stdout.write('ready'); setInterval(() => {}, 1000)"], {
      timeout: 10_000,
      maxBuffer: 1024,
      signal: controller.signal,
      onOutput: () => controller.abort(),
    }));
    expect(interruption).toBeInstanceOf(DockerCommandError);
    expect(interruption.termination).toBe("interrupted");
  });

  it("handles an owned native process tree before releasing its workspace", async () => {
    const work = await temporaryDirectory("cruxomni-owned-tree-");
    // Descendants self-expire, so cleanup never signals a possibly reused PID.
    let pids: number[] = [];
    const childScript = `const {spawn}=require('node:child_process'); const child=spawn(process.execPath,['-e', 'setTimeout(()=>process.exit(0),8000)'],{stdio:'ignore'}); console.log(process.pid,child.pid); setInterval(()=>{},1000);`;
    const failure = await commandFailure(runBoundedQualificationCommand(process.execPath, ["-e", childScript], {
      cwd: work, timeout: 4_000, maxBuffer: 1024, ownedTree: true,
      onOutput: (_stream, chunk) => { pids = chunk.toString().trim().split(/\s+/).map(Number); },
    }));
    expect(failure.termination).toBe("timeout");
    expect(pids).toHaveLength(2);
    if (failure.residualProcesses) {
      expect(failure.message).toContain("termination unconfirmed");
      // The fixture's self-expiring descendants may still hold this directory.
      temporaryRoots.splice(temporaryRoots.indexOf(work), 1);
      await expect(cleanupNativeQualification(work, join(work, "output"), false, failure)).rejects.toThrow("workspace retained");
      expect((await lstat(work)).isDirectory()).toBe(true);
    } else {
      expect(process.platform).not.toBe("win32");
      await expect(cleanupNativeQualification(work, join(work, "output"), false, failure)).rejects.toBe(failure);
      await expect(lstat(work)).rejects.toThrow();
    }
  }, 12_000);

  it("confirms owned group disappearance or retains the workspace on uncertainty", async () => {
    // Exercise the real child exit and bounded wall-clock probe together.
    if (process.platform === "win32") return;
    for (const outcome of ["delayed", "persistent", "permission", "unexpected"] as const) {
      const controller = new AbortController();
      const originalKill = process.kill.bind(process);
      const calls: Array<{ pid: number; signal: string | number | undefined }> = [];
      let probes = 0;
      const kill = spyOn(process, "kill").mockImplementation((pid, signal) => {
        calls.push({ pid, signal });
        if (signal !== 0) return originalKill(pid, signal);
        probes++;
        if (outcome === "permission" || outcome === "unexpected") {
          throw Object.assign(new Error("probe denied"), { code: outcome === "permission" ? "EPERM" : "EIO" });
        }
        if (outcome === "delayed" && probes >= 3) throw Object.assign(new Error("group absent"), { code: "ESRCH" });
        return true;
      });
      try {
        const failure = await commandFailure(runBoundedQualificationCommand(process.execPath, ["-e", "process.stdout.write('ready'); setInterval(() => {}, 1000)"], {
          timeout: 10_000, ownedTree: true, signal: controller.signal, onOutput: () => controller.abort(),
        }));
        expect(failure.termination).toBe("interrupted");
        expect(failure.residualProcesses).toBe(outcome !== "delayed");
        const signals = calls.filter(call => call.signal === "SIGKILL");
        expect(signals).toHaveLength(1);
        expect(signals[0]!.pid).toBeLessThan(0);
        expect(calls.filter(call => call.signal === 0).every(call => call.pid === signals[0]!.pid)).toBe(true);
        if (outcome === "delayed") {
          expect(probes).toBe(3);
        } else {
          expect(failure.message).toContain("termination unconfirmed");
          expect(failure.message).toContain(outcome === "persistent" ? "after 2000ms" : "probe failed");
          const paths: string[] = [];
          const remove: typeof rm = async path => { paths.push(String(path)); };
          await expect(cleanupNativeQualification("work", "output", false, failure, remove)).rejects.toThrow("workspace retained at work");
          expect(paths).toEqual(["output"]);
        }
      } finally {
        kill.mockRestore();
      }
    }
  }, 15_000);

  it("does not target an exited wrapper when cancellation races its close event", async () => {
    // A real child emits exit before close. Abort immediately after the helper's
    // exit listener, without depending on inherited-pipe behavior on Windows Bun.
    const controller = new AbortController();
    let wrapper = 0;
    let observedExit = false;
    const originalEmit = ChildProcess.prototype.emit;
    ChildProcess.prototype.emit = function (this: ChildProcess, ...args: [string | symbol, ...unknown[]]): boolean {
      if (args[0] === "spawn" && wrapper === 0) wrapper = this.pid ?? 0;
      const result = Reflect.apply(originalEmit, this, args) as boolean;
      if (args[0] === "exit" && this.pid === wrapper) {
        observedExit = true;
        controller.abort();
      }
      return result;
    } as typeof originalEmit;
    const numericKill = spyOn(process, "kill").mockImplementation(() => true);
    const childKill = spyOn(ChildProcess.prototype, "kill").mockImplementation(() => true);
    try {
      const failure = await commandFailure(runBoundedQualificationCommand(process.execPath, ["-e", "process.exit(0)"], {
        timeout: 10_000, ownedTree: true, signal: controller.signal,
      }));
      expect(wrapper).toBeGreaterThan(0);
      expect(observedExit).toBe(true);
      expect(failure.termination).toBe("interrupted");
      expect(failure.residualProcesses).toBe(true);
      expect(numericKill).not.toHaveBeenCalled();
      expect(childKill).not.toHaveBeenCalled();
    } finally {
      ChildProcess.prototype.emit = originalEmit;
      numericKill.mockRestore();
      childKill.mockRestore();
    }
  });

  it("retains the workspace when process tree termination is unconfirmed", async () => {
    const paths: string[] = [];
    const remove: typeof rm = async path => { paths.push(String(path)); };
    const failure = new DockerCommandError("timed out; termination unconfirmed", "", "", null, "timeout", true);
    await expect(cleanupNativeQualification("work", "output", false, failure, remove)).rejects.toThrow("workspace retained at work");
    expect(paths).toEqual(["output"]);
  });

  it("rejects cancellation during either evidence write and removes partial output", async () => {
    for (const cancelAt of [1, 2]) {
      const root = await temporaryDirectory("cruxomni-cancel-evidence-");
      const work = join(root, "work");
      const stage = join(root, "output");
      await mkdir(work);
      const controller = new AbortController();
      let writes = 0;
      const write = async (path: string, data: Buffer | string, options: { flag: "wx" }): Promise<void> => {
        await writeFile(path, data, options);
        if (++writes === cancelAt) controller.abort();
      };
      let failure: unknown;
      try { await writeNativeQualificationEvidence(stage, "target", Buffer.from("{}"), "{}", controller.signal, write); }
      catch (error) { failure = error; }
      expect(String(failure)).toContain("interrupted");
      await expect(cleanupNativeQualification(work, stage, false, failure)).rejects.toThrow("interrupted");
      await expect(lstat(stage)).rejects.toThrow();
      await expect(lstat(work)).rejects.toThrow();
    }
  });

  it("preserves the primary failure and attempts both native cleanups", async () => {
    const primary = new DockerCommandError("smoke timed out after 3300000ms (exit none, signal SIGKILL)", "", "", null, "timeout");
    const paths: string[] = [];
    const remove: typeof rm = async path => { paths.push(String(path)); throw new Error(`EPERM ${String(path)}`); };
    try {
      await cleanupNativeQualification("work", "output", false, primary, remove);
      throw new Error("expected cleanup failure");
    } catch (error) {
      expect(String(error)).toContain(primary.message);
      expect(String(error)).toContain("EPERM work");
      expect(String(error)).toContain("EPERM output");
      expect((error as Error).cause).toBeInstanceOf(AggregateError);
    }
    expect(paths).toEqual(["work", "output"]);
    await expect(cleanupNativeQualification("work", "output", true, undefined, remove)).rejects.toThrow("qualification cleanup failed");
  });

  it("retries only owned native qualification cleanup and preserves exhaustion", async () => {
    const attempts: string[] = [], waits: number[] = [];
    const transient = Object.assign(new Error("private fixture path"), { code: "EPERM" });
    const counts = new Map<string, number>();
    const remove: typeof rm = async path => {
      const name = String(path); attempts.push(name);
      const count = (counts.get(name) ?? 0) + 1; counts.set(name, count);
      if (count < 3) throw transient;
    };
    await cleanupNativeQualification("work", "stage", false, undefined, remove, "win32", async ms => { waits.push(ms); });
    expect(attempts).toEqual(["work", "work", "work", "stage", "stage", "stage"]);
    expect(waits).toEqual([500, 1000, 500, 1000]);
    const failed: string[] = [];
    const always: typeof rm = async path => { failed.push(String(path)); throw transient; };
    const primary = new Error("operation failed");
    try { await cleanupNativeQualification("work", "stage", false, primary, always, "win32", async () => {}); throw Error("expected failure"); }
    catch (error) {
      expect(String(error)).toContain(primary.message);
      expect((error as Error).cause).toBeInstanceOf(AggregateError);
      expect(((error as Error).cause as AggregateError).errors[0]).toBe(primary);
    }
    expect(failed).toEqual(["work", "work", "work", "work", "stage", "stage", "stage", "stage"]);
    const retained: string[] = [];
    const residual = new DockerCommandError("uncertain descendants", "", "", 1, "exit", true);
    await expect(cleanupNativeQualification("work", "stage", false, residual, async path => { retained.push(String(path)); }, "win32", async () => {})).rejects.toThrow("workspace retained");
    expect(retained).toEqual(["stage"]);
  });

  it("keeps native and workflow deadlines above the source-counted Windows stages", async () => {
    const source = await readFile(join(import.meta.dir, "../scripts/smoke.ts"), "utf8");
    expect(source).toContain("75_000 + (process.platform === \"win32\" ? 28 * 30_000 : 0)");
    expect(source).toContain("nativeInferenceTimeoutMs(process.platform, persistedProfile)");
    expect(source).toContain("nativeAdminIoTimeoutMs(process.platform)");
    const majorStages = 75_000 + 28 * 30_000 + nativeInferenceTimeoutMs("win32", true) + nativeAdminIoTimeoutMs("win32");
    expect(majorStages).toBe(2_090_000);
    expect(nativeSmokeTimeoutMs("win32")).toBe(55 * 60_000);
    expect(nativeSmokeTimeoutMs("linux")).toBe(20 * 60_000);
    const sequence = source.slice(source.indexOf("    await seedLegacyNativeCache(binary, workspace, environment, fixture);"), source.indexOf("    if (environmentFixture!.requests.length !== nativeSetup.postSwitchEnvironmentRequestIndex)"));
    expect((sequence.match(/await nativeProviderInference\(/g) ?? []).length).toBe(3);
    expect((sequence.match(/await runCommand\(/g) ?? []).length).toBe(5);
    expect((sequence.match(/await checkPluginState\(/g) ?? []).length).toBe(4);
    // Five direct default commands and four plugin-state commands, plus the
    // two non-persisted inference calls, tool call, and prompt/wizard dialogues.
    const countedCommands = (5 + 4) * 45_000 + 3 * 20_000 + 30_000 + 35_000;
    expect(nativeSmokeTimeoutMs("win32")).toBeGreaterThan(majorStages + countedCommands);
    for (const file of ["qualification.yml", "windows-input-diagnostic.yml"]) {
      const workflow = await readFile(join(import.meta.dir, "../.github/workflows", file), "utf8");
      const job = file === "qualification.yml" ? workflow.split("  native:")[1]?.split("  linux-x64-musl:")[0] : workflow.split("  host:")[1]?.split("  probe:")[0];
      expect(job).toContain("timeout-minutes: 150");
      expect(150 * 60_000 - 2 * nativeSmokeTimeoutMs("win32")).toBeGreaterThanOrEqual(30 * 60_000);
    }
  });

  it("preserves mount paths when owned-container removal cannot be confirmed", async () => {
    const root = await temporaryDirectory("cruxomni-musl-cleanup-uncertain-");
    const ownerToken = "123e4567-e89b-42d3-a456-426614174000";
    const resources: OwnedMuslDockerResources = {
      containerName: `cruxomni-musl-arm64-${ownerToken}`,
      ownerToken,
      cidFile: join(root, "container.cid"),
      imageTag: `cruxomni-musl-arm64:${ownerToken}`,
      imageId: `sha256:${"c".repeat(64)}`,
      imageTagOwned: true,
    };
    const containerId = "d".repeat(64);
    await writeFile(resources.cidFile, `${containerId}\n`);
    let released = false;
    const events: string[] = [];
    const fakeDocker = async (args: string[]): Promise<string> => {
      if (args[0] === "container" && args[1] === "ls") return containerId;
      if (args[0] === "container" && args[1] === "inspect") return `${containerId}|/${resources.containerName}|true|${ownerToken}`;
      if (args[0] === "container" && args[1] === "stop") return "";
      if (args[0] === "container" && args[1] === "kill") {
        events.push("container-kill");
        return "";
      }
      if (args[0] === "container" && args[1] === "rm") {
        events.push("container-remove-unconfirmed");
        throw new Error("Docker removal result is uncertain");
      }
      events.push(`unexpected:${args.join(" ")}`);
      throw new Error("unexpected docker cleanup command");
    };
    await expect(runOwnedMuslDockerTask(resources, async () => "failed smoke", fakeDocker, async () => { released = true; }))
      .rejects.toThrow("mounted paths were preserved");
    expect(events).toEqual(["container-kill", "container-remove-unconfirmed"]);
    expect(released).toBe(false);
  });

  it("preserves mount paths when a cidfile container no longer has its owned name", async () => {
    const root = await temporaryDirectory("cruxomni-musl-renamed-container-");
    const ownerToken = "123e4567-e89b-42d3-a456-426614174000";
    const containerId = "e".repeat(64);
    const resources: OwnedMuslDockerResources = {
      containerName: `cruxomni-musl-x64-${ownerToken}`,
      ownerToken,
      cidFile: join(root, "container.cid"),
      imageTag: `cruxomni-musl-x64:${ownerToken}`,
      imageTagOwned: true,
    };
    await writeFile(resources.cidFile, `${containerId}\n`);
    let released = false;
    const commands: string[] = [];
    const fakeDocker = async (args: string[]): Promise<string> => {
      commands.push(args.join(" "));
      if (args[0] === "container" && args[1] === "ls" && args.includes(`name=^/${resources.containerName}$`)) return "";
      if (args[0] === "container" && args[1] === "ls" && args.includes(`id=${containerId}`)) return containerId;
      throw new Error(`unexpected mutation or image cleanup: ${args.join(" ")}`);
    };
    await expect(runOwnedMuslDockerTask(resources, async () => "completed", fakeDocker, async () => { released = true; }))
      .rejects.toThrow("mounted paths were preserved");
    expect(commands).toEqual([
      `container ls --all --quiet --no-trunc --filter name=^/${resources.containerName}$`,
      `container ls --all --quiet --no-trunc --filter id=${containerId}`,
    ]);
    expect(released).toBe(false);
  });

  it("accepts only a named GitHub environment with configured required reviewers", () => {
    const environment = {
      id: 42,
      name: "release",
      protection_rules: [
        {
          id: 7,
          type: "required_reviewers",
          prevent_self_review: true,
          reviewers: [
            { type: "User", reviewer: { id: 101, login: "release-reviewer" } },
            { type: "Team", reviewer: { id: 202, slug: "release-approvers", name: "Release Approvers" } },
          ],
        },
      ],
    };

    expect(verifyReleaseEnvironmentMetadata(environment)).toEqual({
      name: "release",
      reviewerCount: 2,
      requiredReviewerRules: 1,
    });
    expect(() => verifyReleaseEnvironmentMetadata(undefined)).toThrow("GitHub release environment response must be an object");
    expect(() => verifyReleaseEnvironmentMetadata({ ...environment, name: "staging" })).toThrow("exact release environment");
    expect(() => verifyReleaseEnvironmentMetadata({ ...environment, protection_rules: [] })).toThrow("at least one required_reviewers protection rule");
    expect(() => verifyReleaseEnvironmentMetadata({ ...environment, protection_rules: {} })).toThrow("protection_rules must be an array");

    const emptyReviewers = structuredClone(environment);
    emptyReviewers.protection_rules[0]!.reviewers = [];
    expect(() => verifyReleaseEnvironmentMetadata(emptyReviewers)).toThrow("between one and six configured reviewers");

    const malformedReviewer = structuredClone(environment);
    malformedReviewer.protection_rules[0]!.reviewers = [{ type: "Bot", reviewer: { id: 303, login: "release-bot" } }];
    expect(() => verifyReleaseEnvironmentMetadata(malformedReviewer)).toThrow("type User or Team");
  });


  it("keeps the native Windows smoke profile isolated while preserving required system variables case-insensitively", () => {
    const environment = cleanEnvironment({
      path: "C:\\Windows\\System32;C:\\Tools",
      Path: "C:\\shadowed-path",
      SYSTEMROOT: "C:\\Windows",
      ComSpec: "C:\\Windows\\System32\\cmd.exe",
      PATHEXT: ".COM;.EXE;.BAT;.CMD",
      USERPROFILE: "C:\\Users\\runner",
      APPDATA: "C:\\Users\\runner\\AppData\\Roaming",
      OMP_OMNIROUTE_API_KEY: "must-not-survive",
    }, "C:\\agent\\isolated", "win32");
    expect(Object.keys(environment).filter(key => key.toUpperCase() === "PATH")).toEqual(["PATH"]);
    expect(environment.PATH).toBe("C:\\Windows\\System32;C:\\Tools");
    expect(environment.SYSTEMROOT).toBe("C:\\Windows");
    expect(environment.COMSPEC).toBe("C:\\Windows\\System32\\cmd.exe");
    expect(environment.PATHEXT).toBe(".COM;.EXE;.BAT;.CMD");
    expect(environment.USERPROFILE).toBe("C:\\agent\\isolated\\windows-user");
    expect(environment.APPDATA).toBe("C:\\agent\\isolated\\windows-appdata\\Roaming");
    expect(environment.OMP_PROFILE).toBe("omniroute-smoke");
    expect(environment.TEMP).toBe("C:\\agent\\isolated\\windows-temp");
    expect(environment.OMP_OMNIROUTE_API_KEY).toBeUndefined();
  });

  it("rebuilds exact native musl runtimes and fails closed on incomplete native smoke output", async () => {
    const workflow = await readFile(join(import.meta.dir, "../.github/workflows/qualification.yml"), "utf8");
    const provenance = JSON.parse(await readFile(join(import.meta.dir, "../provenance/release-artifacts.json"), "utf8")) as { artifacts: Array<{ upstream: string; release_tag: string; url: string; sha256: string; peeled_commit: string }> };
    const pins = JSON.parse(await readFile(join(import.meta.dir, "../provenance/upstreams.json"), "utf8")) as { upstreams: Array<{ id: string; release: { version: string; tag: string } }> };
    const omp = reviewedOmpHostRelease(pins.upstreams.find(item => item.id === "omp")!);
    const pinnedLinuxAsset = provenance.artifacts.find(item => item.upstream === "omp" && item.release_tag === omp.tag && item.url.endsWith("/omp-linux-x64"))!;
    expect(workflow).toContain("name: release-qualification");
    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).not.toMatch(/^\s*(?:push|release):/m);
    expect(workflow).toContain("name: cruxomni-release-input");
    expect([...workflow.matchAll(/^\s+- id: ([a-z0-9-]+)\s*$/gm)].map(match => match[1])).toEqual([
      "linux-x64-glibc", "linux-arm64-glibc", "darwin-x64", "darwin-arm64", "windows-x64", "windows-arm64",
    ]);
    expect(workflow).toContain("ubuntu-24.04-arm");
    expect(workflow).toContain("macos-15-intel");
    expect(workflow).toContain("macos-15");
    expect(workflow).toContain("windows-2025");
    expect(workflow).toContain("windows-11-arm");
    expect(workflow).toContain("runs-on: ubuntu-24.04");
    expect(workflow).toContain("runs-on: ubuntu-24.04-arm");
    expect(workflow).toContain("musl-target --id \"$QUALIFICATION_TARGET\"");
    expect(workflow).toContain("qualification-evidence-linux-x64-musl");
    expect(workflow).toContain("qualification-evidence-linux-arm64-musl");
    expect(workflow).not.toContain("BLOCKED: linux-x64-musl");
    expect(workflow).not.toContain("BLOCKED: linux-arm64-musl");

    const runtime = await muslRuntimeFixture("linux-x64-musl");
    expect(await validateMuslRuntimeEvidence(runtime, "linux-x64-musl", hashA, gitHash)).toMatchObject({
      status: "verified",
      targetId: "linux-x64-musl",
      installedPackageCount: 41,
      verifiedApkCount: 26,
    });
    expect(runtime.installedInventory).toContainEqual({ name: "ncurses-terminfo-base", version: "6.5_p20250503-r0", architecture: "noarch" });
    expect(() => validateMuslRuntimeEvidence({ ...runtime, daemonArchitecture: "arm64" }, "linux-x64-musl", hashA, gitHash)).toThrow("native offline build");
    expect(() => validateMuslRuntimeEvidence({ ...runtime, provenanceSha256: hashB }, "linux-x64-musl", hashA, gitHash)).toThrow("native offline build");
    const alteredInventory = structuredClone(runtime) as { installedInventory: Array<{ name: string; version: string; architecture: string }>; installedInventorySha256: string };
    alteredInventory.installedInventory[0]!.version = "0.0.0-forged";
    alteredInventory.installedInventorySha256 = createHash("sha256").update(JSON.stringify(alteredInventory.installedInventory)).digest("hex");
    expect(() => validateMuslRuntimeEvidence(alteredInventory, "linux-x64-musl", hashA, gitHash)).toThrow("differs from the reviewed 41-package closure");
    expect(() => validateMuslRuntimeEvidence({ ...runtime, unexpected: true }, "linux-x64-musl", hashA, gitHash)).toThrow("missing or unexpected fields");
    expect(() => validateMuslRuntimeEvidence(runtime, "linux-x64-musl", hashB, gitHash)).toThrow("not bound to the reviewed native offline build");

    const actualSmokeShape = {
      status: "verified",
      platform: { targetId: "linux-x64-glibc", os: "linux", architecture: "x64", libc: "glibc" },
      host: { mode: "release-asset", version: omp.version, digest: pinnedLinuxAsset.sha256, supportedRange: ">=18.12.2 <19" },
      upstream: { version: omp.version, commit: pinnedLinuxAsset.peeled_commit, asset: pinnedLinuxAsset.url, digest: pinnedLinuxAsset.sha256 },
      fixture: { baseUrl: "http://127.0.0.1:12345", requests: 12, failedDiscoveryGets: 1, responsesPosts: 2, chatCompletionsPosts: 2, loopbackOnly: true },
      installation: { method: "npm", version: "0.1.1", archiveSha256: hashA, metadataGets: 1, tarballGets: 1, installedFiles: 5, ordinaryDirectory: true, fileDigestsMatched: true, noInstalledHostSdk: true, credentialFreeRegistry: true },
      pluginLifecycle: { installed: true, disabled: true, enabled: true, uninstalled: true },
      concurrency: {
        empty: { rateLimits: 0, comboQueues: 0, semaphores: 0 },
        populated: { rateLimits: 1, comboQueues: 1, semaphores: 1 },
        cleaned: { rateLimits: 0, comboQueues: 0, semaphores: 0 },
        readOnly: true, expiryObserved: true, cleanupObserved: true, networkDispatches: 0,
        auxiliarySha256: "a62dcc8a1260148fde067d36acc601a20532a34626e3b862b5f9eea140d97060",
        fixtureInputSha256: "c1e231bdfd89314dcd7c0cf4e33efa2fed993ec44ac71db403417c7428c5e85b",
      },
      native: {
        prompt: true,
        cancellation: true,
        wizardRendered: true,
        wizardCancellation: true,
        maskedPrompt: true,
        persisted: true,
        inference: Object.fromEntries(["startupResponses", "startupChatCompletions", "persistedChatCompletions"].map(key => [key, {
          modelId: "fixture-model", api: "openai-responses", path: "/v1/responses", postCount: 1, streamedText: true, usageObserved: true,
        }])),
        legacyCache: { seeded: true, seederUninstalled: true, modelId: "fixture-legacy-model", api: "openai-responses", liveDiscoveryStatus: 503, selectable: false, inferencePosts: 0 },
        toolContinuation: { modelId: "fixture-model", api: "openai-completions", postCount: 2, tool: "read", fileResultObserved: true, streamedContinuation: true },
        administration: {
          family: "model-combo-mappings", route: "/api/model-combo-mappings",
          readOperationId: "GET /api/model-combo-mappings", mutationOperationId: "POST /api/model-combo-mappings", cleanupOperationId: "DELETE /api/model-combo-mappings/{id}",
          readRequests: 7, mutationRequests: 1, cleanupRequests: 1, confirmedMutationAttempts: 2,
          unknownOutcomes: 2, durability: "unverified", injectedAcknowledgementLoss: true, incompleteAcknowledgementBody: true,
          fixtureAuthorization: true, exactMutationBodies: true, baselineAbsent: true,
          runtimeReadBack: true, cleanupRead: true, noUnexpectedAdminRequests: true,
        },
      },
    };
    expect(validateNativeSmokeOutput(actualSmokeShape, "linux-x64-glibc", hashA).status).toBe("verified");
    // When approved local inputs are supplied, exercise the real producer through
    // the release validator and confirm byte tampering fails at the source boundary.
    const sourceRoot = process.env.OMP_QUALIFICATION_EFFECTIVE_SOURCE_ROOT;
    const auxiliaryRoot = process.env.OMP_QUALIFICATION_BOTTLENECK_ROOT;
    if (sourceRoot || auxiliaryRoot) {
      if (!sourceRoot || !auxiliaryRoot) throw new Error("Both approved concurrency inputs are required");
      const observed = await portableConcurrencyObservation();
      expect(validateNativeSmokeOutput({ ...actualSmokeShape, concurrency: observed }, "linux-x64-glibc", hashA).status).toBe("verified");
      const temp = await temporaryDirectory("concurrency-altered-source-");
      const copy = join(temp, "source"), first = "open-sse/services/rateLimitSemaphore.ts";
      await mkdir(dirname(join(copy, first)), { recursive: true });
      await writeFile(`${copy}.receipt.json`, await readFile(`${sourceRoot}.receipt.json`));
      await writeFile(join(copy, first), Buffer.concat([await readFile(join(sourceRoot, first)), Buffer.from("\n// altered\n")]));
      try {
        process.env.OMP_QUALIFICATION_EFFECTIVE_SOURCE_ROOT = copy;
        await expect(portableConcurrencyObservation()).rejects.toThrow("concurrency source receipt mismatch");
      } finally { process.env.OMP_QUALIFICATION_EFFECTIVE_SOURCE_ROOT = sourceRoot; }
    }

    expect(() => validateNativeSmokeOutput({ ...actualSmokeShape, concurrency: undefined }, "linux-x64-glibc", hashA)).toThrow("portable pinned concurrency evidence");
    expect(() => validateNativeSmokeOutput({ ...actualSmokeShape, concurrency: { ...actualSmokeShape.concurrency, fixtureInputSha256: hashB } }, "linux-x64-glibc", hashA)).toThrow("fixture input digest mismatch");
    expect(() => validateNativeSmokeOutput({ ...actualSmokeShape, concurrency: { ...actualSmokeShape.concurrency, fixtureInputSha256: "bd6145260bee3a5f064f4e8d76fada1629aef79b8ec1aae483128ad052e084a7" } }, "linux-x64-glibc", hashA)).toThrow("fixture input digest mismatch");
    expect(() => validateNativeSmokeOutput({ ...actualSmokeShape, concurrency: { ...actualSmokeShape.concurrency, expiryObserved: false } }, "linux-x64-glibc", hashA)).toThrow("portable concurrency omitted");
    expect(() => validateNativeSmokeOutput({ ...actualSmokeShape, concurrency: { ...actualSmokeShape.concurrency, populated: { rateLimits: 0, comboQueues: 1, semaphores: 1 } } }, "linux-x64-glibc", hashA)).toThrow("observations are incomplete");
    expect(() => validateNativeSmokeOutput({ ...actualSmokeShape, installation: { method: "npm", version: "0.1.1" } }, "linux-x64-glibc", hashA)).toThrow("exact release archive");
    expect(() => validateNativeSmokeOutput({ ...actualSmokeShape, native: { prompt: true } }, "linux-x64-glibc", hashA)).toThrow("required interactive checks");
    const native = actualSmokeShape.native;
    expect(() => validateNativeSmokeOutput({ ...actualSmokeShape, native: { ...native, administration: undefined } }, "linux-x64-glibc", hashA))
      .toThrow("native administration I/O evidence");
    expect(() => validateNativeSmokeOutput({ ...actualSmokeShape, native: { ...native, administration: { ...native.administration, mutationRequests: 2 } } }, "linux-x64-glibc", hashA))
      .toThrow("unknown-outcome administration I/O");
    expect(() => validateNativeSmokeOutput({ ...actualSmokeShape, native: { ...native, administration: { ...native.administration, cleanupRead: false } } }, "linux-x64-glibc", hashA))
      .toThrow("unknown-outcome administration I/O");
    expect(() => validateNativeSmokeOutput({ ...actualSmokeShape, native: { ...native, administration: { ...native.administration, unknownOutcomes: 1 } } }, "linux-x64-glibc", hashA))
      .toThrow("unknown-outcome administration I/O");
    expect(() => validateNativeSmokeOutput({ ...actualSmokeShape, native: { ...native, administration: { ...native.administration, injectedAcknowledgementLoss: false } } }, "linux-x64-glibc", hashA))
      .toThrow("unknown-outcome administration I/O");
    expect(() => validateNativeSmokeOutput({ ...actualSmokeShape, native: { ...native, administration: { ...native.administration, incompleteAcknowledgementBody: false } } }, "linux-x64-glibc", hashA))
      .toThrow("unknown-outcome administration I/O");
    expect(() => validateNativeSmokeOutput({ ...actualSmokeShape, native: { ...native, administration: { ...native.administration, family: "fallback-chains", route: "/api/fallback/chains", readOperationId: "GET /api/fallback/chains", mutationOperationId: "POST /api/fallback/chains", cleanupOperationId: "DELETE /api/fallback/chains" } } }, "linux-x64-glibc", hashA))
      .toThrow("unknown-outcome administration I/O");
    expect(() => validateNativeSmokeOutput({ ...actualSmokeShape, native: { ...native, administration: { ...native.administration, durability: "verified" } } }, "linux-x64-glibc", hashA))
      .toThrow("unknown-outcome administration I/O");
    expect(() => validateNativeSmokeOutput({ ...actualSmokeShape, native: { ...native, administration: { ...native.administration, confirmedApplies: 2 } } }, "linux-x64-glibc", hashA))
      .toThrow("unknown-outcome administration I/O");
    expect(() => validateNativeSmokeOutput({ ...actualSmokeShape, native: { ...native, administration: { ...native.administration, persistedRead: true } } }, "linux-x64-glibc", hashA))
      .toThrow("unknown-outcome administration I/O");
  });

  it("requires the previous host on the same archive and native target", async () => {
    const target = "linux-x64-glibc";
    const output = JSON.stringify(await syntheticNativeSmoke(target, hashA, "0.1.1", "19.4.3"));
    const receipt = { hostVersion: "19.4.3", command: "bun run scripts/smoke.ts -- --package cruxexperts-cruxomni-omp-client-0.1.1.tgz", exitCode: 0, output, outputSha256: createHash("sha256").update(output).digest("hex") };
    expect(() => validateRegressionSmokeEvidence(receipt, target, hashA, "0.1.1")).not.toThrow();
    expect(() => validateRegressionSmokeEvidence(undefined, target, hashA, "0.1.1")).toThrow();
    expect(() => validateRegressionSmokeEvidence({ ...receipt, hostVersion: "19.4.4" }, target, hashA, "0.1.1")).toThrow();
    expect(() => validateRegressionSmokeEvidence({ ...receipt, outputSha256: hashB }, target, hashA, "0.1.1")).toThrow();
    expect(() => validateRegressionSmokeEvidence(receipt, target, hashB, "0.1.1")).toThrow("exact release archive");
    expect(() => validateRegressionSmokeEvidence(receipt, "linux-arm64-glibc", hashA, "0.1.1")).toThrow("required target");
    const wrongHost = JSON.stringify(await syntheticNativeSmoke(target, hashA, "0.1.1", "19.4.4"));
    expect(() => validateRegressionSmokeEvidence({ ...receipt, output: wrongHost, outputSha256: createHash("sha256").update(wrongHost).digest("hex") }, target, hashA, "0.1.1")).toThrow("pinned OMP 19.4.3");
  });

  it("synchronizes VERSION, package.json, and marketplace.json", async () => {
    const root = await fixtureRepo();
    expect(checkVersion(undefined, root)).toBe("0.1.1");
    expect(setVersion("0.2.0", root)).toBe("0.2.0");
    const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8")) as { version: string };
    const marketplace = JSON.parse(await readFile(join(root, ".omp-plugin/marketplace.json"), "utf8")) as { version: string };
    expect(pkg.version).toBe("0.2.0");
    expect(marketplace.version).toBe("0.2.0");
  });

  it("rejects an empty batch but permits an explicit none-only batch", async () => {
    const emptyRoot = await fixtureRepo();
    expect(() => planVersion(emptyRoot)).toThrow("empty commit batch");

    const noneRoot = await fixtureRepo();
    await put(noneRoot, "docs/note.md", "no release impact\n");
    unsignedCommit(noneRoot, "docs: clarify setup\n\nRelease-Type: none");
    expect(planVersion(noneRoot)).toMatchObject({ current: "0.1.1", bump: "none", next: "0.1.1", effectiveCommits: 1, excluded: { none: 1 } });
  });

  it("excludes actual merge and version-only synchronization commits", async () => {
    const root = await fixtureRepo();
    await put(root, "src/feature.ts", "export const feature = true;\n");
    unsignedCommit(root, "feat: add feature\n\nRelease-Type: minor");
    git(root, "checkout", "-b", "side-work");
    await put(root, "docs/side.md", "side branch\n");
    unsignedCommit(root, "docs: add side note");
    git(root, "checkout", "main");
    git(root, "-c", "commit.gpgsign=false", "merge", "--no-ff", "side-work", "-m", "feat!: merge title only");
    setVersion("0.1.2", root);
    unsignedCommit(root, "chore: version sync");
    expect(planVersion(root)).toMatchObject({ current: "0.1.2", bump: "minor", next: "0.2.0", excluded: { merge: 1, sync: 1 } });
  });

  it("cancels only an exact untouched-path native revert", async () => {
    const exactRoot = await fixtureRepo();
    await put(exactRoot, "src/reverted.ts", "export const value = true;\n");
    const target = unsignedCommit(exactRoot, "feat: add temporary feature\n\nRelease-Type: minor");
    git(exactRoot, "revert", "--no-edit", target);
    expect(planVersion(exactRoot)).toMatchObject({ bump: "none", next: "0.1.1", excluded: { revert: 2 } });

    const touchedRoot = await fixtureRepo();
    await put(touchedRoot, "src/reverted.ts", "export const value = true;\n");
    const touchedTarget = unsignedCommit(touchedRoot, "feat: add temporary feature\n\nRelease-Type: minor");
    await put(touchedRoot, "src/reverted.ts", "export const value = true;\nexport const later = true;\n");
    unsignedCommit(touchedRoot, "docs: unrelated follow-up\n\nRelease-Type: none");
    await put(touchedRoot, "src/reverted.ts", "export {};\n");
    unsignedCommit(touchedRoot, `Revert "feat: add temporary feature"\n\nThis reverts commit ${touchedTarget}.`);
    expect(planVersion(touchedRoot)).toMatchObject({ bump: "minor", excluded: { revert: 0 } });
  });

  it("exports public route placeholders while rejecting private paths and credentials", async () => {
    const root = await fixtureRepo();
    const output = join(root, "release");
    const path = "src/public-routes.ts";
    const routes = "export const matchers = ['/home/:path*', '/home/:slug', '/home/*'];\n";
    await put(root, path, routes);
    unsignedCommit(root, "chore: public route fixture");
    await exportFixture(root, output);
    const archive = join(output, "OMP-OmniRoute-Provider-v0.1.1-source.tar.gz");
    expect(execFileSync("tar", ["-xOzf", archive, `OMP-OmniRoute-Provider-0.1.1/${path}`], { encoding: "utf8" })).toBe(routes);

    const rejected = [
      ["", "home", "alice"].join("/"),
      ["", "home", "alice", "file?download=1"].join("/"),
      `?file=${["", "home", "alice%20smith", "file"].join("/")}`,
      ["", "home", ":path*", "alice"].join("/"),
      ["", "home", "*alice"].join("/"),
      ["", "Users", "alice", "file"].join("/"),
      ["-----BEGIN", "PRIVATE KEY-----"].join(" "),
      ["sk", "abcdefghijklmnopqrstuvwxyz"].join("-"),
    ];
    for (const value of rejected) {
      await put(root, path, `export const value = ${JSON.stringify(value)};\n`);
      unsignedCommit(root, "chore: private content fixture");
      await expect(exportFixture(root, output)).rejects.toThrow(`public-content scan rejected ${path}`);
    }
  });

  it("exports a reviewed source file larger than subprocess buffering limits without truncation", async () => {
    const root = await fixtureRepo();
    const content = Buffer.alloc(17 * 1024 * 1024, 120);
    const path = "contracts/large-source.json";
    await writeFile(join(root, path), content);
    unsignedCommit(root, "chore: large source fixture");
    const output = join(root, "release");
    await exportFixture(root, output);
    const archive = join(output, "OMP-OmniRoute-Provider-v0.1.1-source.tar.gz");
    const exported = execFileSync("tar", ["-xOzf", archive, `OMP-OmniRoute-Provider-0.1.1/${path}`], { maxBuffer: content.length + 1 });
    expect(createHash("sha256").update(exported).digest("hex")).toBe(createHash("sha256").update(content).digest("hex"));
  });

  it("exports into ignored source output, blocks unrelated source drift, and preserves the prior output when a rebuild fails", async () => {
    const root = await fixtureRepo();
    await put(root, "assets/icons/fixture.svg", "<svg/>");
    unsignedCommit(root, "test: include a nested graphic");
    const output = join(root, "release");
    await exportFixture(root, output);
    const expectedNames = [
      "OMP-OmniRoute-Provider-v0.1.1.cdx.json",
      "OMP-OmniRoute-Provider-v0.1.1-graphics.zip",
      "OMP-OmniRoute-Provider-v0.1.1-release-notes.md",
      "OMP-OmniRoute-Provider-v0.1.1-source.tar.gz",
      "SHA256SUMS.txt",
      "cruxexperts-cruxomni-omp-client-0.1.1.tgz",
      "release-manifest.json",
    ].sort();
    expect((await readdir(output)).sort()).toEqual(expectedNames);
    const graphicsArchive = join(output, "OMP-OmniRoute-Provider-v0.1.1-graphics.zip");
    for (const path of ["assets/icons/fixture.svg", "ASSET_LICENSE.md", "THIRD_PARTY_NOTICES.md"]) {
      const graphic = execFileSync("python3", ["-c", "import sys, zipfile\nwith zipfile.ZipFile(sys.argv[1]) as archive: sys.stdout.buffer.write(archive.read(sys.argv[2]))", graphicsArchive, `OMP-OmniRoute-Provider-v0.1.1-graphics/${path}`]);
      const source = execFileSync("tar", ["-xOzf", join(output, "OMP-OmniRoute-Provider-v0.1.1-source.tar.gz"), `OMP-OmniRoute-Provider-0.1.1/${path}`]);
      expect(graphic).toEqual(source);
    }
    expect(await readFile(join(output, "OMP-OmniRoute-Provider-v0.1.1-release-notes.md"))).toEqual(await readFile(join(root, "CHANGELOG.md")));

    await writeFile(join(output, "stale.txt"), "must be replaced after successful build\n");
    await exportFixture(root, output);
    const names = (await readdir(output)).sort();
    expect(names).toEqual(expectedNames);
    const before = new Map(await Promise.all(names.map(async name => [name, await readFile(join(output, name))] as const)));
    const unrelatedChange = join(root, "unrelated-source-change.txt");
    await expect(exportRelease({ root, outputDirectory: output, packageVerifier: async () => {
      await writeFile(unrelatedChange, "unrelated source drift during export\n");
      return fakePackageEvidence(root);
    } })).rejects.toThrow("release source changed during export");
    for (const [name, bytes] of before) expect(await readFile(join(output, name))).toEqual(bytes);
    await rm(unrelatedChange, { force: true });

    await expect(exportRelease({ root, outputDirectory: output, packageVerifier: async () => { throw new Error("synthetic package verification failure"); } })).rejects.toThrow("synthetic package verification failure");
    for (const [name, bytes] of before) expect(await readFile(join(output, name))).toEqual(bytes);
  });

  it("requires clean reviewed bytes before export", async () => {
    const root = await fixtureRepo();
    const output = join(await temporaryDirectory("cruxomni-dirty-output-"), "release");
    await put(root, "README.md", "staged bytes differ from HEAD\n");
    git(root, "add", "README.md");
    await expect(exportFixture(root, output)).rejects.toThrow("clean in Git and match HEAD");
  });

  it("binds eight targets and every invokable operation to the exact package archive", async () => {
    const root = await fixtureRepo();
    const output = join(await temporaryDirectory("cruxomni-gate-output-"), "release");
    await exportFixture(root, output);
    const qualification = await qualificationFor(output, root);
    const result = await verifyReleaseApproval({ root, releaseDirectory: output, qualificationPath: qualification.path, expectedReceiptSha256: qualification.hash });
    expect(result).toMatchObject({ status: "ready-for-protected-approval", targets: 8, qualifiedOperations: 1 });

    const notesPath = join(output, "OMP-OmniRoute-Provider-v0.1.1-release-notes.md");
    const notesBytes = await readFile(notesPath);
    await writeFile(notesPath, "unreviewed release notes\n");
    await expect(createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: qualification.path })).rejects.toThrow("release artifact hash mismatch: OMP-OmniRoute-Provider-v0.1.1-release-notes.md");
    await writeFile(notesPath, notesBytes);

    const manifestPath = join(output, "release-manifest.json");
    const checksumsPath = join(output, "SHA256SUMS.txt");
    const manifestBytes = await readFile(manifestPath);
    const checksumsBytes = await readFile(checksumsPath);
    const changedNotes = Buffer.from("unreviewed release notes\n");
    await writeFile(notesPath, changedNotes);
    const manifest = JSON.parse(manifestBytes.toString("utf8")) as { artifacts: Array<{ name: string; sha256: string }> };
    manifest.artifacts.find(item => item.name.endsWith("-release-notes.md"))!.sha256 = createHash("sha256").update(changedNotes).digest("hex");
    await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    await writeFile(checksumsPath, `${manifest.artifacts.map(item => `${item.sha256}  ${item.name}`).join("\n")}\n`);
    await expect(createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: qualification.path })).rejects.toThrow("versioned release notes must match the exact reviewed CHANGELOG.md bytes");
    await writeFile(notesPath, notesBytes);
    await writeFile(manifestPath, manifestBytes);
    await writeFile(checksumsPath, checksumsBytes);

    const receipt = JSON.parse(await readFile(qualification.path, "utf8")) as { targets: Array<{ archiveSha256: string }> };
    receipt.targets[7]!.archiveSha256 = hashB;
    await writeFile(qualification.path, JSON.stringify(receipt));
    await expect(createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: qualification.path })).rejects.toThrow("tested a different package archive");
  });

  it("rejects arbitrary target IDs and target evidence whose bytes do not match the receipt", async () => {
    const root = await fixtureRepo();
    const output = join(await temporaryDirectory("cruxomni-evidence-gate-output-"), "release");
    await exportFixture(root, output);
    const qualification = await qualificationFor(output, root, true);
    const originalBytes = await readFile(qualification.path);
    const receipt = JSON.parse(originalBytes.toString("utf8")) as { targets: Array<{ id: string; evidenceRef: string }> };

    receipt.targets[0]!.id = "arbitrary-linux-target";
    await writeFile(qualification.path, JSON.stringify(receipt));
    await expect(createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: qualification.path })).rejects.toThrow("eight supported target IDs exactly once");

    await writeFile(qualification.path, originalBytes);
    const evidencePath = join(dirname(qualification.path), receipt.targets[0]!.evidenceRef);
    await writeFile(evidencePath, "tampered target evidence\n");
    await expect(createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: qualification.path })).rejects.toThrow("evidence hash does not match its file");
  });

  it("rejects portable input and observation tampering even when target evidence is rehashed", async () => {
    const root = await fixtureRepo();
    const output = join(await temporaryDirectory("cruxomni-portable-input-gate-"), "release");
    await exportFixture(root, output);
    const cases: Array<{ mutate: (evidence: Record<string, unknown>) => void; error: string }> = [
      { mutate: evidence => { delete evidence.regressionSmoke; }, error: "regression smoke evidence must be an object" },
      { mutate: evidence => { (evidence.regressionSmoke as Record<string, unknown>).hostVersion = "19.4.4"; }, error: "regression smoke output is not bound" },
      { mutate: evidence => { delete evidence.auxiliary; }, error: "auxiliary extraction must be an object" },
      { mutate: evidence => { (evidence.auxiliary as Record<string, unknown>).archiveSha256 = hashB; }, error: "auxiliary extraction identity" },
      { mutate: evidence => { (evidence.auxiliary as Record<string, unknown>).inventorySha256 = hashB; }, error: "different auxiliary inventory" },
      { mutate: evidence => { evidence.sourceArchiveSha256 = hashB; }, error: "source identity mismatch" },
      { mutate: evidence => { delete evidence.sourceDerivationSha256; }, error: "source identity mismatch" },
      { mutate: evidence => { evidence.sourceTreeSha256 = hashB; }, error: "source identity mismatch" },
      { mutate: evidence => { evidence.id = "windows-arm64"; }, error: "does not match target, source, status, and archive identity" },
      { mutate: evidence => {
        const smoke = evidence.smoke as Record<string, unknown>;
        const output = JSON.parse(String(smoke.output)) as Record<string, unknown>;
        delete output.concurrency;
        smoke.output = JSON.stringify(output);
        smoke.outputSha256 = createHash("sha256").update(String(smoke.output)).digest("hex");
      }, error: "portable pinned concurrency evidence" },
      { mutate: evidence => {
        const smoke = evidence.smoke as Record<string, unknown>;
        const output = JSON.parse(String(smoke.output)) as { concurrency: Record<string, unknown> };
        output.concurrency.fixtureInputSha256 = hashB;
        smoke.output = JSON.stringify(output);
        smoke.outputSha256 = createHash("sha256").update(String(smoke.output)).digest("hex");
      }, error: "fixture input digest mismatch" },
    ];
    for (const scenario of cases) {
      const qualification = await qualificationFor(output, root, true);
      const receipt = JSON.parse(await readFile(qualification.path, "utf8")) as { targets: Array<{ evidenceRef: string; evidenceSha256: string }> };
      const target = receipt.targets[0]!;
      const evidencePath = join(dirname(qualification.path), target.evidenceRef);
      const evidence = JSON.parse(await readFile(evidencePath, "utf8")) as Record<string, unknown>;
      scenario.mutate(evidence);
      const bytes = Buffer.from(JSON.stringify(evidence));
      await writeFile(evidencePath, bytes);
      target.evidenceSha256 = createHash("sha256").update(bytes).digest("hex");
      await writeFile(qualification.path, JSON.stringify(receipt));
      await expect(createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: qualification.path })).rejects.toThrow(scenario.error);
    }
  });

  it("requires musl runtime inventory evidence in the standalone release gate", async () => {
    const root = await fixtureRepo();
    const output = join(await temporaryDirectory("cruxomni-musl-runtime-gate-output-"), "release");
    await exportFixture(root, output);
    const qualification = await qualificationFor(output, root, true);
    const receipt = JSON.parse(await readFile(qualification.path, "utf8")) as { targets: Array<{ id: string; evidenceRef: string; evidenceSha256: string }> };
    const target = receipt.targets.find(item => item.id === "linux-x64-musl")!;
    const evidencePath = join(dirname(qualification.path), target.evidenceRef);
    const evidence = JSON.parse(await readFile(evidencePath, "utf8")) as { runtime?: Record<string, unknown> };
    delete evidence.runtime;
    const evidenceBytes = Buffer.from(JSON.stringify(evidence));
    await writeFile(evidencePath, evidenceBytes);
    target.evidenceSha256 = createHash("sha256").update(evidenceBytes).digest("hex");
    await writeFile(qualification.path, JSON.stringify(receipt));
    await expect(createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: qualification.path })).rejects.toThrow("musl runtime evidence must be an object");

    const refreshed = await qualificationFor(output, root, true);
    const secondReceipt = JSON.parse(await readFile(refreshed.path, "utf8")) as { targets: Array<{ id: string; evidenceRef: string; evidenceSha256: string }> };
    const secondTarget = secondReceipt.targets.find(item => item.id === "linux-arm64-musl")!;
    const secondEvidencePath = join(dirname(refreshed.path), secondTarget.evidenceRef);
    const secondEvidence = JSON.parse(await readFile(secondEvidencePath, "utf8")) as { runtime: Record<string, unknown> };
    secondEvidence.runtime.archiveSha256 = hashB;
    const secondBytes = Buffer.from(JSON.stringify(secondEvidence));
    await writeFile(secondEvidencePath, secondBytes);
    secondTarget.evidenceSha256 = createHash("sha256").update(secondBytes).digest("hex");
    await writeFile(refreshed.path, JSON.stringify(secondReceipt));
    await expect(createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: refreshed.path })).rejects.toThrow("not bound to the reviewed native offline build");
  });

  it("requires the named qualification producer and complete native smoke evidence", async () => {
    const missingProducerRoot = await fixtureRepo({ missingQualificationWorkflow: true });
    const missingProducerOutput = join(await temporaryDirectory("cruxomni-no-producer-output-"), "release");
    await exportFixture(missingProducerRoot, missingProducerOutput);
    const missingProducerReceipt = await qualificationFor(missingProducerOutput, missingProducerRoot, true);
    await expect(createReleaseApprovalReceipt({ root: missingProducerRoot, releaseDirectory: missingProducerOutput, qualificationPath: missingProducerReceipt.path })).rejects.toThrow("required qualification producer workflow .github/workflows/qualification.yml is missing");

    const root = await fixtureRepo();
    const output = join(await temporaryDirectory("cruxomni-incomplete-smoke-output-"), "release");
    await exportFixture(root, output);
    const qualification = await qualificationFor(output, root, true);
    const receipt = JSON.parse(await readFile(qualification.path, "utf8")) as { targets: Array<{ evidenceRef: string; evidenceSha256: string }> };
    const evidencePath = join(dirname(qualification.path), receipt.targets[0]!.evidenceRef);
    const evidence = JSON.parse(await readFile(evidencePath, "utf8")) as { smoke: Record<string, unknown> };
    delete evidence.smoke.output;
    const evidenceBytes = Buffer.from(JSON.stringify(evidence));
    await writeFile(evidencePath, evidenceBytes);
    receipt.targets[0]!.evidenceSha256 = createHash("sha256").update(evidenceBytes).digest("hex");
    await writeFile(qualification.path, JSON.stringify(receipt));
    await expect(createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: qualification.path })).rejects.toThrow("smoke output must be a non-empty string");
  });

  it("blocks release approval when a digested native target omits or miscounts administration I/O", async () => {
    const root = await fixtureRepo();
    const output = join(await temporaryDirectory("cruxomni-admin-smoke-gate-output-"), "release");
    await exportFixture(root, output);
    const qualification = await qualificationFor(output, root, true);
    const receipt = JSON.parse(await readFile(qualification.path, "utf8")) as { targets: Array<{ evidenceRef: string; evidenceSha256: string }> };
    const target = receipt.targets[0]!;
    const evidencePath = join(dirname(qualification.path), target.evidenceRef);
    const evidence = JSON.parse(await readFile(evidencePath, "utf8")) as {
      smoke: { output: string; outputSha256: string; checks: Array<{ id: string; output: string; outputSha256: string }> };
    };
    const smoke = JSON.parse(evidence.smoke.output) as { native: { administration?: Record<string, unknown> }; [key: string]: unknown };
    const validAdministration = structuredClone(smoke.native.administration)!;
    const writeEvidence = async (): Promise<void> => {
      evidence.smoke.output = JSON.stringify(smoke);
      evidence.smoke.outputSha256 = createHash("sha256").update(evidence.smoke.output).digest("hex");
      const check = evidence.smoke.checks.find(item => item.id === "package-smoke")!;
      check.output = JSON.stringify({
        status: smoke.status, platform: smoke.platform, host: smoke.host, upstream: smoke.upstream,
        fixture: smoke.fixture, concurrency: smoke.concurrency, native: smoke.native, pluginLifecycle: smoke.pluginLifecycle,
      });
      check.outputSha256 = createHash("sha256").update(check.output).digest("hex");
      const bytes = Buffer.from(JSON.stringify(evidence));
      await writeFile(evidencePath, bytes);
      target.evidenceSha256 = createHash("sha256").update(bytes).digest("hex");
      await writeFile(qualification.path, JSON.stringify(receipt));
    };
    delete smoke.native.administration;
    await writeEvidence();
    await expect(createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: qualification.path }))
      .rejects.toThrow("native administration I/O evidence");
    smoke.native.administration = { ...validAdministration, mutationRequests: 2 };
    await writeEvidence();
    await expect(createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: qualification.path }))
      .rejects.toThrow("unknown-outcome administration I/O");
    smoke.native.administration = { ...validAdministration, confirmedApplies: 2 };
    await writeEvidence();
    await expect(createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: qualification.path }))
      .rejects.toThrow("unknown-outcome administration I/O");
    smoke.native.administration = { ...validAdministration, durability: "verified" };
    await writeEvidence();
    await expect(createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: qualification.path }))
      .rejects.toThrow("unknown-outcome administration I/O");
    smoke.native.administration = { ...validAdministration, unknownOutcomes: 1 };
    await writeEvidence();
    await expect(createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: qualification.path }))
      .rejects.toThrow("unknown-outcome administration I/O");
  });

  it("accepts only the named qualification run with all eight completed native jobs", () => {
    const metadata = qualificationRunMetadata();
    expect(verifyQualificationRunMetadata(metadata)).toMatchObject({
      workflowPath: ".github/workflows/qualification.yml",
      workflowName: "release-qualification",
      targets: 8,
    });

    expect(() => verifyQualificationRunMetadata({
      ...metadata,
      run: { ...metadata.run, name: "unrelated-workflow" },
    })).toThrow("successful release-qualification workflow");

    const failedJobs = structuredClone(metadata.jobs);
    failedJobs.jobs[0]!.conclusion = "failure";
    expect(() => verifyQualificationRunMetadata({ ...metadata, jobs: failedJobs })).toThrow("successful native target job");

    const incompleteJobs = structuredClone(metadata.jobs);
    incompleteJobs.total_count++;
    expect(() => verifyQualificationRunMetadata({ ...metadata, jobs: incompleteJobs })).toThrow("jobs response is incomplete");

    const uncountedJobs = structuredClone(metadata.jobs);
    delete (uncountedJobs as { total_count?: number }).total_count;
    expect(() => verifyQualificationRunMetadata({ ...metadata, jobs: uncountedJobs })).toThrow("jobs response is incomplete");
  });

  it("rejects unsupported release eligibility schema versions", async () => {
    const root = await fixtureRepo({ eligibilitySchemaVersion: 2 });
    const output = join(await temporaryDirectory("cruxomni-eligibility-version-"), "release");
    await exportFixture(root, output);
    const qualification = await qualificationFor(output, root, true);
    await expect(createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: qualification.path })).rejects.toThrow("release eligibility contract identity is invalid");
  });

  it("rejects a derived eligibility binding for a different effective tree", async () => {
    const root = await fixtureRepo({ derivedMismatch: true });
    const output = join(await temporaryDirectory("cruxomni-derived-gate-"), "release");
    await exportFixture(root, output);
    const qualification = await qualificationFor(output, root, true);
    await expect(createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: qualification.path })).rejects.toThrow("qualification effective source mismatch");
  });

  it("blocks a short eligibility subset when any invokable source operation is missing evidence", async () => {
    const root = await fixtureRepo({ secondInvokable: true });
    const output = join(await temporaryDirectory("cruxomni-incomplete-gate-"), "release");
    await exportFixture(root, output);
    const qualification = await qualificationFor(output, root, true);
    await expect(createReleaseApprovalReceipt({ root, releaseDirectory: output, qualificationPath: qualification.path })).rejects.toThrow("1 applicable operations remain unqualified");
  });
});


it("release scan exempts only the exact reviewed upstream dashboard receipt", async () => {
  const digest = "55e1e92f1eb43fe263a9aca734345fedda4d9508a391fb2cee91c059e30e700e";
  const path = `provenance/qualification/settings-read-native-${digest}.json`;
  const bytes = await readFile(join(import.meta.dir, "..", path));
  expect(releaseContentRejected(path, bytes)).toBe(false);
  expect(releaseContentRejected("other.json", bytes)).toBe(true);
  expect(releaseContentRejected(path, Buffer.concat([bytes, Buffer.from(" ")]))).toBe(true);
  const privatePath = ["", "home", "private-user", "secret"].join("/");
  const privateKeyHeader = ["-----BEGIN", "PRIVATE KEY-----"].join(" ");
  const unreviewedSource = ["src", "app", "(dashboard)", "home", "private.tsx"].join("/");
  for (const value of [
    privatePath, `prefix${privatePath}`, `/tmp/prefix${privatePath}`,
    ["", "Users", "private-user", "secret"].join("/"), privateKeyHeader, `sk-${"a".repeat(20)}`,
    JSON.stringify({ sourceIdentity: { sourceFilesSha256: { [unreviewedSource]: "a".repeat(64) } } }),
  ]) expect(releaseContentRejected(path, Buffer.from(value))).toBe(true);
});


it("release scan admits the synthetic invalid model ID only in its original test", async () => {
  const path = "test/discovery-catalog-source.test.ts";
  const bytes = await readFile(join(import.meta.dir, "..", path));
  expect(releaseContentRejected(path, bytes)).toBe(false);
  expect(releaseContentRejected("copy.ts", bytes)).toBe(true);
  expect(releaseContentRejected(path, Buffer.concat([bytes, Buffer.from("\n")]))).toBe(true);
});

it("release scan admits only exact reviewed native receipts", async () => {
  for (const [kind, digest] of [
    ["catalog-query-native", "499d36cef541a2acab94b6562647190bd6baeff1d8871541eb7b73ddd8c684e8"],
    ["catalog-refresh-native", "0222f4037d45f51696f4c71950c45556ad98cc5542495df1c32d61e90da12efb"],
    ["catalog-four-native", "f45eeb789036313e22141d55ec2fcd8aea283cf4dba6d93f6ecf4497c7a2dd83"],
    ["provider-inference-native", "51ae5ac0fe0479deabe159f9887bc8834485e4e4b2bc422569d683c05f6b490f"],
    ["provider-inference-native", "aedcc4707c690ca704e20da60b6fc066eaacb7ad78b22d3d27565f10f7f060d8"],
    ["settings-cluster-native", "26a3d15f3db14a535895db98381aba709a2e4983067a42ded45b56f91c9ad4cf"],
    ["settings-cluster-native", "2cea8ff154b928c31ded8af10d26e6e8e571a53d58476e5c0580d54fff985bcb"],
    ["settings-cluster-native", "630eb8c3e99315ae004adf246e0572910e845f049a947fe767ba9733aae5cbde"],
    ["compression-combos-native", "58cdac7eb78695d090336310f72162d0045ac34f31166666418404c097c29b6a"],
    ["compression-combos-native", "2204131e65e9ea95e77227a21b493fee96e58115cfd79f0b0cbea2e0b08c4a34"],
    ["service-status-native", "307ca9691029cab01acc9b77b48ca5b85b00852603739353e6502bf1ea207b21"],
    ["service-status-native", "30ea46497c9680b28bcbe1ea338076043d316f8f45e3b015040d081e4b711ce2"],
    ["service-toggles-native", "8e4dd9e49ba4b12c071bfe8cce2b0beed725b6036a9e794b99f32bd2a7a4e981"],
    ["service-toggles-native", "efe8af3ff6b2f387d0033be17064ef27e9635971facd1cb54d3ee0c5439049e8"],
    ["health-head-native", "0f5ea6b31758772b6ab3d151ee783ce2c245cc8c36a1d4c667ca554434933d51"],
    ["health-head-native", "fbc5a83520842513519c3d6c58491f0165d291bd86b1d69d87b7b1c8375a7786"],
    ["combo-export-native", "0e232344943a20c7ee99d0c992ba66d47aaf92f03ed3477787afca8bf83c3e2e"],
    ["combo-export-native", "a1aaa5615093fa38925f0ccc8df67526e34556b06845df4801a9aceb44d06e96"],
    ["combo-projection-native", "53f12f2b47c6f4e0e5c00c5567b4b1ead1563a56b5abc8703d9b56d79097027c"],
    ["combo-projection-native", "7f87a84623d1ea9f16a15c9c2e8fd31f120d4d9fe3056771f89a55293e813d5c"],
    ["combo-projection-native", "99ef2d634e8346e0ef227be578d02376ede4ddd7b9490c8f41c8d1ca289f435a"],
    ["combo-projection-native", "4103f0b33b2f5503eb0031c82f2b83644e727b321067709db566b109a6be3eb9"],
    ["combo-projection-native", "185234d70aa8ff1eab426c9a84fd84be9e4c7cd3ad754852dd0009041e3856ab"],
    ["combo-projection-native", "c33d56180fea59abfc461e671f9b9d74f11b239fb2c5ebe04208d8ed18fb1e31"],
    ["combo-projection-native", "ef8ff713bc15a472e27e84dc9b4e9ee2eda5887103f0b7a893777c05e453a9cc"],
    ["vscode-catalog-native", "2bf626c3ba25161f39ce6ffd2389a4cecafb519d5a8f580e00f95e4055a3aac8"],
    ["specialty-five-native", "d5b116400a6f09a26048f49a9138b0f9991afd4b93976c8f1c053feff3e7f52d"],
    ["specialty-five-native", "947872ba109a22b2173aac28f99a516e1187eb84143c27390266136afc1d7dd7"],
    ["discovery-native", "f2e6f8ed658f5d346cce48c10f17dae69699df8bf83243ff35f076f5ad82b8bb"],
    ["v1-catalog-native", "f97505c43cefb21ba1985c0ac5bd20bbbb7d158bc18a52adde9a09016b157b44"],
    ["v1-catalog-native", "cbf21fb794d1184956a64d6e41827f9193cd279bff1cdc173e93032fb5c32f2d"],
    ["usage-models-direct-native", "2c67ebec038c3debf484444b57c10ea4a94d01240b5d7111e1edac47db81aa22"],
    ["sqlite-read-native", "1a42ed417bebfce6d7050a9eb4f5a65ebe2ccfea0e83450919c4bc45cf38a07a"],
    ["sqlite-read-native", "a2a12f8b1c45a98759b615b95fd29afccb26b06c4926e4ecd641a9ac4c8a76f0"],
    ["usage-models-direct-native", "31e8b219ac9a44850f1e2d4f04550a6619f99cc724e51e32a880dff846867fba"],
    ["key-template-native", "db27e8a81b974fa8b2891ad56c0d769a64d1819c5701dd6fdede008183bb2164"],
    ["key-template-native", "7c09ab07d1b8d2dec3954236b01b05e834a9b907e7e9526596c12577cf2d75d4"],
    ["settings-read-native", "ebe4795a104c6567070a46d4584329db93701ca44ad228a47f9a18e7c4b91b11"],
    ["settings-read-native", "d2a95bf28b5bdbef1b18d59e5be5af693edba4890c1f20c21c13f05c9eeb82b1"],
    ["management-read-native", "b5b4a1390285ca6ce9c2eb6b5c49d3eccd036d608d196835dd347ef61b11c169"],
    ["management-read-native", "643b61733ce7fd2ff7fe2deed3290ecbf1b2abfa241c2e4be895baea5255e368"],
    ["management-read-native", "ed9c2f633927f244445068bafbbbabf57fb709619cf05394081d4fa840b7e710"],
    ["stored-usage-direct-native", "57cad4731cc77a4ba15d45f82eb7e1375b4ac16948ff97eb3c8e8c6d29cc1475"],
    ["stored-usage-direct-native", "aa428696df29db6d911bd51836f9418f1d230fd34cca4c83e9e7f9a36b586456"],
    ["stored-usage-direct-native", "8f684e37a58b209aafa5bb311503a3d7969edba9c6ce127a9d5012735da104db"],
  ] as const) {
    const path = `provenance/qualification/${kind}-${digest}.json`, bytes = await readFile(join(import.meta.dir, "..", path));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(digest);
    expect(releaseContentRejected(path, bytes)).toBe(false);
    expect(releaseContentRejected("other.json", bytes)).toBe(true);
    expect(releaseContentRejected(path, Buffer.concat([bytes, Buffer.from(" ")]))).toBe(true);
    if (kind === "service-toggles-native") {
      const receipt = JSON.parse(bytes.toString()), prior = JSON.parse((await readFile(join(import.meta.dir, "../provenance/qualification/v1-catalog-native-f97505c43cefb21ba1985c0ac5bd20bbbb7d158bc18a52adde9a09016b157b44.json"))).toString());
      const sources = receipt.sourceIdentity.sourceFilesSha256 as Record<string, string>, baseline = prior.sourceIdentity.sourceFilesSha256 as Record<string, string>;
      const dashboard = Object.keys(sources).filter(key => key.startsWith("src/app/(dashboard)/home/"));
      expect(dashboard).toHaveLength(10);
      for (const key of dashboard) expect(sources[key]).toBe(baseline[key]);
      receipt.privatePath = ["", "home", "fixture-user", "secret"].join("/");
      expect(releaseContentRejected(path, Buffer.from(JSON.stringify(receipt)))).toBe(true);
    }
  }
});
