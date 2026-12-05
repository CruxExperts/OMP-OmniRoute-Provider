import { managementConfigIdentity } from "../src/admin/source-management-config.ts";
import { storedUsageIdentity } from "../src/admin/source-stored-usage.ts";
import { settingsReadIdentity } from "../src/admin/source-settings-read.ts";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import type { OperationEvidenceBinding } from "../src/admin/eligibility.ts";

const CATALOG_DIR = "test/fixtures/ingress-cohorts/";
const SOURCE_COMMIT = "1c880c5c95b3f0240d5e4c6c8f0947ec46b5d25e";
const STORED_PROFILE_SHA = "c90e65761a5d1e9da45563e53107aa2511a35a5b0ab0aeed95ff2487901761e2";
const STORED_PATCHED: Record<string, string> = { "scripts/pinned-ingress.py": "78ff13b8bb12809f14ba6b45ff6f3b7ecd626dc2326d15720d165caf42c97b4b", "scripts/pinned-ingress-driver.mjs": "e3609949979f615355986cae5d8bfc9e97f24a72541b6d4ad659d823a58b3009", "test/fixtures/pinned-ingress/alias-map.json": "da9e77021f6c781abec27728f1ae4d9a74a948534ed1cd6145cb447d6d80b924", "test/fixtures/pinned-ingress/backend/core.ts": "49cf9ba564a62fbe326451d30dc590946ba35c930a75f14e99b48d1458b53618", "test/pinned-ingress.test.ts.inputs.json": "99677fa111ca32bd00afaef5f643900eab83c8584f132fcb5a24f4165a870320" };
const STORED_FILES = ["stored-usage-cases.mjs", "stored-usage-native-init.mjs", "stored-usage-pilot.mjs"] as const;
const STORED_FIXTURE_SHA: Record<string, string> = { "stored-usage-cases.mjs": "de380851812917f44a11a2408f329512c7ca287a77191c2d61bcc9ad15200ef2", "stored-usage-native-init.mjs": "0b696dbd9f59e4f9a5ab921444660fce0c9bd77adda3994a18cc84f5d7924240", "stored-usage-pilot.mjs": "04d693e24458128823420974c6688bba074633cdbc11fa9802a1886aba57f684", "owner.patch": "2613017f1527a2e29112c52bfcadec664f048bea13fbf7b4f2a063e3ea761a2d" };
const PATCHED_OWNER = "42f04d05082b0fa789182aa63bc2a87f4581e85e918b50ca95f703d8045512fc";
const MANAGEMENT_PATCH = "38b42d6ab2a2f685e1086f56d9dd9de2d76ec0c8edd8a64d3b5759f3503796c3";
const THINKING_PROFILE = "settings-thinking-budget";
const THINKING_INPUTS: Record<string, string> = {
  [`${CATALOG_DIR}thinking-owner.patch`]: "89594f118d087407bbebb618838011ae10bc9dd2724e4495e6cd7c0eda071f22",
  [`${CATALOG_DIR}thinking-capabilities-abort.ts`]: "b2107afbb9ccbd0505625c78759ae4e30ae0607c8c29230f425ad2fc5a34e65e",
  [`${CATALOG_DIR}thinking-alias-map.json`]: "e7c5dead8497f5b16af1f4a79739b5196971261eb81160c4d796deacb3306bbc",
  [`${CATALOG_DIR}thinking-inputs.json`]: "6ba6c4a9e8ff8eba65c5cf62fcd7e5df9caba7318ba8cafa3925831afea03f58",
};
const TRUSTED_INPUTS: Record<string, string> = {
  ...THINKING_INPUTS,
  [`${CATALOG_DIR}management-fixture.patch`]: MANAGEMENT_PATCH,
  [`${CATALOG_DIR}stored-usage/owner.patch`]: "2613017f1527a2e29112c52bfcadec664f048bea13fbf7b4f2a063e3ea761a2d",
  "scripts/pinned-ingress.py": "903a27bceb8cc358cae5ccc764b1888f96c6aa17f7e1facfce80c7a883a24c63",
  [`${CATALOG_DIR}owner.patch`]: "23dafcfe0c2a6e125081ab9f99bd734a5760de2a9791d0b0645739065ab85245",
  "scripts/ingress-cohort-driver.mjs": "b693887efeaab2599579fa7c5d6eb5b7fb00dc4aca097820a97ac536da330f09",
  "scripts/ingress-cohort-bootstrap.mjs": "cf171b569f70f0b0273fbdb843359f8b7411ef4450865ec9b1e53b2af80b8575",
};

type JsonRecord = Record<string, unknown>;
function requireCondition(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`ingress cohort ${message}`);
}
function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function keys(value: unknown, expected: readonly string[]): asserts value is JsonRecord {
  requireCondition(isRecord(value) && Object.keys(value).sort().join("\0") === [...expected].sort().join("\0"), "unexpected fields");
}
function same(left: unknown, right: unknown): boolean {
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length
      && left.every((item, index) => same(item, right[index]));
  }
  if (isRecord(left) || isRecord(right)) {
    return isRecord(left) && isRecord(right) && Object.keys(left).length === Object.keys(right).length
      && Object.keys(left).every(key => Object.hasOwn(right, key) && same(left[key], right[key]));
  }
  return left === right;
}
function fileHash(root: string, name: string): string {
  requireCondition(name.length > 0 && !name.startsWith("/") && !name.split("/").includes("..")
    && !name.includes("\\"), "unsafe input path");
  const file = resolve(root, name);
  const relativePath = relative(root, file);
  const info = lstatSync(file);
  requireCondition(!relativePath.startsWith(`..${sep}`) && relativePath !== ".."
    && info.isFile() && !info.isSymbolicLink() && realpathSync(file) === file, "invalid input file");
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function readProfile(root: string, id: string): JsonRecord {
  requireCondition(/^[a-z][a-z0-9-]{0,63}$/.test(id), "invalid profile id");
  const catalog = JSON.parse(readFileSync(resolve(root, `${CATALOG_DIR}catalog.json`), "utf8")) as unknown;
  keys(catalog, ["schemaVersion", "profiles"]);
  requireCondition(catalog.schemaVersion === 1 && isRecord(catalog.profiles), "catalog mismatch");
  const registration = catalog.profiles[id];
  keys(registration, ["manifestSha256", "lane"]);
  const name = `${CATALOG_DIR}${id}.json`;
  requireCondition((registration.lane === "lifecycle-read" || registration.lane === "matched-json-read" || registration.lane === "stored-usage-read") && registration.manifestSha256 === fileHash(root, name), "profile hash mismatch");
  const profile = JSON.parse(readFileSync(resolve(root, name), "utf8")) as unknown;
  keys(profile, registration.lane === "lifecycle-read" ? ["schemaVersion", "id", "lane", "sourceCommit", "sources", "operations", "phases"] : registration.lane === "stored-usage-read" ? ["schemaVersion", "id", "lane", "sourceCommit", "sources", "operations", "native", "cases", "closure"] : ["schemaVersion", "id", "lane", "sourceCommit", "sources", "operations", "readyStatus", "cases"]);
  if (registration.lane === "stored-usage-read") requireCondition(id === "stored-usage" && registration.manifestSha256 === STORED_PROFILE_SHA, "unreviewed stored usage profile");
  requireCondition(profile.schemaVersion === 1 && profile.id === id && profile.lane === registration.lane
    && profile.sourceCommit === SOURCE_COMMIT && isRecord(profile.sources)
    && Array.isArray(profile.operations) && profile.operations.length > 0 && profile.operations.length <= 128,
  "profile identity mismatch");
  const sourceEntries = Object.entries(profile.sources);
  requireCondition(sourceEntries.length > 0 && sourceEntries.length <= 1024, "source count mismatch");
  for (const [name, identity] of sourceEntries) {
    requireCondition(/^src\/[A-Za-z0-9_./\[\]-]+$/.test(name) && !name.split("/").includes("..")
      && Array.isArray(identity) && identity.length === 2
      && typeof identity[0] === "string" && /^[a-f0-9]{64}$/.test(identity[0])
      && typeof identity[1] === "string" && /^[a-f0-9]{40}$/.test(identity[1]), "invalid source identity");
  }
  return profile;
}

/** Read every catalog-bound profile using the same identity checks as evidence validation. */
export function readIngressCohortProfiles(root: string): Map<string, JsonRecord> {
  const catalog = JSON.parse(readFileSync(resolve(root, `${CATALOG_DIR}catalog.json`), "utf8")) as unknown;
  keys(catalog, ["schemaVersion", "profiles"]);
  requireCondition(catalog.schemaVersion === 1 && isRecord(catalog.profiles), "catalog mismatch");
  return new Map(Object.keys(catalog.profiles).map(id => [id, readProfile(root, id)]));
}

/** A catalog association selects the cohort verifier; ambiguous operations fail closed. */
export function ingressCohortOwnsOperation(root: string, operationId: string): boolean {
  let matches = 0;
  for (const profile of readIngressCohortProfiles(root).values()) {
    requireCondition(isRecord(profile.sources) && Array.isArray(profile.operations), "invalid profile operations");
    for (const operation of profile.operations) {
      keys(operation, ["method", "path", "source"]);
      requireCondition((operation.method === "GET" || operation.method === "HEAD") && typeof operation.path === "string"
        && /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(operation.path) && typeof operation.source === "string"
        && Object.hasOwn(profile.sources, operation.source), "invalid profile operation identity");
      if (`${operation.method} ${operation.path}` === operationId) matches++;
    }
  }
  requireCondition(matches <= 1, "ambiguous profile operation");
  return matches === 1;
}

/** Validates retained evidence from a fixed runner and a signed, data-only cohort profile. */
export function validateIngressCohortReceipt(value: unknown, binding: OperationEvidenceBinding, operationId: string, root: string): void {
  keys(value, ["schemaVersion", "classification", "producer", "profile", "inputs", "export"]);
  requireCondition(value.schemaVersion === 1 && value.classification === "research-only-not-qualification"
    && value.producer === "ingress-cohort" && typeof value.profile === "string", "cohort identity mismatch");
  const profile = readProfile(root, value.profile);
  requireCondition(isRecord(profile.sources) && Array.isArray(profile.operations), "invalid profile");
  const operations = profile.operations.map(item => {
    keys(item, ["method", "path", "source"]);
    requireCondition((item.method === "GET" || item.method === "HEAD") && typeof item.path === "string"
      && /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(item.path) && typeof item.source === "string"
      && Object.hasOwn(profile.sources as object, item.source), "invalid operation");
    return item;
  });
  requireCondition(new Set(operations.map(op => `${op.method} ${op.path}`)).size === operations.length,
    "duplicate operation");
  const matches = operations.filter(op => `${op.method} ${op.path}` === operationId);
  const settingsIdentity = settingsReadIdentity(operationId) ?? managementConfigIdentity(operationId) ?? storedUsageIdentity(operationId);
  const reviewedLifecycle = settingsIdentity !== undefined && binding.sideEffect === "lifecycle"
    && binding.databaseInitializationRequired === true
    && same(settingsIdentity, [binding.handlerSha256, binding.handlerGitBlobSha]);
  requireCondition(matches.length === 1 && same(profile.sources[matches[0]!.source as string],
    [binding.handlerSha256, binding.handlerGitBlobSha]) && (settingsIdentity !== undefined ? reviewedLifecycle : binding.sideEffect === "read"), "handler binding mismatch");

  const sidecar = JSON.parse(readFileSync(resolve(root, "test/pinned-ingress.test.ts.inputs.json"), "utf8")) as { files?: unknown };
  requireCondition(Array.isArray(sidecar.files) && sidecar.files.every(item => typeof item === "string"), "input manifest mismatch");
  const extra = ["scripts/ingress-cohort.py", "scripts/ingress-cohort-driver.mjs", "scripts/ingress-cohort-bootstrap.mjs",
    `${CATALOG_DIR}catalog.json`, `${CATALOG_DIR}owner.patch`, `${CATALOG_DIR}${value.profile}.json`];
  if (value.profile === THINKING_PROFILE) extra.push(...Object.keys(THINKING_INPUTS));
  if (value.profile === "management-config-reads") extra.push(`${CATALOG_DIR}management-fixture.patch`);
  if (profile.lane === "stored-usage-read") extra.push(...["owner.patch", ...STORED_FILES].map(name => `${CATALOG_DIR}stored-usage/${name}`));
  const names = [...new Set(["test/pinned-ingress.test.ts", "test/pinned-ingress.test.ts.inputs.json", ...sidecar.files as string[], ...extra])];
  keys(value.inputs, names);
  for (const name of names) {
    const digest = fileHash(root, name);
    requireCondition(value.inputs[name] === digest && (!TRUSTED_INPUTS[name] || TRUSTED_INPUTS[name] === digest), `input mismatch: ${name}`);
  }
  const inputValues = value.inputs;
  if (profile.lane === "stored-usage-read") for (const [name, expected] of Object.entries(STORED_FIXTURE_SHA)) requireCondition(value.inputs[`${CATALOG_DIR}stored-usage/${name}`] === expected, "unreviewed stored usage fixture");
  const output = value.export;
  keys(output, ["inputs", "sourceIdentity", "observation"]);
  requireCondition(same(output.sourceIdentity, profile.sources), "source identity mismatch");
  const baseline = names.filter(name => !extra.includes(name));
  const expectedInputs: Record<string, unknown> = Object.fromEntries(baseline.map(name => [name, name === "scripts/pinned-ingress.py" ? PATCHED_OWNER : inputValues[name]]));
  if (value.profile === THINKING_PROFILE) {
    expectedInputs["scripts/pinned-ingress.py"] = "a8071700a283c2a0aed42f8a8fc18a57779b67c703f7342a9968b945cb2992aa";
    expectedInputs["test/pinned-ingress.test.ts.inputs.json"] = THINKING_INPUTS[`${CATALOG_DIR}thinking-inputs.json`];
    expectedInputs["test/fixtures/pinned-ingress/alias-map.json"] = THINKING_INPUTS[`${CATALOG_DIR}thinking-alias-map.json`];
    expectedInputs["test/fixtures/pinned-ingress/extracted/model-capabilities-abort.ts"] = THINKING_INPUTS[`${CATALOG_DIR}thinking-capabilities-abort.ts`];
    expectedInputs["scripts/ingress-cohort-profile.json"] = value.inputs[`${CATALOG_DIR}settings-thinking-budget.json`];
    expectedInputs["scripts/ingress-cohort-driver.mjs"] = value.inputs["scripts/ingress-cohort-driver.mjs"];
    expectedInputs["scripts/ingress-cohort-bootstrap.mjs"] = value.inputs["scripts/ingress-cohort-bootstrap.mjs"];
  }
  if (value.profile === "management-config-reads") {
    expectedInputs["test/fixtures/pinned-ingress/backend/core.ts"] = "d5f46bba1e736b9a0fee53236bb0e2a9d03b4fc53b8642975146aba41a2a774d";
    expectedInputs["test/fixtures/pinned-ingress/alias-map.json"] = "eab192ee173cb23ab12ccea0d3594c6177e883e7103e7ef8277e2dbfe2127ef7";
    expectedInputs["test/fixtures/pinned-ingress/source-manifest.json"] = "3df67b4f15614c3778a65853d01763d7df2e7617b441c547df0b09726e0ff526";
  }
  if (profile.lane === "stored-usage-read") {
    Object.assign(expectedInputs, STORED_PATCHED);
    for (const name of STORED_FILES) expectedInputs[`test/fixtures/pinned-ingress/${name}`] = inputValues[`${CATALOG_DIR}stored-usage/${name}`];
  }
  requireCondition(same(output.inputs, expectedInputs), "producer inputs mismatch");

  const observed = output.observation;
  if (profile.lane === "stored-usage-read") {
    keys(observed, ["schemaVersion", "classification", "profile", "lane", "matcher", "native", "cases", "sourceDerivation", "effectiveTreeSha256", "closure"]);
    requireCondition(observed.schemaVersion === 1 && observed.classification === "research-only-not-qualification" && observed.profile === value.profile && observed.lane === profile.lane && observed.matcher === "matched" && same(observed.native, profile.native) && same(observed.cases, profile.cases) && same(observed.closure, profile.closure) && same(observed.sourceDerivation, binding.sourceDerivation) && observed.effectiveTreeSha256 === binding.effectiveTreeSha256, "stored usage observations mismatch");
    return;
  }
  if (profile.lane === "matched-json-read") {
    keys(observed, ["schemaVersion", "classification", "profile", "lane", "matcher", "cases"]);
    requireCondition(observed.schemaVersion === 1 && observed.classification === "research-only-not-qualification"
      && observed.profile === value.profile && observed.lane === profile.lane && observed.matcher === "matched"
      && Array.isArray(profile.cases) && profile.cases.length === operations.length * 3
      && same(observed.cases, profile.cases), "matched JSON observations mismatch");
    const credentials = ["anonymous", "invalidCredential", "session"];
    for (const [index, entry] of profile.cases.entries()) {
      keys(entry, ["method", "path", "credential", "result"]);
      const op = operations[Math.floor(index / 3)]!;
      requireCondition(entry.method === op.method && entry.path === op.path && entry.credential === credentials[index % 3], "JSON case identity mismatch");
      keys(entry.result, ["status", "bodySha256", "bytes", "contentType", "routeClass", "correlated"]);
      requireCondition(Number.isInteger(entry.result.status) && Number(entry.result.status) >= 200 && Number(entry.result.status) <= 599
        && typeof entry.result.bodySha256 === "string" && /^[a-f0-9]{64}$/.test(entry.result.bodySha256)
        && Number.isInteger(entry.result.bytes) && Number(entry.result.bytes) >= 0 && Number(entry.result.bytes) <= 524288
        && typeof entry.result.contentType === "string" && entry.result.contentType.startsWith("application/json")
        && (entry.result.routeClass === "MANAGEMENT" || entry.result.routeClass === "PUBLIC")
        && typeof entry.result.correlated === "boolean", "invalid JSON case");
    }
    return;
  }
  keys(profile.phases, ["starting", "ready", "stopping"]);
  keys(observed, ["schemaVersion", "classification", "profile", "lane", "matcher", "lifecycleControl", "phases"]);
  requireCondition(observed.schemaVersion === 1 && observed.classification === "research-only-not-qualification"
    && observed.profile === value.profile && observed.lane === profile.lane && observed.matcher === "not-matched"
    && observed.lifecycleControl === "fixture signal sets source lifecycle global", "observation identity mismatch");
  keys(observed.phases, ["starting", "ready", "stopping"]);
  for (const phase of ["starting", "ready", "stopping"]) {
    const expectedPhase = profile.phases[phase];
    keys(expectedPhase, ["status", "body"]);
    requireCondition((expectedPhase.status === 200 || expectedPhase.status === 503)
      && typeof expectedPhase.body === "string" && expectedPhase.body.length <= 64
      && /^[\x00-\x7f]*$/.test(expectedPhase.body), "phase identity mismatch");
    const rows: unknown[] = [];
    for (const operation of operations) {
      for (const credential of ["anonymous", "invalidCredential"]) {
        const result = { status: expectedPhase.status, body: operation.method === "GET" ? expectedPhase.body : "",
          contentType: "text/plain; charset=utf-8", cacheControl: "no-store",
          contentLength: String(expectedPhase.body.length), routeClass: null };
        rows.push({ method: operation.method, path: operation.path, credential, result });
      }
    }
    requireCondition(same(observed.phases[phase], rows), "case mismatch");
  }
}
