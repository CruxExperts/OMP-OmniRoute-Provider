/** Proposed contracts only; production eligibility requires independent admission. */
import { operationContractTemplate } from '../../../scripts/generate-contracts.ts';
import type { OperationSourceContract } from '../../../src/admin/eligibility.ts';
export const HELD_BODYLESS_IDS = ['HEAD /api/v1/models/health', 'OPTIONS /a2a'] as const;
export type HeldBodylessId = typeof HELD_BODYLESS_IDS[number];
export function heldBodylessContract(id: HeldBodylessId): OperationSourceContract {
  if (!HELD_BODYLESS_IDS.includes(id)) throw Error('unknown held bodyless operation');
  const base = operationContractTemplate(id) as unknown as OperationSourceContract;
  const head = id === HELD_BODYLESS_IDS[0];
  return { ...base,
    auth: head
      ? { ...base.auth, domain: 'runtime', sourcePolicy: { status: 'qualified', source: 'omniroute-v3.8.54', routeClass: 'client-api', localOnly: false, alternatives: [{ kind: 'runtime-api-key', sourceScopes: [] }] } }
      : { ...base.auth, domain: 'unknown', sourcePolicy: { status: 'unknown' } },
    response: head ? base.response : { statusCodes: ['204'], mediaType: null, schema: null, variants: [{ statusCode: '204', content: [], body: 'empty', headers: {
      allow: { required: true, schema: { type: 'string', const: 'POST, OPTIONS' } },
      'access-control-allow-methods': { required: true, schema: { type: 'string', const: 'POST, OPTIONS' } },
      'access-control-allow-headers': { required: true, schema: { type: 'string', const: 'Content-Type, Authorization' } },
    } }] },
    secrets: { inputFields: [], outputFields: [] }, sideEffect: 'lifecycle',
    confirmation: { required: true, reason: 'Gateway initialization, telemetry and lifecycle effects are not completely settled by a bodyless response.' },
    retry: { allowed: false, maxAttempts: 1, statusCodes: [] }, reconciliation: null,
    mutationSafety: { preflight: { kind: 'not-applicable', sourceReason: 'A separate read cannot settle initialization or telemetry effects.' }, reconciliation: { kind: 'unknown' }, settlement: { responseComplete: { statusCodes: [] }, definiteRejection: null } },
  };
}
