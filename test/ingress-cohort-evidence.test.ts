import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { validateIngressCohortReceipt } from "../scripts/ingress-cohort-evidence.ts";
import type { OperationEvidenceBinding } from "../src/admin/eligibility.ts";
const root = process.cwd(), base = "test/fixtures/ingress-cohorts/", profile = JSON.parse(readFileSync(resolve(root,`${base}public-lifecycle.json`),"utf8"));
const digest = (path: string) => createHash("sha256").update(readFileSync(resolve(root,path))).digest("hex");
const binding = { handlerSha256: profile.sources["src/app/healthz/route.ts"][0], handlerGitBlobSha: profile.sources["src/app/healthz/route.ts"][1], sideEffect: "read" } as OperationEvidenceBinding;
function receipt() {
 const declared: string[] = JSON.parse(readFileSync(resolve(root,"test/pinned-ingress.test.ts.inputs.json"),"utf8")).files;
 const extra = ["scripts/ingress-cohort.py","scripts/ingress-cohort-driver.mjs","scripts/ingress-cohort-bootstrap.mjs",`${base}catalog.json`,`${base}owner.patch`,`${base}public-lifecycle.json`];
 const paths = [...new Set(["test/pinned-ingress.test.ts","test/pinned-ingress.test.ts.inputs.json",...declared,...extra])], inputs = Object.fromEntries(paths.map(p=>[p,digest(p)]));
 const baseline = Object.fromEntries(paths.filter(p=>!extra.includes(p)).map(p=>[p,inputs[p]]));baseline["scripts/pinned-ingress.py"]="5163375b4a51257248eb1f2ce41d933bdb1ba6639d0f8bc000117938d542d3c4";
 const phases: Record<string, unknown[]> = {};
 for(const [phase,spec] of Object.entries(profile.phases) as [string,{status:number;body:string}][]) {
  phases[phase]=[];
  for(const op of profile.operations as {method:string;path:string}[]) for(const credential of ["anonymous","invalidCredential"]) phases[phase]!.push({method:op.method,path:op.path,credential,result:{status:spec.status,body:op.method==="GET"?spec.body:"",contentType:"text/plain; charset=utf-8",cacheControl:"no-store",contentLength:String(spec.body.length),routeClass:null}});
 }
 return {schemaVersion:1,classification:"research-only-not-qualification",producer:"ingress-cohort",profile:profile.id,inputs,export:{inputs:baseline,sourceIdentity:structuredClone(profile.sources),observation:{schemaVersion:1,classification:"research-only-not-qualification",profile:profile.id,lane:profile.lane,matcher:"not-matched",lifecycleControl:"fixture signal sets source lifecycle global",phases}}};
}
test("cohort receipts bind source, fixed runner, profile and every actual case",()=>{
 const original=receipt();for(const id of ["GET /healthz","HEAD /healthz"]) expect(()=>validateIngressCohortReceipt(original,binding,id,root)).not.toThrow();
 for(const kind of ["source","owner","missing","extra","head","control"] as const){
  const x=structuredClone(original);
  if(kind==="source") x.export.sourceIdentity["src/lib/healthzLag.ts"][0]="0".repeat(64);
  if(kind==="owner") x.export.inputs["scripts/pinned-ingress.py"]="0".repeat(64);
  if(kind==="missing") x.export.observation.phases.ready!.pop();
  if(kind==="extra") x.export.observation.phases.ready!.push({});
  if(kind==="head") ((x.export.observation.phases.ready![2] as {result:{body:string}}).result.body)="ok\n";
  if(kind==="control") x.export.observation.lifecycleControl="real";
  expect(()=>validateIngressCohortReceipt(x,binding,"GET /healthz",root)).toThrow();
 }
});
