/** Candidate OMP status contract; final release qualification is separate. */
import type { OperationSourceContract } from './eligibility.ts';
import { cliSettingsContract } from './source-cli-settings-contracts.ts';
import { ompSettingsIdentity } from './source-omp-settings.ts';

export function ompSettingsContract(id: string, base: OperationSourceContract): OperationSourceContract {
  if (!ompSettingsIdentity(id)) throw Error('unreviewed OMP settings operation');
  const contract = cliSettingsContract(id, base);
  const schema = { type: 'object' as const, properties: { detected: { type: 'boolean' as const }, runnable: { type: 'null' as const }, configured: { type: ['boolean', 'null'] as ('boolean' | 'null')[] } }, required: ['detected', 'runnable', 'configured'], additionalProperties: false };
  const variants = contract.response.variants.map(variant => variant.statusCode === '200' ? { ...variant, content: variant.content.map(item => item.mediaType === 'application/json' ? { ...item, schema } : item) } : variant);
  return { ...contract, response: { ...contract.response, schema, variants }, confirmation: { required: true, reason: 'The check probes local PATH and files; a detected marker does not prove OMP can run.' } };
}
