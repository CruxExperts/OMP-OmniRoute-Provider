import { operationContractTemplate, operationEvidenceBinding } from "../../scripts/generate-contracts.ts";
import { storedUsageContract } from "../../src/admin/source-stored-usage.ts";
import type { OperationSourceContract } from "../../src/admin/eligibility.ts";
import { getOperation, type OperationDescriptor } from "../../src/admin/registry.ts";

export const BY_RUN_ID = "GET /api/usage/by-run";
export const LATENCY_ID = "GET /api/usage/model-latency-stats";
export function usageContract(id: string): OperationSourceContract {
  return storedUsageContract(id, operationContractTemplate(id) as unknown as OperationSourceContract);
}
export function usageDescriptor(id: string): OperationDescriptor {
  const original = getOperation(id);
  if (!original) throw new Error(`Missing pinned operation ${id}`);
  const contract = usageContract(id), binding = operationEvidenceBinding(id, contract);
  if (binding.handlerSha256 !== original.source.sha256 || binding.handlerGitBlobSha !== original.source.gitBlobSha) throw new Error("stored usage handler identity mismatch");
  return { ...original, ...contract, mediaType: { request: null, response: contract.response.mediaType }, coverage: { status: "invokable", adapterId: "typed.fixture.stored-usage.numeric", reason: null } };
}
