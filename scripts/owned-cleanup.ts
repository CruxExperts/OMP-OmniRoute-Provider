import { execFile } from "node:child_process";
import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
type CleanupObservation = { status: "ok" | "error"; stage: "validate" | "scan" | "remove" | "removed" | "already-absent"; category: "root" | "outside" | "workspace" | "profile" | "node_modules" | "approved-auxiliary" | "regression-host" | "package" | "other"; kind: "unknown" | "reparse" | "non-directory" | "entry-limit" | "directory" | "file" | "missing"; winError: number | null; errno: number | null; entries: number; readOnly: boolean | null; reparse: boolean | null };

/** Only accept the bounded, non-path diagnostic shape from the native helper. */
export function parseOwnedCleanupObservation(value: unknown): CleanupObservation {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid native cleanup observation");
  const item = value as Record<string, unknown>;
  if (Object.keys(item).sort().join(",") !== "category,entries,errno,kind,readOnly,reparse,stage,status,winError"
    || !["ok", "error"].includes(String(item.status)) || !["validate", "scan", "remove", "removed", "already-absent"].includes(String(item.stage))
    || !["root", "outside", "workspace", "profile", "node_modules", "approved-auxiliary", "regression-host", "package", "other"].includes(String(item.category))
    || !["unknown", "reparse", "non-directory", "entry-limit", "directory", "file", "missing"].includes(String(item.kind))
    || !(item.winError === null || Number.isInteger(item.winError) && (item.winError as number) >= 0 && (item.winError as number) <= 65535)
    || !(item.errno === null || Number.isInteger(item.errno) && (item.errno as number) >= 0 && (item.errno as number) <= 4096)
    || !(item.readOnly === null || typeof item.readOnly === "boolean") || !(item.reparse === null || typeof item.reparse === "boolean")
    || !Number.isInteger(item.entries) || (item.entries as number) < 0 || (item.entries as number) > 100000
    || (item.status === "ok") !== ["removed", "already-absent"].includes(String(item.stage))) throw new Error("invalid native cleanup observation");
  return item as CleanupObservation;
}

async function pythonCleanup(path: string): Promise<CleanupObservation> {
  try {
    const env: NodeJS.ProcessEnv = {};
    for (const [name, value] of Object.entries(process.env)) if (["PATH", "PATHEXT", "SYSTEMROOT", "WINDIR", "TEMP", "TMP"].includes(name.toUpperCase())) env[name] = value;
    const result = await execFileAsync("python", ["-I", resolve(import.meta.dir, "owned-cleanup.py"), path], { timeout: 30_000, maxBuffer: 8192, windowsHide: true, env });
    return parseOwnedCleanupObservation(JSON.parse(result.stdout));
  } catch (error) {
    const result = error as { stdout?: unknown; killed?: boolean; code?: unknown };
    if (result.killed || typeof result.stdout !== "string" || result.stdout.length > 8192) throw new Error("native owned cleanup unavailable or incomplete", { cause: error });
    const observation = parseOwnedCleanupObservation(JSON.parse(result.stdout));
    if (observation.status !== "error") throw new Error("invalid native cleanup exit status");
    return observation;
  }
}

/** Only caller-owned trees qualify; never retry an uncertain native cleanup. */
export async function removeOwnedTree(path: string, platform: NodeJS.Platform = process.platform, remove: typeof rm = rm, pause: (ms: number) => Promise<void> = ms => delay(ms), fallback?: (path: string) => Promise<CleanupObservation>): Promise<void> {
  const native = fallback ?? (platform === "win32" && remove === rm ? pythonCleanup : undefined);
  const attempts = platform === "win32" && !native ? 4 : 1;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try { await remove(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); return; }
    catch (error) {
      const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
      if (platform === "win32" && native && ["EPERM", "EBUSY", "ENOTEMPTY"].includes(String(code))) {
        const observation = parseOwnedCleanupObservation(await native(path));
        process.stderr.write(`CRUX_OWNED_CLEANUP:${JSON.stringify(observation)}\n`);
        if (observation.status === "ok") return;
        throw Object.assign(new Error(`native owned cleanup failed (${observation.stage}:${observation.category}:${observation.kind})`, { cause: error }), { code });
      }
      if (attempt + 1 === attempts || !["EPERM", "EBUSY", "ENOTEMPTY"].includes(String(code))) throw error;
      await pause(500 * (attempt + 1));
    }
  }
}
