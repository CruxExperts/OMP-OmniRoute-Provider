import { loadPinnedModule, type PinnedExports } from "./pinned-handler.fixture.ts";

type Lifecycle = PinnedExports & {
  markServerStarting(): void;
  markServerReady(): void;
  markServerStopping(): void;
};
type Probe = PinnedExports & { GET(): Response; HEAD(): Response };

/** Direct receipt-verified source; the telemetry boundary counts GET observations. */
export function createHealthzOnlyFixture() {
  let lagSamples = 0;
  const lifecycle = loadPinnedModule("src/lib/serverLifecycle.ts", (name) => { throw new Error(`Unexpected lifecycle import: ${name}`); }) as Lifecycle;
  const handler = loadPinnedModule("src/app/healthz/route.ts", (name) => {
    if (name === "@/lib/serverLifecycle") return lifecycle;
    if (name === "@/lib/healthzLag") return { observeHealthzEventLoopLag: () => { lagSamples++; } };
    throw new Error(`Unexpected healthz import: ${name}`);
  }) as Probe;
  return { lifecycle, handler, lagSamples: () => lagSamples };
}
