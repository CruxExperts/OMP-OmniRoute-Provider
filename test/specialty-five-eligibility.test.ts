import { expect, test } from 'bun:test';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SPECIALTY_FIVE_IDS } from '../src/admin/source-specialty-five.ts';

const heads = ['HEAD /api/v1/models', 'HEAD /api/v1/models/query', 'HEAD /api/v1/models/{model}'];
test('eligibility parser requires the evidence domain for each specialty and HEAD route', async () => {
  const release = JSON.parse(await readFile('contracts/release-eligibility.json', 'utf8'));
  const template = release.operations.find((row: any) => row.operationId === 'GET /api/combos/metrics');
  expect(template?.effectEvidence).toBeDefined();
  const upstream = await readFile('provenance/upstreams.json');
  for (const id of [...SPECIALTY_FIVE_IDS, ...heads]) {
    const expected = id.startsWith('HEAD ') ? 'v1-catalog-native' : 'specialty-five-native';
    const wrong = id.startsWith('HEAD ') ? 'specialty-five-native' : 'v1-catalog-native';
    for (const prefix of [expected, wrong]) {
      const dir = await mkdtemp(join(tmpdir(), 'specialty-eligibility-'));
      try {
        await mkdir(join(dir, 'src'), { recursive: true });
        await cp('src/admin', join(dir, 'src/admin'), { recursive: true });
        await mkdir(join(dir, 'contracts')); await mkdir(join(dir, 'provenance'));
        const row = structuredClone(template); row.operationId = id;
        row.effectEvidence.artifact = `provenance/qualification/${prefix}-${row.effectEvidence.sha256}.json`;
        await writeFile(join(dir, 'contracts/release-eligibility.json'), JSON.stringify({ ...release, operations: [row] }));
        await writeFile(join(dir, 'provenance/upstreams.json'), upstream);
        const reader = await import(pathToFileURL(join(dir, 'src/admin/eligibility.ts')).href);
        const parsed = reader.eligibilityFor(id, reader.createEligibilityIndex());
        expect(parsed.status).toBe(prefix === expected ? 'verified' : 'unavailable');
        if (prefix === expected) expect(parsed.effectSha256).toBe(row.effectEvidence.sha256);
      } finally { await rm(dir, { recursive: true, force: true }); }
    }
  }
});
