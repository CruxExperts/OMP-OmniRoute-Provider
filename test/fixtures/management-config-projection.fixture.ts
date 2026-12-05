import { projectResponse } from "../../src/admin/registry.ts";
import { managementConfigDescriptor } from "./management-config-contract.fixture.ts";
import type { ManagementConfigRead } from "./management-config-reads.fixture.ts";

/** Exercise the source-bound production projection without retaining operator values. */
export function projectManagementConfig(name: ManagementConfigRead, value: unknown): Record<string, unknown> {
  return projectResponse(managementConfigDescriptor(name), value) as Record<string, unknown>;
}
