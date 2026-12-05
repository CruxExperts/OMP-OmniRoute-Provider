/** Candidate siblings with distinct missing-file and read-failure behavior. */
import {cliSettingsIdentity} from './source-cli-settings-reads.ts';
export const CLI_SEVEN_IDS=['GET /api/cli-tools/codewhale-settings','GET /api/cli-tools/codex-settings','GET /api/cli-tools/crush-settings','GET /api/cli-tools/deepseek-tui-settings','GET /api/cli-tools/forge-settings','GET /api/cli-tools/jcode-settings','GET /api/cli-tools/smelt-settings'] as const;
export function cliSevenIdentity(id:string){return CLI_SEVEN_IDS.includes(id as typeof CLI_SEVEN_IDS[number])?cliSettingsIdentity(id):undefined;}
