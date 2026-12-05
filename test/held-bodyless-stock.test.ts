import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const root = 'test/fixtures/held-bodyless/stock/';
const bytes = (name: string) => readFileSync(root + name);
const digest = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
const parse = (name: string) => JSON.parse(bytes(name).toString());

function validate(controller: any, result: any): void {
  if (controller.schemaVersion !== 1 || controller.backend !== 'rootless-podman' || controller.profile !== 'sqlite-read' || controller.group !== 'held-bodyless' || controller.manifest !== 'sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32' || controller.config !== 'sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680' || controller.platform !== 'linux/amd64' || controller.network !== 'none' || controller.uid !== 1000 || !controller.readonlyBind || !controller.readonlyRoot || !controller.isolatedNamespaceChecksPassed || !controller.freshData || !controller.removed || !controller.completed || controller.memoryBytes !== 4294967296 || controller.cpuQuota !== 200000 || controller.driverSha256 !== digest(bytes('http-driver.mjs')) || controller.nativeCapsuleSha256 !== 'f97505c43cefb21ba1985c0ac5bd20bbbb7d158bc18a52adde9a09016b157b44' || controller.producerSha256 !== '5f02cc6043bbba9605f703bcd1bcffd648703a9bb5590c1f2bf3e14b744c8bb0' || controller.groupSha256 !== 'c3cc6c13d0b9eea5c91c2225bbde50a4b59f7f403dde5dfd55406a0f36802516' || controller.resultSha256 !== digest(bytes('result.json'))) throw Error('invalid controller binding');
  if (result.classification !== 'research-only-not-qualification' || result.stage !== 'complete' || result.image !== controller.manifest || JSON.stringify(result.seedCounts) !== '{"synthetic_home":0}' || JSON.stringify(Object.keys(result.cases).sort()) !== '["a2a_options","health_head"]') throw Error('invalid observation');
  const health = result.cases.health_head, a2a = result.cases.a2a_options;
  for (const [name, status] of [['anonymous', 401], ['invalid', 401], ['valid', 200], ['origin', 401]] as const) {
    const row = health.cases[name];
    if (row.status !== status || !row.empty || row.contentType !== 'application/json' || row.routeClass !== 'CLIENT_API') throw Error('health observation drift');
  }
  for (const row of [...Object.values(a2a.cases), a2a.fault, a2a.recovered] as any[]) {
    if (row.status !== 204 || !row.empty || row.allow !== 'POST, OPTIONS' || row.allowMethods !== 'POST, OPTIONS' || row.allowHeaders !== 'Content-Type, Authorization' || row.allowOrigin !== null || row.routeClass !== null) throw Error('a2a observation drift');
  }
  if (health.fault.status !== 200 || health.recovered.status !== 200 || !health.fault.empty || !health.recovered.empty || health.changedTables.length || a2a.changedTables.length || !result.rowsUnchanged) throw Error('fault or table observation drift');
}

test('retained stock observation is bound and rejects route or controller drift', () => {
  const controller = parse('controller.json'), result = parse('result.json');
  expect(() => validate(controller, result)).not.toThrow();
  const changed = structuredClone(result); changed.cases.a2a_options.cases.valid.allowMethods = 'GET';
  expect(() => validate(controller, changed)).toThrow();
  expect(() => validate({ ...controller, network: 'host' }, result)).toThrow();
});
