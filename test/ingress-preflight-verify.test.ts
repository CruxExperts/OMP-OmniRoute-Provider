import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
    expect(() => verifyFreshIngressCohorts(rows, root)).toThrow(/differs from retained evidence/);
  } finally {
    for (const [index, name] of names.entries()) {
      const value = previous[index]; if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
    rmSync(root, { recursive: true, force: true });
  }
});
