import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { ingressCohortOwnsOperation, validateIngressCohortReceipt } from "../scripts/ingress-cohort-evidence.ts";
import type { OperationEvidenceBinding } from "../src/admin/eligibility.ts";
const root = process.cwd(), base = "test/fixtures/ingress-cohorts/";
const digest = (path: string) => createHash("sha256").update(readFileSync(resolve(root,path))).digest("hex");
type Profile = { id: string; lane: string; sources: Record<string, string[]>; operations: { method: string; path: string }[]; phases: Record<string, { status: number; body: string }> };
function receiptInputs(profileId: string) {
 const declared: string[] = JSON.parse(readFileSync(resolve(root,"test/pinned-ingress.test.ts.inputs.json"),"utf8")).files;
 const extra = ["scripts/ingress-cohort.py","scripts/ingress-cohort-driver.mjs","scripts/ingress-cohort-bootstrap.mjs",`${base}catalog.json`,`${base}owner.patch`,`${base}${profileId}.json`];
 if (profileId === "management-config-reads") extra.push(`${base}management-fixture.patch`);
 if (profileId === "settings-thinking-budget") extra.push(...["thinking-owner.patch", "thinking-capabilities-abort.ts", "thinking-alias-map.json", "thinking-inputs.json"].map(name => `${base}${name}`));
 const paths = [...new Set(["test/pinned-ingress.test.ts","test/pinned-ingress.test.ts.inputs.json",...declared,...extra])], inputs = Object.fromEntries(paths.map(p=>[p,digest(p)]));
 const baseline = Object.fromEntries(paths.filter(p=>!extra.includes(p)).map(p=>[p,inputs[p]]));baseline["scripts/pinned-ingress.py"]="42f04d05082b0fa789182aa63bc2a87f4581e85e918b50ca95f703d8045512fc";
 return { inputs, baseline };
}
function receipt(profileId: string, profile: Profile) {
 const { inputs, baseline } = receiptInputs(profileId);
 const phases: Record<string, unknown[]> = {};
 for(const [phase,spec] of Object.entries(profile.phases) as [string,{status:number;body:string}][]) {
  phases[phase]=[];
  for(const op of profile.operations as {method:string;path:string}[]) for(const credential of ["anonymous","invalidCredential"]) phases[phase]!.push({method:op.method,path:op.path,credential,result:{status:spec.status,body:op.method==="GET"?spec.body:"",contentType:"text/plain; charset=utf-8",cacheControl:"no-store",contentLength:String(spec.body.length),routeClass:null}});
 }
 return {schemaVersion:1,classification:"research-only-not-qualification",producer:"ingress-cohort",profile:profile.id,inputs,export:{inputs:baseline,sourceIdentity:structuredClone(profile.sources),observation:{schemaVersion:1,classification:"research-only-not-qualification",profile:profile.id,lane:profile.lane,matcher:"not-matched",lifecycleControl:"fixture signal sets source lifecycle global",phases}}};
}
for (const [profileId, path] of [["public-lifecycle", "/healthz"], ["public-readiness", "/readyz"]] as const) test(`${profileId} receipts bind source, fixed runner, profile and every actual case`,()=>{
 const profile = JSON.parse(readFileSync(resolve(root,`${base}${profileId}.json`),"utf8"));
 const source = `src/app${path}/route.ts`;
 const binding = { handlerSha256: profile.sources[source][0], handlerGitBlobSha: profile.sources[source][1], sideEffect: "read" } as OperationEvidenceBinding;
 const original=receipt(profileId, profile);for(const id of [`GET ${path}`,`HEAD ${path}`]) expect(()=>validateIngressCohortReceipt(original,binding,id,root)).not.toThrow();
 for(const kind of ["source","alias","owner","missing","extra","get-path","head","control"] as const){
  const x=structuredClone(original);
  if(kind==="source" || kind==="alias") {
   const path = kind==="source" ? "src/lib/healthzLag.ts" : source;
   const hashes = x.export.sourceIdentity[path];
   if(!hashes?.length) throw new Error(`Missing source hashes in test fixture: ${path}`);
   hashes[0]="0".repeat(64);
  }
  if(kind==="owner") x.export.inputs["scripts/pinned-ingress.py"]="0".repeat(64);
  if(kind==="missing") x.export.observation.phases.ready!.pop();
  if(kind==="extra") x.export.observation.phases.ready!.push({});
  if(kind==="get-path") ((x.export.observation.phases.ready![0] as {path:string}).path)="/wrong";
  if(kind==="head") ((x.export.observation.phases.ready![2] as {result:{body:string}}).result.body)="ok\n";
  if(kind==="control") x.export.observation.lifecycleControl="real";
  expect(()=>validateIngressCohortReceipt(x,binding,`GET ${path}`,root)).toThrow();
 }
});

test("matched JSON evidence binds each credential, response digest and route class", () => {
 const p = JSON.parse(readFileSync(resolve(root, `${base}local-pricing-defaults.json`), "utf8"));
 const { inputs, baseline } = receiptInputs(p.id);
 const observation = { schemaVersion: 1, classification: "research-only-not-qualification", profile: p.id, lane: p.lane, matcher: "matched", cases: structuredClone(p.cases) };
 const value = { schemaVersion: 1, classification: "research-only-not-qualification", producer: "ingress-cohort", profile: p.id, inputs, export: { inputs: baseline, sourceIdentity: p.sources, observation } };
 const source = p.sources["src/app/api/pricing/defaults/route.ts"];
 const pricingBinding = { handlerSha256: source[0], handlerGitBlobSha: source[1], sideEffect: "read" } as OperationEvidenceBinding;
 expect(() => validateIngressCohortReceipt(value, pricingBinding, "GET /api/pricing/defaults", root)).not.toThrow();
 for (const alteration of ["missing", "digest", "credential", "class"] as const) {
  const changed = structuredClone(value);
  if (alteration === "missing") changed.export.observation.cases.pop();
  if (alteration === "digest") changed.export.observation.cases[2].result.bodySha256 = "0".repeat(64);
  if (alteration === "credential") changed.export.observation.cases[1].credential = "session";
  if (alteration === "class") changed.export.observation.cases[0].result.routeClass = "PUBLIC";
  expect(() => validateIngressCohortReceipt(changed, pricingBinding, "GET /api/pricing/defaults", root)).toThrow();
 }
});

test("reviewed catalog selects cohort verification only for its operations", () => {
 expect(ingressCohortOwnsOperation(root, "GET /healthz")).toBe(true);
 expect(ingressCohortOwnsOperation(root, "GET /readyz")).toBe(true);
 expect(ingressCohortOwnsOperation(root, "GET /api/pricing/defaults")).toBe(true);
 expect(ingressCohortOwnsOperation(root, "HEAD /api/pricing/defaults")).toBe(false);
 expect(ingressCohortOwnsOperation(root, "GET /api/acp/agents")).toBe(false);
});

test("ambiguous catalog associations fail closed", () => {
 const dir = mkdtempSync(resolve(tmpdir(), "cohort-catalog-"));
 try {
  const folder = resolve(dir, base); mkdirSync(folder, { recursive: true });
  const original = JSON.parse(readFileSync(resolve(root, `${base}local-pricing-defaults.json`), "utf8"));
  const profiles: Record<string, unknown> = {};
  for (const id of ["first", "second"]) {
   const value = { ...original, id };
   const bytes = JSON.stringify(value);
   writeFileSync(resolve(folder, `${id}.json`), bytes);
   profiles[id] = { manifestSha256: createHash("sha256").update(bytes).digest("hex"), lane: value.lane };
  }
  writeFileSync(resolve(folder, "catalog.json"), JSON.stringify({ schemaVersion: 1, profiles }));
  expect(() => ingressCohortOwnsOperation(dir, "GET /api/pricing/defaults")).toThrow();
 } finally { rmSync(dir, { recursive: true, force: true }); }
});


test("thinking-budget binds the actual matched HTTP capture and the exact abort boundary", () => {
 const id = "GET /api/settings/thinking-budget", profileId = "settings-thinking-budget";
 const profile = JSON.parse(readFileSync(resolve(root, `${base}${profileId}.json`), "utf8"));
 const raw = JSON.parse(readFileSync(resolve(root, `${base}thinking-pilot-export.json`), "utf8"));
 const { inputs } = receiptInputs(profileId);
 const value = { schemaVersion: 1, classification: "research-only-not-qualification", producer: "ingress-cohort", profile: profileId, inputs, export: raw };
 const identity = profile.sources["src/app/api/settings/thinking-budget/route.ts"];
 const binding = { handlerSha256: identity[0], handlerGitBlobSha: identity[1], sideEffect: "lifecycle", databaseInitializationRequired: true } as OperationEvidenceBinding;
 expect(ingressCohortOwnsOperation(root, id)).toBe(true);
 expect(() => validateIngressCohortReceipt(value, binding, id, root)).not.toThrow();
 for (const kind of ["owner", "sidecar", "alias", "stub", "source", "status"] as const) {
  const changed = structuredClone(value);
  if (kind === "owner") changed.export.inputs["scripts/pinned-ingress.py"] = "0".repeat(64);
  if (kind === "sidecar") changed.export.inputs["test/pinned-ingress.test.ts.inputs.json"] = "0".repeat(64);
  if (kind === "alias") changed.export.inputs["test/fixtures/pinned-ingress/alias-map.json"] = "0".repeat(64);
  if (kind === "stub") changed.export.inputs["test/fixtures/pinned-ingress/extracted/model-capabilities-abort.ts"] = "0".repeat(64);
  if (kind === "source") changed.export.sourceIdentity["src/app/api/settings/thinking-budget/route.ts"][0] = "0".repeat(64);
  if (kind === "status") changed.export.observation.cases[2].result.status = 500;
  expect(() => validateIngressCohortReceipt(changed, binding, id, root)).toThrow();
 }
 expect(() => validateIngressCohortReceipt(value, { ...binding, sideEffect: "read" }, id, root)).toThrow();
 expect(() => validateIngressCohortReceipt(value, binding, "HEAD /api/settings/thinking-budget", root)).toThrow();
});

test("every unused model capability terminates even when the caller catches exceptions", () => {
 const boundary = resolve(root, `${base}thinking-capabilities-abort.ts`);
 for (const name of ["capThinkingBudget", "getDefaultThinkingBudget", "getNativeGeminiThinkingSpec", "getResolvedModelCapabilities", "supportsReasoning"]) {
  const script = `import { ${name} as call } from ${JSON.stringify(boundary)}; try { call("fixture"); } catch {} process.exit(0);`;
  const result = Bun.spawnSync([process.execPath, "-e", script], { stdout: "pipe", stderr: "pipe" });
  expect(result.exitCode).toBe(86);
  expect(result.stderr.toString()).toContain("Unexpected model-capabilities access");
 }
});


test("management reads bind the actual matched pilot and scoped native database fixture", () => {
 const profileId = "management-config-reads", profile = JSON.parse(readFileSync(resolve(root, `${base}${profileId}.json`), "utf8"));
 const raw = JSON.parse(readFileSync(resolve(root, `${base}management-pilot-export.json`), "utf8")), { inputs } = receiptInputs(profileId);
 const value = { schemaVersion: 1, classification: "research-only-not-qualification", producer: "ingress-cohort", profile: profileId, inputs, export: raw };
 for (const op of profile.operations as {path:string; source:string}[]) {
  const id = `GET ${op.path}`, source = profile.sources[op.source];
  const binding = { handlerSha256: source[0], handlerGitBlobSha: source[1], sideEffect: "lifecycle", databaseInitializationRequired: true } as OperationEvidenceBinding;
  expect(() => validateIngressCohortReceipt(value, binding, id, root)).not.toThrow();
  expect(() => validateIngressCohortReceipt(value, { ...binding, sideEffect: "read" }, id, root)).toThrow();
  const altered = structuredClone(value); altered.export.inputs["test/fixtures/pinned-ingress/backend/core.ts"] = "0".repeat(64);
  expect(() => validateIngressCohortReceipt(altered, binding, id, root)).toThrow();
 }
});
