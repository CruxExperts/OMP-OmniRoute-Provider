/** Additional single-model file settings with separately paired evidence. */
export const CLI_EXTRA_NAMES=['codex','droid','qwen'] as const;
const identities:Readonly<Record<string,readonly [string,string]>>={
 codex:['b496ec65a5ccc2fe596b65523d30a8b1510bfd13a7d4ace493e3eaf0de1c6b4b','fa2e370b44e89020038fbdfdc62e9a000d05a369'],
 droid:['6e6bf4a8f807035c4e2155807c4857d4a3c0c8d2f9ab6b643957f0be13c98c81','1eaf8ea42e60126ede252edc5d2849fcba7f5faf'],
 qwen:['433face15a0b8e9720afaf553dd0fd847a0e0717538ed5691ca0bd2ab91a23fc','da8240b8f9374d067dd1405e3849e8bf17f6ad94'],
};
export const CLI_EXTRA_IDS=CLI_EXTRA_NAMES.flatMap(name=>['POST','DELETE'].map(method=>`${method} /api/cli-tools/${name}-settings`));
export function cliExtraIdentity(id:string){if(!CLI_EXTRA_IDS.includes(id))return undefined;const name=id.slice(id.indexOf('/api/cli-tools/')+'/api/cli-tools/'.length,-'-settings'.length);return identities[name];}
