import { THINKING_EFFORTS, type ThinkingConfig } from "@oh-my-pi/pi-ai";

/** Interpret only explicitly advertised gateway tiers, never model-name guesses. */
export function gatewayThinking(row: Record<string, unknown> | undefined): ThinkingConfig | null | undefined {
  if (!row) return undefined;
  const capabilities = row.capabilities !== null && typeof row.capabilities === "object" && !Array.isArray(row.capabilities)
    ? row.capabilities as Record<string, unknown>
    : undefined;
  const hasTopLevel = Object.hasOwn(row, "effort_tiers");
  const hasCapabilities = capabilities !== undefined && Object.hasOwn(capabilities, "effort_tiers");
  if (!hasTopLevel && !hasCapabilities) return undefined;

  const topLevel = row.effort_tiers;
  const nested = capabilities?.effort_tiers;
  if ((hasTopLevel && !Array.isArray(topLevel)) || (hasCapabilities && !Array.isArray(nested))) return null;
  const efforts = THINKING_EFFORTS.filter(effort =>
    (!hasTopLevel || (topLevel as unknown[]).includes(effort)) &&
    (!hasCapabilities || (nested as unknown[]).includes(effort)),
  );
  if (efforts.length === 0) return null;
  const defaultValue = capabilities?.default_effort ?? row.default_effort;
  const defaultLevel = efforts.find(effort => effort === defaultValue);
  return { mode: "effort", efforts, ...(defaultLevel ? { defaultLevel } : {}) };
}
