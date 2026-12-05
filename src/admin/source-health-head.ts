/** Pinned health HEAD candidate. Central ingress and native core require separate evidence. */
import type { OperationSourceContract } from './eligibility.ts';
export const HEALTH_HEAD_ID = 'HEAD /api/v1/models/health';
export const HEALTH_HEAD_SOURCE = ['26b7bad55620e8e408c548838922c24df04623465f5b3ca83332e31b6eb0279b', '2d0b1d45a9dd7876677ef1a3f77ccc9a6609c643'] as const;
export function healthHeadContract(base: OperationSourceContract): OperationSourceContract {
 return { ...base, auth: { ...base.auth, domain: 'runtime', sourcePolicy: { status: 'qualified', source: 'omniroute-v3.8.54', routeClass: 'client-api', localOnly: false, alternatives: [{ kind: 'runtime-api-key', sourceScopes: [] }] } },
  secrets: { inputFields: [], outputFields: [] }, sideEffect: 'lifecycle', confirmation: { required: true, reason: 'Gateway initialization and telemetry may write; the bodyless response cannot settle those effects.' },
  retry: { allowed: false, maxAttempts: 1, statusCodes: [] }, reconciliation: null, mutationSafety: { preflight: { kind: 'not-applicable', sourceReason: 'A separate read cannot settle initialization or telemetry effects.' }, reconciliation: { kind: 'unknown' }, settlement: { responseComplete: { statusCodes: [] }, definiteRejection: null } } };
}
