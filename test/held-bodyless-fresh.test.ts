import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { validateHeldBodylessStock } from './fixtures/held-bodyless/stock/fresh.ts';
const dir = 'test/fixtures/held-bodyless/stock/';
const bytes = readFileSync(dir + 'result.json'), controller = JSON.parse(readFileSync(dir + 'controller.json', 'utf8'));
const driver = createHash('sha256').update(readFileSync(dir + 'http-driver.mjs')).digest('hex');
const hash = (v: Buffer) => createHash('sha256').update(v).digest('hex');
test('fresh comparison binds both routes, credentials, fault recovery and isolation', () => {
  expect(() => validateHeldBodylessStock(controller, bytes, driver)).not.toThrow();
  for (const changed of [{ ...controller, network: 'host' }, { ...controller, removed: false }, { ...controller, driverSha256: '0'.repeat(64) }]) expect(() => validateHeldBodylessStock(changed, bytes, driver)).toThrow();
  for (const mutate of [
    (r: any) => { r.cases.health_head.cases.invalid.status = 200; },
    (r: any) => { r.cases.a2a_options.recovered.allowMethods = 'GET'; },
    (r: any) => { delete r.cases.health_head; },
  ]) { const result = JSON.parse(bytes.toString()); mutate(result); const altered = Buffer.from(JSON.stringify(result)); expect(() => validateHeldBodylessStock({ ...controller, resultSha256: hash(altered) }, altered, driver)).toThrow(); }
});
