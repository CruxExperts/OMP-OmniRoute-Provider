import { expect, test } from 'bun:test';
import { HELD_BODYLESS_IDS, heldBodylessContract } from './fixtures/held-bodyless/family.ts';
test('held contracts keep methods, trust and settlement distinct', () => {
  const head = heldBodylessContract(HELD_BODYLESS_IDS[0]), options = heldBodylessContract(HELD_BODYLESS_IDS[1]);
  expect(head.auth.domain).toBe('runtime');
  expect(options.auth.sourcePolicy.status).toBe('unknown');
  expect(options.response.statusCodes).toEqual(['204']);
  expect(options.response.variants[0]?.headers.allow?.schema).toEqual({ type: 'string', const: 'POST, OPTIONS' });
  for (const contract of [head, options]) { expect(contract.sideEffect).toBe('lifecycle'); expect(contract.confirmation.required).toBe(true); expect(contract.retry.allowed).toBe(false); }
});
