/** Reviewed, secret-free projections for pinned settings-store read handlers. */
export const SETTINGS_STORE_IDENTITIES: Readonly<Record<string, readonly [string, string]>> = {
  'GET /api/settings/memory': ['d5d9731a711cc78685b8c0c4431514913151d803e5e50a7bdd6601c328800921', '6bf0df0a907fee397ea9c8603919ca62cf40d684'],
  'GET /api/settings/qdrant': ['bc6a33a334e7ff69a37b8e0c1942a94e013b6a7e904303c31b893a031ba341ce', '33f4f78e006e831416cbcc4ece2cf4e42d634e80'],
  'GET /api/settings/quota-store': ['a7500d4f5db927e99f76947fb769d8423f6a98842d8cb01eb1b076f7d6171072', 'f05ee8c4fd3fc025bac545a193e0a32b13ab3ac1'],
};
export function projectSettingsStore(identity: {operationId:string;sha256:string;gitBlobSha:string}, value:unknown):Record<string,unknown> {
 const expected=Object.hasOwn(SETTINGS_STORE_IDENTITIES,identity.operationId)?SETTINGS_STORE_IDENTITIES[identity.operationId]:undefined;
 if(!expected||expected[0]!==identity.sha256||expected[1]!==identity.gitBlobSha)throw Error('unreviewed settings source');
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid settings response');
 const row=value as Record<string,unknown>;
 if(identity.operationId==='GET /api/settings/memory') {if(typeof row.enabled!=='boolean')throw Error('invalid memory response');return {enabled:row.enabled};}
 if(identity.operationId==='GET /api/settings/qdrant') {if(typeof row.enabled!=='boolean'||typeof row.hasApiKey!=='boolean')throw Error('invalid qdrant response');return {enabled:row.enabled,hasApiKey:row.hasApiKey};}
 if(typeof row.redisUrlConfigured!=='boolean'||row.redisUrl!==null||typeof row.driver!=='string')throw Error('invalid quota store response');
 return {redisUrlConfigured:row.redisUrlConfigured};
}
