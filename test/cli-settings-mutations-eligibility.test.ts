import { expect, test } from 'bun:test';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CLI_MUTATION_IDS } from '../src/admin/source-cli-settings-mutations.ts';

test('CLI settings receipts enable only their recorded methods', async () => {
  const release = JSON.parse(await readFile('contracts/release-eligibility.json', 'utf8'));
  const template = release.operations.find((row: {operationId: string}) => row.operationId === 'GET /api/combos/metrics');
  const dir = await mkdtemp(join(tmpdir(), 'cli-mutation-eligibility-'));
  try {
    await mkdir(join(dir, 'src'));
    await cp('src/admin', join(dir, 'src/admin'), {recursive: true});
    await mkdir(join(dir, 'contracts'));
    await mkdir(join(dir, 'provenance'));
    const operations = CLI_MUTATION_IDS.map(operationId => {
      const row = structuredClone(template);
      row.operationId = operationId;
      row.effectEvidence.artifact = `provenance/qualification/cli-settings-mutations-native-${row.effectEvidence.sha256}.json`;
      return row;
    });
    await writeFile(join(dir, 'contracts/release-eligibility.json'), JSON.stringify({...release, operations}));
    await writeFile(join(dir, 'provenance/upstreams.json'), await readFile('provenance/upstreams.json'));
    const reader = await import(pathToFileURL(join(dir, 'src/admin/eligibility.ts')).href);
    const index = reader.createEligibilityIndex();
    for (const id of CLI_MUTATION_IDS) expect(reader.eligibilityFor(id, index).status).toBe('verified');
    expect(reader.eligibilityFor('POST /api/cli-tools/codex-settings', index).status).toBe('unavailable');
    expect(reader.operationRequiresEffectEvidence('POST /api/cli-tools/codex-settings')).toBe(true);
    expect(reader.operationRequiresEffectEvidence('PATCH /api/cli-tools/codex-settings')).toBe(false);
  } finally {
    await rm(dir, {recursive: true, force: true});
  }
});
