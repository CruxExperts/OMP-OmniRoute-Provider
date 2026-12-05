/** Bounded key-group summaries for the exact pinned handlers. */
export const KEY_GROUP_READ_IDENTITIES: Readonly<Record<string, readonly [string,string]>> = {
  "GET /api/keys/groups": [
    "d6a88a89bb4a4bb8a7a25c5a11eff1d12ac62029634c5af118c84c095d6f55e9",
    "f0766dc59e838731774ce350c4c8c356ec00053f"
  ],
  "GET /api/keys/groups/{id}": [
    "11c7177692483f796fcb0d7470c077c95f69eb4008d3bd0c270f8270446e3806",
    "6cea718ba34cc045f43a6782a89d7f51312e11f6"
  ],
  "GET /api/keys/groups/{id}/keys": [
    "27e1d6c02dbf5c6c5435c9e84837187ed1c2536f0fa74f225f828d2ec6259cb2",
    "db2456142edc07c112c64044f90b9ff106420f95"
  ],
  "GET /api/keys/groups/{id}/permissions": [
    "3f39765c01bfbbb0133c24239858dad4aa53edd7c4e1679848ef09fe38d0d486",
    "dce04e0b1e0bbfde73a36343b0f9892a0f29d0f1"
  ]
};
export function projectKeyGroupRead(identity:{operationId:string;sha256:string;gitBlobSha:string}, value:unknown):Record<string,number> {
 const expected=KEY_GROUP_READ_IDENTITIES[identity.operationId];if(!expected||expected[0]!==identity.sha256||expected[1]!==identity.gitBlobSha)throw Error('unreviewed key group handler');
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid key group response');const body=value as Record<string,unknown>;
 const count=(v:unknown)=>{if(!Array.isArray(v))throw Error('invalid key group list');return v.length;};
 if(identity.operationId==='GET /api/keys/groups')return {groupCount:count(body.groups)};
 if(identity.operationId.endsWith('/keys'))return {memberCount:count(body.members)};
 if(identity.operationId.endsWith('/permissions'))return {permissionCount:count(body.permissions)};
 if(!body.group||typeof body.group!=='object'||Array.isArray(body.group))throw Error('invalid key group');const group=body.group as Record<string,unknown>;
 return {memberCount:count(body.members),permissionCount:count(group.permissions)};
}
