import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const workflow = Bun.YAML.parse(readFileSync(join(import.meta.dir, "../.github/workflows/ci.yml"), "utf8")) as any;
const jobs = workflow.jobs;

test("event routing preserves pull request checks and trusted full validation", () => {
  const directory = mkdtempSync(join(tmpdir(), "ci-mode-"));
  const script = jobs.package.steps.find((step: any) => step.id === "mode").run;
  const repo = "CruxExperts/OMP-OmniRoute-Provider";
  const main = "refs/heads/main", release = "refs/heads/release/windows-recovery-20261110";
  const consent = "14b5371b94572f6c9026888de35af0d48bfaafe10444dbdf9d26c9262496cb6c";
  const versions = ["18.12.2", "18.12.5", "18.12.6", "18.16.0", "18.20.2", "18.21.0", "19.4.3", "19.4.4"];
  const route = (event: string, ref: string, repository = repo, pushConsent = consent, tested = versions) => {
    const output = join(directory, "output"); writeFileSync(output, "");
    writeFileSync(join(directory, "package.json"), JSON.stringify({ omp: { compatibility: { tested } } }));
    const result = Bun.spawnSync(["bash", "-c", script], { cwd: directory, env: { ...process.env, EVENT: event, REF: ref, REPOSITORY: repository, PUSH_CONSENT: pushConsent, GITHUB_OUTPUT: output }, stderr: "pipe" });
    expect(result.exitCode).toBe(0);
    return Object.fromEntries(readFileSync(output, "utf8").trim().split("\n").map(line => line.split(/=(.*)/s).slice(0, 2)));
  };
  try {
    for (const tested of [versions.slice(0, 6), versions]) {
      for (const ref of [main, release]) {
        const trusted = route("push", ref, repo, consent, tested);
        expect(trusted.full).toBe("true");
        expect(JSON.parse(trusted.host_versions!)).toEqual(tested);
        expect(trusted.host_smoke).toBe("true");
      }
    }
    expect(route("workflow_dispatch", main).full).toBe("true");
    const reordered = ["19.4.4", "18.12.5", "19.4.3", "18.12.2"];
    expect(JSON.parse(route("pull_request", main, repo, consent, reordered).host_versions!)).toEqual(["18.12.2", "18.12.5", "19.4.4"]);
    expect(JSON.parse(route("pull_request", main, repo, consent, ["18.12.5", "18.12.2"]).host_versions!)).toEqual(["18.12.2", "18.12.5"]);

    for (const ref of ["refs/pull/1/merge", main]) {
      const pr = route("pull_request", ref);
      expect(pr.full).toBe("false");
      expect(pr.host_smoke).toBe("true");
      expect(JSON.parse(pr.host_versions!)).toEqual(["18.12.2", "18.12.5", "19.4.4"]);
    }
    for (const result of [route("push", main, repo, ""), route("push", "refs/heads/feature"), route("push", main, "other/repo"), route("workflow_dispatch", "refs/heads/feature")]) {
      expect(result.full).toBe("false");
      expect(result.host_smoke).toBe("false");
    }
    const steps = jobs.package.steps;
    const prPackage = steps.find((step: any) => step.name === "Verify package before backend qualification");
    expect(prPackage.if).toContain("github.event_name == 'pull_request'");
    expect(prPackage.if).not.toContain("docs_only");
    expect(prPackage.if).toContain("github.event_name == 'push' && startsWith(github.ref, 'refs/heads/qualification/')");
    expect(prPackage.if).toContain("steps.mode.outputs.full == 'true'");
    expect(prPackage.run).toContain('bun run verify:package > "$RUNNER_TEMP/package-verification.json"');
    expect(steps.indexOf(prPackage)).toBeLessThan(steps.findIndex((step: any) => step.id === "ingress_stage"));
    expect(steps.filter((step: any) => step.run?.includes("bun run verify:package"))).toHaveLength(1);
    const source = steps.find((step: any) => step.name === "Check source types and focused tests");
    expect(source.run).toContain("test/provider.test.ts test/transport.test.ts");
    expect(source.run).not.toContain("prepare:upstream");
    for (const name of ["Stage approved sandbox and ingress inputs", "Validate source, contracts, package, and marketplace metadata", "Upload prepared artifacts"]) {
      expect(steps.find((step: any) => step.name === name).if).toBe("${{ steps.mode.outputs.full == 'true' }}");
    }
    expect(steps.find((step: any) => step.name === "Authorize the exact hosted sandbox recipe").if).toContain("github.event_name == 'workflow_dispatch'");
    expect(jobs["host-smoke"].needs).toBe("package");
    expect(jobs["host-smoke"].if).toContain("needs.package.outputs.host_smoke");
    expect(jobs["host-smoke"].strategy.matrix.omp).toContain("needs.package.outputs.host_versions");
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test("full validation authorization rejects unapproved dispatch and untrusted refs", () => {
  const script = jobs.package.steps.find((step: any) => step.name === "Authorize the exact hosted sandbox recipe").run;
  const base = {
    GITHUB_REPOSITORY: "CruxExperts/OMP-OmniRoute-Provider", GITHUB_REF: "refs/heads/main",
    GITHUB_EVENT_NAME: "workflow_dispatch", PINNED_INGRESS_PUSH_CONSENT: "",
    APPROVED_NODE_ARCHIVE_SHA256: "ab343a1b747c7cbf3630dfd7dbf818c5423fab2eb4f5ad1afc896f6bd121a917",
    APPROVED_BWRAP_SHA256: "70aca4fa8daeacb677ec00e8063eb586f08ae3d94b1f11e684370b5524c43431",
    APPROVE_CI_APPARMOR: "true",
  };
  const status = (changes: Record<string, string>) => Bun.spawnSync(["bash", "-c", script], { env: { ...process.env, ...base, ...changes }, stdout: "pipe", stderr: "pipe" }).exitCode;
  expect(status({})).toBe(0);
  expect(status({ APPROVE_CI_APPARMOR: "false" })).not.toBe(0);
  expect(status({ APPROVED_NODE_ARCHIVE_SHA256: "incorrect" })).not.toBe(0);
  expect(status({ APPROVED_BWRAP_SHA256: "incorrect" })).not.toBe(0);
  expect(status({ GITHUB_REF: "refs/heads/feature" })).not.toBe(0);
  expect(status({ GITHUB_REPOSITORY: "other/repo" })).not.toBe(0);
  expect(status({ GITHUB_EVENT_NAME: "pull_request" })).not.toBe(0);
  expect(status({ GITHUB_EVENT_NAME: "push", PINNED_INGRESS_PUSH_CONSENT: "14b5371b94572f6c9026888de35af0d48bfaafe10444dbdf9d26c9262496cb6c" })).toBe(0);
});

test("hosted profile load and cleanup receive trusted push consent", () => {
  const steps = jobs.package.steps.filter((step: any) => /--ci-apparmor-(load|cleanup)/.test(step.run ?? ""));
  expect(steps).toHaveLength(2);
  for (const step of steps) {
    expect(step.env.PINNED_INGRESS_PUSH_CONSENT).toBe("${{ vars.PINNED_INGRESS_PUSH_CONSENT }}");
  }
});

test("change classification selects source checks for code and unknown bases", () => {
  const directory = mkdtempSync(join(tmpdir(), "ci-changes-"));
  const run = (args: string[], env?: Record<string, string>) => {
    const result = Bun.spawnSync(args, { cwd: directory, env: { ...process.env, ...env }, stdout: "pipe", stderr: "pipe" });
    if (result.exitCode !== 0) throw new Error(result.stderr.toString());
    return result.stdout.toString().trim();
  };
  try {
    run(["git", "init", "-q"]);
    run(["git", "config", "user.name", "CI test"]);
    run(["git", "config", "user.email", "ci@example.invalid"]);
    writeFileSync(join(directory, "README.md"), "one\n");
    writeFileSync(join(directory, "source.ts"), "one\n");
    run(["git", "add", "."]); run(["git", "commit", "-qm", "base"]);
    const base = run(["git", "rev-parse", "HEAD"]);
    writeFileSync(join(directory, "README.md"), "two\n");
    run(["git", "add", "."]); run(["git", "commit", "-qm", "docs"]);
    const docs = run(["git", "rev-parse", "HEAD"]);
    writeFileSync(join(directory, "source.ts"), "two\n");
    run(["git", "add", "."]); run(["git", "commit", "-qm", "source"]);
    const source = run(["git", "rev-parse", "HEAD"]);
    const script = jobs.package.steps.find((step: any) => step.id === "changes").run;
    const classify = (baseSha: string, headSha: string) => {
      const output = join(directory, "output"); writeFileSync(output, "");
      run(["bash", "-c", script], { BASE_SHA: baseSha, HEAD_SHA: headSha, GITHUB_OUTPUT: output });
      return readFileSync(output, "utf8").trim();
    };
    expect(classify(base, docs)).toBe("docs_only=true");
    expect(classify(base, source)).toBe("docs_only=false");
    expect(classify("0".repeat(40), docs)).toBe("docs_only=false");
    expect(classify("", docs)).toBe("docs_only=false");
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test("qualification input drift stops reviewed builds before backend staging", () => {
  const steps = jobs.package.steps;
  const index = steps.findIndex((step: any) => step.name === "Check retained qualification test inputs");
  const check = steps[index];
  expect(index).toBeGreaterThan(-1);
  expect(index).toBeLessThan(steps.findIndex((step: any) => step.id === "ingress_stage"));
  expect(check.if).toContain("github.event_name == 'pull_request'");
  expect(check.if).toContain("steps.mode.outputs.full == 'true'");
  expect(check.if).toContain("refs/heads/fix/omp19-mainline");
  expect(check.run).toContain("bun scripts/qualify-update.ts --changed-tests");
  expect(check.run).toContain("set -euo pipefail");
  expect(check.run).toContain("jq -e '.changedOperations == 0'");
});

test("fresh stock qualification runs only in the approved release producer", () => {
  const ciSteps = jobs.package.steps;
  const full = ciSteps.find((step: any) => step.name === "Validate source, contracts, package, and marketplace metadata");
  expect(full.if).toBe("${{ steps.mode.outputs.full == 'true' }}");
  expect(full.run).toContain("bun test --max-concurrency=");
  expect(full.run).toContain("bun run verify:contracts");
  expect(full.run).not.toContain("bun run verify:qualification");
  expect(ciSteps.some((step: any) => (step.run ?? "").includes("stage-official-image.py"))).toBe(false);

  const qualification = Bun.YAML.parse(readFileSync(join(import.meta.dir, "../.github/workflows/qualification.yml"), "utf8")) as any;
  const steps = qualification.jobs.package.steps;
  const stage = steps.findIndex((step: any) => step.id === "official-image");
  const fresh = steps.findIndex((step: any) => step.env?.OMP_POST_EXPORT_QUALIFICATION === "1");
  const artifact = steps.findIndex((step: any) => step.name === "Upload the immutable package and manifest once");
  expect(qualification.on.workflow_dispatch.inputs.approved_official_image_sha256).toBeDefined();
  expect(stage).toBeGreaterThanOrEqual(0);
  expect(artifact).toBeGreaterThan(stage);
  expect(fresh).toBeGreaterThan(artifact);
  expect(steps[fresh].run).toContain("scripts/qualify-release.ts target --id linux-x64-glibc --release-dir release");
  expect(steps[stage].if).toBe("${{ inputs.mode == 'full' }}");
  expect(steps[stage].run).toContain('stage-official-image.py --mode "$QUALIFICATION_MODE" --approved-image-sha256 "$APPROVED_OFFICIAL_IMAGE_SHA256"');
  expect(steps[fresh].if).toBe("${{ inputs.mode == 'full' }}");
  expect(steps[fresh].env.PINNED_INGRESS_PODMAN).toBe("${{ steps.official-image.outputs.wrapper }}");
  const verifier = readFileSync(join(import.meta.dir, "../scripts/verify-qualification.ts"), "utf8");
  const verifierList = verifier.split("freshVerifiers: [")[1]?.split("],")[0];
  expect(verifierList).toContain("verifyFreshV1CatalogHeads");
  expect(verifierList).toContain("verifyFreshSqliteReads");
  expect(verifierList).toContain("verifyFreshCliOmp");

  const release = readFileSync(join(import.meta.dir, "../.github/workflows/release.yml"), "utf8");
  expect(release.match(/scripts\/release-gate\.ts verify-run/g)).toHaveLength(2);
  expect(release.split('.producer.workflowPath "$qualification_receipt")" = ".github/workflows/qualification.yml"')).toHaveLength(3);
  expect(release).toContain('"$GITHUB_REPOSITORY" "$QUALIFICATION_RUN_ID" "$source_revision"');
});

test("supported smoke hosts have one pinned Linux asset before download", () => {
  const manifest = JSON.parse(readFileSync(join(import.meta.dir, "../package.json"), "utf8"));
  const sources = JSON.parse(readFileSync(join(import.meta.dir, "../provenance/release-artifacts.json"), "utf8"));
  const versions = manifest.omp.compatibility.tested as string[];
  expect(versions.length).toBeGreaterThan(0);
  for (const version of versions) {
    const matches = sources.artifacts.filter((row: any) => row.upstream === "omp" && row.release_tag === `v${version}` && row.url.endsWith("/omp-linux-x64"));
    expect(matches).toHaveLength(1);
    expect(matches[0].sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(matches[0].checksums_sha256).toMatch(/^[a-f0-9]{64}$/);
  }
  const download = jobs["host-smoke"].steps.find((step: any) => step.name === "Download and verify OMP release through GitHub CLI").run as string;
  expect(download.indexOf('asset="$(jq -ce')).toBeLessThan(download.indexOf("gh release download"));
  expect(download.indexOf('expected_sums="$(jq -er')).toBeLessThan(download.indexOf("gh release download"));
  expect(download).toContain('if length == 1 then .[0] else error("missing or ambiguous pinned OMP asset") end');
});
