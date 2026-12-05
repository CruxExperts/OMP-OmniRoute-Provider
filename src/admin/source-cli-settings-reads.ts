/** Bounded status views for held, source-pinned CLI-settings reads. */
export const CLI_SETTINGS_IDENTITIES: Readonly<Record<string,readonly [string,string]>> = {
 'GET /api/cli-tools/claude-settings':['4f2e688d0d8162b2374867c846ff4798c9b0786152ce9e68a036fd3a8c0014e0','b6030494126d56ccb729597b31019d08d7f94200'],
 'GET /api/cli-tools/cline-settings':['5b59a4f5acbdfb0d3c8bb8153eeab5d6611528074743acc84913b41fa0ff0367','5920f30089fee2b583b7945cf5d799cf34069e95'],
 'GET /api/cli-tools/droid-settings':['6e6bf4a8f807035c4e2155807c4857d4a3c0c8d2f9ab6b643957f0be13c98c81','1eaf8ea42e60126ede252edc5d2849fcba7f5faf'],
 'GET /api/cli-tools/kilo-settings':['90101f13014e41fccaf35b69c7896d239489458ab4ac15c6d95bad6573338d1c','4c6f9a284234c05c9aeecbdf9a5f71025babb320'],
 'GET /api/cli-tools/openclaw-settings':['d342d1c3dbfdc2daaaef25a06317d39fa1102567631ad4b7ebdbcf7f15378998','248318e8a7ff8243994299add1b7aa842341369d'],
 'GET /api/cli-tools/codewhale-settings':['75d85b01eb49803f466a247eca5097e2258cb44c92a9630d87d0a200d14a47af','3b6f1f3e9689532892e7c410470fd4267c68c96b'],
 'GET /api/cli-tools/codex-settings':['b496ec65a5ccc2fe596b65523d30a8b1510bfd13a7d4ace493e3eaf0de1c6b4b','fa2e370b44e89020038fbdfdc62e9a000d05a369'],
 'GET /api/cli-tools/crush-settings':['7affbf465a1b2ba84342a77c83a3fdbb5b009a24dc3de884170e39c8d1d35bdb','fc72f9013cddd59ad2122f3833a4540abe9420b6'],
 'GET /api/cli-tools/deepseek-tui-settings':['31fa83e6696796d06fdd9bd86c6496d1fef46f2ea5e9483da11688546989edfa','76ea68ffa2732b1e01ad97edff62fdd976ce4df8'],
 'GET /api/cli-tools/forge-settings':['4e1c4bc70539d52a0898fe5fab251e478a78ed59f893909461b48aaba17e9bef','c9041157a544c33ee41290cbe8323533b52733e6'],
 'GET /api/cli-tools/jcode-settings':['30defa64ad688d639ecf354aa41083fef62ad0319f273b1133f1dca8e18e25e1','51b4c274ea2d80e49414da83ecab803f3941deeb'],
 'GET /api/cli-tools/smelt-settings':['474041c68368d20d833250eb5d4269bb4c33ee782c7d794814a1537d2107ebb4','46c5fc6ad2f684ca5244574424676801f86c60f8'],
 'GET /api/cli-tools/omp-settings':['4d971675d0cc9ad7ad26f351599a0b1d2367991875da927f2d7ac90374afadb8','75b862ada0852e2edc35d5abcaa81c6804563d2f'],
};
const MASKED_NEGATIVE = new Set(['claude','cline','droid','kilo','openclaw','omp'].map(name=>`GET /api/cli-tools/${name}-settings`));
export function cliSettingsIdentity(id:string){return Object.hasOwn(CLI_SETTINGS_IDENTITIES,id)?CLI_SETTINGS_IDENTITIES[id]:undefined;}
/** Never return paths, raw configuration, command text, reasons or credentials. */
export function projectCliSettings(identity:{operationId:string;sha256:string;gitBlobSha:string},value:unknown):{installed:boolean;runnable:boolean|null;configured:boolean|null} {
 const expected=cliSettingsIdentity(identity.operationId);if(!expected||expected[0]!==identity.sha256||expected[1]!==identity.gitBlobSha)throw Error('unreviewed CLI settings source');
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid CLI settings response');const row=value as Record<string,unknown>;
 if(typeof row.installed!=='boolean')throw Error('invalid installed flag');
 if(identity.operationId==='GET /api/cli-tools/omp-settings'){
  if(row.installed&&typeof row.hasOmniRoute!=='boolean')throw Error('invalid OMP configuration flag');
  return {installed:row.installed,runnable:null,configured:row.installed&&row.hasOmniRoute===true?true:null};
 }
 if(typeof row.runnable!=='boolean')throw Error('invalid runnable flag');
 if(row.installed&&row.runnable&&typeof row.hasOmniRoute!=='boolean')throw Error('invalid configuration flag');
 return {installed:row.installed,runnable:row.runnable,configured:row.installed&&row.runnable?(row.hasOmniRoute===false&&MASKED_NEGATIVE.has(identity.operationId)?null:row.hasOmniRoute as boolean):null};
}
