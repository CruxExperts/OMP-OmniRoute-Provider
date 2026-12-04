import * as path from "node:path";

type PathOps = Pick<typeof path, "relative" | "isAbsolute" | "sep">;

/** Return only normalized package-relative paths, including on another Windows drive. */
export function sourceGraphRelative(root: string, candidate: string, ops: PathOps = path): string {
  const relative = ops.relative(root, candidate);
  if (!relative || ops.isAbsolute(relative) || relative === ".." || relative.startsWith(`..${ops.sep}`)) {
    throw new Error("Pinned source path escapes its root");
  }
  return relative.split(ops.sep).join("/");
}
