/** Source-bound, bounded portable combo export contract. */
import type {JsonSchema} from './registry.ts';
import type {OperationSourceContract} from './eligibility.ts';
const jsonObject = (properties: Record<string, JsonSchema>, required: readonly string[] = []): JsonSchema => ({ type: "object", properties, required, additionalProperties: false });
const str = (maxLength = 200) => ({ type: "string", minLength: 1, maxLength }) satisfies JsonSchema;
const nullableString = (maxLength = 200) => ({ oneOf: [{ type: "string", maxLength }, { type: "null" }] }) satisfies JsonSchema;
const COMBO_STEP_SCHEMA: JsonSchema = { oneOf: [
  { type: "string", minLength: 1, maxLength: 300 },
  jsonObject({ kind: { const: "model" }, model: str(300), provider: str(120), providerId: str(120), connectionId: nullableString(200),
    allowedConnectionIds: { type: "array", maxItems: 50, items: str(200) }, tags: { type: "array", maxItems: 20, items: str(100) },
    id: str(200), weight: { type: "number", minimum: 0, maximum: 100 }, label: str(200), prompt: str(20_000), fallbackOnlyOnQuotaExhaustion: { type: "boolean" } }, ["model"]),
  jsonObject({ kind: { const: "combo-ref" }, comboName: str(100), id: str(200), weight: { type: "number", minimum: 0, maximum: 100 },
    label: str(200), fallbackOnlyOnQuotaExhaustion: { type: "boolean" } }, ["kind", "comboName"]),
  jsonObject({ kind: { const: "provider-wildcard" }, provider: str(120), id: str(200), weight: { type: "number", minimum: 0, maximum: 100 },
    label: str(200), fallbackOnlyOnQuotaExhaustion: { type: "boolean" } }, ["kind", "provider"]),
] };
const integer = (minimum: number, maximum?: number): JsonSchema => ({ type: "integer", minimum, ...(maximum === undefined ? {} : { maximum }) });
const number = (minimum?: number, maximum?: number): JsonSchema => ({ type: "number", ...(minimum === undefined ? {} : { minimum }), ...(maximum === undefined ? {} : { maximum }) });
const stringArray = (maxItems = 100, maxLength = 200): JsonSchema => ({ type: "array", maxItems, items: str(maxLength) });
const COMPRESSION_ENUM = ["off", "lite", "standard", "aggressive", "ultra", "rtk", "stacked", "codex-responses", "omniglyph"];
const STRATEGY_ENUM = ["priority", "weighted", "round-robin", "context-relay", "fill-first", "p2c", "random", "least-used", "cost-optimized",
  "reset-aware", "reset-window", "headroom", "quota-weighted", "strict-random", "auto", "lkgp", "context-optimized", "cache-optimized", "fusion", "pipeline"];
const COMBO_CONFIG_PROPERTIES: Record<string, JsonSchema> = {
  responseValidation: jsonObject({ forbiddenSubstrings: stringArray(50, 500), requiredSubstrings: stringArray(50, 500), minContentLength: integer(0, 1_000_000),
    jsonPathPredicates: { type: "array", maxItems: 20, items: jsonObject({ path: str(300), condition: { type: "string", enum: ["exists", "nonEmpty", "equals", "notEquals"] },
      value: { oneOf: [str(1000), { type: "number" }, { type: "boolean" }] }, }, ["path", "condition"]) } }),
  strategy: { type: "string", enum: STRATEGY_ENUM },
  maxRetries: integer(0, 10), retryDelayMs: integer(0, 60_000), fallbackDelayMs: integer(0, 60_000), timeoutMs: integer(1_000),
  targetTimeoutMs: integer(0, 2_147_483_647), comboTimeoutMs: integer(0, 2_147_483_647), concurrencyPerModel: integer(1, 20),
  queueTimeoutMs: integer(1_000, 120_000), queueDepth: integer(0, 100), stickyRoundRobinLimit: integer(0, 1_000),
  disableSessionStickiness: { type: "boolean" }, stickyWeightedLimit: integer(0, 1_000), healthCheckEnabled: { type: "boolean" },
  healthCheckTimeoutMs: integer(100, 30_000), handoffThreshold: number(0.5, 0.94), handoffModel: { type: "string", maxLength: 200 },
  handoffProviders: stringArray(10, 100), maxMessagesForSummary: integer(5, 100), maxComboDepth: integer(1, 10),
  maxGlobalAttempts: integer(1, 200), nestedComboMode: { type: "string", enum: ["flatten", "execute"] }, trackMetrics: { type: "boolean" },
  reasoningTokenBufferEnabled: { type: "boolean" }, reasoningTransportFallback: { type: "string", enum: ["skip", "drop"] },
  compressionMode: { type: "string", enum: COMPRESSION_ENUM }, failoverBeforeRetry: { type: "boolean" },
  maxSetRetries: integer(0, 10), setRetryDelayMs: integer(0, 60_000), zeroLatencyOptimizationsEnabled: { type: "boolean" },
  hedging: { type: "boolean" }, hedgeDelayMs: integer(0, 60_000), fallbackCompressionMode: { type: "string", enum: COMPRESSION_ENUM },
  fallbackCompressionThreshold: integer(0, 2_000_000), predictiveTtftMs: integer(0, 300_000),
  relayMode: { type: "string", enum: ["schema-locked", "standard"] }, candidatePool: { type: "array", items: { type: "string", minLength: 1 } },
  weights: jsonObject({ quota: number(0, 1), health: number(0, 1), costInv: number(0, 1), latencyInv: number(0, 1), taskFit: number(0, 1),
    stability: number(0, 1), tierPriority: number(0, 1), tierAffinity: number(0, 1), specificityMatch: number(0, 1), contextAffinity: number(0, 1),
    cacheAffinity: number(0, 1), sessionAvailability: number(0, 1), resetWindowAffinity: number(0, 1), connectionDensity: number(0, 1),
    quality: number(0, 1), reliability: number(0, 1) }, ["quota", "health", "costInv", "latencyInv", "taskFit", "stability"]),
  modePack: { type: "string", maxLength: 100 }, budgetCap: number(Number.MIN_VALUE), explorationRate: number(0, 1), routerStrategy: { type: "string" },
  slaTargetP95Ms: integer(1, 300_000), slaMaxErrorRate: number(0, 1), slaMaxCostPer1MTokens: number(Number.MIN_VALUE, 1_000_000),
  slaHardConstraints: { type: "boolean" }, sla: jsonObject({ targetP95Ms: integer(1, 300_000), maxErrorRate: number(0, 1), maxCostPer1MTokens: number(Number.MIN_VALUE, 1_000_000), hardConstraints: { type: "boolean" } }),
  compositeTiers: jsonObject({ defaultTier: str(100), tiers: { type: "object", "x-key-role": "identifier", additionalProperties: jsonObject({ stepId: str(200), fallbackTier: str(100),
    label: str(200), description: str(500) }, ["stepId"]) } }, ["defaultTier", "tiers"]),
  resetAwareSessionWeight: number(0, 100), resetAwareWeeklyWeight: number(0, 100), resetAwareTieBandPercent: number(0, 100),
  resetAwareExhaustionGuardPercent: number(0, 100), quotaWeightedFloorPercent: number(0, 100),
  resetAwareQuotaCacheTtlMs: integer(0, 300_000), resetAwareQuotaCacheMaxStaleMs: integer(0, 3_600_000),
  resetWindowWindows: { type: "array", items: { type: "string", enum: ["weekly", "session", "monthly"] } }, resetWindowIncludeSession: { type: "boolean" },
  resetWindowTieBandMs: integer(0, 86_400_000), resetWindowQuotaCacheTtlMs: integer(0, 300_000), resetWindowQuotaCacheMaxStaleMs: integer(0, 3_600_000),
  connectionAwareExpansion: { type: "boolean" }, connectionAwareExpansionMaxPerTarget: integer(1, 64),
  shadowRouting: jsonObject({ enabled: { type: "boolean" }, targets: { type: "array", maxItems: 20, items: COMBO_STEP_SCHEMA },
    sampleRate: number(0, 1), maxTargets: integer(1, 10), timeoutMs: integer(1_000, 120_000) }),
  evalRouting: jsonObject({ enabled: { type: "boolean" }, suiteIds: stringArray(50, 200), maxAgeHours: number(1, 8760), minCases: integer(1, 100_000),
    qualityWeight: number(0, 1), latencyWeight: number(0, 1), cacheTtlMs: integer(1_000, 300_000) }),
  judgeModel: { type: "string", maxLength: 200 }, fusionTuning: jsonObject({ minPanel: integer(1, 50), stragglerGraceMs: integer(0, 120_000),
    panelHardTimeoutMs: integer(1_000, 600_000), maxPanel: integer(1, 200) }),
  agenticOrchestration: jsonObject({ enabled: { type: "boolean" }, maxToolRounds: integer(1, 32) }),
  contextRequirements: jsonObject({ minContextWindow: integer(0, 10_000_000), maxContextWindow: integer(0, 10_000_000),
    preferLargeContext: { type: "boolean" }, contextFilterMode: { type: "string", enum: ["strict", "lenient"] } }),
  sourceAutoCombo: { type: "string", maxLength: 200 }, weightPack: jsonObject({ quota: number(0, 1), health: number(0, 1), costInv: number(0, 1), latencyInv: number(0, 1),
    taskFit: number(0, 1), stability: number(0, 1), tierPriority: number(0, 1), tierAffinity: number(0, 1), specificityMatch: number(0, 1),
    contextAffinity: number(0, 1), cacheAffinity: number(0, 1), sessionAvailability: number(0, 1), resetWindowAffinity: number(0, 1),
    connectionDensity: number(0, 1), quality: number(0, 1), reliability: number(0, 1) }, ["quota", "health", "costInv", "latencyInv", "taskFit", "stability"]),
  modelSort: { type: "object", properties: { method: { type: "string", enum: ["manual", "provider", "score", "name"] } }, required: ["method"], additionalProperties: false },
};
const COMBO_CONFIG_SCHEMA: JsonSchema = jsonObject(COMBO_CONFIG_PROPERTIES);
const COMBO_CONFIG_INPUT_SCHEMA: JsonSchema = { ...COMBO_CONFIG_SCHEMA, additionalProperties: true };
const COMBO_CREATE_INPUT_FIELDS: Record<string, JsonSchema> = {
  name: { ...str(100), pattern: "^[a-zA-Z0-9_/.\\[\\] -]+$" }, description: { type: "string", maxLength: 2000 },
  displayName: { type: "string", maxLength: 200 }, models: { type: "array", minItems: 1, maxItems: 1000, items: COMBO_STEP_SCHEMA },
  strategy: { type: "string", enum: STRATEGY_ENUM, default: "priority" }, config: COMBO_CONFIG_SCHEMA,
  allowedProviders: stringArray(100, 200), allowedModelFamilies: stringArray(100, 100), system_message: { type: "string", maxLength: 50_000 },
  tool_filter_regex: { type: "string", maxLength: 1000 }, context_cache_protection: { type: "boolean" }, context_length: integer(1000, 2_000_000),
  dimensions: { oneOf: [{ type: "string", pattern: "^[0-9]+$" }, { type: "null" }] },
};

const schema:JsonSchema=jsonObject({_meta:jsonObject({version:{const:'omniroute-combos-v1'},exportedAt:{type:'string',format:'date-time'}},['version','exportedAt']),combos:{type:'array',maxItems:5000,items:jsonObject({...COMBO_CREATE_INPUT_FIELDS,models:{type:'array',maxItems:1000,items:COMBO_STEP_SCHEMA}},['name','models'])}},['_meta','combos']);
export const COMBO_EXPORT_ID='GET /api/combos/export';
export const COMBO_EXPORT_IDS=[COMBO_EXPORT_ID] as const;
export const COMBO_EXPORT_SHA256='4fc582cb308fbe3e6bcc30401991bb3f7217a3353307d904fbbae71d04202c30';
export const COMBO_EXPORT_BLOB='cdb07bd42ac3256ad880291ad76b2902e2dd6c9c';
export function comboExportResponse(base:OperationSourceContract['response']):OperationSourceContract['response'] {
 const sourceFile='src/app/api/combos/export/route.ts';return {...base,mediaType:'application/json',schema,statusCodes:['200',...base.statusCodes.filter(x=>x!=='200')],variants:[{statusCode:'200',content:[{mediaType:'application/json',schema,sourceFile}],headers:{},sourceFiles:[sourceFile]},...base.variants.filter(x=>x.statusCode!=='200')]};
}
export function comboExportContract(base:OperationSourceContract):OperationSourceContract {
 return {...base,auth:{domain:'management',specificationAlternatives:base.auth.specificationAlternatives,sourcePolicy:{status:'qualified',source:'omniroute-v3.8.54',routeClass:'management',localOnly:false,handlerGuard:'requireManagementAuth',bootstrap:'none',alternatives:[{kind:'management-api-key',anyOf:['manage','admin']},{kind:'dashboard-session'}]}},
  sideEffect:'lifecycle',confirmation:{required:true,reason:'Export may initialize storage and settings.'},retry:{allowed:false,maxAttempts:1,statusCodes:[]},reconciliation:null,mutationSafety:{preflight:{kind:'not-applicable',sourceReason:'A separate read cannot settle settings initialization.'},reconciliation:{kind:'unknown'},settlement:{responseComplete:{statusCodes:[]},definiteRejection:null}},
  streaming:{mode:'json',framing:'application/json'},secrets:{...base.secrets,outputFields:[...base.secrets.outputFields,'apiKey','config.apiKey','connectionId','allowedConnectionIds','combos.models.id']},
  response:comboExportResponse(base.response)};
}
