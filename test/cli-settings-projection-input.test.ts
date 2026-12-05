import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { cliDescriptors } from '../scripts/cli-seven-stage.ts';
import { CLI_MASKED_IDS } from '../src/admin/source-cli-masked.ts';
import { CLI_SEVEN_IDS } from '../src/admin/source-cli-seven.ts';
import { getOperation } from '../src/admin/registry.ts';

test('qualified CLI inputs reproduce the captured descriptors without their verification receipts', () => {
  for (const [family, ids] of [['seven', CLI_SEVEN_IDS], ['masked', CLI_MASKED_IDS]] as const) {
    const input = new URL(`./fixtures/cli-${family}/source-inputs-capture.json`, import.meta.url);
    const captured = JSON.parse(readFileSync(input, 'utf8'));
    const descriptors = cliDescriptors(ids);
    for (const id of ids) {
      expect(getOperation(id)?.qualification).toBeDefined();
      expect(descriptors[id]).not.toHaveProperty('qualification');
    }
    expect(createHash('sha256').update(JSON.stringify(descriptors)).digest('hex')).toBe(captured.descriptorSha256);
  }
});
