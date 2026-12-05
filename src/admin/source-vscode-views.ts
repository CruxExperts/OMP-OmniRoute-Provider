/** Closed source identities and bounded projections for VS Code endpoint views. */
export const VSCODE_VIEW_IDENTITIES:Readonly<Record<string,readonly [string,string]>>={
 'GET /api/v1/vscode/combos/{token}/{slug}':['9c1a7e916ac31783b96e1c30ab90dc0d859c9388b8c89c4a5c46668d55f80f52','8e1d2ef107c3e02874b844258cc422d87e3593b7'],
 'GET /api/v1/vscode/raw/{token}':['a54eda03707393b0f2ccb6481641facec19021f483c25113333dd069f372eb65','b0c61329a66443a76076811b2e11f08d4ff12207'],
 'GET /api/v1/vscode/raw/{token}/api/tags':['92f53685ca4cc56a7f20420987de7b74e0ef7041396bea61795e32346f878e9c','d585cfce6b86f987f8e0d98181cb2b32f23f48d3'],
 'GET /api/v1/vscode/raw/{token}/api/version':['cf2dfb0a965be2c83ada931977fcef523b7913ad89fb66844649e487ccddf4da','89cf0622d1c3f206c1adedce47917f8fa2c02a2a'],
 'GET /api/v1/vscode/raw/{token}/combos':['59f27e9525f2cc8637956eb0a7c616ecd986b2dbe149fc4401ac26efee739e49','8ec5c9a3b9acc082b1593b8e598352cd79526776'],
 'GET /api/v1/vscode/{token}':['c6d1eb7de5e4e25909ae40040d603c6b045cd145efd4b8ecad8bffc3b37437db','fa31714fd56b9ac853f9f29115821fe46b02fdc2'],
 'GET /api/v1/vscode/{token}/api/tags':['6c8287d698e394ad42b961f2d79fe399eb65c77334372de20f5eecdfd14bd5d6','c020e6bd35e66b038e1d30f93f2303ceab97a2a0'],
 'GET /api/v1/vscode/{token}/api/version':['cf2dfb0a965be2c83ada931977fcef523b7913ad89fb66844649e487ccddf4da','89cf0622d1c3f206c1adedce47917f8fa2c02a2a'],
 'GET /api/v1/vscode/{token}/combos':['11eb755103d695c35ff505304ab211597302bd30a8225dc4496ca6423d42c631','38197e18455afc3638ba5d12374e0c4b9f69b1d9'],
};
export const VSCODE_VIEW_SLUG='GET /api/v1/vscode/combos/{token}/{slug}';
export const vscodeViewIdentity=(id:string)=>Object.hasOwn(VSCODE_VIEW_IDENTITIES,id)?VSCODE_VIEW_IDENTITIES[id]:undefined;
export const isPinnedVscodeView=(x:{operationId:string;sha256:string;gitBlobSha:string})=>{const v=vscodeViewIdentity(x.operationId);return !!v&&v[0]===x.sha256&&v[1]===x.gitBlobSha};
export function projectVscodeView(identity:{operationId:string;sha256:string;gitBlobSha:string},value:unknown):Record<string,string|number>{
 if(!isPinnedVscodeView(identity))throw Error('unreviewed VS Code view');if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid VS Code view');const body=value as Record<string,unknown>,id=identity.operationId,count=(x:unknown)=>{if(!Array.isArray(x)||x.length>10000)throw Error('invalid VS Code list');return x.length};
 const isVersion=id.endsWith('/api/version')||(id===VSCODE_VIEW_SLUG&&Object.hasOwn(body,'version'));if(isVersion){if(body.version!=='0.6.4'||Object.keys(body).length!==1)throw Error('invalid VS Code version');return {version:'0.6.4'};}
 const isTags=id.endsWith('/api/tags')||(id===VSCODE_VIEW_SLUG&&Object.hasOwn(body,'models'));if(isTags){if(!Array.isArray(body.models)||Object.hasOwn(body,'data'))throw Error('invalid VS Code tags');return {modelCount:count(body.models)};}
 if(body.object!=='list'||!Array.isArray(body.data))throw Error('invalid VS Code list');if(id.endsWith('/combos')){const comboCount=count(body.data);if(count(body.combos)!==comboCount)throw Error('inconsistent combo collection');return {comboCount};}
 return id===VSCODE_VIEW_SLUG?{comboCount:count(body.data)}:{modelCount:count(body.data)};
}
