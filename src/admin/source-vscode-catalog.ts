/** Closed identities for the pinned VS Code catalog reads. */
export const VSCODE_CATALOG_IDENTITIES: Readonly<Record<string, readonly [string,string]>> = {
 'GET /api/v1/vscode/{token}/models':['459436cfaf6f18217f20bb134309ae76b0f6a6c613e241c9bdcadfe91d3dd788','a87e46895240150633460d457253ee83091bec08'],
 'GET /api/v1/vscode/{token}/v1/models':['8dfa624393d4d13d96b87e3438b255f440c43bb240a0ceb6fcbb42a0e2022e9e','3a5d6f63d49a44c37e469cd1eed180c771fa84c2'],
 'GET /api/v1/vscode/raw/{token}/models':['55b9104ce8d0546472eda1adccb83681fa63a888a1e8ec687e0a09883eb262b7','74c588514f4510d7357030a1c274ac2300a80383'],
 'GET /api/v1/vscode/raw/{token}/v1/models':['0ba8984e2c2f49e73786756afd6d8b6a8f96bc69a409d1522fb7b9f13c65ba0e','733636c819f3fd6ed9669ef477a88d2f44c015eb'],
};
export const VSCODE_PATH_PLACEHOLDER = 'fixed-placeholder';
export function vscodeCatalogIdentity(id: string): readonly [string,string] | undefined {return Object.hasOwn(VSCODE_CATALOG_IDENTITIES,id)?VSCODE_CATALOG_IDENTITIES[id]:undefined;}
export function isPinnedVscodeCatalog(identity:{operationId:string;sha256:string;gitBlobSha:string}): boolean {const expected=vscodeCatalogIdentity(identity.operationId);return !!expected&&identity.sha256===expected[0]&&identity.gitBlobSha===expected[1];}
/** Never return URL-bearing rows, error text, or arbitrary upstream fields. */
export function projectVscodeCatalog(identity:{operationId:string;sha256:string;gitBlobSha:string},body:unknown):{modelCount:number}{
 if(!isPinnedVscodeCatalog(identity))throw Error('unreviewed vscode catalog source');
 if(!body||typeof body!=='object'||Array.isArray(body))throw Error('invalid vscode catalog');
 const row=body as Record<string,unknown>;if(row.object!=='list'||!Array.isArray(row.data)||row.data.length>10000)throw Error('invalid vscode catalog');
 return {modelCount:row.data.length};
}
