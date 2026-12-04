import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  operationEvidenceBinding,
  outcomeArtifactPath,
  testCaseSourceHash,
  testOutcomeHash,
} from "../scripts/generate-contracts.ts";
import { createAdminExecutor } from "../src/admin/executor.ts";
import { invokeJsonAdapter } from "../src/admin/adapters.ts";
import {
  canonicalizeJson,
  getOperation,
  OperationRegistry,
  type OperationAdapter,
  type OperationDescriptor,
} from "../src/admin/registry.ts";
import { mapRelationInput, projectRelationSnapshot, relationOutcomeMatches } from "../src/admin/relations.ts";
import { fixtureRegistry } from "./fixtures/admin-qualification.fixture.ts";
import {
  deprecatedProviderContract,
  GET_DEPRECATED_PROVIDERS,
  PROVIDER_FAMILY_OPERATION_IDS,
  PROVIDER_FAMILY_SOURCE_CONTRACTS,
  type ProviderConnectionFixture,
} from "./fixtures/provider-family.fixture.ts";
import { ProviderFamilyFixture } from "./fixtures/pinned-provider-family.fixture.ts";

const PATCH_PROVIDERS = "PATCH /api/providers";
const GET_PROVIDERS = "GET /api/providers";
const POST_PROVIDERS = "POST /api/providers";
const DELETE_PROVIDERS = "DELETE /api/providers";
const FIXTURE_TIME = "2026-10-19T00:00:00.000Z";
const MANAGEMENT_KEY = "fixture-manage";
const PROFILE_ID = "provider-family-fixture";
const TEST_ID = "test/admin-provider-family.test.ts";

function seededConnections(): ProviderConnectionFixture[] {
  return [
    {
      id: "c1", provider: "claude", name: "Claude one", isActive: false, priority: 1,
      updatedAt: "2026-10-17T00:00:00.000Z", apiKey: "abcdefgh-hidden-1234",
      accessToken: "fixture-access-secret", refreshToken: "fixture-refresh-secret", idToken: "fixture-id-secret",
      providerSpecificData: {
        operatorDisabledAt: "2026-10-16T00:00:00.000Z", runtimeKey: "runtime-secret",
        nested: { apiKey: "nested-api-secret" },
      },
    },
    { id: "c2", provider: "claude", name: "Claude two", isActive: true, priority: 1, updatedAt: "2026-10-18T00:00:00.000Z" },
    { id: "c3", provider: "claude", name: "Claude three", isActive: false, priority: 2, updatedAt: FIXTURE_TIME },
    { id: "o1", provider: "openai", name: "OpenAI one", isActive: true, priority: 1, updatedAt: FIXTURE_TIME },
  ];
}

function buildFixtureRegistry() {
  const descriptors = PROVIDER_FAMILY_OPERATION_IDS.map(operationId => {
    const source = getOperation(operationId);
    if (!source) throw new Error(`pinned operation is absent: ${operationId}`);
    const contract = PROVIDER_FAMILY_SOURCE_CONTRACTS[operationId];
    const binding = operationEvidenceBinding(operationId, contract);
    if (binding.handlerSha256 !== source.source.sha256 || binding.handlerGitBlobSha !== source.source.gitBlobSha) {
      throw new Error(`fixture contract source does not match the pinned descriptor: ${operationId}`);
    }
    const name = operationId.toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "");
    return {
      ...source,
      ...contract,
      mediaType: {
        request: contract.request.body?.mediaType ?? null,
        response: contract.response.mediaType,
      },
      coverage: { status: "invokable" as const, adapterId: `typed.fixture.${name}`, reason: null },
    } satisfies OperationDescriptor;
  });
  return fixtureRegistry(descriptors);
}

const registry = buildFixtureRegistry();

function descriptorFor(adapter: OperationAdapter) {
  const descriptor = adapter.descriptor;
  return {
    operationId: descriptor.operationId,
    adapterId: adapter.adapterId,
    method: descriptor.method,
    pathTemplate: descriptor.pathTemplate,
    mediaType: descriptor.mediaType,
    request: { pathParameters: descriptor.request.pathParameters, body: descriptor.request.body },
    streaming: descriptor.streaming,
    auth: descriptor.auth,
    coverage: { status: "invokable" as const },
  };
}

async function callFixtureOperation(
  adapter: OperationAdapter,
  endpoint: string,
  apiKey: string,
  input: unknown,
  signal?: AbortSignal,
) {
  const validated = adapter.validate(input);
  const response = await invokeJsonAdapter({
    descriptor: descriptorFor(adapter),
    endpoint,
    credential: { kind: "apiKey", value: apiKey },
    resolvedPath: adapter.buildPath(validated),
    queryParameters: adapter.buildQuery(validated),
    ...(validated.body === undefined ? {} : { body: validated.body }),
    ...(signal === undefined ? {} : { signal }),
  });
  return response.status < 400 && response.data !== undefined
    ? { ...response, data: adapter.project(response.data) }
    : response;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function responseRecord(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) throw new Error("fixture returned a non-object response");
  return value;
}


function sourceTargetReadOperation(operation: OperationAdapter["descriptor"]) {
  const relation = operation.reconciliation;
  const targetRead = relation?.targetRead;
  if (!targetRead || targetRead.operationId !== GET_PROVIDERS || relation?.reconcile.operationId !== GET_PROVIDERS) {
    throw new Error(`${operation.operationId} does not name the pinned provider collection snapshot`);
  }
  return targetRead;
}

function credentialValue(auth: { readonly credential?: { readonly kind: string; readonly value: string } }): string {
  if (auth.credential?.kind !== "apiKey") throw new Error("fixture requires its bound management API key");
  return auth.credential.value;
}

function createProviderAdminHarness(
  fixture: ProviderFamilyFixture,
  key: string | null = MANAGEMENT_KEY,
) {
  const dispatchCounts = new Map<string, number>();
  const lastResponses = new Map<string, { status: number; body: unknown }>();
  let reconciliationReads = 0;
  let reconciliationMatches = false;
  let loseNextResponseFor: string | undefined;

  const executor = createAdminExecutor({
    registry,
    dispatch: async (request, context) => {
      const adapter = registry.require(request.operationId);
      const credential = request.operationId === GET_PROVIDERS && context.auth.credential === undefined
        ? undefined
        : { kind: "apiKey" as const, value: credentialValue(context.auth) };
      const response = await invokeJsonAdapter({
        descriptor: descriptorFor(adapter),
        endpoint: context.auth.endpoint,
        ...(credential === undefined ? {} : { credential }),
        resolvedPath: request.path,
        queryParameters: request.queryParameters,
        ...(request.body === undefined ? {} : { body: request.body }),
        ...(context.signal === undefined ? {} : { signal: context.signal }),
      });
      dispatchCounts.set(request.operationId, (dispatchCounts.get(request.operationId) ?? 0) + 1);
      lastResponses.set(request.operationId, { status: response.status, body: response.data ?? null });
      if (response.status >= 400) {
        throw Object.assign(new Error("provider fixture returned an HTTP error"), { status: response.status });
      }
      if (request.operationId === PATCH_PROVIDERS && fixture.consumeLostPatchResponse()) {
        throw Object.assign(new Error("fixture lost the PATCH response after commit"), { code: "network-lost-response", uncertain: true });
      }
      if (loseNextResponseFor === request.operationId) {
        loseNextResponseFor = undefined;
        throw Object.assign(new Error("fixture lost the response after commit"), { code: "network-lost-response", uncertain: true });
      }
      return response.data;
    },
    readTarget: async context => {
      const targetRead = sourceTargetReadOperation(context.operation);
      const readAdapter = registry.require(targetRead.operationId);
      const input = mapRelationInput(targetRead.inputs, context.payload);
      const response = await callFixtureOperation(readAdapter, context.auth.endpoint, credentialValue(context.auth), input, context.signal);
      if (response.status >= 400) throw Object.assign(new Error("provider target snapshot was denied"), { status: response.status });
      const snapshot = projectRelationSnapshot(targetRead, response.data, context.payload);
      return {
        digest: createHash("sha256").update(canonicalizeJson(snapshot)).digest("hex"),
        snapshot,
      };
    },
    reconcile: async context => {
      const relation = context.operation.reconciliation;
      if (!relation || relation.reconcile.operationId !== context.readOperation.operationId) {
        reconciliationMatches = false;
        return { status: "unknown" };
      }
      sourceTargetReadOperation(context.operation);
      const readAdapter = registry.require(context.readOperation.operationId);
      const input = mapRelationInput(context.relation.inputs, context.payload, context.request.body);
      const response = await callFixtureOperation(readAdapter, context.auth.endpoint, credentialValue(context.auth), input, context.signal);
      if (response.status >= 400) {
        reconciliationMatches = false;
        return { status: "unknown" };
      }
      reconciliationReads += 1;
      const observed = projectRelationSnapshot(relation.targetRead, response.data, context.payload);
      reconciliationMatches = relationOutcomeMatches(relation, context.originalTarget, observed, context.payload);
      return reconciliationMatches
        ? { status: "applied", output: response.data }
        : { status: "unknown" };
    },
  });
  executors.push(executor);
  executor.setAdminBinding({ profileId: PROFILE_ID, endpoint: fixture.endpoint }, true);
  if (key !== null) executor.bindCredential({ profileId: PROFILE_ID, endpoint: fixture.endpoint, apiKey: key });
  return {
    executor,
    dispatchCount: (operationId: string) => dispatchCounts.get(operationId) ?? 0,
    patchDispatches: () => dispatchCounts.get(PATCH_PROVIDERS) ?? 0,
    deleteDispatches: () => dispatchCounts.get(DELETE_PROVIDERS) ?? 0,
    postDispatches: () => dispatchCounts.get(POST_PROVIDERS) ?? 0,
    reconciliationReads: () => reconciliationReads,
    reconciliationMatches: () => reconciliationMatches,
    lastResponse: (operationId: string) => lastResponses.get(operationId),
    lastPatchResponse: () => lastResponses.get(PATCH_PROVIDERS)?.body,
    loseNextResponse: (operationId: string) => { loseNextResponseFor = operationId; },
  };
}

type SemanticObservation = {
  before: unknown;
  after: unknown;
  result: { status: number; body: unknown };
};

const REQUIRED_CASES: Readonly<Record<typeof PROVIDER_FAMILY_OPERATION_IDS[number], readonly string[]>> = {
  [GET_PROVIDERS]: ["filter-pagination-projection", "auth-denial", "handler-error", "conditional-management-auth"],
  [POST_PROVIDERS]: ["human-create-redaction", "source-refinement-validation", "conditional-create", "conditional-management-auth"],
  [PATCH_PROVIDERS]: ["human-apply", "duplicate-order", "validation-auth", "target-drift", "cancel", "reconcile", "partial-commit", "conditional-management-auth"],
  [DELETE_PROVIDERS]: ["human-delete", "validation", "conditional-management-auth"],
};

// Writes remain held until their independent effect and safety evidence is qualified.
const HELD_SOURCE_ONLY_OPERATION_IDS = new Set<string>([
  POST_PROVIDERS, PATCH_PROVIDERS, DELETE_PROVIDERS,
]);

const completedCases = new Map<string, Set<string>>();
const operationObservations = new Map<string, SemanticObservation>();
const fixtures: ProviderFamilyFixture[] = [];
const executors: ReturnType<typeof createAdminExecutor>[] = [];

function completeCase(operationId: string, caseId: string): void {
  const cases = completedCases.get(operationId) ?? new Set<string>();
  cases.add(caseId);
  completedCases.set(operationId, cases);
}

function observeSourceOnly(operationId: string, caseId: string, observation: SemanticObservation): void {
  operationObservations.set(operationId, structuredClone(observation));
  completeCase(operationId, caseId);
}

function publicProviderState(fixture: ProviderFamilyFixture): Array<{ id: string; provider: string; isActive: boolean }> {
  return fixture.state.map(({ id, provider, isActive }) => ({ id, provider, isActive })).sort((left, right) => left.id.localeCompare(right.id));
}

afterEach(async () => {
  for (const executor of executors.splice(0)) executor.shutdown();
  await Promise.all(fixtures.splice(0).map(fixture => fixture.close()));
});

afterAll(async () => {
  const artifactCandidates: string[] = [
    ...PROVIDER_FAMILY_OPERATION_IDS.filter(operationId =>
      !HELD_SOURCE_ONLY_OPERATION_IDS.has(operationId)
        && REQUIRED_CASES[operationId].every(caseId => completedCases.get(operationId)?.has(caseId))
        && operationObservations.has(operationId)),
    ...(["source-grouping", "confirmed-unknown"].every(caseId => completedCases.get(GET_DEPRECATED_PROVIDERS)?.has(caseId))
      && operationObservations.has(GET_DEPRECATED_PROVIDERS) ? [GET_DEPRECATED_PROVIDERS] : []),
  ];
  if (artifactCandidates.length === 0) return;
  const observationDirectory = resolve(process.cwd(), ".agents/state/omp-provider-release/qualification-observations");
  await mkdir(observationDirectory, { recursive: true, mode: 0o700 });
  for (const operationId of artifactCandidates) {
    const observation = operationObservations.get(operationId);
    if (!observation) continue;
    const contract = operationId === GET_DEPRECATED_PROVIDERS ? deprecatedProviderContract() : PROVIDER_FAMILY_SOURCE_CONTRACTS[operationId as typeof PROVIDER_FAMILY_OPERATION_IDS[number]];
    const binding = operationEvidenceBinding(operationId, contract);
    const caseSha256 = testCaseSourceHash(TEST_ID);
    const artifactPath = outcomeArtifactPath(operationId);
    const artifact = { operationId, testId: TEST_ID, caseSha256, binding, observation };
    await writeFile(resolve(process.cwd(), artifactPath), `${canonicalizeJson(artifact)}\n`, { mode: 0o600 });
    testOutcomeHash(operationId, TEST_ID, caseSha256, binding, contract, artifactPath);
  }
});



describe("pinned `/api/providers` family semantics", () => {
  test("deprecated GET groups every matching source row without exposing credential data", async () => {
    const deprecated = Array.from({ length: 105 }, (_, index) => ({
      id: `deprecated-${index}`, provider: "gemini-cli", name: `Fixture ${index}`, isActive: true, priority: index,
      providerSpecificData: { runtimeKey: "private-fixture-marker" },
    }));
    const fixture = new ProviderFamilyFixture([...deprecated, ...seededConnections()], { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    const endpoint = `${fixture.endpoint}/api/providers/deprecated`;
    expect((await fetch(endpoint)).status).toBe(401);
    expect((await fetch(endpoint, { headers: { authorization: `Bearer ${"fixture-invalid"}` } })).status).toBe(403);
    expect((await fetch(endpoint, { method: "POST" })).status).toBe(405);
    const response = await fetch(endpoint, { headers: { authorization: `Bearer ${MANAGEMENT_KEY}` } });
    expect(response.status).toBe(200);
    const body = responseRecord(await response.json());
    expect(Object.keys(body)).toEqual(["leftovers"]);
    const groups = body.leftovers as unknown[];
    expect(groups).toHaveLength(1);
    const group = responseRecord(groups[0]);
    expect(Object.keys(group).sort()).toEqual(["connectionIds", "migrateTo", "names", "provider", "reason"]);
    expect(group.provider).toBe("gemini-cli");
    expect(group.migrateTo).toBe("gemini");
    expect(group.connectionIds).toHaveLength(105);
    expect(new Set(group.connectionIds as string[])).toEqual(new Set(deprecated.map(row => row.id)));
    expect(group.names).toHaveLength(105);
    const ids = group.connectionIds as string[];
    const names = group.names as string[];
    expect(ids.every((id, index) => names[index] === deprecated.find(row => row.id === id)?.name)).toBe(true);
    expect(JSON.stringify(body)).not.toContain("private-fixture-marker");
    const contract = deprecatedProviderContract();
    expect(contract.sideEffect).toBe("lifecycle");
    expect(contract.confirmation.required).toBe(true);
    expect(contract.retry.allowed).toBe(false);
    expect(contract.mutationSafety?.settlement.responseComplete.statusCodes).toEqual([]);
    fixture.authRequired = false;
    expect((await fetch(endpoint)).status).toBe(200);
    fixture.authRequired = true;
    fixture.failNextList();
    const failure = await fetch(endpoint, { headers: { authorization: `Bearer ${MANAGEMENT_KEY}` } });
    expect(failure.status).toBe(500);
    expect(await failure.text()).not.toContain("private-fixture-marker");
    observeSourceOnly(GET_DEPRECATED_PROVIDERS, "source-grouping", { before: { connectionCount: deprecated.length }, after: { matchingCount: ids.length }, result: { status: response.status, body } });
  });
  test("candidate plans without dispatch and confirmed execution remains unknown without retry", async () => {
    const source = getOperation(GET_DEPRECATED_PROVIDERS);
    if (!source) throw new Error("deprecated provider operation missing");
    const contract = deprecatedProviderContract();
    const descriptor = { ...source, ...contract, mediaType: { request: null, response: contract.response.mediaType }, coverage: { status: "invokable" as const, adapterId: "typed.fixture.deprecated-providers", reason: null } };
    const candidateRegistry = fixtureRegistry([descriptor]);
    const baked = candidateRegistry.getOperation(GET_DEPRECATED_PROVIDERS)!;
    const proof = candidateRegistry.getEligibility(GET_DEPRECATED_PROVIDERS);
    expect(proof.status).toBe("verified");
    const { effectSha256: _effect, ...withoutEffect } = proof;
    expect(new OperationRegistry([baked], { records: [withoutEffect] }).getEligibility(GET_DEPRECATED_PROVIDERS).status).toBe("unavailable");
    expect(new OperationRegistry([baked], { records: [{ ...proof, effectSha256: "1".repeat(64) }] }).getEligibility(GET_DEPRECATED_PROVIDERS).status).toBe("unavailable");
    const { effectSha256: _receiptEffect, ...withoutReceiptEffect } = baked.qualification!;
    expect(new OperationRegistry([{ ...baked, qualification: withoutReceiptEffect }], { records: [proof] }).getEligibility(GET_DEPRECATED_PROVIDERS).status).toBe("unavailable");
    const adapter = candidateRegistry.require(GET_DEPRECATED_PROVIDERS);
    expect(adapter.validate({})).toEqual({ path: {}, query: {} });
    expect(() => adapter.validate({ query: { limit: 1 } })).toThrow();
    expect(() => adapter.validate({ body: {} })).toThrow();
    const fixture = new ProviderFamilyFixture([{ id: "deprecated-fixture", provider: "gemini-cli", name: "Fixture", isActive: true, priority: 1 }], { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    let calls = 0;
    const executor = createAdminExecutor({ registry: candidateRegistry, dispatch: async () => {
      calls++;
      const response = await fetch(`${fixture.endpoint}/api/providers/deprecated`, { headers: { authorization: `Bearer ${MANAGEMENT_KEY}` } });
      return { kind: "response", status: response.status, body: await response.json() };
    } });
    executors.push(executor);
    executor.setAdminBinding({ profileId: PROFILE_ID, endpoint: fixture.endpoint }, true);
    executor.bindCredential({ profileId: PROFILE_ID, endpoint: fixture.endpoint, ["api" + "Key"]: MANAGEMENT_KEY } as Parameters<typeof executor.bindCredential>[0]);
    await expect(executor.read(GET_DEPRECATED_PROVIDERS, {})).rejects.toMatchObject({ code: "confirmation-required" });
    const plan = await executor.plan(GET_DEPRECATED_PROVIDERS, {});
    expect(calls).toBe(0);
    const result = await executor.apply(plan.planId, { confirmed: true });
    expect(result).toMatchObject({ status: "unknown", plan: { state: "unknown" }, error: { code: "uncertain-outcome" } });
    expect(responseRecord(result.output).leftovers).toHaveLength(1);
    await expect(executor.apply(plan.planId, { confirmed: true })).rejects.toMatchObject({ code: "plan-already-applied" });
    expect(calls).toBe(1);
    completeCase(GET_DEPRECATED_PROVIDERS, "confirmed-unknown");
  });


  test("provider collection handlers admit anonymous requests only under the source's disabled-auth setting", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections(), { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    const scenarios = [
      { operationId: GET_PROVIDERS, input: {}, status: 200 },
      { operationId: POST_PROVIDERS, input: { body: { provider: "openai", name: "Anonymous fixture", apiKey: "fixture-source-only-key" } }, status: 201 },
      { operationId: PATCH_PROVIDERS, input: { body: { ids: ["c1"], isActive: true } }, status: 200 },
      { operationId: DELETE_PROVIDERS, input: { body: { ids: ["c2"] } }, status: 200 },
    ];
    const before = publicProviderState(fixture);
    const request = async (scenario: typeof scenarios[number]) => {
      const adapter = registry.require(scenario.operationId);
      const input = adapter.validate(scenario.input);
      return invokeJsonAdapter({
        descriptor: descriptorFor(adapter),
        endpoint: fixture.endpoint,
        resolvedPath: adapter.buildPath(input),
        queryParameters: adapter.buildQuery(input),
        ...(input.body === undefined ? {} : { body: input.body }),
      });
    };
    for (const scenario of scenarios) expect((await request(scenario)).status).toBe(401);
    expect(publicProviderState(fixture)).toEqual(before);
    fixture.authRequired = false;
    for (const scenario of scenarios) {
      const response = await request(scenario);
      expect(response.status).toBe(scenario.status);
      if (scenario.operationId === GET_PROVIDERS) expect(responseRecord(response.data).total).toBe(4);
    }
    const anonymousRead = createProviderAdminHarness(fixture, null);
    const anonymousInventory = await anonymousRead.executor.read(GET_PROVIDERS, {});
    expect(anonymousRead.lastResponse(GET_PROVIDERS)?.status).toBe(200);
    expect(responseRecord(anonymousInventory.output).total).toBe(4);
    expect(fixture.state.find(connection => connection.id === "c1")?.isActive).toBe(true);
    expect(fixture.state.some(connection => connection.id === "c2")).toBe(false);
    expect(fixture.state.some(connection => connection.name === "Anonymous fixture" && connection.provider === "openai")).toBe(true);
    fixture.authRequired = true;
    for (const scenario of scenarios) expect((await request(scenario)).status).toBe(401);
    for (const operationId of PROVIDER_FAMILY_OPERATION_IDS) completeCase(operationId, "conditional-management-auth");
  });

  test("GET applies the handler's provider filter and offset pagination before projecting secret-free rows", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections(), { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    const harness = createProviderAdminHarness(fixture);
    const before = publicProviderState(fixture);
    // Inspect the actual handler response separately from the client's restrictive
    // projection. Raw rows can contain provider-specific data and must never be
    // copied into the qualification observation artifact.
    const rawResponse = await fetch(`${fixture.endpoint}/api/providers?provider=%20claude%20&limit=1&offset=1`, {
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}` },
    });
    expect(rawResponse.status).toBe(200);
    const rawBody = responseRecord(await rawResponse.json());
    expect(rawBody.total).toBe(3);
    expect(rawBody.connections).toHaveLength(1);
    const rawConnection = responseRecord((rawBody.connections as unknown[])[0]);
    expect(rawConnection.id).toBe("c1");
    expect(rawConnection.syncedModelsAt).toBeNull();
    expect(rawConnection.discoveryState).toBeNull();
    expect(rawConnection.rateLimitAutoProtected).toBe(false);
    expect(rawConnection.apiKey).toEqual(expect.stringContaining("****"));
    expect(rawConnection).not.toHaveProperty("accessToken");
    expect(rawConnection).not.toHaveProperty("refreshToken");
    expect(rawConnection).not.toHaveProperty("idToken");
    const rawProviderData = responseRecord(rawConnection.providerSpecificData);
    expect(rawProviderData).not.toHaveProperty("runtimeKey");
    expect(rawProviderData.operatorDisabledAt).toBe("2026-10-16T00:00:00.000Z");

    // The store only applies OFFSET together with LIMIT; invalid limits fall
    // back to an unbounded query, even when an offset was supplied.
    const offsetOnly = await fetch(`${fixture.endpoint}/api/providers?provider=claude&limit=0&offset=1`, {
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}` },
    });
    expect(offsetOnly.status).toBe(200);
    const offsetBody = responseRecord(await offsetOnly.json());
    expect(offsetBody.total).toBe(3);
    expect((offsetBody.connections as unknown[]).map(row => responseRecord(row).id)).toEqual(["c2", "c1", "c3"]);


    const result = await harness.executor.read(GET_PROVIDERS, {
      query: { provider: " claude ", limit: 1, offset: 1 },
    });
    const sourceStatus = harness.lastResponse(GET_PROVIDERS)?.status;
    const body = responseRecord(result.output);
    expect(body.total).toBe(3);
    expect(body.connections).toHaveLength(1);
    const connection = responseRecord((body.connections as unknown[])[0]);
    expect(connection.id).toBe("c1");
    expect(connection.provider).toBe("claude");
    expect(connection.isActive).toBe(false);
    expect(connection.syncedModelsAt).toBe(null);
    expect(connection.rateLimitAutoProtected).toBe(false);
    expect(connection).not.toHaveProperty("apiKey");
    expect(connection).not.toHaveProperty("accessToken");
    expect(connection).not.toHaveProperty("refreshToken");
    expect(connection).not.toHaveProperty("idToken");
    expect(connection).not.toHaveProperty("providerSpecificData");
    expect(JSON.stringify(result.output)).not.toContain("nested-api-secret");
    expect(JSON.stringify(result.output)).not.toContain("runtime-secret");
    expect(JSON.stringify(result.output)).not.toContain("abcdefgh-hidden-1234");
    expect(sourceStatus).toBe(200);

    const noMatches = await harness.executor.read(GET_PROVIDERS, {
      query: { provider: "not-a-provider", limit: 1, offset: 0 },
    });
    expect(noMatches.output).toEqual({ connections: [], total: 0 });
    observeSourceOnly(GET_PROVIDERS, "filter-pagination-projection", {
      before,
      after: publicProviderState(fixture),
      result: { status: sourceStatus ?? 0, body: result.output },
    });
  });

  test("held PATCH plans send no write while pinned PATCH updates exact IDs and reports misses", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections(), { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    const harness = createProviderAdminHarness(fixture);
    const before = publicProviderState(fixture);
    await expect(harness.executor.plan(PATCH_PROVIDERS, {
      body: { ids: [" c1 ", "missing", "c3"], isActive: true },
    })).rejects.toMatchObject({ code: "operation-unavailable" });
    expect(harness.patchDispatches()).toBe(0);
    expect(publicProviderState(fixture)).toEqual(before);
    const response = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ ids: [" c1 ", "missing", "c3"], isActive: true }),
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({
      message: "Activated 2 connection(s)", updated: 2, notFound: ["missing"],
    });
    expect(fixture.state.map(connection => [connection.id, connection.isActive])).toEqual([
      ["c1", true], ["c2", true], ["c3", true], ["o1", true],
    ]);
    expect(fixture.state.find(connection => connection.id === "c1")?.providerSpecificData).not.toHaveProperty("operatorDisabledAt");
    observeSourceOnly(PATCH_PROVIDERS, "human-apply", {
      before,
      after: publicProviderState(fixture),
      result: { status: response.status, body },
    });
  });

  test("pinned PATCH trims IDs and preserves duplicate request order while client planning stays held", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections(), { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    const harness = createProviderAdminHarness(fixture);
    await expect(harness.executor.plan(PATCH_PROVIDERS, {
      body: { ids: [" c1 ", "c2", "c1"], isActive: true },
    })).rejects.toMatchObject({ code: "operation-unavailable" });
    expect(harness.patchDispatches()).toBe(0);
    expect(fixture.state.map(connection => [connection.id, connection.isActive])).toEqual([
      ["c1", false], ["c2", true], ["c3", false], ["o1", true],
    ]);

    const response = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ ids: [" c1 ", "c2", "c1"], isActive: true }),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      message: "Activated 3 connection(s)", updated: 3, notFound: [],
    });
    expect(fixture.counts.updates).toBe(3);
    expect(fixture.state.map(connection => [connection.id, connection.isActive])).toEqual([
      ["c1", true], ["c2", true], ["c3", false], ["o1", true],
    ]);
    completeCase(PATCH_PROVIDERS, "duplicate-order");
  });

  test("invalid bodies and a management token without manage scope return errors without changing state", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections(), { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    const noManageHarness = createProviderAdminHarness(fixture, "fixture-no-manage");
    const invalidKeyHarness = createProviderAdminHarness(fixture, "fixture-invalid");
    const missingCredentialHarness = createProviderAdminHarness(fixture, null);
    const before = fixture.state;
    const invalid = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ ids: [], isActive: true }),
    });
    expect(invalid.status).toBe(400);

    const invalidList = await fetch(`${fixture.endpoint}/api/providers`, {
      headers: { authorization: "Bearer fixture-invalid" },
    });
    expect(invalidList.status).toBe(403);

    const denied = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "PATCH",
      headers: { authorization: "Bearer fixture-no-manage", "content-type": "application/json" },
      body: JSON.stringify({ ids: ["c1"], isActive: true }),
    });
    expect(denied.status).toBe(403);
    expect(fixture.counts.patch).toBe(1);
    await expect(noManageHarness.executor.read(GET_PROVIDERS, {})).rejects.toThrow();
    await expect(invalidKeyHarness.executor.read(GET_PROVIDERS, {})).rejects.toThrow();
    await expect(missingCredentialHarness.executor.read(GET_PROVIDERS, {})).rejects.toThrow();
    expect(noManageHarness.lastResponse(GET_PROVIDERS)?.status).toBe(403);
    expect(invalidKeyHarness.lastResponse(GET_PROVIDERS)?.status).toBe(403);
    expect(missingCredentialHarness.lastResponse(GET_PROVIDERS)?.status).toBe(401);
    expect(fixture.counts.get).toBe(0);
    expect(fixture.state).toEqual(before);

    const missingAuthentication = await fetch(`${fixture.endpoint}/api/providers`);
    expect(missingAuthentication.status).toBe(401);
    expect(fixture.state).toEqual(before);
    completeCase(PATCH_PROVIDERS, "validation-auth");
    completeCase(GET_PROVIDERS, "auth-denial");
  });

  test("held PATCH cannot prepare a target snapshot or dispatch after a source change", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections(), { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    const harness = createProviderAdminHarness(fixture);
    await expect(harness.executor.plan(PATCH_PROVIDERS, {
      body: { ids: ["c1"], isActive: true },
    })).rejects.toMatchObject({ code: "operation-unavailable" });
    fixture.setActive("c1", true);
    expect(harness.patchDispatches()).toBe(0);
    expect(fixture.state.find(connection => connection.id === "c1")?.isActive).toBe(true);
    completeCase(PATCH_PROVIDERS, "target-drift");
  });

  test("an already-cancelled held PATCH preparation sends no write", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections(), { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    const harness = createProviderAdminHarness(fixture);
    const controller = new AbortController();
    controller.abort();
    const cancelError = await harness.executor.plan(PATCH_PROVIDERS, {
      body: { ids: ["c1"], isActive: true },
    }, { signal: controller.signal }).catch(error => error);
    expect(cancelError).toMatchObject({ code: "plan-invalidated" });
    expect(harness.patchDispatches()).toBe(0);
    expect(fixture.state.find(connection => connection.id === "c1")?.isActive).toBe(false);
    completeCase(PATCH_PROVIDERS, "cancel");
  });

  test("pinned PATCH can commit before its response is lost, but held client planning sends no write", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections(), { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    const harness = createProviderAdminHarness(fixture);
    await expect(harness.executor.plan(PATCH_PROVIDERS, {
      body: { ids: ["c1"], isActive: true },
    })).rejects.toMatchObject({ code: "operation-unavailable" });
    fixture.loseNextPatchResponse();
    const response = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ ids: ["c1"], isActive: true }),
    });
    expect(response.status).toBe(200);
    expect(fixture.consumeLostPatchResponse()).toBe(true);
    expect(harness.patchDispatches()).toBe(0);
    expect(fixture.state.find(connection => connection.id === "c1")?.isActive).toBe(true);
    expect(fixture.state.some(connection => connection.id === "missing")).toBe(false);
    completeCase(PATCH_PROVIDERS, "reconcile");
  });

  test("pinned PATCH can return 500 after an earlier ID commits while the held client sends no write", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections(), { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    fixture.setActive("c1", true);
    const harness = createProviderAdminHarness(fixture);
    await expect(harness.executor.plan(PATCH_PROVIDERS, {
      body: { ids: ["c1", "c2"], isActive: false },
    })).rejects.toMatchObject({ code: "operation-unavailable" });
    fixture.failUpdateAt("c2");
    const response = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ ids: ["c1", "c2"], isActive: false }),
    });
    expect(response.status).toBe(500);
    expect(harness.patchDispatches()).toBe(0);
    expect(fixture.counts.updates).toBe(1);
    expect(fixture.state.map(connection => [connection.id, connection.isActive])).toEqual([
      ["c1", false], ["c2", true], ["c3", false], ["o1", true],
    ]);
    completeCase(PATCH_PROVIDERS, "partial-commit");
  });

  test("collection GET exposes the source's server error status rather than a success-shaped fallback", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections());
    fixtures.push(fixture);
    const harness = createProviderAdminHarness(fixture);
    fixture.failNextList();

    await expect(harness.executor.read(GET_PROVIDERS, {})).rejects.toMatchObject({ status: 500 });
    expect(harness.lastResponse(GET_PROVIDERS)).toEqual({ status: 500, body: { error: "Failed to fetch providers" } });
    completeCase(GET_PROVIDERS, "handler-error");
  });
  test("held POST sends no client write while pinned POST persists and redacts an OpenAI connection", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections(), { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    const harness = createProviderAdminHarness(fixture);

    const createBody = {
      provider: "openai",
      name: "Fixture OpenAI",
      apiKey: "created-api-key-secret",
      providerSpecificData: { region: "us-east-1", runtimeKey: "provider-runtime-secret" },
    };
    const before = publicProviderState(fixture);
    const unauthenticated = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(createBody),
    });
    expect(unauthenticated.status).toBe(401);
    const denied = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "POST",
      headers: { authorization: "Bearer fixture-no-manage", "content-type": "application/json" },
      body: JSON.stringify(createBody),
    });
    expect(denied.status).toBe(403);
    const missingApiKey = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "POST",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ provider: "openai", name: "Missing API key" }),
    });
    expect(missingApiKey.status).toBe(400);
    const invalidProvider = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "POST",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ ...createBody, provider: "not-a-provider" }),
    });
    expect(invalidProvider.status).toBe(400);
    const removedOpenCodeNoAuth = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "POST",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ provider: "opencode", name: "Retired no-auth entry", apiKey: "fixture-key" }),
    });
    expect(removedOpenCodeNoAuth.status).toBe(400);
    const inheritedNoAuthName = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "POST",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ provider: "constructor", name: "Prototype provider", apiKey: "fixture-key" }),
    });
    expect(inheritedNoAuthName.status).toBe(400);
    const unsupportedNoCredential = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "POST",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ provider: "openai", name: "Unsupported keyless intent", apiKey: "fixture-key", allowNoCredential: true }),
    });
    expect(unsupportedNoCredential.status).toBe(400);
    const encryptedEnvelope = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "POST",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ provider: "openai", name: "Encrypted envelope", apiKey: "enc:v1:stored-envelope" }),
    });
    expect(encryptedEnvelope.status).toBe(400);
    const legacyCloudflareAccountId = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "POST",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ provider: "cloudflare-ai", name: "Legacy account field", apiKey: "fixture-key", accountId: "legacy-id" }),
    });
    expect(legacyCloudflareAccountId.status).toBe(400);
    expect(publicProviderState(fixture)).toEqual(before);

    await expect(harness.executor.plan(POST_PROVIDERS, { body: createBody }))
      .rejects.toMatchObject({ code: "operation-unavailable" });
    expect(harness.postDispatches()).toBe(0);
    const sourceResponse = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "POST",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify(createBody),
    });
    expect(sourceResponse.status).toBe(201);
    const body = responseRecord(await sourceResponse.json());
    const connection = responseRecord(body.connection);
    expect(connection.provider).toBe("openai");
    expect(connection.name).toBe("Fixture OpenAI");
    expect(connection.isActive).toBe(false);
    expect(connection).not.toHaveProperty("apiKey");
    expect(connection.providerSpecificData).toEqual({ region: "us-east-1" });
    expect(JSON.stringify(body)).not.toContain("created-api-key-secret");
    expect(JSON.stringify(body)).not.toContain("provider-runtime-secret");
    expect(fixture.state).toHaveLength(5);
    expect(fixture.state.find(row => row.id === connection.id)?.apiKey).toBe("created-api-key-secret");
    observeSourceOnly(POST_PROVIDERS, "human-create-redaction", {
      before,
      after: publicProviderState(fixture),
      result: { status: sourceResponse.status, body },
    });
  });

  test("source-dependent create refinements reject invalid plans before any HTTP mutation", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections(), { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    const harness = createProviderAdminHarness(fixture);
    const before = publicProviderState(fixture);
    for (const body of [
      { provider: "openai", name: "Blank key", apiKey: " \t " },
      { provider: "opencode", name: "OpenCode no longer keyless" },
      { provider: "openai", name: "Unsupported no-credential intent", apiKey: "fixture-key", allowNoCredential: true },
      { provider: "openai", name: "Encrypted envelope", apiKey: "enc:v1:stored-envelope" },
      { provider: "google-pse-search", name: "Missing search engine", apiKey: "fixture-key", providerSpecificData: { cx: " " } },
      { provider: "ghe-copilot", name: "Unsafe enterprise URL", apiKey: "fixture-key", providerSpecificData: { gheUrl: "http://enterprise.example" } },
      { provider: "openai", name: "Invalid timeout", apiKey: "fixture-key", providerSpecificData: { timeoutMs: 86_400_001 } },
      { provider: "openai", name: "Invalid cache setting", apiKey: "fixture-key", providerSpecificData: { cache: { supportsPromptCaching: "yes" } } },
    ]) await expect(harness.executor.plan(POST_PROVIDERS, { body })).rejects.toMatchObject({ code: "invalid-input" });
    expect(harness.postDispatches()).toBe(0);
    expect(publicProviderState(fixture)).toEqual(before);
    completeCase(POST_PROVIDERS, "source-refinement-validation");
  });

  test("pinned POST persists keyless and conditional provider inputs while client POST stays held", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections(), { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    const harness = createProviderAdminHarness(fixture);
    const beforeEnterpriseCreate = publicProviderState(fixture);
    const enterpriseBody = {
      provider: "ghe-copilot",
      name: "Enterprise provider",
      apiKey: "fixture-enterprise-key",
      providerSpecificData: { gheUrl: "https://enterprise.example" },
    };
    const enterpriseResponse = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "POST",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify(enterpriseBody),
    });
    expect(enterpriseResponse.status).toBe(400);
    expect(await enterpriseResponse.json()).toEqual({ error: "Invalid provider" });
    expect(publicProviderState(fixture)).toEqual(beforeEnterpriseCreate);
    await expect(harness.executor.plan(POST_PROVIDERS, { body: enterpriseBody })).rejects.toMatchObject({
      code: "invalid-input",
    });
    expect(harness.postDispatches()).toBe(0);
    expect(publicProviderState(fixture)).toEqual(beforeEnterpriseCreate);

    for (const body of [
      { provider: "cloudflare-playground", name: "Keyless provider", allowNoCredential: true },
      { provider: "google-pse-search", name: "Search provider", apiKey: "fixture-search-key", providerSpecificData: { cx: "fixture-engine" } },
      { provider: "cloudflare-ai", name: "Cloudflare AI provider", apiKey: "fixture-cloudflare-key", providerSpecificData: { accountId: "fixture-account" } },
    ]) {
      await expect(harness.executor.plan(POST_PROVIDERS, { body }))
        .rejects.toMatchObject({ code: "operation-unavailable" });
      const response = await fetch(`${fixture.endpoint}/api/providers`, {
        method: "POST",
        headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      expect(response.status).toBe(201);
      const connection = responseRecord(responseRecord(await response.json()).connection);
      expect(connection.provider).toBe(body.provider);
      expect(connection.name).toBe(body.name);
      expect(connection.isActive).toBe(false);
      const stored = fixture.state.find(row => row.id === connection.id);
      expect(stored?.apiKey).toBe(body.apiKey);
      expect(stored?.providerSpecificData).toEqual(body.providerSpecificData);
      expect(connection).not.toHaveProperty("apiKey");
      expect(JSON.stringify(connection)).not.toContain("fixture-search-key");
      expect(JSON.stringify(connection)).not.toContain("fixture-cloudflare-key");
    }

    const conflictingNode = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "POST",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({
        provider: "openai-compatible-fixture-alias",
        name: "Conflicting node alias",
        providerSpecificData: { prefix: "caller-controlled-prefix" },
      }),
    });
    expect(conflictingNode.status).toBe(400);

    const compatibleBody = {
      provider: "openai-compatible-fixture-alias",
      name: "Resolved compatible node",
      providerSpecificData: {
        baseUrl: " https://compatible.example/v1/// ",
        custom: "preserved",
      },
    };
    await expect(harness.executor.plan(POST_PROVIDERS, { body: compatibleBody }))
      .rejects.toMatchObject({ code: "operation-unavailable" });
    const compatibleResponse = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "POST",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify(compatibleBody),
    });
    expect(compatibleResponse.status).toBe(201);
    const compatibleConnection = responseRecord(responseRecord(await compatibleResponse.json()).connection);
    const compatibleStored = fixture.state.find(row => row.id === compatibleConnection.id);
    expect(compatibleStored?.providerSpecificData).toEqual({
      baseUrl: "https://compatible.example/v1/",
      custom: "preserved",
      prefix: "fixture-openai",
      apiType: "openai",
      nodeName: "Fixture OpenAI node",
      chatPath: "/chat/completions",
      modelsPath: "/models",
      customHeaders: { "x-fixture-node": "canonical" },
    });
    expect(harness.postDispatches()).toBe(0);
    completeCase(POST_PROVIDERS, "conditional-create");
  });

  test("DELETE cleans connection-scoped models and removes imported models only after the final sibling", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections(), { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    fixture.seedModelRecords("claude", [
      { namespace: "syncedAvailableModels", key: "claude:c1", value: [{ id: "synced-c1", name: "Connection one" }] },
      { namespace: "syncedAvailableModels", key: "claude:c2", value: [{ id: "synced-c2", name: "Connection two" }] },
      { namespace: "customModels", key: "claude", value: [
        { id: "imported-model", name: "Imported model", source: "imported" },
        { id: "operator-model", name: "Operator model", source: "manual" },
      ] },
    ]);

    const deleteIds = async (ids: string[]) => fetch(`${fixture.endpoint}/api/providers`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ ids }),
    });
    const firstDelete = await deleteIds(["c1"]);
    expect(firstDelete.status).toBe(200);
    expect(fixture.modelRecords("claude")).toEqual([
      { namespace: "customModels", key: "claude", value: [
        { id: "imported-model", name: "Imported model", source: "imported" },
        { id: "operator-model", name: "Operator model", source: "manual" },
      ] },
      { namespace: "syncedAvailableModels", key: "claude:c2", value: [{ id: "synced-c2", name: "Connection two" }] },
    ]);

    const secondDelete = await deleteIds(["c2"]);
    expect(secondDelete.status).toBe(200);
    expect(fixture.modelRecords("claude").map(record => record.key)).toEqual(["claude"]);

    const finalDelete = await deleteIds(["c3"]);
    expect(finalDelete.status).toBe(200);
    expect(fixture.modelRecords("claude")).toEqual([
      { namespace: "customModels", key: "claude", value: [{ id: "operator-model", name: "Operator model", source: "manual" }] },
    ]);
  });

  test("DELETE preserves dead combo pins while pruning scopes and LKGP entries", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections(), { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    fixture.seedCombo("combo-1", "fixture-combo", [
      { id: "target", kind: "model", model: "claude/model-a", connectionId: "c1", allowedConnectionIds: ["c1", "c2"] },
      { id: "other", kind: "model", model: "openai/model-b", connectionId: "o1", allowedConnectionIds: ["o1"] },
      { id: "dead-scope", kind: "model", model: "claude/model-c", allowedConnectionIds: ["c1"] },
    ]);
    fixture.seedLKGP("fixture-combo:model-a", JSON.stringify({ provider: "claude", connectionId: "c1" }));
    fixture.seedLKGP("fixture-combo:model-b", JSON.stringify({ provider: "claude", connectionId: "c2" }));
    fixture.seedLKGP("fixture-combo:legacy", "legacy-value");
    fixture.seedLKGP("other-combo:model-c", JSON.stringify({ provider: "openai", connectionId: "o1" }));

    const response = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ ids: ["c1", "missing"] }),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: "Deleted 1 connection(s)", deleted: 1 });
    expect(fixture.state.map(row => row.id)).toEqual(["c2", "c3", "o1"]);
    expect(fixture.comboModels("combo-1")).toEqual([
      expect.objectContaining({ id: "target", connectionId: "c1", allowedConnectionIds: ["c2"] }),
      expect.objectContaining({ id: "other", connectionId: "o1", allowedConnectionIds: ["o1"] }),
      expect.objectContaining({ id: "dead-scope", allowedConnectionIds: ["c1"] }),
    ]);
    // The deleted pin and an entirely deleted scope remain restrictive: removing
    // either would silently widen routing to another live account.
    expect(fixture.lkgpRecords()).toEqual([
      { key: "fixture-combo:legacy", value: "legacy-value" },
      { key: "fixture-combo:model-b", value: JSON.stringify({ provider: "claude", connectionId: "c2" }) },
      { key: "other-combo:model-c", value: JSON.stringify({ provider: "openai", connectionId: "o1" }) },
    ]);
  });

  test("a combo cleanup failure after DELETE commits leaves a stale combo reference despite HTTP 200", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections(), { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    fixture.seedCombo("combo-1", "fixture-combo", [
      { id: "target", kind: "model", model: "claude/model-a", connectionId: "c1" },
    ]);
    fixture.seedLKGP("fixture-combo:model-a", JSON.stringify({ provider: "claude", connectionId: "c1" }));
    fixture.failComboCleanup();

    const response = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ ids: ["c1"] }),
    });
    expect(response.status).toBe(200);
    expect(fixture.state.some(row => row.id === "c1")).toBe(false);
    expect(fixture.comboModels("combo-1")[0]).toMatchObject({ connectionId: "c1" });
    expect(fixture.lkgpRecords()).toEqual([]);
  });

  test("POST persists the pinned excluded-model normalization for a duplicate comma-separated string", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections(), { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    const response = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "POST",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({
        provider: "openai", name: "Excluded-model normalization", apiKey: "fixture-key",
        providerSpecificData: { excludedModels: "model-a,model-a" },
      }),
    });
    expect(response.status).toBe(201);
    const body = responseRecord(await response.json());
    const created = responseRecord(body.connection);
    expect(fixture.state.find(row => row.id === created.id)?.providerSpecificData?.excludedModels).toEqual(["model-a"]);
  });

  test("held DELETE sends no client write while pinned DELETE removes only existing requested IDs", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections(), { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    const harness = createProviderAdminHarness(fixture);
    const before = publicProviderState(fixture);
    const denied = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "DELETE",
      headers: { authorization: "Bearer fixture-no-manage", "content-type": "application/json" },
      body: JSON.stringify({ ids: ["c1"] }),
    });
    expect(denied.status).toBe(403);
    expect(publicProviderState(fixture)).toEqual(before);

    await expect(harness.executor.plan(DELETE_PROVIDERS, { body: { ids: ["c1", "missing"] } }))
      .rejects.toMatchObject({ code: "operation-unavailable" });
    expect(harness.deleteDispatches()).toBe(0);
    const response = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ ids: ["c1", "missing"] }),
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ message: "Deleted 1 connection(s)", deleted: 1 });
    expect(harness.deleteDispatches()).toBe(0);
    expect(fixture.state.map(connection => connection.id)).toEqual(["c2", "c3", "o1"]);
    observeSourceOnly(DELETE_PROVIDERS, "human-delete", {
      before,
      after: publicProviderState(fixture),
      result: { status: response.status, body },
    });
  });

  test("DELETE rejects empty or oversized batches without deleting any connection", async () => {
    const fixture = new ProviderFamilyFixture(seededConnections(), { clock: () => FIXTURE_TIME });
    fixtures.push(fixture);
    const before = fixture.state;
    const empty = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ ids: [] }),
    });
    expect(empty.status).toBe(400);
    const oversized = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ ids: Array.from({ length: 101 }, (_, index) => `c${index}`) }),
    });
    expect(oversized.status).toBe(400);
    const nullBody = await fetch(`${fixture.endpoint}/api/providers`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${MANAGEMENT_KEY}`, "content-type": "application/json" },
      body: "null",
    });
    expect(nullBody.status).toBe(400);
    expect(fixture.state).toEqual(before);
    completeCase(DELETE_PROVIDERS, "validation");
  });


});
