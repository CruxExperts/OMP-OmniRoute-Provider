import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveOfficialSmokeHost } from "../scripts/smoke.ts";
import manifest from "../package.json";

const workflow = Bun.YAML.parse(readFileSync(join(import.meta.dir, "../.github/workflows/ci.yml"), "utf8")) as any;
const jobs = workflow.jobs;
const qualification = Bun.YAML.parse(readFileSync(join(import.meta.dir, "../.github/workflows/qualification.yml"), "utf8")) as any;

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
  const download = qualification.jobs["host-smoke"].steps.find((step: any) => step.name === "Download and verify OMP release through GitHub CLI").run as string;
  expect(download).toContain("--resolve-official-host");
  expect(download).toContain('length == 1 and .[0].sha256 == $binary and .[0].checksums_sha256 == $sums');
  expect(download).toContain('sha256sum "$destination/omp-linux-x64"');
  expect(download).toContain('sha256sum "$destination/SHA256SUMS.txt"');

});

test("qualification runs first reply against its prepared package for each declared host", () => {
  const packageJob = qualification.jobs.package;
  const hostJob = qualification.jobs["host-smoke"];
  expect(hostJob.needs).toBe("package");
  expect(hostJob.strategy.matrix.omp).toContain("needs.package.outputs.host_versions");
  expect(packageJob.outputs.host_versions).toContain("steps.host_versions.outputs.versions");
  const run = hostJob.steps.find((step: any) => step.name === "Run disposable lifecycle and wizard smoke").run as string;
  expect(run).toContain("--name cruxomni-release-input");
  expect(run).toContain("OMP_SMOKE_PACKAGE_ARCHIVE");
  expect(run).toContain("OMP_SMOKE_PACKAGE_SHA256");
  expect(run).toContain("bun run smoke:first-reply");
  expect(qualification.jobs.aggregate.needs).toContain("host-smoke");
});

test("official feature resolver selects the highest stable patch and rejects prereleases", async () => {
  const original = globalThis.fetch;
  const digest = "a".repeat(64);
  const sums = "b".repeat(64);
  const line = manifest.omp.compatibility.featureLine;
  const nextLine = `${line.split(".")[0]}.${Number(line.split(".")[1]) + 1}`;
  const version = `${line}.10`;
  const tag = `v${version}`;
  const assetBase = `https://github.com/can1357/oh-my-pi/releases/download/${tag}`;
  let prerelease = false;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.startsWith("https://registry.npmjs.org/")) {
      return Response.json({ versions: { [`${line}.2`]: {}, [version]: {}, [`${line}.99-rc.1`]: {}, [`${nextLine}.0`]: {} } });
    }
    if (url.endsWith(`/git/ref/tags/${tag}`)) return Response.json({ object: { type: "commit", sha: "c".repeat(40) } });
    expect(url).toEndWith(`/releases/tags/${tag}`);
    return Response.json({ tag_name: tag, draft: false, prerelease, assets: [
      { name: "omp-linux-x64", state: "uploaded", browser_download_url: `${assetBase}/omp-linux-x64`, digest: `sha256:${digest}` },
      { name: "SHA256SUMS.txt", state: "uploaded", browser_download_url: `${assetBase}/SHA256SUMS.txt`, digest: `sha256:${sums}` },
    ] });
  }) as typeof fetch;
  try {
    expect(await resolveOfficialSmokeHost("feature")).toEqual({ version, commit: "c".repeat(40), digest, sumsDigest: sums });
    prerelease = true;
    await expect(resolveOfficialSmokeHost("feature")).rejects.toThrow("not the requested stable version");
  } finally { globalThis.fetch = original; }
});
