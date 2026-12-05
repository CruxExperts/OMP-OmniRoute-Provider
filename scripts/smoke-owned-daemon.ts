import { createConnection, type Socket } from "node:net";
import { lstat, readFile } from "node:fs/promises";
import { join, win32 } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

// OMP 19.4.3/19.4.4 natives/ipc/endpoint.rs: xxh64, seed 0, of resolved lower-case directory.
export function ownedDaemonPipe(directory: string): string {
  if (!win32.isAbsolute(directory)) throw new Error("daemon directory must be absolute");
  const normalized = win32.resolve(directory).toLowerCase();
  return `\\\\.\\pipe\\omp-daemon-${Bun.hash.xxHash64(normalized).toString(16).padStart(16, "0")}`;
}

type Frame = Record<string, unknown>;
async function exchange(socket: Socket, token: string): Promise<number> {
  return await new Promise<number>((resolve, reject) => {
    let buffer = "", stage = 0, pid = 0;
    const timer = setTimeout(() => finish(new Error("daemon rendezvous timed out")), 5000);
    const finish = (error?: Error) => {
      clearTimeout(timer); socket.destroy();
      if (error) reject(error); else resolve(pid);
    };
    socket.on("error", () => finish(new Error("daemon rendezvous unavailable")));
    socket.on("close", () => { if (stage !== 2) finish(new Error("daemon rendezvous closed")); });
    socket.on("connect", () => socket.write(`${JSON.stringify({ v: 1, token, client: { pid: process.pid, build: "smoke", exe: [] } })}\n`));
    socket.on("data", chunk => {
      buffer += chunk.toString("utf8");
      if (buffer.length > 8192) return finish(new Error("daemon response too large"));
      let end: number;
      while ((end = buffer.indexOf("\n")) >= 0) {
        let frame: Frame;
        try { frame = JSON.parse(buffer.slice(0, end)) as Frame; } catch { return finish(new Error("invalid daemon response")); }
        buffer = buffer.slice(end + 1);
        if (!frame || typeof frame !== "object" || Array.isArray(frame)) return finish(new Error("invalid daemon response"));
        if (stage === 0) {
          const daemon = frame && typeof frame === "object" && frame.daemon && typeof frame.daemon === "object" ? frame.daemon as Frame : undefined;
          if (frame.v !== 1 || !daemon || !Number.isSafeInteger(daemon.pid) || Number(daemon.pid) <= 0 || Number(daemon.pid) === process.pid || typeof daemon.build !== "string") return finish(new Error("invalid daemon identity"));
          pid = Number(daemon.pid); stage = 1;
          socket.write(`${JSON.stringify({ id: "smoke-shutdown", op: "shutdown" })}\n`);
        } else if (stage === 1) {
          if (frame.id !== "smoke-shutdown" || frame.ok !== true || !frame.result || typeof frame.result !== "object") return finish(new Error("daemon shutdown rejected"));
          stage = 2; finish(); return;
        } else return finish(new Error("unexpected daemon response"));
      }
    });
  });
}

/** Probe only the fresh private smoke directory; never start a daemon or signal a PID. */
export async function stopOwnedSmokeDaemon(directory: string, options: { connect?: (path: string) => Socket; alive?: (pid: number) => boolean; wait?: (ms: number) => Promise<void> } = {}): Promise<{ observed: boolean; stopped: boolean }> {
  const tokenPath = join(directory, "token");
  const info = await lstat(tokenPath).catch((error: NodeJS.ErrnoException) => { if (error.code === "ENOENT") return undefined; throw error; });
  if (!info) return { observed: false, stopped: true };
  if (!info.isFile() || info.isSymbolicLink() || info.size === 0 || info.size > 4096) throw new Error("invalid owned daemon token file");
  const token = (await readFile(tokenPath, "utf8")).trim();
  if (!token || token.length > 4096) throw new Error("invalid owned daemon token");
  const pid = await exchange((options.connect ?? createConnection)(ownedDaemonPipe(directory)), token);
  const alive = options.alive ?? ((value: number) => { try { process.kill(value, 0); return true; } catch (error) { if ((error as NodeJS.ErrnoException).code === "ESRCH") return false; throw new Error("cannot verify daemon exit"); } });
  const wait = options.wait ?? delay;
  for (let attempt = 0; attempt < 200; attempt++) { if (!alive(pid)) return { observed: true, stopped: true }; await wait(50); }
  throw new Error("owned daemon exit not observed");
}
