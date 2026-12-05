import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import profile from "./fixtures/ingress-cohorts/api-preflight.json";
import { verifyFreshIngressCohorts } from "../scripts/ingress-cohort-verify.ts";

test("preflight promotion requires the entire cohort and a fresh replay", () => {
  const root = mkdtempSync(resolve(tmpdir(), "preflight-association-"));
  const fixtures = resolve(root, "test/fixtures/ingress-cohorts"), evidence = resolve(root, "provenance/qualification");
  mkdirSync(fixtures, { recursive: true }); mkdirSync(evidence, { recursive: true });
  const catalog = readFileSync(resolve(import.meta.dir, "fixtures/ingress-cohorts/catalog.json"));
  writeFileSync(resolve(fixtures, "catalog.json"), catalog);
  for (const name of Object.keys(JSON.parse(catalog.toString()).profiles)) copyFileSync(resolve(import.meta.dir, `fixtures/ingress-cohorts/${name}.json`), resolve(fixtures, `${name}.json`));
  const bytes = Buffer.from(JSON.stringify({ producer: "ingress-cohort", profile: "api-preflight", classification: "research-only-not-qualification" }));
  const sha256 = createHash("sha256").update(bytes).digest("hex"), artifact = `provenance/qualification/ingress-${sha256}.json`;
  writeFileSync(resolve(root, artifact), bytes);
  const rows = profile.operations.map(op => ({ status: "verified", operationId: op.operationId, ingressEvidence: { artifact, sha256 } }));
  const names = ["PINNED_INGRESS_NODE", "PINNED_INGRESS_ARCHIVE", "PINNED_INGRESS_DEPENDENCIES", "PINNED_INGRESS_BWRAP"] as const;
  const previous = names.map(name => process.env[name]);
  try {
    for (const name of names) delete process.env[name];
    expect(() => verifyFreshIngressCohorts(rows.slice(1), root)).toThrow(/Incomplete cohort/);
    expect(() => verifyFreshIngressCohorts(rows, root)).toThrow(/requires PINNED_INGRESS_NODE/);
    expect(() => verifyFreshIngressCohorts([{ ...rows[0]!, operationId: "OPTIONS /api/unreviewed" }], root)).toThrow(/not bound/);
    const scripts = resolve(root, "scripts"); mkdirSync(scripts);
    copyFileSync(resolve(import.meta.dir, "../scripts/ingress-cohort-lanes.py"), resolve(scripts, "ingress-cohort-lanes.py"));
    const producer = resolve(scripts, "ingress-cohort.py");
    writeFileSync(producer, `import json,pathlib,sys\np=pathlib.Path(sys.argv[sys.argv.index('--output-dir')+1]);p.mkdir()\np.joinpath('ingress-cohort-replay.json').write_text(${JSON.stringify(bytes.toString())})\n`);
    for (const name of names) process.env[name] = "/synthetic";
    expect(verifyFreshIngressCohorts(rows, root)).toBe(1);
    writeFileSync(producer, `import pathlib,sys\np=pathlib.Path(sys.argv[sys.argv.index('--output-dir')+1]);p.mkdir()\np.joinpath('ingress-cohort-replay.json').write_text('{}')\n`);
    try { verifyFreshIngressCohorts(rows, root); throw new Error("expected mismatch"); }
    catch (error) {
      expect(String(error)).toContain("differs from retained evidence");
      rmSync((error as Error & { workspace: string }).workspace, { recursive: true, force: true });
    }
    const grandchild = `import pathlib,signal,sys,time\np=pathlib.Path(sys.argv[1])\ndef stop(*_):\n time.sleep(.5)\n p.joinpath('finished').touch()\n sys.exit(0)\nsignal.signal(signal.SIGTERM,stop)\np.joinpath('ready').touch()\ntime.sleep(30)\n`;
    writeFileSync(producer, `import os,pathlib,signal,subprocess,sys,time\np=pathlib.Path(sys.argv[sys.argv.index('--output-dir')+1]);p.mkdir()\nsubprocess.Popen([sys.executable,'-c',${JSON.stringify(grandchild)},str(p)])\nwhile not p.joinpath('ready').exists(): time.sleep(.01)\nos.killpg(os.getpgrp(),signal.SIGTERM)\n`);
    let retained = "";
    try { verifyFreshIngressCohorts(rows, root); throw new Error("expected failure"); }
    catch (error) { retained = (error as Error & { workspace: string }).workspace; expect(existsSync(retained)).toBe(true); }
    const finished = resolve(retained, "capture-0/finished"), deadline = Date.now() + 5000;
    while (!existsSync(finished) && Date.now() < deadline) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    expect(existsSync(finished)).toBe(true);
    rmSync(retained, { recursive: true, force: true });
  } finally {
    for (const [index, name] of names.entries()) {
      const value = previous[index]; if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
    rmSync(root, { recursive: true, force: true });
  }
});
