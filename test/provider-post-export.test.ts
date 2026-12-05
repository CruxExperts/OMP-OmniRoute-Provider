import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { requiresProviderQualification, validateProviderQualification, validateProviderCoverageCompleteness } from "../scripts/qualify-release.ts";

const archive = "a".repeat(64);
test("release acceptance requires actual provider proof for 1.1 and later", () => {
  expect(requiresProviderQualification("1.0.9")).toBe(false);
  expect(requiresProviderQualification("1.1.0")).toBe(true);
  expect(requiresProviderQualification("2.0.0")).toBe(true);
  expect(() => requiresProviderQualification("1.1.0-rc1")).toThrow();
  expect(() => validateProviderQualification({}, "linux-x64-glibc", archive, false)).not.toThrow();
  expect(() => validateProviderQualification({}, "linux-x64-glibc", archive, true)).toThrow("missing");
  expect(() => validateProviderQualification({providerInference:{}}, "darwin-x64", archive, true)).toThrow();
  expect(() => validateProviderQualification({providerInference:{summary:{},hosts:[]}}, "linux-x64-glibc", archive, true)).toThrow();
});

test("full workflow exports once before the combined x64 target and retains diagnostics", () => {
  const workflow = readFileSync(new URL("../.github/workflows/qualification.yml", import.meta.url), "utf8");
  const packageJob = workflow.split("  native:")[0]!;
  const nativeJob = workflow.split("  native:")[1]!.split("  linux-x64-musl:")[0]!;
  expect(packageJob).toContain("inputs.mode == 'full' && 'linux-x64-glibc' || 'prepare-reviewed-package'");
  expect(packageJob.indexOf("export:release")).toBeLessThan(packageJob.indexOf("target --id linux-x64-glibc"));
  expect(packageJob).toContain("OMP_POST_EXPORT_QUALIFICATION: \"1\"");
  expect(packageJob).toContain("qualification-evidence-linux-x64-glibc");
  expect(packageJob).not.toContain("bun run verify:qualification");
  expect(packageJob).not.toContain("bun run verify:package");
  expect(packageJob.match(/prepare-upstream\.py/g)).toHaveLength(1);
  expect(nativeJob).not.toContain("id: linux-x64-glibc");
  expect(nativeJob).toContain("id: linux-arm64-glibc");
  const target = readFileSync(new URL("../scripts/qualify-release.ts", import.meta.url), "utf8");
  expect(target.match(/\["run", "scripts\/verify-qualification\.ts"\]/g)).toHaveLength(1);
  expect(target).toContain("PROVIDER_INFERENCE_ARCHIVE: archivePath");
  expect(target).toContain("PROVIDER_OMP_1943: previousHost");
  expect(target).toContain("PROVIDER_OMP_1944: currentHost");
});

test("retained host matrix rejects changed paths, hosts, results and archive even with matching hashes", async () => {
  const { createHash } = await import("node:crypto");
  const { PROVIDER_INFERENCE_ROUTES } = await import("../src/inference-routes.ts");
  const { PROVIDER_INFERENCE_HOST_SHA256, PROVIDER_INFERENCE_NATIVE_SHA256, PROVIDER_INFERENCE_DRIVER_SHA256, PROVIDER_INFERENCE_OWNER_SHA256, PROVIDER_INFERENCE_GROUP_SHA256 } = await import("../src/provider-inference-receipts.ts");
  const hash = (value:string) => createHash("sha256").update(value).digest("hex");
  const names = ["normal_chat", "normal_alias", "normal_responses", "raw_chat", "raw_alias", "raw_responses", "canonical_chat", "canonical_responses"];
  const result = { classification:"research-only-not-qualification", stage:"complete", image:"sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32", seedCounts:{synthetic_home:0}, rowsUnchanged:false, checks:{complete:true,freshDatabase:true,gatewayModelDiscovered:true,ompInstallExit:true,localArchiveFetched:true,ompDiscoveryExit:true,ompModelPresent:true}, statuses:{initialModels:401,login:200,nodeCreate:201,providerCreate:201,runtimeModels:200,modelCreate:200,keyCreate:200}, cases:Object.fromEntries(names.map(name=>[name,{configured:true,exitOk:true,reply:true,exactPath:true,requestCount:1,providerRequests:1,thinkingProbes:0,keyInOutput:false}])) };
  const hosts = (["19.4.3", "19.4.4"] as const).map(version => {
    const resultText = JSON.stringify(result);
    const controller = {schemaVersion:1, backend:"rootless-podman", profile:"sqlite-read", group:"vscode-inference-omp", platform:"linux/amd64", uid:1000, network:"none", manifest:result.image, config:"sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680", cpuQuota:200000, memoryBytes:4294967296, producerSha256:PROVIDER_INFERENCE_OWNER_SHA256, groupSha256:PROVIDER_INFERENCE_GROUP_SHA256, ompBinarySha256:PROVIDER_INFERENCE_HOST_SHA256[version],packageArchiveSha256:archive,nativeCapsuleSha256:PROVIDER_INFERENCE_NATIVE_SHA256,driverSha256:PROVIDER_INFERENCE_DRIVER_SHA256,resultSha256:hash(resultText),readonlyBind:true,readonlyRoot:true,isolatedNamespaceChecksPassed:true,removed:true,freshData:true,completed:true};
    return {version,controller:JSON.stringify(controller),result:resultText};
  });
  const proof = {summary:{schemaVersion:1,kind:"provider-inference-host-matrix",status:"research-observed",archiveSha256:archive,operationIds:PROVIDER_INFERENCE_ROUTES.map(r=>r.operationId),hosts:hosts.map(h=>({version:h.version,binarySha256:PROVIDER_INFERENCE_HOST_SHA256[h.version],controllerSha256:hash(h.controller),resultSha256:hash(h.result)}))},hosts};
  expect(() => validateProviderQualification({providerInference:proof},"linux-x64-glibc",archive,true)).not.toThrow();
  expect(() => validateProviderQualification({providerInference:proof},"linux-x64-glibc","b".repeat(64),true)).toThrow();
  const altered = structuredClone(proof); altered.summary.operationIds.pop();
  expect(() => validateProviderQualification({providerInference:altered},"linux-x64-glibc",archive,true)).toThrow();
  const wrong = structuredClone(proof); const observed = JSON.parse(wrong.hosts[0]!.result); observed.cases.raw_chat.exactPath = false; wrong.hosts[0]!.result = JSON.stringify(observed); wrong.summary.hosts[0]!.resultSha256 = hash(wrong.hosts[0]!.result); const controller = JSON.parse(wrong.hosts[0]!.controller); controller.resultSha256 = wrong.summary.hosts[0]!.resultSha256; wrong.hosts[0]!.controller = JSON.stringify(controller); wrong.summary.hosts[0]!.controllerSha256 = hash(wrong.hosts[0]!.controller);
  expect(() => validateProviderQualification({providerInference:wrong},"linux-x64-glibc",archive,true)).toThrow();
  const duplicated = structuredClone(proof); duplicated.hosts[1] = duplicated.hosts[0]!;
  expect(() => validateProviderQualification({providerInference:duplicated},"linux-x64-glibc",archive,true)).toThrow();
});


test("complete provider coverage requires all eight exact route mappings", async () => {
  const { PROVIDER_INFERENCE_ROUTES } = await import("../src/inference-routes.ts");
  const rows = PROVIDER_INFERENCE_ROUTES.map(route => ({ operationId:route.operationId, method:route.method, pathTemplate:route.sourcePathTemplate, coverage:{status:"invokable",adapterId:null,reason:null,execution:{kind:"provider",providerId:"omniroute",...route}} }));
  expect(() => validateProviderCoverageCompleteness(rows)).not.toThrow();
  expect(() => validateProviderCoverageCompleteness(rows.slice(1))).toThrow();
  expect(() => validateProviderCoverageCompleteness([...rows, rows[0]])).toThrow();
  const changed = structuredClone(rows); (changed[0]!.coverage.execution as any).selector = "raw-chat";
  expect(() => validateProviderCoverageCompleteness(changed)).toThrow();
});
