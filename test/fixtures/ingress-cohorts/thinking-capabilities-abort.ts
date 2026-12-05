// Research-only: the hosted GET must never use model capability logic.
const rejectCapabilityAccess = (..._args: unknown[]): never => {
  process.stderr.write("Unexpected model-capabilities access in thinking-budget GET pilot\n");
  process.exit(86);
};
export const capThinkingBudget = rejectCapabilityAccess;
export const getDefaultThinkingBudget = rejectCapabilityAccess;
export const getNativeGeminiThinkingSpec = rejectCapabilityAccess;
export const getResolvedModelCapabilities = rejectCapabilityAccess;
export const supportsReasoning = rejectCapabilityAccess;
export type GeminiThinkingLevel = "minimal" | "low" | "medium" | "high";
