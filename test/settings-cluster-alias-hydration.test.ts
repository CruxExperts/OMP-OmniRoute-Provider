import { expect, test } from 'bun:test';
import { loadPinnedModule } from './fixtures/pinned-handler.fixture.ts';
import { projectSettingsCluster, SETTINGS_CLUSTER_IDENTITIES } from '../src/admin/source-settings-cluster.ts';

test('alias GET hydrates an empty runtime from storage and hides unsafe aliases', async () => {
  let custom: Record<string, string> = {};
  let reads = 0;
  let failRead = false;
  const route = loadPinnedModule('src/app/api/settings/model-aliases/route.ts', specifier => {
    if (specifier === 'next/server') return { NextResponse: { json: Response.json } };
    if (specifier === '@/lib/api/requireManagementAuth') return { requireManagementAuth: async () => null };
    if (specifier === '@/lib/db/settings') return { getSettings: async () => { reads++; if (failRead) throw Error('private'); return { modelAliases: { 'fixture-old': 'fixture-target', 'sk-fixture-secret': 'private' } }; }, updateSettings: async () => {} };
    if (specifier === '@omniroute/open-sse/services/modelDeprecation.ts') return {
      getAllAliases: () => custom, getCustomAliases: () => custom, getBuiltInAliases: () => ({}),
      setCustomAliases: (value: Record<string, string>) => { custom = value; }, addCustomAlias: () => {}, removeCustomAlias: () => false,
    };
    if (specifier === '@/shared/validation/schemas') return {};
    if (specifier === '@/shared/validation/helpers') return {};
    throw Error(`Unexpected dependency ${specifier}`);
  });
  const handler = route.GET as (request: Request) => Promise<Response>;
  const request = () => new Request('http://fixture.invalid/api/settings/model-aliases');
  const identity = SETTINGS_CLUSTER_IDENTITIES['GET /api/settings/model-aliases']!;
  const response = await handler(request());
  expect(response.status).toBe(200);
  expect(projectSettingsCluster({ operationId: 'GET /api/settings/model-aliases', sha256: identity[0], gitBlobSha: identity[1] }, await response.json())).toEqual({ aliases: [{ from: 'fixture-old', to: 'fixture-target' }], omittedCount: 1 });
  expect(reads).toBe(1);
  await handler(request());
  expect(reads).toBe(1);
  custom = {};
  failRead = true;
  const failedHydration = await handler(request());
  expect(failedHydration.status).toBe(200);
  expect((await failedHydration.json()).custom).toEqual({});
});
