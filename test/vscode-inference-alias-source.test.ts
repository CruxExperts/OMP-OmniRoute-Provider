import { expect, test } from 'bun:test';
import { loadPinnedLeaf, loadPinnedModule } from './fixtures/pinned-handler.fixture.ts';

test('pinned VS Code inference aliases preserve protocol fields and rewrite service tiers', async () => {
  const sanitizer = loadPinnedLeaf('src/app/api/v1/vscode/contextSanitizer.ts');
  const tokens = loadPinnedModule('src/lib/vscode/tokenizedRequest.ts', name => {
    if (name === '@/app/api/v1/vscode/contextSanitizer') return sanitizer;
    throw new Error(`Unexpected token dependency: ${name}`);
  });
  const family = loadPinnedLeaf('src/lib/vscode/familyFirstModelIds.ts');
  const labels = loadPinnedLeaf('src/shared/utils/serviceTierLabels.ts');
  const tiers = loadPinnedModule('src/lib/vscode/serviceTierVariants.ts', name => {
    if (name === '@/lib/providers/codexFastTier') return { CODEX_FAST_TIER_DEFAULT_SUPPORTED_MODELS: [] };
    if (name === '@/lib/vscode/familyFirstModelIds') return family;
    if (name === '@/shared/utils/serviceTierLabels') return labels;
    throw new Error(`Unexpected tier dependency: ${name}`);
  });
  for (const raw of [false, true]) for (const route of ['chat/completions', 'v1/chat/completions', 'responses']) {
    const source = `src/app/api/v1/vscode/${raw ? 'raw/' : ''}[token]/${route}/route.ts`;
    const forwarded: {body?: Record<string, unknown>; authorization?: string | null; key?: string | null} = {};
    const event = route === 'responses'
      ? {type:'response.output_item.added',item:{type:'function_call',call_id:'call-fixture',name:'fixture',arguments:'{}'}}
      : {choices:[{index:0,delta:{tool_calls:[{index:0,id:'call-fixture',type:'function',function:{name:'fixture',arguments:'{}'}}]}}]};
    const stream = `data: ${JSON.stringify(event)}\n\ndata: [DONE]\n\n`;
    const handler = loadPinnedModule(source, name => {
      if (name === '@/app/api/v1/chat/completions/route' || name === '@/app/api/v1/responses/route') return {
        OPTIONS: () => new Response(),
        POST: async (request: Request) => {
          forwarded.body = await request.json() as Record<string, unknown>;
          forwarded.authorization = request.headers.get('authorization');
          forwarded.key = request.headers.get('x-api-key');
          return new Response(stream, { headers: { 'content-type': 'text/event-stream' } });
        },
      };
      if (name.endsWith('/tokenizedRequest')) return tokens;
      if (name.endsWith('/serviceTierVariants')) return tiers;
      throw new Error(`Unexpected route dependency: ${name}`);
    });
    const body = { model: 'fixture-model__tier_priority', stream: true, ...(route === 'responses' ? { input: [{role:'user',content:'hello'}] } : { messages: [{role:'user',content:'hello'}] }), tools: [{type:'function',function:{name:'fixture',parameters:{type:'object'}}}], temperature: 0.2 };
    const request = new Request(`http://fixture.invalid/api/v1/vscode/${raw ? 'raw/' : ''}fixture-key/${route}`, {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    const response = await (handler.POST as (request: Request) => Promise<Response>)(request);
    expect(forwarded.body).toEqual({...body, model:'fixture-model', service_tier:'priority'});
    expect(forwarded.authorization).toBe('Bearer fixture-key');
    expect(forwarded.key).toBe('fixture-key');
    expect(response.headers.get('content-type')).toBe('text/event-stream');
    expect(await response.text()).toBe(stream);
    const headerRequest = new Request(`http://fixture.invalid/api/v1/vscode/${raw ? 'raw/' : ''}fixed-placeholder/${route}`, {
      method: 'POST', headers: {'content-type':'application/json', authorization:'Bearer fixture-header-key', 'x-api-key':'fixture-header-key'},
      body: JSON.stringify({...body, stream:false, service_tier:'flex'}),
    });
    await (handler.POST as (request: Request) => Promise<Response>)(headerRequest);
    expect(forwarded.authorization).toBe('Bearer fixture-header-key');
    expect(forwarded.key).toBe('fixture-header-key');
    expect(forwarded.body).toEqual({...body, stream:false, model:'fixture-model', service_tier:'flex'});
  }
});
