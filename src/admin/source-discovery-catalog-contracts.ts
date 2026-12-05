/** Prospective contracts for independently observed discovery reads; no eligibility is granted. */
import type { OperationSourceContract } from './eligibility.ts';
import type { JsonSchema } from './registry.ts';
import { DISCOVERY_CATALOG_IDENTITIES } from './source-discovery-catalog.ts';

const PRICE = 'GET /api/pricing/models';
const PROVIDER = 'GET /api/provider-models';
const object = (properties: Record<string, JsonSchema>): JsonSchema => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const model = object({ id: { type: 'string', minLength: 1, maxLength: 300 } });
export function discoveryCatalogIdentity(id: string): readonly [string, string] | undefined {
  return id === PRICE || id === PROVIDER ? DISCOVERY_CATALOG_IDENTITIES[id] : undefined;
}

/** Catalog and alias remain held; this contract does not install a registry projection. */
export function discoveryCatalogContract(id: string, template: OperationSourceContract): OperationSourceContract {
  if (id !== PRICE && id !== PROVIDER) throw Error('unreviewed discovery contract');
  const provider = id === PROVIDER;
  const query: Record<string, JsonSchema> = provider ? { provider: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$' } } : {};
  const parameters = provider ? [{ name: 'provider', in: 'query' as const, required: true, style: 'form', explode: true, allowReserved: false, schema: query.provider!, inputAllowed: true, sourceFile: 'src/app/api/provider-models/route.ts' }] : [];
  const schema = provider ? object({ models: { type: 'array', items: model, maxItems: 1000 } }) : object({ providers: { type: 'array', maxItems: 500, items: object({ provider: { type: 'string', minLength: 1, maxLength: 300 }, models: { type: 'array', items: model, maxItems: 1000 } }) } });
  return {
    ...template,
    request: { ...template.request, pathSchema: object({}), pathParameters: [], querySchema: { type: 'object', properties: query, ...(provider ? { required: ['provider'] } : {}), additionalProperties: false }, parameters, body: null },
    auth: { domain: 'management', specificationAlternatives: template.auth.specificationAlternatives, sourcePolicy: { status: 'qualified', source: 'omniroute-v3.8.54', routeClass: 'management', localOnly: false, handlerGuard: provider ? 'requireManagementAuth' : 'none', bootstrap: 'none', alternatives: [{ kind: 'dashboard-session' }] } },
    response: { ...template.response, schema },
    secrets: { inputFields: [], outputFields: ['apiKey', 'password', 'token', 'name'] },
    sideEffect: 'lifecycle', pagination: { mode: 'none', parameters: [] }, streaming: { mode: 'json', framing: 'application/json' },
    confirmation: { required: true, reason: provider
      ? 'The request can initialize storage or record traffic, including on denial.'
      : 'The request can initialize storage or record traffic; a storage failure can produce a partial catalogue.' },
    retry: { allowed: false, maxAttempts: 1, statusCodes: [] }, reconciliation: null,
    mutationSafety: { preflight: { kind: 'not-applicable', sourceReason: 'No independent read settles initialization and traffic effects.' }, reconciliation: { kind: 'unknown' }, settlement: { responseComplete: { statusCodes: [] }, definiteRejection: null } },
  };
}
