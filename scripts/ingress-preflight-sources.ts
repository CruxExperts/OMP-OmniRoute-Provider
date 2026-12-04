import { readRouteSources } from "./route-source-store.ts";

// Derive operation identities from the authenticated upstream route manifest,
// independently of generated contracts and their mutable eligibility state.
const manifest = readRouteSources("provenance/route-sources.json") as any;
if (manifest.release?.commit !== "1c880c5c95b3f0240d5e4c6c8f0947ec46b5d25e" || !Array.isArray(manifest.routeFiles)) {
  throw new Error("Unexpected route source manifest");
}
function routePath(sourceFile: string): string {
  if (!/^src\/app\/.+\/route\.ts$/.test(sourceFile)) throw new Error("Invalid route source path");
  const parts = sourceFile.slice(8, -9).split("/").filter(part => !(part.startsWith("(") && part.endsWith(")")) && !part.startsWith("@"));
  return "/" + parts.map(part => {
    if (part.startsWith("[[...") && part.endsWith("]]")) return `*${part.slice(5, -2)}`;
    if (part.startsWith("[...") && part.endsWith("]")) return `*${part.slice(4, -1)}`;
    if (part.startsWith("[") && part.endsWith("]")) return `{${part.slice(1, -1)}}`;
    return part;
  }).filter(Boolean).join("/");
}
const routes = manifest.routeFiles.filter((route: any) => route.classification === "external" && route.exports.resolved.includes("OPTIONS"));
const operations = routes.map((route: any) => {
  if (routePath(route.sourceFile) !== route.routeTemplate) throw new Error("Route path does not match source");
  const template = route.routeTemplate.replace(/\*([A-Za-z0-9._~-]+)/g, "{$1}");
  return { operationId: `OPTIONS ${template}`, template, source: route.sourceFile, sha256: route.sha256, gitBlobSha: route.gitBlobSha };
});
if (operations.length > 1000 || new Set(operations.map((item: any) => item.operationId)).size !== operations.length) {
  throw new Error("Invalid or ambiguous OPTIONS source identities");
}
process.stdout.write(JSON.stringify(operations));
