/** Fresh replay of the held family; does not grant production eligibility. */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const anchor = 'f97505c43cefb21ba1985c0ac5bd20bbbb7d158bc18a52adde9a09016b157b44';
const currentHealth = { anchor: 'cbf21fb794d1184956a64d6e41827f9193cd279bff1cdc173e93032fb5c32f2d', group: '4f412e64db2216268a4284dc4ac38d669719e6419b5069179a54972b047fdb06' } as const;
const producer = '5f02cc6043bbba9605f703bcd1bcffd648703a9bb5590c1f2bf3e14b744c8bb0';
const group = 'c3cc6c13d0b9eea5c91c2225bbde50a4b59f7f403dde5dfd55406a0f36802516';
const image = 'sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32';
const hash = (v: Uint8Array) => createHash('sha256').update(v).digest('hex');
function need(value: unknown): asserts value { if (!value) throw Error('Invalid held bodyless stock observation'); }
function object(value: unknown): Record<string, any> { need(value && typeof value === 'object' && !Array.isArray(value)); return value as Record<string, any>; }
export function validateHeldBodylessStock(controllerValue: unknown, resultBytes: Uint8Array, driverSha: string, binding: { anchor: string; group: string } = { anchor, group }): void {
  const c = object(controllerValue), r = object(JSON.parse(Buffer.from(resultBytes).toString()));
  need(c.schemaVersion === 1 && c.backend === 'rootless-podman' && c.profile === 'sqlite-read' && c.group === 'held-bodyless' && c.manifest === image && c.config === 'sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680' && c.platform === 'linux/amd64');
  need(c.network === 'none' && c.uid === 1000 && c.readonlyBind === true && c.readonlyRoot === true && c.isolatedNamespaceChecksPassed === true && c.freshData === true && c.removed === true && c.completed === true && c.memoryBytes === 4294967296 && c.cpuQuota === 200000);
  need(c.driverSha256 === driverSha && c.nativeCapsuleSha256 === binding.anchor && c.producerSha256 === producer && c.groupSha256 === binding.group && c.resultSha256 === hash(resultBytes));
  need(r.classification === 'research-only-not-qualification' && r.stage === 'complete' && r.image === image && JSON.stringify(r.seedCounts) === '{"synthetic_home":0}' && typeof r.rowsUnchanged === 'boolean');
  const cases = object(r.cases); need(JSON.stringify(Object.keys(cases).sort()) === '["a2a_options","health_head"]');
  const health = object(cases.health_head), a2a = object(cases.a2a_options), h = object(health.cases), a = object(a2a.cases);
  const variants = ['anonymous', 'invalid', 'valid', 'origin'];
  need(JSON.stringify(Object.keys(h).sort()) === JSON.stringify([...variants].sort()) && JSON.stringify(Object.keys(a).sort()) === JSON.stringify([...variants].sort()));
  for (const [name, status] of [['anonymous', 401], ['invalid', 401], ['valid', 200], ['origin', 401]] as const) {
    const row = object(h[name]); need(row.status === status && row.empty === true && row.contentType === 'application/json' && row.routeClass === 'CLIENT_API');
  }
  for (const value of [...Object.values(a), a2a.fault, a2a.recovered]) {
    const row = object(value); need(row.status === 204 && row.empty === true && row.allow === 'POST, OPTIONS' && row.allowMethods === 'POST, OPTIONS' && row.allowHeaders === 'Content-Type, Authorization' && row.allowOrigin === null && row.routeClass === null);
  }
  for (const value of [health.fault, health.recovered]) { const row = object(value); need(row.status === 200 && row.empty === true && row.contentType === 'application/json'); }
  for (const row of [health, a2a]) need(Array.isArray(row.changedTables) && row.changedTables.every((v: unknown) => v === 'key_value' || v === 'proxy_payload_traffic'));
}
export function replayHeldBodyless(root: string, mode: 'historical' | 'current-health' = 'historical'): number {
  need(isAbsolute(root) && realpathSync(root) === root);
  const wrapper = process.env.PINNED_INGRESS_PODMAN; need(wrapper && isAbsolute(wrapper) && realpathSync(wrapper) === wrapper);
  const binding = mode === 'current-health' ? currentHealth : { anchor, group };
  const native = resolve(root, `provenance/qualification/v1-catalog-native-${binding.anchor}.json`), dir = resolve(root, 'test/fixtures/held-bodyless/stock');
  need(hash(readFileSync(native)) === binding.anchor); const driverSha = hash(readFileSync(resolve(dir, 'http-driver.mjs')));
  const stage = execFileSync('python3', [mode === 'current-health' ? resolve(root, 'test/fixtures/health-head/http-stage.py') : resolve(dir, 'stage.py'), native], { cwd: root, encoding: 'utf8', timeout: 120000 }).trim();
  const state = realpathSync(resolve(root, mode === 'current-health' ? '.agents/state/health-head' : '.agents/state/held-bodyless')), rel = relative(state, stage);
  need(isAbsolute(stage) && realpathSync(stage) === stage && /^http-stage-[A-Za-z0-9_]+$/.test(rel) && !rel.startsWith(`..${sep}`));
  const parent = mkdtempSync(resolve(state, 'fresh-'));
  try {
    const output = resolve(parent, 'case');
    const completed = object(JSON.parse(execFileSync('python3', [resolve(stage, 'scripts/official-image-ingress.py'), '--profile', 'sqlite-read', '--group', 'held-bodyless', '--native-capsule', native, '--output-dir', output], { cwd: root, encoding: 'utf8', timeout: 900000, maxBuffer: 1024 * 1024 })));
    need(completed.profile === 'sqlite-read' && completed.completed === true);
    validateHeldBodylessStock(JSON.parse(readFileSync(resolve(output, 'controller.json'), 'utf8')), readFileSync(resolve(output, 'result.json')), driverSha, binding);
    rmSync(stage, { recursive: true, force: true }); rmSync(parent, { recursive: true, force: true }); return 2;
  } catch { const error = Error('Held bodyless replay failed; private workspace retained'); Object.defineProperty(error, 'workspace', { value: parent, enumerable: false }); Object.defineProperty(error, 'stage', { value: stage, enumerable: false }); throw error; }
}
