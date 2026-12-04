import { expect, test } from "bun:test";
import { posix, win32 } from "node:path";
import { sourceGraphRelative } from "./fixtures/source-graph-path.fixture.ts";

test("source graph paths stay inside their root on POSIX and Windows", () => {
  expect(sourceGraphRelative("/tree/src", "/tree/src/a/b.ts", posix)).toBe("a/b.ts");
  expect(sourceGraphRelative("C:\\Tree\\src", "c:\\tree\\src\\a\\b.ts", win32)).toBe("a/b.ts");
  for (const [root, target, api] of [
    ["/tree/src", "/tree/src-else/a.ts", posix],
    ["C:\\tree\\src", "C:\\tree\\src-else\\a.ts", win32],
    ["C:\\tree\\src", "D:\\tree\\src\\a.ts", win32],
    ["C:\\tree\\src", "C:\\tree\\src", win32],
  ] as const) expect(() => sourceGraphRelative(root, target, api)).toThrow();
});
