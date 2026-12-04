import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

test("preflight profile rejects route mapping and response drift", () => {
  const result = spawnSync("python3", [resolve(import.meta.dir, "ingress-preflight-cohort.test.py")], {
    encoding: "utf8", env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
  });
  expect(result.status).toBe(0);
  expect(result.stderr).toContain("OK");
}, 30000);
