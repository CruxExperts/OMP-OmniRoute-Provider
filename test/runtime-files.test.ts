import { afterEach, expect, test } from "bun:test";
import { chmod, mkdtemp, mkdir, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setAgentDirResolverForTests } from "../src/config.ts";
import { createPrivateWindowsDirectory } from "../src/private-path.ts";
import { detectMedia, readUpload, resultDirectory, saveResults } from "../src/runtime-files.ts";

let root: string | undefined;
afterEach(async () => {
  setAgentDirResolverForTests(undefined);
  if (root) await rm(root, { recursive: true, force: true });
  root = undefined;
});

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0]);
const signal = () => new AbortController().signal;

async function fixture(): Promise<string> {
  root = await mkdtemp(join(tmpdir(), "runtime-files-"));
  if (process.platform === "win32") {
    const profile = join(root, "profile");
    await createPrivateWindowsDirectory(profile);
    await createPrivateWindowsDirectory(join(profile, "omniroute"));
    setAgentDirResolverForTests(() => profile);
  } else {
    setAgentDirResolverForTests(() => root!);
    await mkdir(join(root, "omniroute"), { mode: 0o700 });
  }
  return root;
}

test("recognizes supported media and rejects unknown bytes", () => {
  for (const [data, mime] of [[png, "image/png"], [Buffer.from([255, 216, 255]), "image/jpeg"], [Buffer.from("RIFF0000WEBP"), "image/webp"], [Buffer.from("%PDF-1.7"), "application/pdf"], [Buffer.from("ID3audio"), "audio/mpeg"], [Buffer.from("RIFF0000WAVE"), "audio/wav"], [Buffer.from("OggSdata"), "audio/ogg"], [Buffer.from("0000ftypmp42"), "video/mp4"], [Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), "video/webm"]] as const) expect(detectMedia(data)?.mime).toBe(mime);
  expect(detectMedia(Buffer.from("invalid"))).toBeUndefined();
});

test("reads immutable bounded uploads and rejects wrong types and symlinks", async () => {
  const dir = await fixture();
  const file = join(dir, "image.png");
  await writeFile(file, png);
  expect(await readUpload(file, false, signal())).toEqual({ name: "image.png", data: png, mime: "image/png", ext: "png", kind: "image" });
  await writeFile(join(dir, "wrong.jpg"), png);
  await expect(readUpload(join(dir, "wrong.jpg"), false, signal())).rejects.toThrow();
  await symlink(file, join(dir, "link.png"));
  await expect(readUpload(join(dir, "link.png"), false, signal())).rejects.toThrow();
  await symlink(dir, join(dir, "linkdir"));
  await expect(readUpload(join(dir, "linkdir", "image.png"), false, signal())).rejects.toThrow();
  await writeFile(join(dir, "large.png"), new Uint8Array(5 * 1024 * 1024 + 1));
  await expect(readUpload(join(dir, "large.png"), false, signal())).rejects.toMatchObject({ code: "payload-too-large" });
  const aborted = new AbortController(); aborted.abort();
  await expect(readUpload(file, false, aborted.signal)).rejects.toThrow();
});

test("saves private results without overwriting or following symlinks", async () => {
  const dir = await fixture();
  const destination = resultDirectory();
  await saveResults(destination, [{ name: "result.json", data: Buffer.from("{}") }], signal());
  expect(await readFile(join(destination, "result.json"), "utf8")).toBe("{}");
  if (process.platform !== "win32") {
    expect((await stat(destination)).mode & 0o777).toBe(0o700);
    expect((await stat(join(destination, "result.json"))).mode & 0o777).toBe(0o600);
  }
  await expect(saveResults(destination, [{ name: "result.json", data: png }], signal())).rejects.toThrow();
  expect(await readFile(join(destination, "result.json"), "utf8")).toBe("{}");
  await expect(saveResults(resultDirectory(), [{ name: "../escape", data: png }], signal())).rejects.toThrow();
  await expect(saveResults(join(dir, "elsewhere"), [{ name: "result.json", data: png }], signal())).rejects.toThrow();
});

test("failed second write removes only operation-owned results", async () => {
  await fixture();
  const destination = resultDirectory();
  const first = {name:"result-1.png", data:png};
  const second = {name:"result-2.png", get data(): Uint8Array { throw new Error("write interrupted"); }};
  await expect(saveResults(destination, [first,second],signal())).rejects.toThrow("write interrupted");
  await expect(stat(destination)).rejects.toMatchObject({code:"ENOENT"});
});

test("rejects normalized forbidden roots and walks literal native components", async () => {
  const dir = await fixture();
  if (process.platform === "win32") {
    await expect(readUpload("\\\\?\\C:\\secret.png", false, signal())).rejects.toThrow();
    return;
  }
  await expect(readUpload("//dev/null", false, signal())).rejects.toThrow();
  const actual = join(dir, "literal\\name");
  await mkdir(actual);
  await writeFile(join(actual, "image.png"), png);
  expect((await readUpload(join(actual, "image.png"), false, signal())).mime).toBe("image/png");
  await symlink(actual, join(dir, "literal\\link"));
  await expect(readUpload(join(dir, "literal\\link", "image.png"), false, signal())).rejects.toThrow();
});

test("refuses results below a replaceable ancestor before creating output", async () => {
  if (process.platform === "win32") return;
  const dir = await fixture();
  const destination = resultDirectory();
  await chmod(dir, 0o777);
  try {
    await expect(saveResults(destination, [{ name: "result.txt", data: Buffer.from("private") }], signal())).rejects.toThrow();
    await expect(stat(join(dir, "omniroute", "results"))).rejects.toMatchObject({ code: "ENOENT" });
  } finally { await chmod(dir, 0o700); }
});
