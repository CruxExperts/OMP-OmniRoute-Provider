import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { lstat, mkdir, open, rmdir, unlink } from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, join, parse, resolve, sep } from "node:path";
import { getConfigPath } from "./config.ts";
import { createPrivateWindowsDirectory, verifyPrivateWindowsPath, verifyWindowsResultHierarchy } from "./private-path.ts";
import { TransportError } from "./transport.ts";

export interface RuntimeUpload {
  name: string;
  data: Uint8Array;
  mime: string;
  ext: string;
  kind: "audio" | "image" | "video" | "document";
}

export function detectMedia(data: Uint8Array): Pick<RuntimeUpload, "mime" | "ext" | "kind"> | undefined {
  const starts = (...bytes: number[]) => bytes.every((byte, index) => data[index] === byte);
  const ascii = (offset: number, text: string) => [...text].every((char, index) => data[offset + index] === char.charCodeAt(0));
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { mime: "image/png", ext: "png", kind: "image" };
  if (starts(0xff, 0xd8, 0xff)) return { mime: "image/jpeg", ext: "jpg", kind: "image" };
  if (ascii(0, "RIFF") && ascii(8, "WEBP")) return { mime: "image/webp", ext: "webp", kind: "image" };
  if (ascii(0, "%PDF-")) return { mime: "application/pdf", ext: "pdf", kind: "document" };
  if (ascii(0, "ID3") || (data.length >= 2 && data[0] === 0xff && (data[1]! & 0xe0) === 0xe0)) return { mime: "audio/mpeg", ext: "mp3", kind: "audio" };
  if (ascii(0, "RIFF") && ascii(8, "WAVE")) return { mime: "audio/wav", ext: "wav", kind: "audio" };
  if (ascii(0, "OggS")) return { mime: "audio/ogg", ext: "ogg", kind: "audio" };
  if (data.length >= 12 && ascii(4, "ftyp")) return { mime: "video/mp4", ext: "mp4", kind: "video" };
  if (starts(0x1a, 0x45, 0xdf, 0xa3)) return { mime: "video/webm", ext: "webm", kind: "video" };
  return undefined;
}

function invalid(): never { throw new TransportError("body-read", "invalid local file"); }
function tooLarge(): never { throw new TransportError("payload-too-large", "file exceeds size limit"); }
function same(a: { dev: number; ino: number }, b: { dev: number; ino: number }): boolean { return a.dev === b.dev && a.ino === b.ino; }

function safePath(input: string): string {
  if (!isAbsolute(input) || /[\p{Cc}\p{Bidi_Control}]/u.test(input) || (process.platform === "win32" && /^(?:\\\\|\/\/)/.test(input))) invalid();
  const path = resolve(input);
  if (process.platform !== "win32" && /^\/(?:dev|proc|sys)(?:\/|$)/.test(path)) invalid();
  return path;
}

async function checkComponents(path: string, protectedDirectories = false): Promise<void> {
  const root = parse(path).root;
  let current = root;
  const parts = path.slice(root.length).split(sep).filter(Boolean);
  for (const part of ["", ...parts]) {
    if (part) current = join(current, part);
    const info = await lstat(current);
    if (info.isSymbolicLink()) invalid();
    if (protectedDirectories && process.platform !== "win32") {
      const uid = process.getuid?.();
      if (uid === undefined || !info.isDirectory() || (info.uid !== 0 && info.uid !== uid)) invalid();
      // A root-owned sticky directory protects entries owned by this user.
      if ((info.mode & 0o022) !== 0 && !(info.uid === 0 && (info.mode & 0o1000) !== 0)) invalid();
    }
  }
}

export async function readUpload(input: string, multipart: boolean, signal: AbortSignal): Promise<RuntimeUpload> {
  signal.throwIfAborted();
  if (input.split(sep).includes("..")) invalid();
  const path = safePath(input);
  const limit = (multipart ? 7 : 5) * 1024 * 1024;
  await checkComponents(path);
  const before = await lstat(path);
  if (!before.isFile() || before.size === 0) invalid();
  if (before.size > limit) tooLarge();
  // Keep the management adapter graph out of the runtime until a user selects a file.
  const { validateReadableFile } = await import("./admin/adapters.ts");
  await validateReadableFile(path, limit);
  signal.throwIfAborted();
  const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  let data: Uint8Array;
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || !same(before, opened) || opened.size !== before.size || opened.mtimeMs !== before.mtimeMs) invalid();
    const buffer = new Uint8Array(before.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      signal.throwIfAborted();
      const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset > limit) tooLarge();
    if (offset !== before.size) invalid();
    data = buffer.subarray(0, offset);
    const afterOpen = await handle.stat();
    const after = await lstat(path);
    if (!same(before, afterOpen) || !same(before, after) || after.size !== before.size || afterOpen.size !== before.size || after.mtimeMs !== before.mtimeMs || afterOpen.mtimeMs !== before.mtimeMs || after.isSymbolicLink()) invalid();
    await checkComponents(path);
  } finally { await handle.close(); }
  signal.throwIfAborted();
  const media = detectMedia(data);
  const extension = extname(path).slice(1).toLowerCase();
  if (!media || !(extension === media.ext || (media.ext === "jpg" && extension === "jpeg"))) invalid();
  return { name: basename(path), data, ...media };
}

export function resultDirectory(): string {
  return join(dirname(getConfigPath()), "results", randomUUID());
}

export async function saveResults(directory: string, files: readonly { name: string; data: Uint8Array }[], signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  const root = safePath(join(dirname(getConfigPath()), "results"));
  if (safePath(directory) !== directory || dirname(directory) !== root || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(basename(directory)) || !files.length) invalid();
  const names = new Set<string>();
  for (const file of files) {
    if (!/^(?:result(?:-[1-9][0-9]*)?\.(?:json|txt|md|png|jpg|webp|mp3|wav|ogg|mp4|webm)|links\.json)$/.test(file.name) || names.has(file.name)) invalid();
    names.add(file.name);
  }
  await checkComponents(dirname(root), true);
  if (process.platform === "win32") await verifyWindowsResultHierarchy(dirname(root), signal);
  let rootCreated = false;
  let rootInfo;
  try { rootInfo = await lstat(root); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    try {
      if (process.platform === "win32") await createPrivateWindowsDirectory(root, signal);
      else await mkdir(root, { mode: 0o700 });
      rootCreated = true;
    } catch (creation) {
      if ((creation as NodeJS.ErrnoException).code !== "EEXIST") throw creation;
    }
    rootInfo = await lstat(root);
  }
  if (process.platform !== "win32" && rootInfo.uid !== process.getuid?.()) invalid();
  if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink() || (process.platform !== "win32" && (rootInfo.mode & 0o077) !== 0)) invalid();
  if (process.platform === "win32") await verifyPrivateWindowsPath(root, true, signal);
  signal.throwIfAborted();
  if (process.platform === "win32") {
    // The framework creates the directory with a protected ACL; precreating it
    // with mkdir would leave inherited rules and fail the privacy check.
    try { await lstat(directory); invalid(); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
    await createPrivateWindowsDirectory(directory, signal);
  } else await mkdir(directory, { mode: 0o700 });
  const created = await lstat(directory);
  if (!created.isDirectory() || created.isSymbolicLink()) invalid();
  const written: Array<{ path: string; dev: number; ino: number }> = [];
  let complete = false;
  try {
    for (const file of files) {
      signal.throwIfAborted();
      await checkComponents(directory, true);
      if (process.platform === "win32") await verifyWindowsResultHierarchy(directory, signal);
      const currentRoot = await lstat(root);
      if (!same(rootInfo, currentRoot) || !currentRoot.isDirectory() || currentRoot.isSymbolicLink()) invalid();
      const currentDir = await lstat(directory);
      if (!currentDir.isDirectory() || currentDir.isSymbolicLink() || !same(created, currentDir)) invalid();
      const path = join(directory, file.name);
      const handle = await open(path, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW ?? 0), 0o600);
      try {
        const info = await handle.stat();
        written.push({ path, dev: info.dev, ino: info.ino });
        if (!info.isFile()) invalid();
        if (process.platform === "win32") {
          await verifyPrivateWindowsPath(path, false, signal);
          const verified = await lstat(path);
          if (verified.isSymbolicLink() || !same(info, verified)) invalid();
        }
        signal.throwIfAborted();
        await handle.writeFile(file.data);
        await handle.sync();
        const after = await handle.stat();
        const pathInfo = await lstat(path);
        if (!after.isFile() || !same(info, after) || !same(info, pathInfo) || after.size !== file.data.byteLength || pathInfo.isSymbolicLink()) invalid();
      } finally { await handle.close(); }
    }
    await checkComponents(directory, true);
    if (!same(created, await lstat(directory)) || !same(rootInfo, await lstat(root))) invalid();
    signal.throwIfAborted();
    complete = true;
  } finally {
    if (!complete) {
      for (const file of written.reverse()) {
        try { const info = await lstat(file.path); if (same(info, file) && !info.isSymbolicLink()) await unlink(file.path); } catch { /* Preserve anything no longer owned by this operation. */ }
      }
      try { const info = await lstat(directory); if (same(info, created) && info.isDirectory()) await rmdir(directory); } catch { /* Preserve anything no longer owned by this operation. */ }
      if (rootCreated) try { const info = await lstat(root); if (same(info, rootInfo) && info.isDirectory()) await rmdir(root); } catch { /* Another result may now use this directory. */ }
    }
  }
}
