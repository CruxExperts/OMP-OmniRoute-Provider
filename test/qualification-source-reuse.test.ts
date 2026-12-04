import { expect, test } from "bun:test";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { createTestCaseSourceHasher, testCaseSourceHash } from "../scripts/generate-contracts.ts";

const root = resolve(import.meta.dir, "..");

test("invocation-local reuse rechecks sidecars, imports and revision guards", async () => {
  const dir = `test/.qualification-reuse-${crypto.randomUUID()}`;
  const entry = `${dir}/case.ts`, second = `${dir}/other.ts`, dependency = `${dir}/dep.js`, extra = `${dir}/data.txt`;
  const absolute = (path: string) => resolve(root, path);
  await mkdir(absolute(dir));
  try {
    await writeFile(absolute(entry), 'import { value } from "./dep"; export { value };\n');
    await writeFile(absolute(second), 'import { value } from "./dep"; export { value };\n');
    await writeFile(absolute(dependency), "export const value = 1;\n");
    await writeFile(absolute(extra), "one\n");
    await writeFile(absolute(`${entry}.inputs.json`), JSON.stringify({ schemaVersion: 1, files: [extra] }));
    const hasher = createTestCaseSourceHasher();
    const original = hasher.hash(entry);
    expect(original).toBe(testCaseSourceHash(entry));
    const parsed = hasher.parsedSourceCount;
    expect(hasher.hash(entry)).toBe(original);
    expect(hasher.parsedSourceCount).toBe(parsed);
    expect(hasher.hash(second)).toBe(testCaseSourceHash(second));
    // The second entry is distinct; its shared dependency is not re-parsed.
    expect(hasher.parsedSourceCount).toBe(parsed + 1);
    await writeFile(absolute(extra), "two\n");
    const changedAuxiliary = hasher.hash(entry);
    expect(changedAuxiliary).not.toBe(original);
    expect(changedAuxiliary).toBe(testCaseSourceHash(entry));
    await writeFile(absolute(dependency), "export const value = 2;\n");
    expect(hasher.hash(entry)).not.toBe(changedAuxiliary);
    expect(hasher.parsedSourceCount).toBeGreaterThan(parsed);
    await writeFile(absolute(`${dir}/dep.ts`), "export const value = 3;\n");
    expect(hasher.hash(entry)).toBe(testCaseSourceHash(entry));
    const changedResolution = hasher.hash(entry);
    await rm(absolute(`${dir}/dep.ts`));
    expect(hasher.hash(entry)).not.toBe(changedResolution);
    await writeFile(absolute(entry), 'import { value } from "./missing"; export { value };\n');
    expect(() => hasher.hash(entry)).toThrow(/unresolved local test import/);
    await writeFile(absolute(entry), 'import { value } from "./dep"; export { value };\n');
    expect(hasher.hash(entry)).toBe(testCaseSourceHash(entry));
    await writeFile(absolute(`${entry}.inputs.json`), JSON.stringify({ schemaVersion: 1, files: [extra, extra] }));
    expect(() => hasher.hash(entry)).toThrow(/auxiliary evidence/);
    expect(() => hasher.hash(second, "not-a-revision")).toThrow("invalid test source revision");
    const revision = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
    const tracked = "test/fixtures/pinned-ingress/extracted/shutdown.ts";
    expect(hasher.hash(tracked, revision)).toBe(testCaseSourceHash(tracked, revision));
    expect(createTestCaseSourceHasher().parsedSourceCount).toBe(0);
  } finally { await rm(absolute(dir), { recursive: true, force: true }); }
});
