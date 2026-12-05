import { validateUsageImageComposite, validateUsageImageResearch, validateUsagePortableController } from "./usage-models-image-evidence.ts";
import type { OperationSourceContract } from "../src/admin/eligibility.ts";
import { usageModelsIdentity } from "../src/admin/source-usage-models.ts";
import { compressionConfigIdentity } from "../src/admin/source-compression-config.ts";
import { storedUsageIdentity } from "../src/admin/source-stored-usage.ts";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { operationEvidenceBinding } from "./generate-contracts.ts";
import { validateSettingsReadNativeEvidence, validateStoredUsageDirectNativeEvidence, validateCompressionConfigNativeEvidence, validateCompressionConfigHttpEvidence, validateUsageModelsNativeEvidence, validateUsageModelsFailureEvidence } from "./settings-read-native-evidence.ts";
import { settingsReadIdentity } from "../src/admin/source-settings-read.ts";
import { canonicalizeJson } from "../src/admin/registry.ts";

type RecordValue = Record<string, unknown>;
function record(value: unknown): RecordValue { if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid native settings record"); return value as RecordValue; }
function safeFile(root: string, name: string): string {
  if (isAbsolute(name) || name.includes("\\") || name.split("/").some(part => !part || part === "." || part === "..")) throw new Error("Invalid native settings input name");
  const file = resolve(root, name), rel = relative(root, file), info = lstatSync(file);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel) || !info.isFile() || info.isSymbolicLink() || realpathSync(file) !== file) throw new Error("Invalid native settings input file");
  return file;
}
function digest(bytes: Uint8Array): string { return createHash("sha256").update(bytes).digest("hex"); }

/** Select one shared, content-addressed native receipt for the four legacy operations and optional thinking-budget. */
export function selectSettingsReadNative(entries: readonly unknown[], root: string): { receipt: unknown; entries: RecordValue[] } | undefined {
  const selected = entries.map(record).filter(item => typeof item.operationId === "string" && settingsReadIdentity(item.operationId));
  if (!selected.length) return undefined;
  const ids = new Set(selected.map(item => item.operationId));
  if (selected.length !== ids.size || (ids.size !== 4 && ids.size !== 5) || Object.keys(settingsReadIdentityMap()).some(id => !ids.has(id)) || (ids.size === 5 && !ids.has("GET /api/settings/thinking-budget"))) throw new Error("Incomplete native settings qualification");
  let prior: string | undefined;
  let receipt: unknown;
  for (const entry of selected) {
    if (entry.status !== "verified" || typeof entry.operationId !== "string") throw new Error("Invalid native settings operation");
    const effect = record(entry.effectEvidence);
    if (typeof effect.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(effect.sha256)
      || effect.artifact !== `provenance/qualification/settings-read-native-${effect.sha256}.json`) throw new Error("Invalid native settings reference");
    if (prior && prior !== effect.sha256) throw new Error("Conflicting native settings receipts");
    prior = effect.sha256;
    const bytes = readFileSync(safeFile(root, effect.artifact));
    if (bytes.byteLength > 2 * 1024 * 1024 || digest(bytes) !== effect.sha256) throw new Error("Native settings receipt digest mismatch");
    receipt = JSON.parse(bytes.toString("utf8"));
    validateSettingsReadNativeEvidence(receipt, operationEvidenceBinding(entry.operationId, entry.contract), entry.operationId, root);
  }
  return { receipt, entries: selected };
}
function settingsReadIdentityMap(): Record<string, true> {
  return Object.fromEntries(["auto-disable-accounts", "combo-defaults", "system-prompt", "payload-rules"].map(name => [`GET /api/settings/${name}`, true]));
}

/** One exact sandboxed producer replay per release verification, never a retained-file-only check. */
export function verifyFreshSettingsReadNative(entries: readonly unknown[], root: string): number {
  const selected = selectSettingsReadNative(entries, root);
  if (!selected) return 0;
  const env = ["PINNED_INGRESS_NODE", "PINNED_INGRESS_ARCHIVE", "PINNED_INGRESS_DEPENDENCIES", "PINNED_INGRESS_BWRAP"].map(name => {
    const value = process.env[name];
    if (!value || !isAbsolute(value)) throw new Error(`Fresh native settings replay requires absolute ${name}`);
    return value;
  });
  const parent = mkdtempSync(resolve(tmpdir(), "settings-native-replay-"));
  try {
    const stage = resolve(parent, "stage"), output = resolve(parent, "runs");
    mkdirSync(stage, { mode: 0o700 }); mkdirSync(output, { mode: 0o700 });
    const declaration = record(JSON.parse(readFileSync(safeFile(root, "test/pinned-ingress.test.ts.inputs.json"), "utf8")));
    if (declaration.schemaVersion !== 1 || !Array.isArray(declaration.files) || !declaration.files.every(item => typeof item === "string")) throw new Error("Invalid native settings declaration");
    const names = ["test/pinned-ingress.test.ts", "test/pinned-ingress.test.ts.inputs.json", ...declaration.files as string[]];
    if (new Set(names).size !== names.length) throw new Error("Duplicate native settings input");
    for (const name of names) {
      const target = resolve(stage, name); mkdirSync(resolve(target, ".."), { recursive: true, mode: 0o700 });
      copyFileSync(safeFile(root, name), target);
    }
    const targetFixture = resolve(stage, "test/fixtures/pinned-ingress/settings-read-lifecycle.mjs");
    copyFileSync(safeFile(root, "test/fixtures/settings-read-native/lifecycle.mjs"), targetFixture);
    execFileSync("patch", ["--batch", "--forward", "-p1", "-i", safeFile(root, "test/fixtures/settings-read-native/owner.patch")], { cwd: stage, stdio: "ignore", timeout: 120_000 });
    if (digest(readFileSync(resolve(stage, "scripts/pinned-ingress.py"))) !== "a442cc9e574f00e08729df851486691bc24b90fc8e6ac18ecac36fe5fb0f6a87"
      || digest(readFileSync(resolve(stage, "test/pinned-ingress.test.ts.inputs.json"))) !== "82b0a0cb856fb9fdc6a335e5c018cfe5743b1951d577669056ddf7422cbbefa2") throw new Error("Native settings owner patch mismatch");
    const result = execFileSync("python3", [resolve(stage, "scripts/pinned-ingress.py"), "--real-core", "--node", env[0]!, "--source-archive", env[1]!, "--dependency-dir", env[2]!, "--bwrap", env[3]!, "--output-dir", output], { cwd: stage, encoding: "utf8", timeout: 900_000, maxBuffer: 1024 * 1024 });
    const run = record(JSON.parse(result)).output;
    if (typeof run !== "string" || !/^ingress-run-[a-f0-9]{12}$/.test(relative(output, run)) || realpathSync(run) !== run) throw new Error("Invalid native settings replay output");
    const fresh = JSON.parse(readFileSync(resolve(run, "export/settings-read-native.json"), "utf8"));
    for (const entry of selected.entries) validateSettingsReadNativeEvidence(fresh, operationEvidenceBinding(entry.operationId as string, entry.contract), entry.operationId as string, root);
    if (canonicalizeJson(fresh) !== canonicalizeJson(selected.receipt)) throw new Error("Fresh native settings observation or identity changed");
    return 1;
  } finally { rmSync(parent, { recursive: true, force: true }); }
}

/** Use the existing native owner to replay both stored usage handlers together. */
export function verifyFreshStoredUsageDirect(entries: readonly unknown[], root: string): number {
  const selected = entries.map(record).filter(item => typeof item.operationId === "string" && storedUsageIdentity(item.operationId));
  if (!selected.length) return 0;
  if (selected.length !== 2 || new Set(selected.map(item => item.operationId)).size !== 2) throw new Error("Incomplete stored usage native qualification");
  let retained: unknown; let prior: string | undefined;
  for (const entry of selected) {
    const effect = record(entry.effectEvidence);
    if (entry.status !== "verified" || typeof effect.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(effect.sha256) || effect.artifact !== `provenance/qualification/stored-usage-direct-native-${effect.sha256}.json`) throw new Error("Invalid stored usage native reference");
    if (prior && prior !== effect.sha256) throw new Error("Conflicting stored usage native receipts");
    prior = effect.sha256;
    const bytes = readFileSync(safeFile(root, effect.artifact));
    if (bytes.length > 2 * 1024 * 1024 || digest(bytes) !== effect.sha256) throw new Error("Stored usage native receipt digest mismatch");
    retained = JSON.parse(bytes.toString("utf8"));
    validateStoredUsageDirectNativeEvidence(retained, operationEvidenceBinding(entry.operationId as string, entry.contract), entry.operationId as string, root);
  }
  const env = ["PINNED_INGRESS_NODE", "PINNED_INGRESS_ARCHIVE", "PINNED_INGRESS_DEPENDENCIES", "PINNED_INGRESS_BWRAP"].map(name => {
    const value = process.env[name]; if (!value || !isAbsolute(value)) throw new Error(`Fresh stored usage native replay requires absolute ${name}`); return value;
  });
  const parent = mkdtempSync(resolve(tmpdir(), "stored-usage-native-replay-"));
  try {
    const stage = resolve(parent, "stage"), output = resolve(parent, "runs");
    mkdirSync(stage, { mode: 0o700 }); mkdirSync(output, { mode: 0o700 });
    const declaration = record(JSON.parse(readFileSync(safeFile(root, "test/pinned-ingress.test.ts.inputs.json"), "utf8")));
    if (declaration.schemaVersion !== 1 || !Array.isArray(declaration.files) || !declaration.files.every(item => typeof item === "string")) throw new Error("Invalid stored usage declaration");
    const names = ["test/pinned-ingress.test.ts", "test/pinned-ingress.test.ts.inputs.json", ...declaration.files as string[]];
    if (new Set(names).size !== names.length) throw new Error("Duplicate stored usage input");
    for (const name of names) { const target = resolve(stage, name); mkdirSync(resolve(target, ".."), { recursive: true, mode: 0o700 }); copyFileSync(safeFile(root, name), target); }
    copyFileSync(safeFile(root, "test/fixtures/stored-usage-direct-native/lifecycle.mjs"), resolve(stage, "test/fixtures/pinned-ingress/stored-usage-direct-lifecycle.mjs"));
    execFileSync("patch", ["--batch", "--forward", "-p1", "-i", safeFile(root, "test/fixtures/stored-usage-direct-native/owner.patch")], { cwd: stage, stdio: "ignore", timeout: 120_000 });
    if (digest(readFileSync(resolve(stage, "scripts/pinned-ingress.py"))) !== "3eb1cb2b4d77045f3376f2f36cd1c636330d622c8e5f1f71b9cf572fbcf4a4b0" || digest(readFileSync(resolve(stage, "test/pinned-ingress.test.ts.inputs.json"))) !== "8840cfe3e09bcc445dc4bc4c87c37b65568351b9738299953dfa928ca37d1b2b") throw new Error("Stored usage native owner patch mismatch");
    const result = execFileSync("python3", [resolve(stage, "scripts/pinned-ingress.py"), "--real-core", "--node", env[0]!, "--source-archive", env[1]!, "--dependency-dir", env[2]!, "--bwrap", env[3]!, "--output-dir", output], { cwd: stage, encoding: "utf8", timeout: 900_000, maxBuffer: 1024 * 1024 });
    const run = record(JSON.parse(result)).output;
    if (typeof run !== "string" || !/^ingress-run-[a-f0-9]{12}$/.test(relative(output, run)) || realpathSync(run) !== run) throw new Error("Invalid stored usage native replay output");
    const fresh = JSON.parse(readFileSync(resolve(run, "export/stored-usage-direct-native.json"), "utf8"));
    for (const entry of selected) validateStoredUsageDirectNativeEvidence(fresh, operationEvidenceBinding(entry.operationId as string, entry.contract), entry.operationId as string, root);
    if (canonicalizeJson(fresh) !== canonicalizeJson(retained)) throw new Error("Fresh stored usage native observation changed");
    return 1;
  } finally { rmSync(parent, { recursive: true, force: true }); }
}


/** Replay both compression witnesses through the existing isolated ingress owner. */
export function verifyFreshCompressionConfig(entries: readonly unknown[], root: string): number {
  const selected = entries.map(record).filter(item => typeof item.operationId === "string" && compressionConfigIdentity(item.operationId));
  if (!selected.length) return 0;
  if (selected.length !== 3 || new Set(selected.map(item => item.operationId)).size !== 3) throw new Error("Incomplete compression qualification");
  const receipts: Record<string, unknown> = {};
  for (const lane of ["native", "http"] as const) {
    let previous: string | undefined;
    for (const entry of selected) {
      const evidence = record(lane === "native" ? entry.effectEvidence : entry.ingressEvidence);
      const digestValue = evidence.sha256;
      const prefix = lane === "native" ? "compression-config-native" : "ingress";
      if (entry.status !== "verified" || typeof digestValue !== "string" || !/^[a-f0-9]{64}$/.test(digestValue) || evidence.artifact !== `provenance/qualification/${prefix}-${digestValue}.json`) throw new Error("Invalid compression evidence reference");
      if (previous && previous !== digestValue) throw new Error("Conflicting compression evidence");
      previous = digestValue;
      const bytes = readFileSync(safeFile(root, evidence.artifact));
      if (bytes.length > 2 * 1024 * 1024 || digest(bytes) !== digestValue) throw new Error("Compression evidence digest mismatch");
      const value: unknown = JSON.parse(bytes.toString("utf8"));
      const binding = operationEvidenceBinding(entry.operationId as string, entry.contract);
      (lane === "native" ? validateCompressionConfigNativeEvidence : validateCompressionConfigHttpEvidence)(value, binding, entry.operationId as string, root);
      receipts[lane] = value;
    }
  }
  const env = ["PINNED_INGRESS_NODE", "PINNED_INGRESS_ARCHIVE", "PINNED_INGRESS_DEPENDENCIES", "PINNED_INGRESS_BWRAP"].map(name => {
    const value = process.env[name]; if (!value || !isAbsolute(value)) throw new Error(`Fresh compression replay requires absolute ${name}`); return value;
  });
  const parent = mkdtempSync(resolve(tmpdir(), "compression-native-replay-"));
  try {
    const declaration = record(JSON.parse(readFileSync(safeFile(root, "test/pinned-ingress.test.ts.inputs.json"), "utf8")));
    if (declaration.schemaVersion !== 1 || !Array.isArray(declaration.files) || !declaration.files.every(item => typeof item === "string")) throw new Error("Invalid compression declaration");
    const names = ["test/pinned-ingress.test.ts", "test/pinned-ingress.test.ts.inputs.json", ...declaration.files as string[]];
    if (new Set(names).size !== names.length) throw new Error("Duplicate compression input");
    for (const lane of ["native", "http"] as const) {
      const stage = resolve(parent, lane), output = resolve(parent, `${lane}-runs`);
      mkdirSync(stage, { mode: 0o700 }); mkdirSync(output, { mode: 0o700 });
      for (const name of names) { const target = resolve(stage, name); mkdirSync(resolve(target, ".."), { recursive: true, mode: 0o700 }); copyFileSync(safeFile(root, name), target); }
      const fixtures: Array<[string, string]> = [["test/fixtures/compression-config-native/lifecycle.mjs", "compression-config-lifecycle.mjs"]];
      if (lane === "http") fixtures.push(["test/fixtures/compression-config-http/native-init.mjs", "compression-config-http-init.mjs"], ["test/fixtures/compression-config-http/pilot.mjs", "compression-config-http-pilot.mjs"], ["test/fixtures/compression-config-http/ultra-boundary.ts", "compression-config-http-ultra.ts"]);
      for (const [source, target] of fixtures) copyFileSync(safeFile(root, source), resolve(stage, "test/fixtures/pinned-ingress", target));
      const patch = lane === "native" ? "test/fixtures/compression-config-native/owner.patch" : "test/fixtures/compression-config-http/owner.patch";
      execFileSync("patch", ["--batch", "--forward", "-p1", "-i", safeFile(root, patch)], { cwd: stage, stdio: "ignore", timeout: 120_000 });
      const expectedScript = lane === "native" ? "10234126e64fdfb70042ce62e02e09a49bbbc8b6fcb431dad18e5a5d28bcc976" : "b990eedae8181eefca8074a704a368f9b9ed7e0ad57ec0873ad10be2cfcd0a70";
      if (digest(readFileSync(resolve(stage, "scripts/pinned-ingress.py"))) !== expectedScript) throw new Error("Compression owner patch mismatch");
      const args = [resolve(stage, "scripts/pinned-ingress.py"), "--node", env[0]!, "--source-archive", env[1]!, "--dependency-dir", env[2]!, "--bwrap", env[3]!, "--output-dir", output, ...(lane === "native" ? ["--real-core", "--compression-config-only"] : ["--compression-config-http"])];
      const result = execFileSync("python3", args, { cwd: stage, encoding: "utf8", timeout: 900_000, maxBuffer: 1024 * 1024 });
      const run = record(JSON.parse(result)).output;
      if (typeof run !== "string" || !/^ingress-run-[a-f0-9]{12}$/.test(relative(output, run)) || realpathSync(run) !== run) throw new Error("Invalid compression replay output");
      const fresh: unknown = JSON.parse(readFileSync(resolve(run, lane === "native" ? "export/compression-config-pilot.json" : "export/compression-config-http.json"), "utf8"));
      for (const entry of selected) (lane === "native" ? validateCompressionConfigNativeEvidence : validateCompressionConfigHttpEvidence)(fresh, operationEvidenceBinding(entry.operationId as string, entry.contract), entry.operationId as string, root);
      if (canonicalizeJson(fresh) !== canonicalizeJson(receipts[lane])) throw new Error("Fresh compression observation or identity changed");
    }
    return 2;
  } finally { rmSync(parent, { recursive: true, force: true }); }
}

/** Independently replay native lifecycle, counted failure and official-image ingress. */
export function verifyFreshUsageModels(entries: readonly unknown[], root: string): number {
  const selected = entries.map(record).filter(item => typeof item.operationId === "string" && usageModelsIdentity(item.operationId));
  if (!selected.length) return 0;
  if (selected.length !== 3 || new Set(selected.map(item => item.operationId)).size !== 3) throw new Error("Incomplete usage-models qualification");
  let native: unknown, envelope: RecordValue | undefined, nativePath = "", nativeSha = "", ingressSha = "";
  for (const entry of selected) {
    if (entry.status !== "verified") throw new Error("Invalid usage models operation");
    const effect=record(entry.effectEvidence), ingress=record(entry.ingressEvidence), test=record(entry.test);
    if (typeof effect.sha256!=="string" || !/^[a-f0-9]{64}$/.test(effect.sha256) || effect.artifact!==`provenance/qualification/usage-models-direct-native-${effect.sha256}.json` || typeof ingress.sha256!=="string" || !/^[a-f0-9]{64}$/.test(ingress.sha256) || ingress.artifact!==`provenance/qualification/ingress-${ingress.sha256}.json`) throw new Error("Invalid usage models evidence references");
    if ((nativeSha && nativeSha!==effect.sha256)||(ingressSha && ingressSha!==ingress.sha256)) throw new Error("Conflicting usage models evidence");
    nativeSha=effect.sha256;ingressSha=ingress.sha256;nativePath=safeFile(root,effect.artifact as string);
    const nativeBytes=readFileSync(nativePath),ingressBytes=readFileSync(safeFile(root,ingress.artifact as string));
    if (nativeBytes.length>2*1024*1024 || ingressBytes.length>2*1024*1024 || digest(nativeBytes)!==nativeSha || digest(ingressBytes)!==ingressSha) throw new Error("Usage models evidence digest mismatch");
    native=JSON.parse(nativeBytes.toString("utf8"));envelope=record(JSON.parse(ingressBytes.toString("utf8")));
    const binding=operationEvidenceBinding(entry.operationId as string,entry.contract);
    validateUsageModelsNativeEvidence(native,binding,entry.operationId as string,root);
    validateUsageImageComposite(envelope,binding,entry.operationId as string,root,entry.contract as OperationSourceContract,String(test.observedOutcome),effect);
  }
  const faultRef=record(envelope!.failure),resultRef=record(envelope!.result);
  const retainedFailure=JSON.parse(readFileSync(safeFile(root,String(faultRef.artifact)),"utf8"));
  const retainedResult=JSON.parse(readFileSync(safeFile(root,String(resultRef.artifact)),"utf8"));
  const env = ["PINNED_INGRESS_NODE", "PINNED_INGRESS_ARCHIVE", "PINNED_INGRESS_DEPENDENCIES", "PINNED_INGRESS_BWRAP", "PINNED_INGRESS_PODMAN"].map(name => {
    const value=process.env[name];if (!value || !isAbsolute(value)) throw new Error(`Fresh usage models replay requires absolute ${name}`);return value;
  });
  const parent=mkdtempSync(resolve(tmpdir(),"usage-models-replay-"));
  let completed=false;
  try {
    const declaration=record(JSON.parse(readFileSync(safeFile(root,"test/pinned-ingress.test.ts.inputs.json"),"utf8")));
    if (declaration.schemaVersion!==1 || !Array.isArray(declaration.files) || !declaration.files.every(item=>typeof item==="string")) throw new Error("Invalid usage models declaration");
    const names=["test/pinned-ingress.test.ts","test/pinned-ingress.test.ts.inputs.json",...declaration.files as string[]];
    if (new Set(names).size!==names.length) throw new Error("Duplicate usage models input");
    for (const lane of ["native","failure"] as const) {
      const stage=resolve(parent,lane),output=resolve(parent,`${lane}-runs`);mkdirSync(stage,{mode:0o700});mkdirSync(output,{mode:0o700});
      for(const name of names){const target=resolve(stage,name);mkdirSync(resolve(target,".."),{recursive:true,mode:0o700});copyFileSync(safeFile(root,name),target);}
      copyFileSync(safeFile(root,"test/fixtures/usage-models-native/lifecycle.mjs"),resolve(stage,"test/fixtures/pinned-ingress/usage-models-direct-lifecycle.mjs"));
      execFileSync("patch",["--batch","--forward","-p1","-i",safeFile(root,"test/fixtures/usage-models-native/owner.patch")],{cwd:stage,stdio:"ignore",timeout:120000});
      if(lane==="failure") {
        copyFileSync(safeFile(root,"test/fixtures/usage-models-failure/failure.mjs"),resolve(stage,"test/fixtures/pinned-ingress/usage-models-failure.mjs"));
        execFileSync("patch",["--batch","--forward","-p1","-i",safeFile(root,"test/fixtures/usage-models-failure/owner.patch")],{cwd:stage,stdio:"ignore",timeout:120000});
      }
      if(digest(readFileSync(resolve(stage,"scripts/pinned-ingress.py"))) !== (lane==="native"?"ea5cba42a0a6f832dc3bd1dbcf5b78914a663a5a09515a895927d5dd7c3a8091":"5eb0c4704b191e803d2e3f456289d50c4a681a4105a86ba7906ab55aa96cb99a")) throw new Error("Usage models staged owner mismatch");
      const text=execFileSync("python3",[resolve(stage,"scripts/pinned-ingress.py"),"--real-core","--node",env[0]!,"--source-archive",env[1]!,"--dependency-dir",env[2]!,"--bwrap",env[3]!,"--output-dir",output],{cwd:stage,encoding:"utf8",timeout:900000,maxBuffer:1024*1024});
      const run=record(JSON.parse(text)).output;
      if(typeof run!=="string" || !/^ingress-run-[a-f0-9]{12}$/.test(relative(output,run)) || realpathSync(run)!==run) throw new Error("Invalid usage models replay output");
      const fresh=JSON.parse(readFileSync(resolve(run,lane==="native"?"export/usage-models-direct-native.json":"export/usage-models-native-failure.json"),"utf8"));
      for(const entry of selected){const binding=operationEvidenceBinding(entry.operationId as string,entry.contract);(lane==="native"?validateUsageModelsNativeEvidence:validateUsageModelsFailureEvidence)(fresh,binding,entry.operationId as string,root);}
      if(canonicalizeJson(fresh)!==canonicalizeJson(lane==="native"?native:retainedFailure)) throw new Error("Fresh usage models native observation changed");
    }
    const output=resolve(parent,"official-image");
    execFileSync("python3",[safeFile(root,"scripts/official-image-ingress.py"),"--profile","usage-models","--native-capsule",nativePath,"--output-dir",output],{cwd:root,encoding:"utf8",timeout:900000,maxBuffer:1024*1024});
    const resultBytes=readFileSync(safeFile(output,"result.json")),controller=JSON.parse(readFileSync(safeFile(output,"controller.json"),"utf8"));
    validateUsagePortableController({controller,resultBytes,nativeBytes:readFileSync(nativePath),driver:readFileSync(safeFile(root,"test/fixtures/official-image/usage-models.mjs")),producer:readFileSync(safeFile(root,"scripts/official-image-ingress.py"))});
    const freshResult=JSON.parse(resultBytes.toString("utf8"));
    for(const entry of selected){const binding=operationEvidenceBinding(entry.operationId as string,entry.contract),test=record(entry.test);validateUsageImageResearch({result:freshResult,native,driver:readFileSync(safeFile(root,"test/fixtures/official-image/usage-models.mjs")),binding,contract:entry.contract as OperationSourceContract,operationId:entry.operationId as string,root,directOutcomePath:String(test.observedOutcome)});}
    if(canonicalizeJson(freshResult)!==canonicalizeJson(retainedResult)) throw new Error("Fresh usage models image observation changed");
    completed=true;
    return 3;
  } catch (error) {
    throw new Error(`Usage models replay did not complete; preserved private run at ${parent}`, { cause: error });
  } finally {if(completed) rmSync(parent,{recursive:true,force:true});}
}
