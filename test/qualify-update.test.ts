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
    expect(() => validateQualificationIdentity(run, { ...jobs, jobs: jobs.jobs.map(job => job.name === "aggregate-qualified-targets" ? { ...job, conclusion: "skipped" } : job) }, repository, runId, revision, "main")).toThrow();
    expect(() => validateQualificationIdentity({ ...run, head_sha: "c".repeat(40) }, jobs, repository, runId, revision, "main")).toThrow();
    expect(() => validateQualificationIdentity(run, jobs, repository, runId, revision, "other")).toThrow();
  });
  test("rejects a missing or later run attempt", () => {
    expect(() => validateQualificationIdentity({ ...run, run_attempt: undefined }, jobs, repository, runId, revision, "main")).toThrow("first-attempt");
    expect(() => validateQualificationIdentity({ ...run, run_attempt: 2 }, jobs, repository, runId, revision, "main")).toThrow("first-attempt");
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
