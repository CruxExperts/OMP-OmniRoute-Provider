import { createHash } from "node:crypto";
import { execFile, spawn } from "node:child_process";
import { chmod, cp, lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, stat, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { promisify } from "node:util";
import { REPOSITORY_SLUG } from "../src/identity.ts";
import { verifyPackage, type PackageVerificationResult } from "./verify-package.ts";

const execFileAsync = promisify(execFile);
const defaultRoot = resolve(import.meta.dir, "..");
const sourcePrefixes = [".githooks/", ".github/", ".omp-plugin/", "assets/", "contracts/", "docs/", "provenance/", "scripts/", "src/", "test/"];
const sourceFiles = [".gitignore", "ASSET_LICENSE.md", "CHANGELOG.md", "CONTRIBUTING.md", "LICENSE", "README.md", "SECURITY.md", "SUPPORT.md", "THIRD_PARTY_NOTICES.md", "VERSION", "bun.lock", "package.json", "tsconfig.json"];
const epoch = new Date("1980-01-01T00:00:00Z");

type PackageVerifier = (root: string) => Promise<PackageVerificationResult>;

async function command(name: string, args: string[], cwd: string): Promise<void> {
  await execFileAsync(name, args, { cwd, env: { ...process.env, TZ: "UTC" }, maxBuffer: 16 * 1024 * 1024 });
}
async function commandOutput(name: string, args: string[], cwd: string): Promise<string> {
  return (await execFileAsync(name, args, { cwd, env: process.env, maxBuffer: 16 * 1024 * 1024 })).stdout;
}
async function commandHash(name: string, args: string[], cwd: string): Promise<string> {
  const child = spawn(name, args, { cwd, stdio: ["ignore", "pipe", "ignore"] });
  const settled = new Promise<void>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code, signal) => code === 0 ? resolve() : reject(new Error(`${name} failed (${signal ?? code})`)));
  });
  const hash = createHash("sha256");
  const consume = async (): Promise<void> => {
    for await (const chunk of child.stdout) hash.update(chunk);
  };
  await Promise.all([consume(), settled]);
  return hash.digest("hex");
}
async function sha(path: string): Promise<string> { return createHash("sha256").update(await readFile(path)).digest("hex"); }
async function touchTree(path: string): Promise<void> {
  const info = await stat(path);
  if (info.isDirectory()) for (const item of await readdir(path)) await touchTree(join(path, item));
  await utimes(path, epoch, epoch);
}
function included(path: string): boolean { return sourceFiles.includes(path) || sourcePrefixes.some(prefix => path.startsWith(prefix)); }

async function reviewedFiles(root: string): Promise<{ paths: string[]; sourceRevision: string; gitRoot: string; packagePrefix: string }> {
  const gitRoot = (await commandOutput("git", ["rev-parse", "--show-toplevel"], root)).trim();
  const packagePrefix = relative(gitRoot, root).replaceAll("\\", "/");
  if (packagePrefix === ".." || packagePrefix.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`)) throw new Error("release package root is outside its Git worktree");
  const dirty = await commandOutput("git", ["status", "--porcelain=v1", "--untracked-files=all", "--", root], gitRoot);
  if (dirty) throw new Error("release source must be clean in Git and match HEAD; stage and commit reviewed source before exporting");
  const listed = (await commandOutput("git", ["ls-files", "--cached", "-z", "--", root], gitRoot)).split("\0").filter(Boolean);
  const paths = listed.map(path => packagePrefix ? path.slice(packagePrefix.length + 1) : path).filter(included).sort();
  for (const required of sourceFiles) if (!paths.includes(required)) throw new Error(`release source is not tracked: ${required}`);
  const sourceRevision = (await commandOutput("git", ["rev-parse", "HEAD"], root)).trim();
  if (!/^[0-9a-f]{40}$/.test(sourceRevision)) throw new Error("HEAD does not identify a full Git commit");
  return { paths, sourceRevision, gitRoot, packagePrefix };
}

// These ten keys and each complete receipt were checked against the pinned
// upstream archive. A changed or relocated receipt is scanned raw.
const reviewedNativeReceipts: Readonly<Record<string, readonly string[]>> = {
  "quota-preview-native": ["84b5251a1cd67060b08a066742f9245189ce941a91d888a479dd4ca41fffd957"],
  "quota-read-variants-native": ["b16b7d800b9a6eb1450d04c01882d863ebaddc1c53939d54cb375548e5f3d986"],
  "quota-read-native": ["60d8d43f43f70cce4c68e8f2c6e9e045e0ac6e5331803c94ebe8e3fe546c0f8a"],
  "teams-read-native": ["49a71d0dee5555c80154e8abc00a8037d4ee748fd1b5545a062d411da9526ace"],
  "eval-read-native": ["45448c91ccc83bba3b7cd18c73d31a06a42d4731e1e6e14f87d4a25619169551"],
  "management-proxy-native": ["d668e2b2ecd132a97ccdace36a74d0a7355dfbb17c9a6cc9b44c0c0fc9365021", "5f296bd89b59eed0088ae21140b225a12318b867978c59955a08ea1bb844da92"],
  "db-inventory-native": ["1f86a1b4ed9efc646ddc073ff4368187046178545b25163ee0e8421ad73931b8"],
  "key-groups-native": ["0c744a0934c7bb065773ded5d95d695446bb8fddd0728b8024a3a95b26861be6", "ba9e911a46193011d6c553dfa3896a77413ab95cf879acfc384957608f095341"],
  "usage-analytics-variants-native": ["178cf0f3d8277afe7f7d08bbaa53f3f82c42c0f77feb79afb933a5020ff114b5", "c05007a10f4e8d904f4d55b6e9f4f2efde229b2eab663e0e1ca9b7b8e5c6582d"],
  "usage-reporting-native": ["d7b72b278db3777a826ee05035f9dbdec260f56b4b722d7444d9877e2179b3fc"],
  "usage-cache-health-native": ["d3a7262964bbcbf1594897e7938439afdd117791a423b5f5f9a237b9652b979b", "c9d4b2c9cfae68addd4db99866493e1865c4de10dd3182c648079347605fef4d"],
  "catalog-query-native": ["499d36cef541a2acab94b6562647190bd6baeff1d8871541eb7b73ddd8c684e8"],
  "catalog-refresh-native": ["0222f4037d45f51696f4c71950c45556ad98cc5542495df1c32d61e90da12efb"],
  "catalog-four-native": ["f45eeb789036313e22141d55ec2fcd8aea283cf4dba6d93f6ecf4497c7a2dd83"],
  "provider-inference-native": ["51ae5ac0fe0479deabe159f9887bc8834485e4e4b2bc422569d683c05f6b490f", "aedcc4707c690ca704e20da60b6fc066eaacb7ad78b22d3d27565f10f7f060d8"],
  "settings-cluster-native": ["26a3d15f3db14a535895db98381aba709a2e4983067a42ded45b56f91c9ad4cf", "2cea8ff154b928c31ded8af10d26e6e8e571a53d58476e5c0580d54fff985bcb", "630eb8c3e99315ae004adf246e0572910e845f049a947fe767ba9733aae5cbde"],
  "compression-combos-native": ["58cdac7eb78695d090336310f72162d0045ac34f31166666418404c097c29b6a", "2204131e65e9ea95e77227a21b493fee96e58115cfd79f0b0cbea2e0b08c4a34"],
  "service-status-native": ["30ea46497c9680b28bcbe1ea338076043d316f8f45e3b015040d081e4b711ce2", "307ca9691029cab01acc9b77b48ca5b85b00852603739353e6502bf1ea207b21"],
  "service-toggles-native": ["efe8af3ff6b2f387d0033be17064ef27e9635971facd1cb54d3ee0c5439049e8", "8e4dd9e49ba4b12c071bfe8cce2b0beed725b6036a9e794b99f32bd2a7a4e981"],
  "health-head-native": ["fbc5a83520842513519c3d6c58491f0165d291bd86b1d69d87b7b1c8375a7786", "0f5ea6b31758772b6ab3d151ee783ce2c245cc8c36a1d4c667ca554434933d51"],
  "combo-export-native": ["0e232344943a20c7ee99d0c992ba66d47aaf92f03ed3477787afca8bf83c3e2e", "a1aaa5615093fa38925f0ccc8df67526e34556b06845df4801a9aceb44d06e96"],
  "combo-projection-native": ["53f12f2b47c6f4e0e5c00c5567b4b1ead1563a56b5abc8703d9b56d79097027c", "7f87a84623d1ea9f16a15c9c2e8fd31f120d4d9fe3056771f89a55293e813d5c", "99ef2d634e8346e0ef227be578d02376ede4ddd7b9490c8f41c8d1ca289f435a", "4103f0b33b2f5503eb0031c82f2b83644e727b321067709db566b109a6be3eb9", "185234d70aa8ff1eab426c9a84fd84be9e4c7cd3ad754852dd0009041e3856ab", "c33d56180fea59abfc461e671f9b9d74f11b239fb2c5ebe04208d8ed18fb1e31", "ef8ff713bc15a472e27e84dc9b4e9ee2eda5887103f0b7a893777c05e453a9cc"],
  "vscode-catalog-native": ["88308b4c503154ef9fee798c03adf94bf5e29998d2b973c34655d842884e83d1", "2bf626c3ba25161f39ce6ffd2389a4cecafb519d5a8f580e00f95e4055a3aac8"],
  "specialty-five-native": ["d5b116400a6f09a26048f49a9138b0f9991afd4b93976c8f1c053feff3e7f52d", "947872ba109a22b2173aac28f99a516e1187eb84143c27390266136afc1d7dd7"],
  "discovery-native": ["49f80bb92e923a415630998501c653e03f750f13747e841b0d6c9c6b1c721f52", "f2e6f8ed658f5d346cce48c10f17dae69699df8bf83243ff35f076f5ad82b8bb"],
  "v1-catalog-native": ["f97505c43cefb21ba1985c0ac5bd20bbbb7d158bc18a52adde9a09016b157b44", "cbf21fb794d1184956a64d6e41827f9193cd279bff1cdc173e93032fb5c32f2d"],
  "settings-store-native": ["b68311876a2c6eab8e68296dc133d1ba3fbf622168cc1ca5527072ccbe63ae3a", "4942cdc506a19eabb12c4316ca4f39534d551954b2e4b4a3561fb8281cfd86b9"],
  "sqlite-read-native": ["1a42ed417bebfce6d7050a9eb4f5a65ebe2ccfea0e83450919c4bc45cf38a07a", "a2a12f8b1c45a98759b615b95fd29afccb26b06c4926e4ecd641a9ac4c8a76f0"],
  "gamification-read-native": ["d8b9c3a4f9b0a627cb3c8b3d3010239e90429c78afb3e7905f91506f63289450", "9ab8a1f2f36e954ea99a64981e0eec775011de71e067eac6442afd371be2353d"],
  "usage-models-direct-native": ["b396c30521352764747ec87d4ba6d6f1270cd919f14480536304544ff55ca42b", "2c67ebec038c3debf484444b57c10ea4a94d01240b5d7111e1edac47db81aa22", "31e8b219ac9a44850f1e2d4f04550a6619f99cc724e51e32a880dff846867fba"],
  "key-template-native": ["db27e8a81b974fa8b2891ad56c0d769a64d1819c5701dd6fdede008183bb2164", "7c09ab07d1b8d2dec3954236b01b05e834a9b907e7e9526596c12577cf2d75d4"],
  "settings-read-native": ["10d119a8c22f3ebd3301448aeac822417bf50b6ab5e393cdf9563e256f7c60b0", "55e1e92f1eb43fe263a9aca734345fedda4d9508a391fb2cee91c059e30e700e", "ebe4795a104c6567070a46d4584329db93701ca44ad228a47f9a18e7c4b91b11", "d2a95bf28b5bdbef1b18d59e5be5af693edba4890c1f20c21c13f05c9eeb82b1"],
  "management-read-native": ["9c929b4736f1103ef887d7d78d5190e870d4a3836ac60cd4c8183fda0dfa68f8", "b5b4a1390285ca6ce9c2eb6b5c49d3eccd036d608d196835dd347ef61b11c169", "643b61733ce7fd2ff7fe2deed3290ecbf1b2abfa241c2e4be895baea5255e368", "ed9c2f633927f244445068bafbbbabf57fb709619cf05394081d4fa840b7e710"],
  "stored-usage-direct-native": ["20875cb787316742b23723b3d18ffa3bb9e2426c8d75d2883ff26427ec80655c", "57cad4731cc77a4ba15d45f82eb7e1375b4ac16948ff97eb3c8e8c6d29cc1475", "aa428696df29db6d911bd51836f9418f1d230fd34cca4c83e9e7f9a36b586456", "8f684e37a58b209aafa5bb311503a3d7969edba9c6ce127a9d5012735da104db"],
};
const reviewedDashboardFiles = ["HomePageHeader.tsx", "HomeRecentRequests.tsx", "HomeSystemMetricsCards.tsx", "ProviderQuotaWidget.tsx", "ProviderTopology.tsx", "layout.tsx", "loadHomeSettings.ts", "page.tsx", "topologyLabel.ts", "topologyUtils.ts"];

export function releaseContentRejected(path: string, bytes: Uint8Array): boolean {
  let text = Buffer.from(bytes).toString("utf8");
  // The source test passes this synthetic ID to the projection and expects rejection.
  if (path === "test/discovery-catalog-source.test.ts"
    && createHash("sha256").update(bytes).digest("hex") === "afa8b22c2c322889a9141ba9852b16432c4561f0f8f57057e9464d906d0c64cb") {
    text = text.replace(JSON.stringify(["", "home", "private"].join("/")), '"[synthetic-invalid-model-id]"');
  }
  const reviewedDigest = Object.entries(reviewedNativeReceipts).flatMap(([kind, digests]) => digests.map(digest => ({ kind, digest })))
    .find(({ kind, digest }) => path === `provenance/qualification/${kind}-${digest}.json`)?.digest;
  if (reviewedDigest && createHash("sha256").update(bytes).digest("hex") === reviewedDigest) {
    const receipt: unknown = JSON.parse(text);
    if (receipt && typeof receipt === "object" && "sourceIdentity" in receipt) {
      const identity = receipt.sourceIdentity;
      if (identity && typeof identity === "object" && "sourceFilesSha256" in identity && identity.sourceFilesSha256 && typeof identity.sourceFilesSha256 === "object") {
        for (const name of reviewedDashboardFiles) {
          const key = ["src", "app", "(dashboard)", "home", name].join("/");
          if (Object.hasOwn(identity.sourceFilesSha256, key)) text = text.replaceAll(JSON.stringify(key), '"[reviewed-upstream-source]"');
        }
      }
    }
  }
  // Only a complete public route placeholder is exempt; suffix paths remain private.
  return /\/(?:Users\/[^\s"']+|home\/(?!(?::[A-Za-z_][A-Za-z0-9_]*[?*+]?|\*)(?=$|[\s"'`,;)\]}]))[^\s"']+)/.test(text) || /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(text) || /\bsk-[A-Za-z0-9_-]{16,}\b/.test(text);
}

async function copyReviewed(root: string, paths: string[], destination: string, reviewed: { sourceRevision: string; gitRoot: string; packagePrefix: string }): Promise<void> {
  for (const path of paths) {
    const source = join(root, path);
    const info = await lstat(source);
    if (!info.isFile() || info.isSymbolicLink()) throw new Error(`release input must be a regular non-symlink file: ${path}`);
    const bytes = await readFile(source);
    const gitPath = reviewed.packagePrefix ? `${reviewed.packagePrefix}/${path}` : path;
    const headHash = await commandHash("git", ["show", `${reviewed.sourceRevision}:${gitPath}`], reviewed.gitRoot);
    if (headHash !== createHash("sha256").update(bytes).digest("hex")) throw new Error(`release input changed after clean-source review: ${path}`);
    if (!bytes.includes(0)) {
      if (releaseContentRejected(path, bytes)) throw new Error(`public-content scan rejected ${path}`);
    }
    await mkdir(dirname(join(destination, path)), { recursive: true });
    const target = join(destination, path);
    await writeFile(target, bytes, { flag: "wx" });
    await chmod(target, info.mode & 0o777);
  }
}

async function assertReviewedHead(root: string, sourceRevision: string, ownedTemporaryDirectory?: string): Promise<void> {
  const gitRoot = (await commandOutput("git", ["rev-parse", "--show-toplevel"], root)).trim();
  const statusArgs = ["status", "--porcelain=v1", "--untracked-files=all"];
  if (ownedTemporaryDirectory) {
    const temporaryInfo = await lstat(ownedTemporaryDirectory);
    if (!temporaryInfo.isDirectory() || temporaryInfo.isSymbolicLink()) throw new Error("release temporary build path is no longer a regular directory");
    const temporaryRelative = relative(gitRoot, ownedTemporaryDirectory);
    if (!temporaryRelative || temporaryRelative === ".." || temporaryRelative.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) || isAbsolute(temporaryRelative)) throw new Error("release temporary build path is outside its Git worktree");
    const temporaryPath = temporaryRelative.replaceAll("\\", "/");
    statusArgs.push("--", ".", `:(exclude,literal)${temporaryPath}`);
  }
  const [currentRevision, status] = await Promise.all([
    commandOutput("git", ["rev-parse", "HEAD"], gitRoot),
    commandOutput("git", statusArgs, gitRoot),
  ]);
  if (currentRevision.trim() !== sourceRevision || status.trim()) {
    throw new Error("release source changed during export; discard the staged build and retry from a clean reviewed HEAD");
  }
}

async function directoryNames(path: string): Promise<string[]> {
  return (await readdir(path, { withFileTypes: true })).map(entry => {
    if (!entry.isFile()) throw new Error(`release output may contain only top-level regular files: ${entry.name}`);
    return entry.name;
  }).sort();
}

async function replaceOutput(staged: string, output: string): Promise<void> {
  await mkdir(dirname(output), { recursive: true });
  let previous = false;
  try {
    const info = await lstat(output);
    if (info.isSymbolicLink() || !info.isDirectory()) throw new Error("release output path must be a regular directory");
    previous = true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const backup = join(dirname(output), `.${basename(output)}.previous-${process.pid}-${Date.now()}`);
  if (previous) await rename(output, backup);
  try {
    await rename(staged, output);
  } catch (error) {
    if (previous) await rename(backup, output);
    throw error;
  }
  if (previous) {
    await rm(backup, { recursive: true, force: true }).catch(error => {
      process.stderr.write(`warning: replaced release output successfully but could not remove prior output ${backup}: ${error instanceof Error ? error.message : String(error)}\n`);
    });
  }
}

export async function exportRelease(options: { root?: string; outputDirectory?: string; packageVerifier?: PackageVerifier; destination?: "github-only" | "github-and-npm" } = {}): Promise<{ directory: string; sourceRevision: string; artifacts: string[] }> {
  const destination = options.destination ?? "github-and-npm";
  if (destination !== "github-only" && destination !== "github-and-npm") throw new Error("invalid publication destination");
  const root = resolve(options.root ?? defaultRoot);
  const output = resolve(options.outputDirectory ?? process.env.CRUXOMNI_RELEASE_DIR ?? join(root, "release"));
  const outputInsideSource = relative(root, output);
  const sourceInsideOutput = relative(output, root);
  const separator = process.platform === "win32" ? "\\" : "/";
  if (sourceInsideOutput === "" || (sourceInsideOutput !== ".." && !sourceInsideOutput.startsWith(`..${separator}`))) throw new Error("release output directory cannot contain or replace the package source tree");
  const outputWithinSource = outputInsideSource !== "" && outputInsideSource !== ".." && !outputInsideSource.startsWith(`..${separator}`) && !isAbsolute(outputInsideSource);
  if (outputWithinSource) {
    try {
      const outputDirectoryPath = `${outputInsideSource.replaceAll("\\", "/")}/`;
      await command("git", ["check-ignore", "--quiet", "--", outputDirectoryPath], root);
    } catch {
      throw new Error("release output inside the source tree must be Git-ignored");
    }
  }

  const packageManifest = JSON.parse(await readFile(join(root, "package.json"), "utf8")) as { name: string; version: string };
  if (!/^\d+\.\d+\.\d+$/.test(packageManifest.version)) throw new Error("package version must be exact semantic version");
  const reviewed = await reviewedFiles(root);
  const outputParent = dirname(output);
  await mkdir(outputParent, { recursive: true });
  const temporary = await mkdtemp(join(outputParent, `.${basename(output)}.fresh-`));
  const stage = join(temporary, "staged-output");
  const sourceStage = join(temporary, `${REPOSITORY_SLUG}-${packageManifest.version}`);
  let packageEvidence: PackageVerificationResult | undefined;
  try {
    await mkdir(stage, { recursive: true });
    await mkdir(sourceStage, { recursive: true });
    await copyReviewed(root, reviewed.paths, sourceStage, reviewed);
    await touchTree(sourceStage);

    const sourceName = `${REPOSITORY_SLUG}-v${packageManifest.version}-source.tar.gz`;
    await command("tar", ["--force-local", "--sort=name", "--mtime=1980-01-01 UTC", "--owner=0", "--group=0", "--numeric-owner", "-czf", join(stage, sourceName), basename(sourceStage)], temporary);

    packageEvidence = await (options.packageVerifier ?? (() => verifyPackage({ root, keepTemporary: true })))(root);
    const npmName = `cruxexperts-cruxomni-omp-client-${packageManifest.version}.tgz`;
    await cp(packageEvidence.archive, join(stage, npmName));
    const sbomName = `${REPOSITORY_SLUG}-v${packageManifest.version}.cdx.json`;
    await writeFile(join(stage, sbomName), `${JSON.stringify(packageEvidence.sbom, null, 2)}\n`);
    const notesName = `${REPOSITORY_SLUG}-v${packageManifest.version}-release-notes.md`;
    await cp(join(sourceStage, "CHANGELOG.md"), join(stage, notesName));

    const graphicsStage = join(temporary, `${REPOSITORY_SLUG}-v${packageManifest.version}-graphics`);
    await mkdir(graphicsStage);
    const graphicsFiles = reviewed.paths.filter(path => path.startsWith("assets/") || path === "ASSET_LICENSE.md" || path === "THIRD_PARTY_NOTICES.md");
    for (const path of graphicsFiles) {
      const target = join(graphicsStage, path);
      await mkdir(dirname(target), { recursive: true });
      await cp(join(sourceStage, path), target);
    }
    await touchTree(graphicsStage);
    const graphicsName = `${REPOSITORY_SLUG}-v${packageManifest.version}-graphics.zip`;
    await command("zip", ["-X", "-q", "-r", join(stage, graphicsName), basename(graphicsStage)], temporary);

    const names = [sourceName, npmName, graphicsName, sbomName, notesName];
    const sums = await Promise.all(names.map(async name => `${await sha(join(stage, name))}  ${name}`));
    await writeFile(join(stage, "SHA256SUMS.txt"), `${sums.join("\n")}\n`);
    const manifest = {
      schemaVersion: 1,
      package: packageManifest.name,
      version: packageManifest.version,
      sourceRevision: reviewed.sourceRevision,
      publication: { status: "prepared", target: destination },
      artifacts: await Promise.all(names.map(async name => ({ name, sha256: await sha(join(stage, name)) }))),
      lockfileSha256: packageEvidence.lockfile.sha256,
    };
    await writeFile(join(stage, "release-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    const expectedOutput = [...names, "SHA256SUMS.txt", "release-manifest.json"].sort();
    const actualOutput = await directoryNames(stage);
    if (JSON.stringify(actualOutput) !== JSON.stringify(expectedOutput)) throw new Error("release output contains files outside the exact artifact manifest and its receipts");
    await assertReviewedHead(root, reviewed.sourceRevision, outputWithinSource ? temporary : undefined);
    await replaceOutput(stage, output);
    return { directory: output, sourceRevision: reviewed.sourceRevision, artifacts: names };
  } finally {
    if (packageEvidence) await rm(resolve(packageEvidence.extractedRoot, "..", ".."), { recursive: true, force: true }).catch(error => {
      process.stderr.write(`warning: could not remove temporary package verification files: ${error instanceof Error ? error.message : String(error)}\n`);
    });
    await rm(temporary, { recursive: true, force: true }).catch(error => {
      process.stderr.write(`warning: could not remove temporary release build files: ${error instanceof Error ? error.message : String(error)}\n`);
    });
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.length !== 0 && (args.length !== 2 || args[0] !== "--publication-target" || (args[1] !== "github-only" && args[1] !== "github-and-npm"))) {
    process.stderr.write("usage: bun run export:release [--publication-target github-only|github-and-npm]\n");
    process.exitCode = 1;
  } else exportRelease(args.length ? { destination: args[1] as "github-only" | "github-and-npm" } : {}).then(result => {
    process.stdout.write(`${JSON.stringify({ status: "prepared", ...result }, null, 2)}\n`);
  }).catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
