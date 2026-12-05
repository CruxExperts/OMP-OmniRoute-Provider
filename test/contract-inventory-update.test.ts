import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifyInventoryFile } from "../scripts/verify-contracts.ts";

const previous = '{"version":1}\n';
const verified = '{"version":2}\n';

async function withInventory(check: (path: string) => Promise<void>): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), "contract-inventory-"));
  const path = join(root, "operations.json");
  try {
    writeFileSync(path, previous);
    await check(path);
    expect(readdirSync(root)).toEqual(["operations.json"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("inventory update calls the verified generator once and preserves its exact bytes", async () => {
  await withInventory(async path => {
    let generations = 0;
    await verifyInventoryFile(path, true, async () => {
      generations++;
      return verified;
    });
    expect(generations).toBe(1);
    expect(readFileSync(path, "utf8")).toBe(verified);
  });
});

test("failed validation preserves the previous inventory", async () => {
  await withInventory(async path => {
    await expect(verifyInventoryFile(path, true, async () => {
      throw new Error("source mismatch");
    })).rejects.toThrow("source mismatch");
    expect(readFileSync(path, "utf8")).toBe(previous);
  });
});

test("read-only verification accepts exact bytes and rejects a stale inventory without replacing it", async () => {
  await withInventory(async path => {
    await verifyInventoryFile(path, false, async () => previous);
    await expect(verifyInventoryFile(path, false, async () => verified)).rejects.toThrow("differs");
    expect(readFileSync(path, "utf8")).toBe(previous);
  });
});
