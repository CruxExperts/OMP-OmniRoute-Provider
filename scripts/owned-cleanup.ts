import { rm } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

/** Retry only transient failures while removing a caller-owned directory. */
export async function removeOwnedTree(path: string, platform: NodeJS.Platform = process.platform, remove: typeof rm = rm, pause: (ms: number) => Promise<void> = ms => delay(ms)): Promise<void> {
  const attempts = platform === "win32" ? 4 : 1;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try { await remove(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); return; }
    catch (error) {
      const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
      if (attempt + 1 === attempts || !["EPERM", "EBUSY", "ENOTEMPTY"].includes(String(code))) throw error;
      await pause(500 * (attempt + 1));
    }
  }
}
