import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { SETTINGS_CLUSTER_ALIAS_CONTROLLER, SETTINGS_CLUSTER_ALIAS_HTTP, settingsClusterAliasHttpDriver } from '../scripts/settings-cluster-evidence.ts';
import { validateFreshSettingsClusterAliases } from '../scripts/settings-cluster-fresh.ts';
import { validateFamilyCandidate } from '../scripts/assemble-qualification-candidate.ts';

test('the alias candidate stays held until current shared evidence is available', () => {
  const revision = 'a'.repeat(40), inventory = 'b'.repeat(64);
  const family = { status: 'held-not-production-qualification', coverageScope: 'pending-current-v1-catalog', baselineRevision: revision, baselineEligibilitySha256: inventory, operations: [] };
  expect(() => validateFamilyCandidate(family, revision, inventory)).toThrow('scoped research');
});

test('alias stock receipt binds the isolated fixture and rejects tampered observations', () => {
  const root = process.cwd();
  const read = (kind: string, hash: string) => readFileSync(`provenance/qualification/settings-cluster-${kind}-${hash}.json`);
  const bytes = read('result', SETTINGS_CLUSTER_ALIAS_HTTP);
  const result = JSON.parse(bytes.toString());
  const controller = JSON.parse(read('controller', SETTINGS_CLUSTER_ALIAS_CONTROLLER).toString());
  const driver = createHash('sha256').update(settingsClusterAliasHttpDriver(root)).digest('hex');
  expect(() => validateFreshSettingsClusterAliases(controller, bytes, result, driver)).not.toThrow();
  expect(() => validateFreshSettingsClusterAliases({ ...controller, network: 'host' }, bytes, result, driver)).toThrow();
  expect(() => validateFreshSettingsClusterAliases(controller, bytes, { ...result, cases: {} }, driver)).toThrow();
  expect(() => validateFreshSettingsClusterAliases(controller, Buffer.from('{}'), result, driver)).toThrow();
  expect(() => validateFreshSettingsClusterAliases(controller, bytes, result, '0'.repeat(64))).toThrow();
});
