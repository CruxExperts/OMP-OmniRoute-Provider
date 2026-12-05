import { afterAll, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { testCaseSourceHash } from "../scripts/generate-contracts.ts";
import { DISCOVERY_CATALOG_IDENTITIES, projectDiscoveryCatalog } from "../src/admin/source-discovery-catalog.ts";
import { dispatchResult } from "../src/admin/runtime.ts";
import { createDiscoveryCatalogFixture } from "./fixtures/discovery-catalog.fixture.ts";

const observed: Record<string, unknown> = Object.fromEntries(Object.keys(DISCOVERY_CATALOG_IDENTITIES).map(id => [id, {}]));
const completed = new Set<string>();
const project = (id: string, value: unknown) => {
  const identity = DISCOVERY_CATALOG_IDENTITIES[id];
  if (!identity) throw Error("Unreviewed operation");
  return projectDiscoveryCatalog({operationId:id,sha256:identity[0],gitBlobSha:identity[1]}, value);
};
const paths: Readonly<Record<string,string>> = {
  "GET /api/models/alias":"/api/models/alias",
  "GET /api/models/catalog":"/api/models/catalog",
  "GET /api/pricing/models":"/api/pricing/models",
  "GET /api/provider-models":"/api/provider-models?provider=fixture",
};
function seed(fixture: ReturnType<typeof createDiscoveryCatalogFixture>): void {
  fixture.put("aliases", { shortcut:"fixture/model-a" });
  fixture.put("catalog", [{owned_by:"fixture",id:"model-a",name:"fixture-private-name",apiKey:"fixture-private-key"}]);
  fixture.put("custom", {fixture:[{id:"model-a",name:"fixture-private-name",apiKey:"fixture-private-key"}]});
  fixture.put("synced", {});
  fixture.put("pricing", {});
}
afterAll(() => {
  if (Object.keys(observed).length !== 4 || completed.size !== 5) return;
  const paths = ["src/admin/source-discovery-catalog.ts", "test/fixtures/discovery-catalog.fixture.ts", "test/discovery-catalog-source.test.ts"];
  const inputs = Object.fromEntries(paths.map(path => [path, createHash("sha256").update(readFileSync(path)).digest("hex")]));
  const source = JSON.parse(readFileSync("provenance/route-sources.json", "utf8")).root;
  const receipt = { testCaseSha256:testCaseSourceHash("test/discovery-catalog-source.test.ts"), sourceArchiveSha256:source.sourceArchiveSha256, effectiveTreeSha256:source.effectiveTreeSha256, status:"research-observed", qualification:false, boundary:"Pinned handler modules with synthetic database and mocked external boundaries; no HTTP authentication or live provider claim.", sourceIdentities:DISCOVERY_CATALOG_IDENTITIES, inputs, observations:observed };
  const directory = resolve(".agents/state/discovery-catalog");
  mkdirSync(directory,{recursive:true,mode:0o700});
  writeFileSync(resolve(directory,"source-observation.json"),`${JSON.stringify(receipt,null,2)}\n`,{mode:0o600});
});

test("pinned discovery GET handlers project bounded model identifiers without mutating state", async () => {
  const fixture = createDiscoveryCatalogFixture();
  try {
    seed(fixture);
    const manifest = JSON.parse(readFileSync("provenance/route-sources.json", "utf8")).root;
    for (const [id,identity] of Object.entries(DISCOVERY_CATALOG_IDENTITIES)) {
      const file = `src/app${id.slice(4)}/route.ts`;
      const matches = manifest.sourceCorpus.files.filter((row: {path:string}) => row.path === file);
      expect(matches).toHaveLength(1);
      expect([matches[0].sha256,matches[0].gitBlobSha]).toEqual([...identity]);
    }
    for (const [id,path] of Object.entries(paths)) {
      const before = fixture.snapshot();
      const result = await fixture.request(path);
      expect(result.status).toBe(200);
      const output = project(id,result.body);
      expect(fixture.snapshot()).toBe(before);
      expect(JSON.stringify(output)).not.toContain("fixture-private");
      const expected = id.endsWith("/alias") ? {aliases:[{alias:"shortcut",target:"fixture/model-a"}]}
        : id.endsWith("/provider-models") ? {models:[{id:"model-a"}]}
        : {providers:[{provider:"fixture",models:[{id:"model-a"}]}]};
      expect(output).toEqual(expected);
      observed[id] = {success:{status:result.status,projection:output,rowsUnchanged:true}};
    }
    completed.add("success");
  } finally { fixture.close(); }
});

test("empty catalogues remain empty and direct unguarded handlers stay distinct from central auth", async () => {
  const fixture = createDiscoveryCatalogFixture();
  try {
    for (const key of ["aliases", "custom", "synced", "pricing"]) fixture.put(key, {});
    fixture.put("catalog", []);
    for (const [id,path] of Object.entries(paths)) {
      const before = fixture.snapshot();
      const result = await fixture.request(path);
      expect(result.status).toBe(200);
      const output = project(id,result.body);
      expect(output).toEqual(id.endsWith("/alias") ? {aliases:[]} : id.endsWith("/provider-models") ? {models:[]} : {providers:[]});
      expect(fixture.snapshot()).toBe(before);
      (observed[id] as Record<string,unknown>).empty = {status:200,projection:output,rowsUnchanged:true};
    }
    for (const id of ["GET /api/models/catalog", "GET /api/pricing/models"]) {
      const direct = await fixture.request(paths[id]!,false);
      expect(direct.status).toBe(200);
      (observed[id] as Record<string,unknown>).directHandlerWithoutCredential = {status:200,centralAuthTested:false};
    }
    completed.add("empty");
  } finally { fixture.close(); }
});

test("pinned management guards deny before catalogue reads", async () => {
  const fixture = createDiscoveryCatalogFixture();
  try {
    seed(fixture);
    for (const id of ["GET /api/models/alias","GET /api/provider-models"]) {
      const before = fixture.snapshot();
      const reads = fixture.reads();
      const result = await fixture.request(paths[id]!,false);
      expect(result.status).toBe(401);
      expect(fixture.reads()).toBe(reads);
      expect(fixture.snapshot()).toBe(before);
      (observed[id] as Record<string,unknown>).unauthorized = {status:401,reads:0,rowsUnchanged:true};
    }
    completed.add("guard");
  } finally { fixture.close(); }
});

test("source failure and partial-pricing behavior are retained distinctly", async () => {
  const fixture = createDiscoveryCatalogFixture();
  try {
    seed(fixture);
    for (const [id, fault] of [["GET /api/models/alias","aliases"],["GET /api/models/catalog","catalog"],["GET /api/provider-models","custom"],["GET /api/pricing/models","prefix"]] as const) {
      const before = fixture.snapshot();
      fixture.fault(fault,true);
      const result = await fixture.request(paths[id]!);
      fixture.fault(fault,false);
      expect(result.status).toBe(500);
      expect(fixture.snapshot()).toBe(before);
      expect(JSON.stringify(result.body)).not.toContain("fixture-private-storage-fault");
      (observed[id] as Record<string,unknown>).sourceFailure = {status:500,rowsUnchanged:true,rawMarkerObserved:false};
    }
    fixture.fault("synced",true);
    const partial = await fixture.request(paths["GET /api/pricing/models"]!);
    fixture.fault("synced",false);
    expect(partial.status).toBe(200);
    expect(project("GET /api/pricing/models",partial.body)).toEqual({providers:[{provider:"fixture",models:[{id:"model-a"}]}]});
    (observed["GET /api/pricing/models"] as Record<string,unknown>).partialSyncedFailure = {status:200,partialResultPossible:true};
    fixture.fault("catalog-status",true);
    const delegated = await fixture.request(paths["GET /api/models/catalog"]!);
    fixture.fault("catalog-status",false);
    expect(delegated.status).toBe(503);
    expect(JSON.stringify(delegated.body)).toContain("fixture-private-upstream");
    expect(() => dispatchResult({ status: delegated.status, headers: {}, data: delegated.body }, "read"))
      .toThrow("operation request failed");
    (observed["GET /api/models/catalog"] as Record<string,unknown>).delegatedFailure = {status:503,rawMarkerObserved:true};
    completed.add("failure");
  } finally { fixture.close(); }
});

test("projections reject malformed, unsafe and mismatched identifiers", () => {
  expect(() => project("GET /api/models/alias",{aliases:{bad:"sk-fixture-private"}})).toThrow();
  expect(() => project("GET /api/provider-models",{models:[{id:"../private"}]})).toThrow();
  expect(() => project("GET /api/models/catalog",{catalog:{fixture:{models:[{id:"/home/private"}]}}})).toThrow();
  expect(() => project("GET /api/pricing/models",{fixture:{models:[{id:"api_key=fixture-private"}]}})).toThrow();
  expect(() => projectDiscoveryCatalog({operationId:"GET /api/models/catalog",sha256:"0".repeat(64),gitBlobSha:"0".repeat(40)},{})).toThrow("unreviewed");
  completed.add("unsafe");
});
