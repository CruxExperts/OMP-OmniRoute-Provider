import { expect, test } from "bun:test";
import { createConnection, createServer } from "node:net";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ownedDaemonPipe, stopOwnedSmokeDaemon } from "../scripts/smoke-owned-daemon.ts";

test("OMP 19.4.3 and 19.4.4 use lowercased xxh64 Windows pipe names", () => {
 expect(ownedDaemonPipe("C:\\ABC")).toBe("\\\\.\\pipe\\omp-daemon-b97c2e08fda0ea71");
 expect(ownedDaemonPipe("C:\\ABC")).toBe(ownedDaemonPipe("c:\\abc"));
 expect(ownedDaemonPipe("C:\\ABC")).toMatch(/^\\\\\.\\pipe\\omp-daemon-[0-9a-f]{16}$/);
 expect(ownedDaemonPipe("C:\\ABC")).not.toBe(ownedDaemonPipe("C:\\ABCD"));
});

test("owned daemon shutdown uses the private token, requires acknowledgement and observes exit", async () => {
 const dir = await mkdtemp(join(tmpdir(), "omp-owned-daemon-test-"));
 const server = createServer(socket => {
  let pending = "";
  socket.on("data", chunk => {
   pending += chunk.toString();
   let end: number;
   while ((end = pending.indexOf("\n")) >= 0) {
    const frame = JSON.parse(pending.slice(0, end)); pending = pending.slice(end + 1);
    if (frame.v === 1 && frame.token === "test-only-token") socket.write(JSON.stringify({ v: 1, daemon: { pid: 43210, build: "19.4.4" } }) + "\n");
    else if (frame.id === "smoke-shutdown" && frame.op === "shutdown") socket.write(JSON.stringify({ id: frame.id, ok: true, result: {} }) + "\n");
    else socket.destroy();
   }
  });
 });
 try {
  expect(await stopOwnedSmokeDaemon(dir)).toEqual({ observed: false, stopped: true });
  await writeFile(join(dir, "token"), "test-only-token");
  await new Promise<void>(done => server.listen(0, "127.0.0.1", done));
  const address = server.address(); if (!address || typeof address === "string") throw new Error("fixture listen failed");
  let probes = 0;
  const options = { connect: () => createConnection(address.port, "127.0.0.1"), alive: (pid: number) => { expect(pid).toBe(43210); return probes++ === 0; }, wait: async () => {} };
  expect(await stopOwnedSmokeDaemon(dir, options)).toEqual({ observed: true, stopped: true });
  await expect(stopOwnedSmokeDaemon(dir, { ...options, alive: () => true })).rejects.toThrow("exit not observed");
  await writeFile(join(dir, "token"), "wrong-token");
  await expect(stopOwnedSmokeDaemon(dir, options)).rejects.toThrow("rendezvous closed");
 } finally { await new Promise<void>(done => server.close(() => done())); await rm(dir, { recursive: true, force: true }); }
});

test("uncertain daemon shutdown retains the outer qualification workspace", async () => {
 const { cleanupNativeQualification, DockerCommandError } = await import("../scripts/qualify-release.ts");
 const paths: string[] = [];
 const error = new DockerCommandError("smoke failed", "", 'CRUX_SMOKE_DAEMON:{"observed":null,"stopped":false}\n', 1, "exit");
 await expect(cleanupNativeQualification("owned-work", "stage", false, error, async path => { paths.push(String(path)); }, "win32", async () => {})).rejects.toThrow("workspace retained");
 expect(paths).toEqual(["stage"]);
});
