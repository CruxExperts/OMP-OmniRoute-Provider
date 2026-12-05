/** Closed source routes used by the guarded inference provider, never the admin executor. */
export const PROVIDER_INFERENCE_ROUTES = Object.freeze([
  {operationId:'POST /api/v1/chat/completions',method:'POST',sourcePathTemplate:'/api/v1/chat/completions',requestPath:'/v1/chat/completions',protocol:'openai-completions',selector:'canonical'},
  {operationId:'POST /api/v1/responses',method:'POST',sourcePathTemplate:'/api/v1/responses',requestPath:'/v1/responses',protocol:'openai-responses',selector:'canonical'},
  {operationId:'POST /api/v1/vscode/{token}/chat/completions',method:'POST',sourcePathTemplate:'/api/v1/vscode/{token}/chat/completions',requestPath:'/api/v1/vscode/fixed-placeholder/chat/completions',protocol:'openai-completions',selector:'normal-chat'},
  {operationId:'POST /api/v1/vscode/{token}/v1/chat/completions',method:'POST',sourcePathTemplate:'/api/v1/vscode/{token}/v1/chat/completions',requestPath:'/api/v1/vscode/fixed-placeholder/v1/chat/completions',protocol:'openai-completions',selector:'normal-v1-chat'},
  {operationId:'POST /api/v1/vscode/{token}/responses',method:'POST',sourcePathTemplate:'/api/v1/vscode/{token}/responses',requestPath:'/api/v1/vscode/fixed-placeholder/responses',protocol:'openai-responses',selector:'normal-responses'},
  {operationId:'POST /api/v1/vscode/raw/{token}/chat/completions',method:'POST',sourcePathTemplate:'/api/v1/vscode/raw/{token}/chat/completions',requestPath:'/api/v1/vscode/raw/fixed-placeholder/chat/completions',protocol:'openai-completions',selector:'raw-chat'},
  {operationId:'POST /api/v1/vscode/raw/{token}/v1/chat/completions',method:'POST',sourcePathTemplate:'/api/v1/vscode/raw/{token}/v1/chat/completions',requestPath:'/api/v1/vscode/raw/fixed-placeholder/v1/chat/completions',protocol:'openai-completions',selector:'raw-v1-chat'},
  {operationId:'POST /api/v1/vscode/raw/{token}/responses',method:'POST',sourcePathTemplate:'/api/v1/vscode/raw/{token}/responses',requestPath:'/api/v1/vscode/raw/fixed-placeholder/responses',protocol:'openai-responses',selector:'raw-responses'},
] as const);
for (const route of PROVIDER_INFERENCE_ROUTES) Object.freeze(route);
export type ProviderInferenceRoute = typeof PROVIDER_INFERENCE_ROUTES[number];
export type VscodeInferenceAlias = Exclude<ProviderInferenceRoute, {selector:'canonical'}>['operationId'];
export function providerInferenceRoute(operationId:string): ProviderInferenceRoute | undefined {
  return PROVIDER_INFERENCE_ROUTES.find(route=>route.operationId===operationId);
}
export function canonicalInferenceRoute(protocol:ProviderInferenceRoute['protocol']): ProviderInferenceRoute {
  const route=PROVIDER_INFERENCE_ROUTES.find(entry=>entry.selector==='canonical'&&entry.protocol===protocol);
  if(!route)throw Error('unknown inference protocol');
  return route;
}
export const VSCODE_INFERENCE_ALIASES = Object.freeze(Object.fromEntries(
  PROVIDER_INFERENCE_ROUTES.filter(route=>route.selector!=='canonical').map(route=>[route.operationId,Object.freeze([route.protocol,route.requestPath.slice('/api/v1/'.length)])]),
) as Readonly<Record<VscodeInferenceAlias, readonly [ProviderInferenceRoute['protocol'],string]>>);
export function parseVscodeInferenceAliasSetting(settings:Record<string,unknown>): VscodeInferenceAlias | 'invalid' | undefined {
  const value=settings.vscodeInferenceAlias;
  if(value===undefined||value==='canonical')return undefined;
  const route=PROVIDER_INFERENCE_ROUTES.find(entry=>entry.selector===value);
  return route&&route.selector!=='canonical'?route.operationId:'invalid';
}
