/** CLI settings siblings whose readers mask malformed and unreadable files. */
import {cliSettingsIdentity} from './source-cli-settings-reads.ts';
export const CLI_MASKED_IDS=['GET /api/cli-tools/claude-settings','GET /api/cli-tools/cline-settings','GET /api/cli-tools/droid-settings','GET /api/cli-tools/kilo-settings','GET /api/cli-tools/openclaw-settings'] as const;
export function cliMaskedIdentity(id:string){return CLI_MASKED_IDS.includes(id as typeof CLI_MASKED_IDS[number])?cliSettingsIdentity(id):undefined;}
