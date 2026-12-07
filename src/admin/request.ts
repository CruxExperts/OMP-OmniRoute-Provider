import type { OperationAdapter, ValidatedOperationInput } from "./registry.ts";
import type { AdminRequest } from "./types.ts";

export function requestFor(adapter: OperationAdapter, endpoint: string, input: ValidatedOperationInput): AdminRequest {
  const path = adapter.buildPath(input);
  const queryParameters = adapter.buildQuery(input);
  const queryString = queryParameters.map(({ encodedName, encodedValue }) => `${encodedName}=${encodedValue}`).join("&");
  const url = `${endpoint}${path}${queryString ? `?${queryString}` : ""}`;
  return {
    operationId: adapter.descriptor.operationId,
    method: adapter.descriptor.method,
    url,
    path,
    queryParameters,
    operation: adapter.descriptor,
    ...(input.body === undefined ? {} : { body: input.body }),
  };
}
