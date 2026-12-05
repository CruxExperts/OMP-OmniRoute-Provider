import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { validateQualificationIdentity, validateReceipt } from "../scripts/qualify-update.ts";

const ids = ["linux-x64-glibc", "linux-arm64-glibc", "linux-x64-musl", "linux-arm64-musl", "darwin-x64", "darwin-arm64", "windows-x64", "windows-arm64"];
const revision = "a".repeat(40), repository = "owner/repo", runId = "123", workflowHash = "b".repeat(64);
const hash = (value: Buffer) => createHash("sha256").update(value).digest("hex");
const run = { id: 123, repository: { full_name: repository }, head_sha: revision, head_branch: "main", path: ".github/workflows/qualification.yml", name: "release-qualification", event: "workflow_dispatch", run_attempt: 1, status: "completed", conclusion: "success" };
const jobs = { total_count: 10, jobs: [...ids, "prepare-reviewed-package", "aggregate-qualified-targets"].map(name => ({ name, run_id: 123, head_sha: revision, status: "completed", conclusion: "success" })) };
const files = new Map<string, Buffer>([["release/package.tgz", Buffer.from("package")], ...ids.map(id => [`qualification/evidence/${id}.json`, Buffer.from(JSON.stringify({ schemaVersion: 1, recordKind: "omniroute-target-qualification", id, status: "passed", version: "1.0.0", sourceRevision: revision, archiveSha256: hash(Buffer.from("package")), producer: { repository, runId, workflowPath: ".github/workflows/qualification.yml", workflowName: "release-qualification", workflowSha256: workflowHash, jobName: id } }))] as [string, Buffer])]);
const read = (path: string) => { const value = files.get(path); if (!value) throw new Error("missing file"); return value; };
const archive = hash(read("release/package.tgz"));
const manifest = { schemaVersion: 1, package: "@cruxexperts/cruxomni-omp-client", sourceRevision: revision, version: "1.0.0", publication: { status: "prepared", target: "github-only" }, artifacts: [{ name: "package.tgz", sha256: archive }] };
const receipt = { schemaVersion: 1, release: { sourceRevision: revision, version: "1.0.0" }, producer: { repository, runId, workflowPath: ".github/workflows/qualification.yml", workflowName: "release-qualification", workflowSha256: workflowHash }, packageArchiveSha256: archive, targets: ids.map(id => ({ id, status: "passed", version: "1.0.0", sourceRevision: revision, archiveSha256: archive, evidenceRef: `evidence/${id}.json`, evidenceSha256: hash(read(`qualification/evidence/${id}.json`)) })) };
const expected = { repository, runId, revision, workflowHash, destination: "github-only" };

describe("qualification reuse", () => {
  test("requires the exact successful run, all native jobs and aggregate", () => {
    expect(() => validateQualificationIdentity(run, jobs, repository, runId, revision, "main")).not.toThrow();
    const combined = { total_count: 9, jobs: jobs.jobs.filter(job => job.name !== "prepare-reviewed-package") };
    expect(() => validateQualificationIdentity(run, combined, repository, runId, revision, "main")).not.toThrow();
    expect(() => validateQualificationIdentity(run, { ...combined, jobs: combined.jobs.map(job => job.name === "linux-x64-glibc" ? { ...job, conclusion: "failure" } : job) }, repository, runId, revision, "main")).toThrow();
    expect(() => validateQualificationIdentity(run, { ...jobs, jobs: jobs.jobs.map(job => job.name === "aggregate-qualified-targets" ? { ...job, conclusion: "skipped" } : job) }, repository, runId, revision, "main")).toThrow();
    expect(() => validateQualificationIdentity({ ...run, head_sha: "c".repeat(40) }, jobs, repository, runId, revision, "main")).toThrow();
    expect(() => validateQualificationIdentity(run, jobs, repository, runId, revision, "other")).toThrow();
  });
  test("rejects a missing or later run attempt", () => {
    expect(() => validateQualificationIdentity({ ...run, run_attempt: undefined }, jobs, repository, runId, revision, "main")).toThrow("first-attempt");
    expect(() => validateQualificationIdentity({ ...run, run_attempt: 2 }, jobs, repository, runId, revision, "main")).toThrow("first-attempt");
  });
  test("refuses 1.1 release reuse when the x64 provider receipt is absent", async () => {
    const path = "qualification/evidence/linux-x64-glibc.json";
    const evidence = JSON.parse(read(path).toString()); evidence.version = "1.1.0";
    const bytes = Buffer.from(JSON.stringify(evidence));
    const newerManifest = { ...manifest, version: "1.1.0" };
    const newerReceipt = { ...receipt, release: { ...receipt.release, version: "1.1.0" }, targets: receipt.targets.map(target => ({ ...target, version: "1.1.0", ...(target.id === "linux-x64-glibc" ? { evidenceSha256: hash(bytes) } : {}) })) };
    await expect(validateReceipt(newerManifest, newerReceipt, expected, name => name === path ? bytes : read(name))).rejects.toThrow("provider inference proof is missing");
  });
  test("rejects missing smoke after portable inputs validate", async () => {
    const path = "qualification/evidence/linux-x64-glibc.json";
    const evidence = JSON.parse(read(path).toString());
    const source = JSON.parse(readFileSync(new URL("../provenance/route-sources.json", import.meta.url), "utf8")).root;
    const dependencies = JSON.parse(readFileSync(new URL("./fixtures/pinned-ingress/dependencies.json", import.meta.url), "utf8"));
    const bottleneck = dependencies.packages.find((item: { location: string }) => item.location === "node_modules/bottleneck");
    if (!bottleneck) throw new Error("missing pinned bottleneck fixture");
    Object.assign(evidence, {
      sourceArchiveSha256: source.sourceArchiveSha256,
      sourceDerivationSha256: source.sourceDerivation.sha256,
      sourceTreeSha256: source.effectiveTreeSha256,
      auxiliary: { archiveSha256: bottleneck.sha256, inventorySha256: "c".repeat(64), fileCount: 1 },
      host: { os: "linux", architecture: "x64", libc: "glibc" },
    });
    const bytes = Buffer.from(JSON.stringify(evidence));
    const changed = { ...receipt, targets: receipt.targets.map(target => target.id === "linux-x64-glibc" ? { ...target, evidenceSha256: hash(bytes) } : target) };
    await expect(validateReceipt(manifest, changed, expected, name => name === path ? bytes : read(name))).rejects.toThrow(/(?:regression smoke|smoke evidence)/);
  });
  test("rejects incomplete evidence even when its identities and hashes match", async () => {
    await expect(validateReceipt(manifest, receipt, expected, read)).rejects.toThrow();
    await expect(validateReceipt(manifest, receipt, { ...expected, destination: "github-and-npm" }, read)).rejects.toThrow();
    await expect(validateReceipt(manifest, receipt, { ...expected, workflowHash: "c".repeat(64) }, read)).rejects.toThrow();
    await expect(validateReceipt(manifest, receipt, expected, path => path.includes("package.tgz") ? Buffer.from("tampered") : read(path))).rejects.toThrow();
    await expect(validateReceipt(manifest, receipt, expected, path => path.includes("linux-x64-glibc") ? Buffer.from("tampered") : read(path))).rejects.toThrow();
  });
});

describe("local changed-test selection", () => {
  const digest = (letter: string) => letter.repeat(64);
  const item = (operationId: string, id: string, caseSha256: string) => ({ operationId, status: "verified", test: { id, caseSha256 } });
  const inventory = { schemaVersion: 3, recordKind: "omniroute-release-eligibility", operations: [
    item("GET /z", "test/shared.test.ts", digest("a")),
    item("GET /b", "test/shared.test.ts", digest("a")),
    item("GET /current", "test/shared.test.ts", digest("d")),
    item("GET /unchanged", "test/unchanged.test.ts", digest("b")),
    item("GET /a", "test/a.test.ts", digest("c")),
  ] };
  test("groups changed operations by shared test and leaves exact matches out", async () => {
    const { summarizeChangedTests } = await import("../scripts/qualify-update.ts");
    const calls: string[] = [];
    const report = summarizeChangedTests(inventory, { hash(id) { calls.push(id); return id.includes("unchanged") ? digest("b") : digest("d"); } });
    expect(report).toMatchObject({ qualifiedOperations: 5, distinctTestFiles: 3, changedOperations: 3, unchangedOperations: 2, changedTestFiles: 2 });
    expect(calls).toHaveLength(3);
    expect(report.tests.map(group => group.testId)).toEqual(["test/a.test.ts", "test/shared.test.ts"]);
    expect(report.tests[1]!.operations).toEqual(["GET /b", "GET /z"]);
    expect(report.tests[0]!.command).toBe("bun test 'test/a.test.ts' --max-concurrency=1");
  });
  test("fails closed for malformed records, duplicate operations and hash failures", async () => {
    const { summarizeChangedTests } = await import("../scripts/qualify-update.ts");
    const hasher = { hash: () => digest("a") };
    expect(() => summarizeChangedTests({ ...inventory, operations: [...inventory.operations, inventory.operations[0]] }, hasher)).toThrow();
    expect(() => summarizeChangedTests({ ...inventory, operations: [item("GET /bad", "test/a.test.ts", "bad")] }, hasher)).toThrow();
    expect(() => summarizeChangedTests(inventory, { hash() { throw Error("missing test source"); } })).toThrow("missing test source");
  });
  test("rejects mixing local selection with reuse options", () => {
    const output = Bun.spawnSync([process.execPath, "scripts/qualify-update.ts", "--changed-tests", "--ref", "main"], { cwd: process.cwd(), stdout: "pipe", stderr: "pipe" });
    expect(output.exitCode).toBe(1);
    expect(output.stderr.toString()).toContain("cannot be combined");
  });
  test("reports the checked-in operation inventory offline", () => {
    const output = Bun.spawnSync([process.execPath, "scripts/qualify-update.ts", "--changed-tests"], { cwd: process.cwd(), env: { ...process.env, PATH: "/nonexistent" }, stdout: "pipe", stderr: "pipe" });
    expect(output.exitCode).toBe(0);
    const report = JSON.parse(output.stdout.toString());
    const inventory = JSON.parse(readFileSync(new URL("../contracts/release-eligibility.json", import.meta.url), "utf8"));
    const testFiles = new Set(inventory.operations.map((entry: { test: { id: string } }) => entry.test.id));
    expect(report).toMatchObject({ mode: "changed-tests", qualifiedOperations: inventory.operations.length, distinctTestFiles: testFiles.size });
    expect(report.changedOperations + report.unchangedOperations).toBe(inventory.operations.length);
    expect(report.tests).toHaveLength(report.changedTestFiles);
    expect(report.tests.reduce((sum: number, group: { operations: string[] }) => sum + group.operations.length, 0)).toBe(report.changedOperations);
    expect(report.limitation).toContain("final release qualification");
  }, 120_000);
});
