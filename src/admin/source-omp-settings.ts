/** Source-bound OMP status projection; detection does not establish runnability. */
import { cliSettingsIdentity, projectCliSettings } from './source-cli-settings-reads.ts';

export const OMP_SETTINGS_ID = 'GET /api/cli-tools/omp-settings';
export function ompSettingsIdentity(id: string): readonly [string, string] | undefined {
  return id === OMP_SETTINGS_ID ? cliSettingsIdentity(id) : undefined;
}
export function projectOmpSettings(identity: { operationId: string; sha256: string; gitBlobSha: string }, value: unknown): { detected: boolean; runnable: null; configured: boolean | null } {
  if (!ompSettingsIdentity(identity.operationId)) throw Error('unreviewed OMP settings source');
  const result = projectCliSettings(identity, value);
  return { detected: result.installed, runnable: null, configured: result.configured };
}
