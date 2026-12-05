/** Inspect exact qualification reuse or select changed local tests without approving publication. */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateSmokeEvidence, verifyQualificationRunMetadata } from "./release-gate.ts";
import { createTestCaseSourceHasher } from "./generate-contracts.ts";
import { validatePortableQualificationInputs, validateProviderQualification, requiresProviderQualification } from "./qualify-release.ts";
import { isMuslTarget, validateMuslRuntimeEvidence } from "./musl-runtime.ts";
import { GITHUB_REPOSITORY, PACKAGE_NAME } from "../src/identity.ts";

const targets = ["linux-x64-glibc", "linux-arm64-glibc", "linux-x64-musl", "linux-arm64-musl", "darwin-x64", "darwin-arm64", "windows-x64", "windows-arm64"];
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const fail = (message: string): never => { throw new Error(message); };
const obj = (value: any): Record<string, any> => value && typeof value === "object" && !Array.isArray(value) ? value : fail("invalid object");

type TestSourceHasher = { hash(testId: string): string };
type ChangedTestGroup = { testId: string; currentCaseSha256: string; operations: string[]; command: string };

/** Compare each qualified operation with the same source-closure hasher as the release gate. */
export function summarizeChangedTests(inventory: unknown, hasher: TestSourceHasher = createTestCaseSourceHasher()) {
  if (!inventory || typeof inventory !== "object" || Array.isArray(inventory)) throw new Error("invalid eligibility inventory");
  const document = inventory as Record<string, unknown>;
  if (document.schemaVersion !== 3 || document.recordKind !== "omniroute-release-eligibility" || !Array.isArray(document.operations) || !document.operations.length) throw new Error("invalid eligibility inventory");
  const hashes = new Map<string, string>();
  const changed = new Map<string, ChangedTestGroup>();
  const seen = new Set<string>();
  let unchangedOperations = 0;
  for (const value of document.operations) {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid eligibility operation");
    const operation = value as Record<string, unknown>;
    if (operation.status !== "verified" || typeof operation.operationId !== "string" || !operation.operationId || seen.has(operation.operationId)) throw new Error("invalid eligibility operation");
    seen.add(operation.operationId);
    if (!operation.test || typeof operation.test !== "object" || Array.isArray(operation.test)) throw new Error("invalid eligibility test");
    const test = operation.test as Record<string, unknown>;
    if (typeof test.id !== "string" || !test.id.startsWith("test/") || typeof test.caseSha256 !== "string" || !/^[a-f0-9]{64}$/.test(test.caseSha256)) throw new Error("invalid eligibility test");
    let current = hashes.get(test.id);
    if (current === undefined) {
      current = hasher.hash(test.id);
      if (!/^[a-f0-9]{64}$/.test(current)) throw new Error("invalid test source hash");
      hashes.set(test.id, current);
    }
    if (current === test.caseSha256) {
      unchangedOperations++;
      continue;
    }
    let group = changed.get(test.id);
    if (!group) {
      const quoted = `'${test.id.replaceAll("'", "'\\''")}'`;
      group = { testId: test.id, currentCaseSha256: current, operations: [], command: `bun test ${quoted} --max-concurrency=1` };
      changed.set(test.id, group);
    }
    group.operations.push(operation.operationId);
  }
  const tests = [...changed.values()].sort((a, b) => a.testId < b.testId ? -1 : a.testId > b.testId ? 1 : 0);
  for (const group of tests) group.operations.sort();
  return {
    mode: "changed-tests",
    qualifiedOperations: document.operations.length,
    distinctTestFiles: hashes.size,
    changedOperations: document.operations.length - unchangedOperations,
    unchangedOperations,
    changedTestFiles: tests.length,
    tests,
    limitation: "Selection is informational; final release qualification requires all existing checks and fresh evidence.",
  };
}

export function validateQualificationIdentity(run: any, jobs: any, repository: string, runId: string, revision: string, ref: string): void {
  if (run.run_attempt !== 1) fail("qualification reuse only supports first-attempt runs");
  verifyQualificationRunMetadata({ run, jobs, repository, runId, sourceRevision: revision });
  if (run.head_branch !== ref) fail("run ref differs from requested ref");
  for (const name of ["aggregate-qualified-targets"]) {
    const matches = jobs.jobs.filter((job: any) => job.name === name);
    if (matches.length !== 1 || String(matches[0].run_id) !== runId || matches[0].status !== "completed" || matches[0].conclusion !== "success" || (matches[0].head_sha !== undefined && matches[0].head_sha !== revision)) fail(`missing successful ${name} job`);
  }
}

export async function validateReceipt(manifestValue: any, receiptValue: any, expected: { repository: string; runId: string; revision: string; workflowHash: string; destination: string }, read: (path: string) => Buffer): Promise<void> {
  const manifest = obj(manifestValue), receipt = obj(receiptValue), producer = obj(receipt.producer);
  if (manifest.schemaVersion !== 1 || manifest.package !== PACKAGE_NAME || manifest.sourceRevision !== expected.revision || manifest.publication?.status !== "prepared" || manifest.publication?.target !== expected.destination || typeof manifest.version !== "string" || !Array.isArray(manifest.artifacts)) fail("release manifest identity mismatch");
  if (receipt.schemaVersion !== 1 || receipt.release?.sourceRevision !== expected.revision || receipt.release?.version !== manifest.version || producer.repository !== expected.repository || producer.runId !== expected.runId || producer.workflowPath !== ".github/workflows/qualification.yml" || producer.workflowName !== "release-qualification" || producer.workflowSha256 !== expected.workflowHash) fail("qualification receipt identity mismatch");
  const seen = new Set<string>(); let archiveCount = 0; let packageName = "";
  for (const item of manifest.artifacts) {
    if (!item || typeof item.name !== "string" || !/^[A-Za-z0-9._-]+$/.test(item.name) || seen.has(item.name) || !/^[a-f0-9]{64}$/.test(item.sha256) || sha(read(`release/${item.name}`)) !== item.sha256) fail("manifest artifact mismatch");
    seen.add(item.name);
    if (item.name.endsWith(".tgz")) { archiveCount++; packageName = item.name; if (item.sha256 !== receipt.packageArchiveSha256) fail("package archive mismatch"); }
  }
  if (archiveCount !== 1 || !Array.isArray(receipt.targets) || receipt.targets.length !== targets.length) fail("qualification target or archive count mismatch");
  const targetSet = new Set<string>(); let inventory: string | undefined;
  for (const target of receipt.targets) {
    if (!target || !targets.includes(target.id) || targetSet.has(target.id) || target.status !== "passed" || target.version !== manifest.version || target.sourceRevision !== expected.revision || target.archiveSha256 !== receipt.packageArchiveSha256 || target.evidenceRef !== `evidence/${target.id}.json` || !/^[a-f0-9]{64}$/.test(target.evidenceSha256) || sha(read(`qualification/${target.evidenceRef}`)) !== target.evidenceSha256) fail("target evidence mismatch");
    const evidence = obj(JSON.parse(read(`qualification/${target.evidenceRef}`).toString()));
    if (evidence.schemaVersion !== 1 || evidence.recordKind !== "omniroute-target-qualification" || evidence.id !== target.id || evidence.status !== "passed" || evidence.version !== manifest.version || evidence.sourceRevision !== expected.revision || evidence.archiveSha256 !== receipt.packageArchiveSha256 || evidence.producer?.repository !== expected.repository || evidence.producer?.runId !== expected.runId || evidence.producer?.workflowSha256 !== expected.workflowHash || evidence.producer?.workflowPath !== producer.workflowPath || evidence.producer?.workflowName !== producer.workflowName || evidence.producer?.jobName !== target.id) fail("target evidence identity mismatch");
    validateProviderQualification(evidence, target.id, receipt.packageArchiveSha256, requiresProviderQualification(manifest.version));
    const actualInventory = validatePortableQualificationInputs(evidence, target.id);
    if (inventory !== undefined && actualInventory !== inventory) fail("target auxiliary inventory mismatch");
    inventory = actualInventory;
    if (isMuslTarget(target.id)) await validateMuslRuntimeEvidence(evidence.runtime, target.id, receipt.packageArchiveSha256, expected.revision);
    else if (evidence.runtime !== undefined) fail("unexpected musl runtime evidence");
    validateSmokeEvidence(evidence, target.id, { name: packageName, sha256: receipt.packageArchiveSha256 });
    targetSet.add(target.id);
  }
}

function command(name: string, args: string[], cwd?: string): Buffer { return execFileSync(name, args, { cwd, encoding: "buffer", maxBuffer: 100_000_000, timeout: 120_000, stdio: ["ignore", "pipe", "pipe"] }); }
function json(args: string[]): any { return JSON.parse(command("gh", ["api", ...args]).toString()); }

async function checkRun(repository: string, ref: string, revision: string, destination: string, runId: string, run: any) {
  if (String(run.id) !== runId || run.repository?.full_name !== repository || run.head_sha !== revision || run.head_branch !== ref || run.path !== ".github/workflows/qualification.yml" || run.name !== "release-qualification" || run.event !== "workflow_dispatch") fail("run identity mismatch");
  if (run.status !== "completed" || run.conclusion !== "success") fail("run has no completed successful qualification");
  const jobs = json([`repos/${repository}/actions/runs/${runId}/jobs?per_page=100`]);
  validateQualificationIdentity(run, jobs, repository, runId, revision, ref);
  const sig = Bun.spawnSync(["git", "verify-commit", "--raw", revision], { stdout: "pipe", stderr: "pipe" });
  if (sig.exitCode !== 0 || !sig.stderr.toString().includes("[GNUPG:] VALIDSIG AF7968466B5B39C5E928FEFE716342D3EFBA5522 ")) fail("commit is not signed by the required key");
  const workflowHash = sha(command("git", ["show", `${revision}:.github/workflows/qualification.yml`]));
  const metadata = json([`repos/${repository}/actions/runs/${runId}/artifacts?per_page=100`]);
  if (!Array.isArray(metadata.artifacts) || metadata.total_count !== metadata.artifacts.length) fail("incomplete artifact metadata");
  const temp = mkdtempSync(join(tmpdir(), "omp-qualification-"));
  try {
    for (const [name, dir] of [["cruxomni-release-input", "release"], ["cruxomni-release-qualification", "qualification"]] as const) {
      const found = metadata.artifacts.filter((item: any) => item.name === name && item.expired === false && String(item.workflow_run?.id) === runId && item.workflow_run?.head_sha === revision);
      if (found.length !== 1 || !Number.isSafeInteger(found[0].id) || !/^sha256:[a-f0-9]{64}$/.test(found[0].digest) || found[0].size_in_bytes > 80_000_000) fail(`invalid ${name} artifact metadata`);
      const archive = command("gh", ["api", `repos/${repository}/actions/artifacts/${found[0].id}/zip`]);
      if (`sha256:${sha(archive)}` !== found[0].digest) fail(`artifact digest mismatch: ${name}`);
      const zip = join(temp, `${dir}.zip`); writeFileSync(zip, archive); command("python3", [join(import.meta.dir, "qualify-update-extract.py"), zip, join(temp, dir)]);
    }
    const read = (path: string) => readFileSync(join(temp, path));
    const manifest = JSON.parse(read("release/release-manifest.json").toString());
    const receipt = JSON.parse(read("qualification/qualification-receipt.json").toString());
    await validateReceipt(manifest, receipt, { repository, runId, revision, workflowHash, destination }, read);
    console.log(JSON.stringify({ status: "qualified-platforms", repository, ref, revision, destination, runId, workflowSha256: workflowHash, manifestSha256: sha(read("release/release-manifest.json")), receiptSha256: sha(read("qualification/qualification-receipt.json")), packageArchiveSha256: receipt.packageArchiveSha256, targets: targets.length, publicationApproval: false }));
  } finally { rmSync(temp, { recursive: true, force: true }); }
}
async function main(args: string[]) {
  if (args.includes("--changed-tests")) {
    if (args.length !== 1) fail("--changed-tests cannot be combined with qualification reuse options");
    const inventory = JSON.parse(readFileSync(new URL("../contracts/release-eligibility.json", import.meta.url), "utf8"));
    console.log(JSON.stringify(summarizeChangedTests(inventory)));
    return;
  }
  let repository = GITHUB_REPOSITORY, ref = command("git", ["branch", "--show-current"]).toString().trim();
  let revision = command("git", ["rev-parse", "HEAD"]).toString().trim(), destination = "github-only", runId = "";
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i], value = args[i + 1] ?? fail("usage: bun scripts/qualify-update.ts [--repo owner/repo] [--ref branch] [--revision sha] [--destination github-only|github-and-npm] [--run-id id]");
    switch (key) {
      case "--repo": repository = value; break;
      case "--ref": ref = value; break;
      case "--revision": revision = value; break;
      case "--destination": destination = value; break;
      case "--run-id": runId = value; break;
      default: fail(`unknown option: ${key}`);
    }
  }
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository) || !/^[A-Za-z0-9._/-]+$/.test(ref) || ref.startsWith("-") || !/^[a-f0-9]{40}$/.test(revision) || !["github-only", "github-and-npm"].includes(destination) || (runId && !/^[1-9][0-9]{0,18}$/.test(runId))) fail("invalid arguments");
  if (runId) {
    const run = json([`repos/${repository}/actions/runs/${runId}`]);
    await checkRun(repository, ref, revision, destination, runId, run);
    return;
  }
  const listing = json([`repos/${repository}/actions/workflows/qualification.yml/runs?head_sha=${revision}&per_page=100`]);
  if (!Array.isArray(listing.workflow_runs) || listing.total_count !== listing.workflow_runs.length) fail("incomplete run listing; specify --run-id to inspect a known run");
  const candidates = listing.workflow_runs.filter((run: any) => run.head_sha === revision && run.head_branch === ref && run.event === "workflow_dispatch" && run.path === ".github/workflows/qualification.yml" && run.name === "release-qualification");
  for (const candidate of candidates.filter((run: any) => run.status === "completed" && run.conclusion === "success")) {
    try {
      const id = String(candidate.id);
      const run = json([`repos/${repository}/actions/runs/${id}`]);
      await checkRun(repository, ref, revision, destination, id, run);
      return;
    } catch (error: any) { console.error(`Run ${candidate.id} cannot be reused: ${error.message}`); }
  }
  const pending = candidates.filter((run: any) => run.status !== "completed").map((run: any) => String(run.id));
  if (pending.length) fail(`Unverified in-flight candidate(s): ${pending.join(", ")}; dispatch inputs cannot be inferred. Do not dispatch or retry without reconciliation.`);
  fail("No reusable exact qualification found; no workflow was dispatched.");
}
if (import.meta.main) main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
