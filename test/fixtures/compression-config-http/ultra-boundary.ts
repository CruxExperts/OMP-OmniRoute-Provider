// The isolated HTTP pilot records the invocation and refuses actual SLM work.
import { appendFileSync } from 'node:fs';
export async function maybePrewarmUltraSlmOnConfig(config: { ultraEngine?: string; ultraSlmPrewarm?: boolean }): Promise<void> {
  if (process.env.INGRESS_EVENT_FILE !== '/work/data/events.jsonl') throw Error('fixture event path required');
  appendFileSync(process.env.INGRESS_EVENT_FILE, JSON.stringify({ event: 'compression:prewarm-boundary' }) + '\n', { mode: 0o600 });
  if (config.ultraEngine === 'slm' && config.ultraSlmPrewarm) throw Error('isolated HTTP prewarm not executed');
}
