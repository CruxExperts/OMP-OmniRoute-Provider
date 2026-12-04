import { statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { sourceGraphRelative } from "./source-graph-path.fixture.ts";
import { loadPinnedModule, type PinnedExports } from "./pinned-handler.fixture.ts";
import { resolveQualificationSource } from "../../scripts/route-source-store.ts";

// Import only source-receipted modules; infrastructure edges are explicit below.
export function sourceGraph(overrides: Record<string, unknown> = {}) {
  const root = resolveQualificationSource(process.cwd()).root;
  const cache = new Map<string, PinnedExports>();
  function load(name: string): PinnedExports {
    const previous = cache.get(name);
    if (previous) return previous;
    const module = loadPinnedModule(name, specifier => {
      if (Object.hasOwn(overrides, specifier)) return overrides[specifier];
      const base = specifier.startsWith("@/") ? `src/${specifier.slice(2)}`
        : specifier.startsWith("@omniroute/open-sse/") ? `open-sse/${specifier.slice("@omniroute/open-sse/".length)}`
        : specifier.startsWith(".") ? `${dirname(name)}/${specifier}` : null;
      if (!base) throw new Error(`Unexpected import ${specifier} from ${name}`);
      const candidate = [base, `${base}.ts`, `${base}/index.ts`].map(x => resolve(root, x)).find(path => { try { return statSync(path).isFile(); } catch { return false; } });
      if (!candidate) throw new Error(`Missing pinned import ${specifier}`);
      return load(sourceGraphRelative(root, candidate));
    });
    cache.set(name, module);
    return module;
  }
  return load;
}
