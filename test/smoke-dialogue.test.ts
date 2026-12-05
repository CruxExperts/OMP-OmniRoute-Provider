import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { invokeJsonAdapter } from "../src/admin/adapters.ts";
import { createAdminExecutor } from "../src/admin/executor.ts";
import { assertSafetyReadRequest, assertSafetyReadResponse, mapRelationInput, projectRelationSnapshot } from "../src/admin/relations.ts";
import { canonicalizeJson, getOperationRegistry } from "../src/admin/registry.ts";
import {
  applyWindowsResearchOverlay,
  assertExtensionCommands,
  availableOperationMenuPattern,
  createDialogueScheduler,
  createWindowsDiagnosticCollector,
  cleanupSmokeResources,
  removeOwnedSmokeTree,
  hasNativeUnknownOutcomes,
  hasNativeAvailableOperationDescription,
  nativeAdminApplyConfirmationPattern,
  nativeAdminCompletedDiagnostic,
  nativeAdminApplyNotification,
  nativeAdminApplyOutcomeStep,
  nativeAdminFailureSnapshot,
  nativeAdminFrameObservation,
  nativeAdminPlanIdObservation,
  nativeAdminPreviewObservation,
  nativeAdminEnableConfirmationPattern,
  nativeAdminEmptyMappingReadPattern,
  nativeAdminMappingReadPattern,
  nativeAdminInitialStep,
  nativeAdminIoTimeoutMs,
  nativeAdminNewPlanPattern,
  nativePromptPattern,
  nativeAdminSelectorSnapshot,
  nativeAdminUnknownOutcomePattern,
  nativeEnvironmentSwitchConfirmationPattern,
  nativeSwitchFrameMarker,
  nativeInferenceTimeoutMs,
  nativeLoginSelectorReadyPattern,
  nativeLoginSelectorShowsProvider,
  nativeLoginCommandRenderedPattern,
  nativeLoginCommandCompletedPattern,
  nativePtyDialogueText,
  nativeSetupActivatedPattern,
  nativeSetupFrameObservation,
  guardNativeSwitchDispatch,
  nativeSetupLoginStep,
  nativeSetupProgress,
  nativeSwitchFixtureBinding,
  normalizeTerminalOutput,
  parseWindowsDiagnostic,
  researchSetupFailureReproduced,
  startFixtureServer,
  terminateAfterStagingObservation,
  writeNativeLoginDiagnostic,
} from "../scripts/smoke.ts";

test("RPC extension load requires the actual response and all extension commands", () => {
  const commands = ["omniroute", "cruxomni", "omniroute-admin", "cruxomni-admin", "omniroute-pricing", "cruxomni-pricing"].map(name => ({ name, source: "extension" }));
  const event = (rows: unknown) => JSON.stringify({ type: "response", id: "omniroute-load-check", command: "get_available_commands", success: true, data: { commands: rows } });
  expect(() => assertExtensionCommands(event(commands), "")).not.toThrow();
  expect(() => assertExtensionCommands(event(commands), "Failed to load extension: private error")).toThrow("loader failure");
  expect(() => assertExtensionCommands(event(commands.slice(1)), "")).toThrow("omniroute");
  expect(() => assertExtensionCommands(event(commands.map(command => ({ ...command, source: "builtin" }))), "")).toThrow("omniroute");
  expect(() => assertExtensionCommands(JSON.stringify({ type: "available_commands_update", commands }), "")).toThrow("command list");
});

test("OMP 19 support selects only the tested release", async () => {
  const manifest = JSON.parse(await readFile(join(import.meta.dir, "../package.json"), "utf8"));
  const range: string = manifest.omp.compatibility.host;
  expect(manifest.omp.compatibility.tested).toContain("19.4.3");
  expect(manifest.omp.compatibility.tested).toContain("19.4.4");
  expect(Bun.semver.satisfies("19.4.3", range)).toBe(true);
  expect(Bun.semver.satisfies("19.4.4", range)).toBe(true);
  for (const version of ["19.4.2", "19.4.5", "19.5.0", "20.0.0"]) expect(Bun.semver.satisfies(version, range)).toBe(false);
  for (const name of ["pi-ai", "pi-catalog", "pi-coding-agent", "pi-tui", "pi-utils"]) expect(manifest.peerDependencies[`@oh-my-pi/${name}`]).toBe(range);
});

test("persisted inference allows five Windows ACL reads without changing other deadlines", () => {
  expect(nativeInferenceTimeoutMs("win32", true)).toBe(170_000);
  expect(nativeInferenceTimeoutMs("win32", false)).toBe(20_000);
  expect(nativeInferenceTimeoutMs("linux", true)).toBe(20_000);
  expect(nativeInferenceTimeoutMs("darwin", true)).toBe(20_000);
});

test("native administration accounts for bounded Windows startup and command ACL checks", () => {
  expect(nativeAdminIoTimeoutMs("win32")).toBe(1_005_000);
  expect(nativeAdminIoTimeoutMs("linux")).toBe(105_000);
  expect(nativeAdminIoTimeoutMs("darwin")).toBe(105_000);
});

test("native administration waits for the complete startup status and enables only once", async () => {
  const written: string[] = [];
  const started = Promise.withResolvers<void>();
  const finished = Promise.withResolvers<void>();
  const scheduler = createDialogueScheduler([
    nativeAdminInitialStep,
    { when: nativeAdminEnableConfirmationPattern, text: "\n", afterMs: 0 },
  ], async (_step, index, text) => {
    written.push(text);
    if (index === 0) { started.resolve(); await finished.promise; }
  });
  expect(scheduler.observe("π-omniroute-smoke > ⬢ fixture >")).toBe(false);
  expect(scheduler.observe("omniroute operations unavailable; no request was sent\n")).toBe(false);
  expect(scheduler.observe("omniroute operations: disabled; /omniroute-admin enable, disable, or search; ")).toBe(false);
  expect(written).toEqual([]);
  expect(scheduler.observe("mutations require an interactive human confirmation")).toBe(true);
  await started.promise;
  scheduler.observe("omniroute operations: disabled; /omniroute-admin enable, disable, or search; mutations require an interactive human confirmation");
  expect(written).toEqual(["/omniroute-admin enable\n"]);
  scheduler.cancel();
  finished.resolve();
});

test("native administration accepts a completed enabled status", () => {
  const scheduler = createDialogueScheduler([nativeAdminInitialStep], async () => undefined);
  expect(scheduler.observe("omniroute operations: enabled; /omniroute-admin enable, disable, or search; mutations require an interactive human confirmation")).toBe(true);
  scheduler.cancel();
});

test("native administration retains confirmation rendered during enable dispatch", async () => {
  const started = Promise.withResolvers<void>();
  const finished = Promise.withResolvers<void>();
  const confirmed = Promise.withResolvers<void>();
  const scheduler = createDialogueScheduler([
    nativeAdminInitialStep,
    { when: nativeAdminEnableConfirmationPattern, text: "\n", afterMs: 0 },
  ], async (_step, index) => {
    if (index === 0) { started.resolve(); await finished.promise; }
    else confirmed.resolve();
  });
  scheduler.observe("omniroute operations: disabled; /omniroute-admin enable, disable, or search; mutations require an interactive human confirmation");
  await started.promise;
  scheduler.observe("Enable OmniRoute administration\nYes\nNo");
  finished.resolve();
  await confirmed.promise;
  scheduler.cancel();
});

test("admin failure snapshot retains only bounded confirmation markers", () => {
  expect(nativeAdminSelectorSnapshot("secret Yes No", 1)).toEqual({
    phase: "awaiting-enable-confirmation", title: "not-observed", yes: true, no: true, titleToYes: null, yesToNo: 1, enableRegexMatched: false, outputTruncated: false,
  });
  const snapshot = nativeAdminSelectorSnapshot("private endpoint\n\u001b[31mEnable OmniRoute administration\u001b[0m\n❯ Yes\nNo\nsecret-token", 1);
  expect(snapshot).toEqual({ phase: "awaiting-enable-confirmation", title: "Enable OmniRoute administration", yes: true, no: true, titleToYes: 3, yesToNo: 1, enableRegexMatched: true, outputTruncated: false });
  expect(JSON.stringify(snapshot)).not.toContain("secret-token");
  expect(nativeAdminSelectorSnapshot("Enable OmniRoute administration\nYes\n" + "x".repeat(2_001) + "\nNo", 2)).toEqual({
    phase: "after-enable-confirmation", title: "Enable OmniRoute administration", yes: true, no: true, titleToYes: 1, yesToNo: 2003, enableRegexMatched: false, outputTruncated: false,
  });
});

test("admin apply failure evidence retains only fixed categories and bounded fixture counts", () => {
  const prefix = "private-secret\nType APPLY to confirm plan\n";
  const cases = [
    ["administration outcome is unknown; reconcile before retrying (plan-private)", "unknown-current-plan"],
    ["administration apply failed (plan-expired); no retry was attempted", "failed-plan-expired"],
    ["administration apply failed (private-secret); no retry was attempted", "failed-other"],
    ["administration apply cancelled; no request was sent", "cancelled"],
    ["administration apply denied; no request was sent", "denied"],
    ["administration plan was not applied (plan-private)", "not-applied"],
    ["administration plan applied: plan-private", "applied"],
    ["no notification", "not-observed"],
  ] as const;
  for (const [notification, expected] of cases) {
    expect(nativeAdminApplyNotification(`${prefix}\u001b[31m${notification}\u001b[0m`, "plan-private")).toBe(expected);
  }
  expect(nativeAdminApplyNotification(`${prefix}administration outcome is unknown; reconcile before retrying (other-plan)`, "plan-private")).toBe("not-observed");
  expect(nativeAdminApplyNotification(`${prefix}administration outcome is unknown; reconcile before retrying (plan-private)\nType APPLY to confirm plan`, "next-plan")).toBe("not-observed");
  const request = { method: "GET", path: "/api/model-combo-mappings", authorization: "private-secret", startedAt: 1 };
  const snapshot = nativeAdminFailureSnapshot(`${prefix}administration apply failed (plan-expired); no retry was attempted`, 9, "plan-private", [
    ...Array.from({ length: 300 }, () => request),
    { ...request, method: "POST", incompleteAcknowledgementBody: true },
    { ...request, method: "DELETE", path: "/api/model-combo-mappings/private-id" },
    { ...request, path: "/other" },
  ]);
  expect(snapshot).toMatchObject({ applyNotification: "failed-plan-expired", fixtureGetCount: 255, fixturePostCount: 1, fixtureDeleteCount: 1, malformedAcknowledgementSent: true });
  expect(JSON.stringify(snapshot)).not.toMatch(/private-secret|plan-private|private-id|plan-expired\);/);
  expect(nativeAdminFailureSnapshot("", 0, undefined, []).malformedAcknowledgementSent).toBe(false);
});

test("admin apply outcome stops on terminal failure without replay, and reconciles only the current unknown plan", async () => {
  for (const [notification, expected] of [
    ["administration apply failed (plan-expired); no retry was attempted", "__SIGTERM__"],
    ["administration outcome is unknown; reconcile before retrying (plan-1)", "/omniroute-admin GET /api/model-combo-mappings\n"],
  ] as const) {
    const dispatched = Promise.withResolvers<string>();
    const step = nativeAdminApplyOutcomeStep(() => "plan-1", "GET /api/model-combo-mappings");
    const scheduler = createDialogueScheduler([{ ...step, afterMs: 0 }], async (_step, _index, text) => { dispatched.resolve(text); });
    expect(scheduler.observe("administration outcome is unknown; reconcile before retrying (other-plan)")).toBe(false);
    expect(scheduler.observe(notification)).toBe(true);
    expect(await dispatched.promise).toBe(expected);
    scheduler.cancel();
  }
});

test("admin confirmation labels accept normal and terminal-rendered borders", () => {
  const enable = "Enable OmniRoute administration";
  const apply = "Confirm this exact target, side effect, and irreversible consequence?";
  for (const suffix of ["", "│"]) {
    const labels = `❯ Yes${suffix}\nNo${suffix}`;
    const selector = `${enable}\n${labels}`;
    expect(nativeAdminEnableConfirmationPattern.test(selector)).toBe(true);
    expect(nativeAdminApplyConfirmationPattern.test(`${apply}\n${labels}`)).toBe(true);
    expect(nativeAdminSelectorSnapshot(selector, 1)).toMatchObject({ yes: true, no: true, enableRegexMatched: true });
  }
  const raw = `${enable}\r\n❯ \x1b[38:2::254:188:56mYes\x1b[149X\x1b[149C│\r\nNo\x1b[149X\x1b[149C│`;
  const visible = normalizeTerminalOutput(raw);
  expect(visible).toBe(`${enable}\n❯ Yes│\nNo│`);
  expect(nativeAdminEnableConfirmationPattern.test(visible)).toBe(true);
  expect(nativeAdminApplyConfirmationPattern.test(visible.replace(enable, apply))).toBe(true);
  expect(nativeAdminSelectorSnapshot(raw, 1)).toMatchObject({ yes: true, no: true, enableRegexMatched: true });
  expect(normalizeTerminalOutput("\x9b38:2::254:188:56mYes\x9b149X│")).toBe("Yes│");
  for (const labels of ["❯ Yesman\nNo", "❯ Yes\nNotebook", "❯ PrefixYes\nNo", "❯ Yes\nPrefixNo", "❯ YesX\nNo", "❯ Yes\nNoX"]) {
    const selector = `${enable}\n${labels}`;
    expect(nativeAdminEnableConfirmationPattern.test(selector)).toBe(false);
    expect(nativeAdminApplyConfirmationPattern.test(`${apply}\n${labels}`)).toBe(false);
    expect(nativeAdminSelectorSnapshot(selector, 1).enableRegexMatched).toBe(false);
    expect(nativeAdminSelectorSnapshot(selector, 1)).toMatchObject({
      yes: !/Yesman|PrefixYes|YesX/.test(labels),
      no: !/Notebook|PrefixNo|NoX/.test(labels),
    });
  }
});

test("dialogue normalizes CSI sequences split across raw chunks", async () => {
  const dispatched = Promise.withResolvers<void>();
  const scheduler = createDialogueScheduler([
    { when: nativeAdminEnableConfirmationPattern, text: "yes", afterMs: 0 },
  ], async () => { dispatched.resolve(); });
  expect(scheduler.observe("Enable OmniRoute administration\n❯ \x1b[38:2::254:")).toBe(false);
  expect(scheduler.observe("188:56mYes\x1b[149")).toBe(false);
  expect(scheduler.observe("X\x1b[149C│\nNo\x1b[149X\x1b[149C│")).toBe(true);
  await dispatched.promise;
  scheduler.cancel();
});

test("native setup stops only after the post-login native catalog is ready", async () => {
  const written: string[] = [];
  const refreshStarted = Promise.withResolvers<void>();
  const refreshFinished = Promise.withResolvers<void>();
  const stopped = Promise.withResolvers<void>();
  const scheduler = createDialogueScheduler([
    { when: /Successfully logged in to omniroute/i, text: "/omniroute refresh\n", afterMs: 0, captureDuringDispatch: true },
    { when: nativeSetupActivatedPattern, text: "__SIGTERM__", afterMs: 0 },
  ], async (_step, _index, text) => {
    written.push(text);
    if (text === "__SIGTERM__") stopped.resolve();
    else { refreshStarted.resolve(); await refreshFinished.promise; }
  });
  scheduler.observe("Successfully logged in to omniroute");
  await refreshStarted.promise;
  scheduler.observe("omniroute: source=native profile; activation pending; use /omniroute recover\n");
  scheduler.observe("omniroute: source=environment; catalog ready; chat models=1; live rows=1\n");
  expect(written).toEqual(["/omniroute refresh\n"]);
  refreshFinished.resolve();
  scheduler.observe("omniroute: source=native profile; runtime environment overrides ignored; native source never falls back; catalog ready; chat models=2; live rows=2");
  await stopped.promise;
  expect(written).toEqual(["/omniroute refresh\n", "__SIGTERM__"]);
  scheduler.cancel();
});

test("native setup retains ready output delivered while refresh input is written", async () => {
  const started = Promise.withResolvers<void>();
  const finished = Promise.withResolvers<void>();
  const stopped = Promise.withResolvers<void>();
  const scheduler = createDialogueScheduler([
    { when: /login success/, text: "refresh", afterMs: 0, captureDuringDispatch: true },
    { when: nativeSetupActivatedPattern, text: "stop", afterMs: 0 },
  ], async (_step, _index, text) => {
    if (text === "refresh") { started.resolve(); await finished.promise; }
    else stopped.resolve();
  });
  scheduler.observe("login success");
  await started.promise;
  scheduler.observe("omniroute: source=native profile; catalog ready; chat models=1; live rows=1");
  finished.resolve();
  await stopped.promise;
  scheduler.cancel();
});

test("native setup readiness rejects pending, failed and empty catalogs", () => {
  for (const output of [
    "omniroute: source=native profile; activation pending; catalog ready; chat models=1; live rows=1",
    "omniroute: source=native profile; connection binding unavailable; inspect setup and retry",
    "omniroute: source=native profile; catalog ready; chat models=0; live rows=1",
    "omniroute: source=environment; catalog ready; chat models=1; live rows=1",
  ]) expect(nativeSetupActivatedPattern.test(output)).toBe(false);
});

test("smoke cleanup attempts every resource and preserves the operation failure", async () => {
  const order: string[] = [];
  const primary = new Error("native provider setup did not complete its prompt sequence");
  const cleanupError = new Error("EPERM fixture root");
  try {
    await cleanupSmokeResources([
      () => { order.push("fixture"); throw cleanupError; },
      async () => { order.push("package"); },
      () => { order.push("root"); throw new Error("EPERM root"); },
    ], primary);
    throw new Error("expected cleanup failure");
  } catch (error) {
    expect(String(error)).toContain(primary.message);
    expect(String(error)).toContain(cleanupError.message);
    expect((error as Error).cause).toBeInstanceOf(AggregateError);
    expect(((error as Error).cause as AggregateError).errors[0]).toBe(primary);
  }
  expect(order).toEqual(["fixture", "package", "root"]);
  await expect(cleanupSmokeResources([() => { throw cleanupError; }])).rejects.toThrow("smoke cleanup failed");
  await expect(cleanupSmokeResources([() => undefined], primary)).resolves.toBeUndefined();
});

test("native administration completion diagnostics contain only validated fixed fields", () => {
  const value = { phase: "completed", dialogueCompleted: 19, fixtureGetCount: 8, fixturePostCount: 1, fixtureDeleteCount: 1, acknowledgementLossObserved: true, baselineVerified: true, runtimeReadBackVerified: true, cleanupReadVerified: true, exactRequestsVerified: true, unknownOutcomesVerified: true, extra: "private-canary" };
  const diagnostic = nativeAdminCompletedDiagnostic("19.4.4", value);
  expect(diagnostic).toMatchObject({ hostVersion: "19.4.4", fixturePostCount: 1, fixtureDeleteCount: 1 });
  expect(JSON.stringify(diagnostic)).not.toContain("private-canary");
  expect(() => nativeAdminCompletedDiagnostic("private-host", value)).toThrow();
  expect(() => nativeAdminCompletedDiagnostic("19.4.3", { ...value, cleanupReadVerified: false })).toThrow();
});

test("Windows owned cleanup uses a bounded native fallback without leaking paths", async () => {
  const failure = Object.assign(new Error("private path"), { code: "EPERM" });
  const remove = (async () => { throw failure; }) as typeof import("node:fs/promises").rm;
  const success = { status: "ok", stage: "removed", category: "root", kind: "unknown", winError: null, errno: null, entries: 3, readOnly: null, reparse: null } as const;
  const calls: string[] = [];
  await removeOwnedSmokeTree("owned-fixture", "win32", remove, async () => { throw Error("unexpected retry"); }, async path => { calls.push(path); return success; });
  expect(calls).toEqual(["owned-fixture"]);
  const blocked = { status: "error", stage: "scan", category: "workspace", kind: "reparse", winError: 32, errno: 13, entries: 1, readOnly: false, reparse: true } as const;
  try { await removeOwnedSmokeTree("owned-fixture", "win32", remove, async () => {}, async () => blocked); throw Error("expected cleanup failure"); }
  catch (error) { expect((error as NodeJS.ErrnoException).code).toBe("EPERM"); expect((error as Error).message).toContain("scan:workspace:reparse"); expect((error as Error).message).not.toContain("private path"); }
  await expect(removeOwnedSmokeTree("owned-fixture", "win32", remove, async () => {}, async () => ({ ...success, category: "private-path" }) as any)).rejects.toThrow("invalid native cleanup observation");
});

test("owned Windows cleanup retries transient failures and preserves terminal errors", async () => {
  let calls = 0; const waits: number[] = [];
  const transient = Object.assign(new Error("private path"), { code: "EPERM" });
  const remove = (async () => { calls++; if (calls < 3) throw transient; }) as typeof import("node:fs/promises").rm;
  await removeOwnedSmokeTree("owned-fixture", "win32", remove, async ms => { waits.push(ms); });
  expect(calls).toBe(3); expect(waits).toEqual([500, 1000]);
  calls = 0;
  await expect(removeOwnedSmokeTree("owned-fixture", "linux", remove, async () => {})).rejects.toBe(transient);
  expect(calls).toBe(1);
  const denied = Object.assign(new Error("private path"), { code: "EACCES" });
  calls = 0;
  await expect(removeOwnedSmokeTree("owned-fixture", "win32", (async () => { calls++; throw denied; }) as typeof import("node:fs/promises").rm, async () => {})).rejects.toBe(denied);
  expect(calls).toBe(1);
  try { await cleanupSmokeResources([() => { throw transient; }]); throw Error("expected failure"); }
  catch (error) { expect((error as Error).message).toBe("smoke cleanup failed (resources 0:EPERM)"); expect((error as Error).message).not.toContain("private path"); }
});

test("Windows frame fallback requires a presented label and live field at the matching stage", () => {
  const endpoint = { ok: true, lines: ["│ OmniRoute base URL (enter gateway)", "│ https://private.example", "│ (⎋ to cancel, ⏎ to submit)", "private trailing data"] };
  const live = (label: string) => ({ ok: true, doc: { main: [], dock: [], layer: [{ k: "overlay", p: { role: "omp.overlay.login" }, c: [{ k: "col", p: { role: "omp.login.prompt" }, c: [{ k: "text", p: { role: "omp.login.label", text: label } }, { k: "col", p: { role: "omp.form.field" }, c: [{ k: "input", p: { text: "private" } }] }] }] }] } });
  const doc = live("OmniRoute base URL (enter gateway)");
  expect(nativeSetupFrameObservation(endpoint, doc, 3, "endpoint-requested")).toMatchObject({ prompt: "endpoint", label: true, liveField: true, controls: true, cursor: false, accepted: true });
  for (const region of ["main", "dock", "layer"] as const) {
    const rooted = { ok: true, doc: { main: [], dock: [], layer: [], [region]: doc.doc.layer } };
    expect(nativeSetupFrameObservation(endpoint, rooted, 3, "endpoint-requested")).toMatchObject({ region, accepted: true });
  }
  const ambiguous = { ok: true, doc: { main: [], dock: doc.doc.layer, layer: doc.doc.layer } };
  expect(nativeSetupFrameObservation(endpoint, ambiguous, 3, "endpoint-requested")).toMatchObject({ region: "ambiguous", accepted: false });
  const outsideLogin = { ok: true, doc: { main: [], dock: doc.doc.layer[0]!.c, layer: [] } };
  expect(nativeSetupFrameObservation(endpoint, outsideLogin, 3, "endpoint-requested")?.accepted).toBe(false);
  expect(nativeSetupFrameObservation(endpoint, doc, 2, "endpoint-requested")).toBeUndefined();
  expect(nativeSetupFrameObservation(endpoint, doc, 3, "credential-requested")).toBeUndefined();
  expect(nativeSetupFrameObservation({ ...endpoint, lines: ["│ https://llm.example.com", "│ (⎋ to cancel, ⏎ to submit)"] }, doc, 3, "endpoint-requested")?.accepted).toBe(false);
  expect(nativeSetupFrameObservation({ ...endpoint, lines: [endpoint.lines[0], endpoint.lines[1], "│ ⏎ to dismiss"] }, doc, 3, "endpoint-requested")?.accepted).toBe(false);
  const credential = { ok: true, lines: ["│ OmniRoute API key", "│ ••••••", "│ (⎋ to cancel, ⏎ to submit)"] };
  const evidence = nativeSetupFrameObservation(credential, live("OmniRoute API key"), 4, "credential-requested");
  expect(evidence).toMatchObject({ prompt: "credential", masked: true, accepted: true });
  expect(JSON.stringify(evidence)).not.toContain("•••");
  expect(JSON.stringify(evidence)).not.toContain("private");
  expect(nativeSetupFrameObservation(credential, live("OmniRoute API key"), 5, "credential-requested")).toBeUndefined();
});

test("Windows switch confirmation requires the live painted question, full scope and matching fixture binding", () => {
  const question = "Use a native OmniRoute profile connection instead of the environment connection?";
  const detail = "This OMP profile will use the endpoint and runtime key you enter. Environment variables remain unchanged; a missing native credential will fail closed.";
  const frame = { ok: true, lines: ["│ Use a native OmniRoute profile connection instead of the", "│ environment connection?", "│ >", "│ (⎋ to cancel, ⏎ to submit)"] };
  const docFor = (label: string, field: Record<string, unknown> = { placeholder: "yes/no", text: "" }, role = "omp.login.prompt") => ({ ok: true, doc: { main: [], dock: [{ k: "overlay", p: { role: "omp.overlay.login" }, c: [{ k: "col", p: { role }, c: [{ k: "text", p: { role: "omp.login.label", text: label } }, { k: "col", p: { role: "omp.form.field" }, c: [{ k: "input", p: field }] }] }] }], layer: [] } });
  const doc = docFor(`${question}\n${detail}`);
  const accepted = nativeSetupFrameObservation(frame, doc, 2, undefined, true);
  expect(accepted).toMatchObject({ prompt: "switch", label: true, controls: true, liveField: true, binding: true, accepted: true });
  expect(JSON.stringify(accepted)).not.toContain(detail);
  expect(nativeSetupFrameObservation(frame, doc, 2, undefined)).toMatchObject({ binding: false, accepted: false });
  expect(nativeSetupFrameObservation(frame, doc, 1, undefined, true)).toBeUndefined();
  expect(nativeSetupFrameObservation(frame, doc, 2, "confirmed", true)).toBeUndefined();
  expect(nativeSetupFrameObservation({ ...frame, lines: frame.lines.slice(2) }, doc, 2, undefined, true)?.accepted).toBe(false);
  expect(nativeSetupFrameObservation(frame, docFor(question), 2, undefined, true)?.accepted).toBe(false);
  expect(nativeSetupFrameObservation(frame, docFor(`${question}\n${detail.replace("fail closed", "be ignored")}`), 2, undefined, true)?.accepted).toBe(false);
  expect(nativeSetupFrameObservation(frame, docFor(`${question}\n${detail}`, { placeholder: "yes/no", text: "no" }), 2, undefined, true)?.accepted).toBe(false);
  expect(nativeSetupFrameObservation(frame, docFor(`${question}\n${detail}`, { text: "" }), 2, undefined, true)?.accepted).toBe(false);
  expect(nativeSetupFrameObservation(frame, docFor(`${question}\n${detail}`, { placeholder: "yes/no", text: "" }, "omp.login.answer"), 2, undefined, true)?.accepted).toBe(false);
  expect(nativeSetupFrameObservation(frame, { ok: false }, 2, undefined, true)?.accepted).toBe(false);
  const environment = { OMP_OMNIROUTE_BASE_URL: "http://127.0.0.1:1234", OMP_OMNIROUTE_API_KEY: "fixture-only-old-environment-key" };
  expect(nativeSwitchFixtureBinding(environment, "http://127.0.0.1:4321", environment.OMP_OMNIROUTE_BASE_URL)).toBe(true);
  expect(nativeSwitchFixtureBinding({ ...environment, OMP_OMNIROUTE_API_KEY: "wrong" }, "http://127.0.0.1:4321", environment.OMP_OMNIROUTE_BASE_URL)).toBe(false);
  expect(nativeSwitchFixtureBinding(environment, environment.OMP_OMNIROUTE_BASE_URL, environment.OMP_OMNIROUTE_BASE_URL)).toBe(false);
});

test("raw PTY switch scheduling still requires a current live bound field at dispatch", async () => {
  const question = "Use a native OmniRoute profile connection instead of the environment connection?";
  const detail = "This OMP profile will use the endpoint and runtime key you enter. Environment variables remain unchanged; a missing native credential will fail closed.";
  const frame = { ok: true, lines: [`│ ${question}`, "│ >", "│ (⎋ to cancel, ⏎ to submit)"] };
  const doc = (value: string) => ({ ok: true, doc: { main: [], dock: [{ k: "overlay", p: { role: "omp.overlay.login" }, c: [{ k: "col", p: { role: "omp.login.prompt" }, c: [{ k: "text", p: { role: "omp.login.label", text: `${question}\n${detail}` } }, { k: "col", p: { role: "omp.form.field" }, c: [{ k: "input", p: { placeholder: "yes/no", text: value } }] }] }] }], layer: [] } });
  const raw = `${question} │\n│ (⎋ to cancel, ⏎ to submit) │`;
  expect(nativeEnvironmentSwitchConfirmationPattern.test(nativeSwitchFrameMarker)).toBe(true);
  for (const scenario of ["live", "disappeared", "stale", "nonempty", "unbound"] as const) {
    const writes: string[] = [], errors: unknown[] = [];
    let scheduler: ReturnType<typeof createDialogueScheduler>;
    scheduler = createDialogueScheduler([
      { when: /first/, text: "first", afterMs: 0 },
      { when: /second/, text: "second", afterMs: 0 },
      { when: nativeEnvironmentSwitchConfirmationPattern, text: "yes\n", afterMs: 0 },
    ], async (_step, index, text) => {
      if (index === 2) await guardNativeSwitchDispatch(
        async kind => kind === "text" ? scenario === "disappeared" ? { ok: false } : frame : doc(scenario === "nonempty" ? "no" : ""),
        () => ({ completed: scheduler.completed, stage: scenario === "stale" ? "confirmed" : undefined }),
        scenario !== "unbound",
      );
      writes.push(text);
    }, error => { errors.push(error); });
    scheduler.observe("first"); await Bun.sleep(5);
    scheduler.observe("second"); await Bun.sleep(5);
    expect(scheduler.completed).toBe(2);
    expect(scheduler.observe(raw)).toBe(true);
    await Bun.sleep(5);
    expect(writes.includes("yes\n")).toBe(scenario === "live");
    expect(errors.length).toBe(scenario === "live" ? 0 : 1);
    scheduler.cancel();
  }
});

test("Windows callback or previously answered prompt alone never advances the dialogue", async () => {
  const sent: string[] = [];
  const scheduler = createDialogueScheduler([{ when: /OmniRoute base URL/i, text: "fixture", afterMs: 0 }], async (_step, _index, text) => { sent.push(text); });
  const frame = { ok: true, lines: ["│ OmniRoute base URL (enter gateway)", "│ answered", "│ (⎋ to cancel, ⏎ to submit)"] };
  const answered = { ok: true, doc: { main: [], dock: [{ k: "overlay", p: { role: "omp.overlay.login" }, c: [{ k: "row", p: { role: "omp.login.answer" }, c: [{ k: "text", p: { text: "OmniRoute base URL (enter gateway)" } }] }] }], layer: [] } };
  const observation = nativeSetupFrameObservation(frame, answered, 3, "endpoint-requested");
  expect(observation).toMatchObject({ answered: true, liveField: false, accepted: false });
  if (observation?.accepted) scheduler.observe("OmniRoute base URL");
  await Bun.sleep(5);
  expect(sent).toEqual([]);
  expect(nativeSetupFrameObservation(frame, { ok: false }, 3, "endpoint-requested")?.accepted).toBe(false);
  scheduler.cancel();
});

test("native setup progress records fixed stage labels without terminal data", () => {
  expect(nativeSetupProgress(0, true, false)).toEqual({ completed: 0, total: 7, lastCompletedStage: "none", nextStage: "login-submitted", timedOut: true });
  expect(nativeSetupProgress(1, true, false)).toEqual({ completed: 1, total: 7, lastCompletedStage: "login-submitted", nextStage: "provider-selected", timedOut: true });
  expect(nativeSetupProgress(7, false, true)).toEqual({ completed: 7, total: 7, lastCompletedStage: "activation-observed", nextStage: "complete", timedOut: false });
  expect(() => nativeSetupProgress(8, false, false)).toThrow("invalid native setup progress");
});

test("native login accepts the Windows selector redraw without its footer hint", () => {
  const heading = "╭─ Select provider to login ─────╮";
  expect(nativeLoginSelectorReadyPattern.test(heading)).toBe(false);
  expect(nativeLoginSelectorReadyPattern.test("│ ❯ OpenAI")).toBe(false);
  expect(nativeLoginSelectorReadyPattern.test(heading + "\n│ ❯ OpenAI (ChatGPT Plus/Pro subscription)")).toBe(true);
  expect(nativeLoginSelectorReadyPattern.test(heading + "\nType to search")).toBe(true);
});

test("native setup submits login once without autocomplete and retains the provider prompt during dispatch", async () => {
  const written: string[] = [];
  const started = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<void>();
  const selected = Promise.withResolvers<void>();
  const scheduler = createDialogueScheduler([
    { ...nativeSetupLoginStep(false), afterMs: 0 },
    { when: /Select provider to login[\s\S]*?Type to search/i, text: "omniroute\n", afterMs: 0 },
  ], async (_step, index, text) => {
    written.push(text);
    if (index === 0) { started.resolve(); await finish.promise; }
    else selected.resolve();
  });
  scheduler.observe("π-omniroute-smoke > ⬢ fixture > 📁 workspace >");
  await started.promise;
  scheduler.observe("π-omniroute-smoke > ⬢ fixture > 📁 workspace >\nSelect provider to login\nType to search");
  finish.resolve();
  await selected.promise;
  expect(written).toEqual(["/login\n", "omniroute\n"]);
  expect(nativeSetupLoginStep(true).text).toBe("__OBSERVE_ONLY__");
  expect(JSON.stringify(nativeSetupProgress(1, true, false))).not.toContain("/login");
  scheduler.cancel();
});

test("Windows smoke diagnostics accept only bounded fixed fields", () => {
  const parse = (value: unknown) => parseWindowsDiagnostic(`CRUX_WINDOWS_DIAGNOSTIC:${JSON.stringify(value)}`);
  const promptEvent = { kind: "login-prompt", elapsedMs: 2, stage: "confirmed" };
  expect(parse(promptEvent)).toEqual(promptEvent);
  expect(parse({ ...promptEvent, stage: "unknown" })).toBeUndefined();
  expect(parse({ ...promptEvent, answer: "private" })).toBeUndefined();
  const credential = { kind: "credential", elapsedMs: 1, outcome: "aborted", abortedAtEntry: true };
  const acl = { kind: "acl", elapsedMs: 30000, outcome: "error", abortedAtEntry: false, exitCode: 1, signal: null, sentinel: "ACL_DIAGNOSTIC:9:System.Exception:None" };
  const staging = { kind: "staging", elapsedMs: 3, outcome: "error", error: "config-conflict" };
  const admin = { kind: "admin", elapsedMs: 1, phase: "entry", outcome: "ok" };
  const close = { kind: "acl-close", elapsedMs: 2, outcome: "ok" };
  const childPhase = { kind: "acl-child-phase", phase: "read-complete", elapsedMs: 22_000, childElapsedMs: 21_000 };
  const parentPhase = { kind: "acl-phase", phase: "stdin-finish", elapsedMs: 10 };
  expect(parse(credential)).toEqual(credential);
  expect(parse(acl)).toEqual(acl);
  expect(parse(staging)).toEqual(staging);
  expect(parse(admin)).toEqual(admin);
  expect(parse(close)).toEqual(close);
  expect(parse(childPhase)).toEqual(childPhase);
  expect(parse(parentPhase)).toEqual(parentPhase);
  for (const phase of ["first-statement", "read-complete", "parse-complete", "checks-complete"]) {
    expect(parse({ ...childPhase, phase })).toEqual({ ...childPhase, phase });
  }
  expect(parse({ ...parentPhase, phase: "exit" })).toEqual({ ...parentPhase, phase: "exit" });
  expect(parse({ ...childPhase, phase: "C:\\private\\secret" })).toBeUndefined();
  expect(parse({ ...childPhase, childElapsedMs: 0x1000000 })).toBeUndefined();
  expect(parse({ ...childPhase, childElapsedMs: -1 })).toBeUndefined();
  expect(parse({ ...childPhase, path: "private" })).toBeUndefined();
  expect(parse({ ...parentPhase, phase: "private error" })).toBeUndefined();
  expect(parse({ ...admin, phase: "private command" })).toBeUndefined();
  expect(parse({ ...admin, path: "private" })).toBeUndefined();
  expect(parse({ ...credential, secret: "private" })).toBeUndefined();
  expect(parse({ ...acl, sentinel: "C:\\private\\secret" })).toBeUndefined();
  expect(parse({ ...staging, error: "private exception" })).toBeUndefined();
  expect(parse({ ...credential, elapsedMs: 0x1000000 })).toBeUndefined();
});

test("Windows diagnostic collector accepts split stderr events without retaining raw text", () => {
  const events: unknown[] = [];
  const collector = createWindowsDiagnosticCollector(event => events.push(event));
  const safe = { kind: "credential", elapsedMs: 42, outcome: "ok", abortedAtEntry: false };
  const line = `CRUX_WINDOWS_DIAGNOSTIC:${JSON.stringify(safe)}`;
  collector.observe(`secret output\n\x1b[38:2::254:`);
  collector.observe(`188:56m${line.slice(0, 25)}`);
  collector.observe(`${line.slice(25)}\x1b[149X\r\nCRUX_WINDOWS_DIAGNOSTIC:{"secret":"private"}\n`);
  collector.observe(`${"x".repeat(5000)}\n${line}`);
  collector.finish();
  expect(events).toEqual([safe, safe]);
  expect(JSON.stringify(events)).not.toContain("private");
});

test("research setup reproduction requires the fixed staging failure and exact validation effects", () => {
  const failure = { kind: "staging", elapsedMs: 2, outcome: "error", error: "config-conflict" };
  const setup = { completed: false, timedOut: false, dialogueCompleted: 7, stagingFailure: failure, setupEffects: [
    { route: "key-verification", finished: true, closed: true, status: 200 },
    { route: "models", finished: true, closed: true, status: 200 },
  ] };
  expect(researchSetupFailureReproduced(setup)).toBe(true);
  expect(researchSetupFailureReproduced({ ...setup, timedOut: true, stagingFailure: undefined })).toBe(true);
  expect(researchSetupFailureReproduced({ ...setup, completed: true })).toBe(false);
  expect(researchSetupFailureReproduced({ ...setup, dialogueCompleted: 6 })).toBe(false);
  expect(researchSetupFailureReproduced({ ...setup, setupEffects: setup.setupEffects.slice(0, 1) })).toBe(false);
  expect(researchSetupFailureReproduced({ ...setup, stagingFailure: { ...failure, error: "private data" } })).toBe(false);
  expect(researchSetupFailureReproduced({ ...setup, stagingFailure: { ...failure, extra: "secret" } })).toBe(false);
});

test("staging observation finishes before termination and cannot block cleanup", async () => {
  const events: string[] = [];
  const gate = Promise.withResolvers<void>();
  const pending = terminateAfterStagingObservation(async () => { events.push("sample"); await gate.promise; events.push("persist"); }, () => events.push("terminate"), 1_000);
  expect(events).toEqual(["sample"]);
  gate.resolve();
  await pending;
  expect(events).toEqual(["sample", "persist", "terminate"]);
  const timed: string[] = [];
  const stalled = Promise.withResolvers<void>();
  await terminateAfterStagingObservation(() => stalled.promise, () => timed.push("terminate"), 10);
  expect(timed).toEqual(["terminate"]);
  await terminateAfterStagingObservation(async () => { throw new Error("trace unavailable"); }, () => timed.push("error-cleanup"), 10);
  expect(timed).toEqual(["terminate", "error-cleanup"]);
});

test("Python research driver applies the same staging reproduction gate", () => {
  const script = `
import hashlib, importlib.util, pathlib
p = pathlib.Path("scripts/build-windows-research.py")
s = importlib.util.spec_from_file_location("research_driver", p)
m = importlib.util.module_from_spec(s)
s.loader.exec_module(m)
assert m.PROVIDER_SHA == hashlib.sha256(pathlib.Path("src/index.ts").read_bytes()).hexdigest()
event = {"kind": "staging", "elapsedMs": 2, "outcome": "error", "error": "config-conflict"}
effects = [{"route": "key-verification", "finished": True, "closed": True, "status": 200}, {"route": "models", "finished": True, "closed": True, "status": 200}]
setup = {"completed": False, "timedOut": False, "dialogueCompleted": 7, "stagingFailure": event, "setupEffects": effects}
assert m.setup_failure_reproduced(setup)
assert m.setup_failure_reproduced({**setup, "timedOut": True, "stagingFailure": None})
assert not m.setup_failure_reproduced({**setup, "dialogueCompleted": 6})
assert not m.setup_failure_reproduced({**setup, "setupEffects": effects[:1]})
assert not m.setup_failure_reproduced({**setup, "stagingFailure": {**event, "extra": "secret"}})
assert not m.setup_failure_reproduced({**setup, "stagingFailure": {**event, "elapsedMs": True}})
`;
  const result = Bun.spawnSync([process.platform === "win32" ? "python" : "python3", "-c", script], { cwd: join(import.meta.dir, ".."), stdout: "pipe", stderr: "pipe" });
  expect(result.stderr.toString()).toBe("");
  expect(result.exitCode).toBe(0);
});

test("native login diagnostic preserves bounded identity before and after an interrupted dialogue", async () => {
  const directory = await mkdtemp(join(tmpdir(), "native-login-diagnostic-test-"));
  const path = join(directory, "diagnostic.json");
  const identity = { runId: "123", sourceRevision: "a".repeat(40), archiveSha256: "b".repeat(64), hostSha256: "c".repeat(64), hostVersion: "18.12.5", architecture: "x64" as const };
  try {
    await writeNativeLoginDiagnostic(path, identity, { rendered: "not-observed", dispatched: "not-observed", delayed: "not-observed" });
    const before = JSON.parse(await readFile(path, "utf8"));
    expect(before.identity).toEqual(identity);
    expect(before.observations.dispatched).toBe("not-observed");
    try {
      throw new Error("fixture interruption");
    } finally {
      await writeNativeLoginDiagnostic(path, identity, { rendered: { submitReady: "unavailable" }, dispatched: "not-observed", delayed: "not-observed" });
    }
  } catch (error) {
    expect((error as Error).message).toBe("fixture interruption");
    const after = JSON.parse(await readFile(path, "utf8"));
    expect(after.schemaVersion).toBe(2);
    expect(after.identity).toEqual(identity);
    expect(after.observations.rendered.submitReady).toBe("unavailable");
    await expect(writeNativeLoginDiagnostic(path, { ...identity, runId: "123 private data" }, {})).rejects.toThrow("identity is invalid");
    expect(JSON.parse(await readFile(path, "utf8"))).toEqual(after);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("native operation availability is tied to that operation's complete description", () => {
  const operationId = "GET /api/fallback/chains";
  expect(hasNativeAvailableOperationDescription(`\n${operationId} · available\n`, operationId)).toBe(true);
  expect(hasNativeAvailableOperationDescription(`│      ${operationId} · available      │\r\r\n`, operationId)).toBe(true);
  expect(hasNativeAvailableOperationDescription(`\n${operationId} · available (read-only)\n`, operationId)).toBe(false);
  expect(hasNativeAvailableOperationDescription(`\n${operationId} · unavailable: no adapter\n`, operationId)).toBe(false);
  expect(hasNativeAvailableOperationDescription(
    `${operationId} · unavailable: no adapter\nPOST /api/fallback/chains · available\n`,
    operationId,
  )).toBe(false);
  expect(hasNativeAvailableOperationDescription(
    `${operationId}\nPOST /api/fallback/chains · available\n`,
    operationId,
  )).toBe(false);
});

test("native prompt accepts host-selected models and rejects incomplete status lines", () => {
  expect(nativePromptPattern.test("π-omniroute-smoke > ⬢ fixture-responses-model > 📁 workspace >"))
    .toBe(true);
  expect(nativePromptPattern.test("π-omniroute-smoke > ⬢ no-model > 📁 workspace >"))
    .toBe(true);
  expect(nativePromptPattern.test("π-omniroute-smoke > ◒ Opus 5.5 (US) > 🗑 workspace"))
    .toBe(true);
  for (const output of ["", "Update Available\n╰─", "π-omniroute-smoke >  >", "π-omniroute-smoke > ◒ Opus 5.5 (US)"])
    expect(nativePromptPattern.test(output)).toBe(false);
});

test("native login confirms an affirmative switch away from environment credentials", () => {
  const prompt = [
    "Use a native OmniRoute profile connection instead of the environment connection?",
    "This OMP profile will use the endpoint and runtime key you enter. Environment variables remain unchanged; a missing native credential will fail closed.",
    "yes/no",
  ].join("\n");
  expect(nativeEnvironmentSwitchConfirmationPattern.test(prompt)).toBe(true);
  const compact = "│ " + prompt.split("\n")[0] + "│\n│ (⎋ to cancel, ⏎ to submit)│";
  expect(nativeEnvironmentSwitchConfirmationPattern.test(compact)).toBe(true);
  expect(nativeEnvironmentSwitchConfirmationPattern.test(compact.replace("⏎ to submit", "⏎ to dismiss"))).toBe(false);
  expect(nativeEnvironmentSwitchConfirmationPattern.test(compact.replace("native OmniRoute", "another"))).toBe(false);
  const nativePrompt = [
    "│ Use a native OmniRoute profile connection instead of the environment connection?\x1b[149X│",
    "│ This OMP profile will use the endpoint and runtime key you enter. Environment variables remain unchanged; a missing native credential will fail closed.      │",
    "│ e.g., \x1b[38:2::254:188:56myes/no\x1b[149X│",
    "│ >  \x1b[149X│",
    "│ (⎋ to cancel, ⏎ to submit)\x1b[149X│",
  ].join("\n");
  expect(nativeEnvironmentSwitchConfirmationPattern.test(normalizeTerminalOutput(nativePrompt))).toBe(true);
  expect(nativeEnvironmentSwitchConfirmationPattern.test(normalizeTerminalOutput(nativePrompt.replace("yes/no", "yes/nothing")))).toBe(false);
  expect(nativeEnvironmentSwitchConfirmationPattern.test(normalizeTerminalOutput(nativePrompt.replace("missing native credential will fail closed", "missing native credential will be ignored")))).toBe(false);
  expect(nativeEnvironmentSwitchConfirmationPattern.test(prompt.replace("yes/no", ""))).toBe(false);
  expect(nativeEnvironmentSwitchConfirmationPattern.test(prompt.replace("endpoint and runtime key", "connection"))).toBe(false);
  expect(nativeEnvironmentSwitchConfirmationPattern.test("Connect to OmniRoute?\nYes/No")).toBe(false);
});

test("native login verifies the provider label inside the selector before switch confirmation", () => {
  const section = "Select provider to login\nSearch: omniroute\nCrux OmniRoute Provider\n";
  const confirmation = "Use a native OmniRoute profile connection instead of the environment connection?";
  expect(nativeLoginSelectorShowsProvider(`${section}${confirmation}`)).toBe(true);
  expect(nativeLoginSelectorShowsProvider(section, true)).toBe(true);
  expect(nativeLoginSelectorShowsProvider(section)).toBe(false);
  expect(nativeLoginSelectorShowsProvider("Select provider to login\nOther provider", true)).toBe(false);
  expect(nativeLoginSelectorShowsProvider(`Crux OmniRoute Provider\nSelect provider to login\nSearch: omniroute\n${confirmation}`)).toBe(false);
  expect(nativeLoginSelectorShowsProvider(`Select provider to login\nSearch: omniroute\n${confirmation}\nCrux OmniRoute Provider`)).toBe(false);
});

test("composed native menu dialogue cancels after the selected available row", async () => {
  const written: string[] = [];
  const scheduler = createDialogueScheduler([
    {
      when: availableOperationMenuPattern("api/fallback", "GET /api/fallback/chains"),
      text: "__ESC__",
      afterMs: 0,
    },
  ], (_step, _index, text) => {
    written.push(nativePtyDialogueText(text));
    return Promise.resolve();
  });
  expect(scheduler.observe("Operations in api/fallback\nGET /api/fallback/chains · unavailable: no adapter\nPOST /api/fallback/chains · available\n"))
    .toBe(false);
  expect(scheduler.observe("\r\r\n\u001b[0m\u001b[K\u001b[38;5;236m│\u001b[39m      \u001b[38;5;248mGET /api/fallback/chains · available\u001b[39m      \u001b[38;5;236m│\u001b[39m\u001b[0m\r\r\n│ PATCH /api/fallback/chains · available │\r\r\n↑/↓ navigate  ⏎ select  ⎋ cancel"))
    .toBe(true);
  await Bun.sleep(5);
  expect(written).toEqual(["\u001b"]);
  expect(scheduler.completed).toBe(1);
  scheduler.cancel();
});

test("login submits only after Tab completion renders, including output during writes", async () => {
  const written: string[] = [];
  const writeStarted = Promise.withResolvers<void>();
  const writeFinished = Promise.withResolvers<void>();
  const tabStarted = Promise.withResolvers<void>();
  const tabFinished = Promise.withResolvers<void>();
  const enterWritten = Promise.withResolvers<void>();
  const cancelWritten = Promise.withResolvers<void>();
  const scheduler = createDialogueScheduler([
    { when: nativePromptPattern, text: "/login", afterMs: 0, captureDuringDispatch: true },
    { when: nativeLoginCommandRenderedPattern, text: "\t", afterMs: 0, captureDuringDispatch: true },
    { when: nativeLoginCommandCompletedPattern, text: "\r", afterMs: 0, captureDuringDispatch: true },
    { when: /Select provider to login/, text: "cancel", afterMs: 0 },
  ], async (_step, index, text) => {
    written.push(text);
    if (index === 0) {
      writeStarted.resolve();
      await writeFinished.promise;
    } else if (index === 1) {
      tabStarted.resolve();
      await tabFinished.promise;
    } else if (index === 2) enterWritten.resolve();
    else cancelWritten.resolve();
  });
  expect(scheduler.observe("OMP OmniRoute Provider: connect your gateway with /omniroute setup.\nUpdate Available\nNew version 18.20.2 is available. Run: omp update\n")).toBe(false);
  expect(scheduler.observe("\u001b[0m π-omniroute-smoke > ◒ Opus 5.5 (US) ")).toBe(false);
  expect(scheduler.observe("> 🗑 workspace ▶─1%────\r\n╰─      ⇧⇥ to change thinking effort\r\n")).toBe(true);
  await writeStarted.promise;
  scheduler.observe("╰─ /login\r\n❯ ⤵  login           Login: choose ");
  scheduler.observe("provider\r\n");
  expect(written).toEqual(["/login"]);
  writeFinished.resolve();
  await tabStarted.promise;
  expect(written).toEqual(["/login", "\t"]);
  scheduler.observe("╰─ /login [provider|redirect URL]");
  expect(written).toEqual(["/login", "\t"]);
  tabFinished.resolve();
  await enterWritten.promise;
  expect(written).toEqual(["/login", "\t", "\r"]);
  scheduler.observe("Select provider to login");
  await cancelWritten.promise;
  expect(written).toEqual(["/login", "\t", "\r", "cancel"]);
  scheduler.cancel();
});

test("login never submits when Tab completion is not observed", async () => {
  const written: string[] = [];
  const tabWritten = Promise.withResolvers<void>();
  const scheduler = createDialogueScheduler([
    { when: nativeLoginCommandRenderedPattern, text: "\t", afterMs: 0 },
    { when: nativeLoginCommandCompletedPattern, text: "\r", afterMs: 0 },
  ], async (_step, _index, text) => {
    written.push(text);
    if (text === "\t") tabWritten.resolve();
  });
  expect(scheduler.observe("╰─ /login\n❯ login  Login: choose provider")).toBe(true);
  await tabWritten.promise;
  expect(nativeLoginCommandCompletedPattern.test("╰─ /login [provider redirect URL]")).toBe(false);
  scheduler.observe("unrelated redraw");
  scheduler.cancel();
  expect(written).toEqual(["\t"]);
});

test("dialogue waits for the delayed write before accepting another prompt", async () => {
  const written: string[] = [];
  const writeAcks: Array<() => void> = [];
  const scheduler = createDialogueScheduler([
    { when: /same prompt/u, text: "first input", afterMs: 20 },
    { when: /same prompt/u, text: "second input", afterMs: 20 },
  ], async (_step, _index, text) => {
    written.push(text);
    await new Promise<void>(resolve => writeAcks.push(resolve));
  });

  expect(scheduler.observe("same prompt")).toBe(true);
  expect(scheduler.observe("same prompt")).toBe(false);
  await Bun.sleep(30);
  expect(written).toEqual(["first input"]);
  expect(scheduler.completed).toBe(0);
  expect(scheduler.observe("same prompt")).toBe(false);

  writeAcks[0]!();
  await Bun.sleep(0);
  expect(scheduler.completed).toBe(1);
  expect(scheduler.observe("same prompt")).toBe(true);
  await Bun.sleep(30);
  expect(written).toEqual(["first input", "second input"]);
  expect(scheduler.completed).toBe(1);

  writeAcks[1]!();
  await Bun.sleep(0);
  expect(scheduler.completed).toBe(2);
  scheduler.cancel();
});

test("dialogue binds an apply command to the plan ID observed in native output", async () => {
  const written: string[] = [];
  const scheduler = createDialogueScheduler([
    { when: /plan ([a-z0-9-]+) created/i, text: match => `/omniroute-admin apply ${match[1]}\n`, afterMs: 0 },
  ], async (_step, _index, text) => { written.push(text); });
  expect(scheduler.observe("plan fixture-a1b2 created")).toBe(true);
  await Bun.sleep(5);
  expect(written).toEqual(["/omniroute-admin apply fixture-a1b2\n"]);
  expect(scheduler.completed).toBe(1);
  scheduler.cancel();
});

test("second plan ignores an earlier plan redrawn while DELETE is in progress", async () => {
  const first = "p-c40ad3639870797d319ff390f393793d";
  const second = "p-36424723bc1f1958ef6ce4cc9efb4dab";
  const written: string[] = [];
  const scheduler = createDialogueScheduler([
    { when: () => nativeAdminNewPlanPattern(first), text: match => `/omniroute-admin apply ${match[1]}\n`, afterMs: 0 },
  ], async (_step, _index, value) => { written.push(value); });

  expect(scheduler.observe(`administration outcome is unknown; reconcile before retrying (${first})\nplan ${first} created`)).toBe(false);
  expect(scheduler.observe(`\nplan ${first} created`)).toBe(false);
  expect(scheduler.observe(`\nplan ${second} created`)).toBe(true);
  await Bun.sleep(5);
  expect(written).toEqual([`/omniroute-admin apply ${second}\n`]);
  expect(scheduler.completed).toBe(1);
  scheduler.cancel();
});

test("final native read selector waits for the cleaned mapping list", () => {
  expect(nativeAdminEmptyMappingReadPattern.test('read result for GET /api/model-combo-mappings: {"mappings":[],"total":0}')).toBe(true);
  expect(nativeAdminEmptyMappingReadPattern.test('read result for GET /api/model-combo-mappings: {"mappings":[{"id":"x"}],"total":1}')).toBe(false);
});

test("native mapping read captures the ID from the displayed runtime row", () => {
  const result = 'read result for GET /api/model-combo-mappings: {"mappings":[{"id":"created-runtime-id","pattern":"fixture-native-admin-model"}],"total":1}';
  expect(nativeAdminMappingReadPattern.exec(result)?.[1]).toBe("created-runtime-id");
  expect(nativeAdminMappingReadPattern.test('read result for GET /api/model-combo-mappings: {"mappings":[],"total":0}')).toBe(false);
  expect(nativeAdminMappingReadPattern.test('read result for GET /api/model-combo-mappings: {"mappings":[{"id":"wrong","pattern":"other"},{"pattern":"fixture-native-admin-model"}],"total":2}')).toBe(false);
});

test("mapping fixture loses acknowledgements only after state changes and normally returns 201", async () => {
  const fixture = await startFixtureServer();
  const path = "/api/model-combo-mappings";
  const body = { pattern: "fixture-native-admin-model", comboId: "fixture-native-combo", priority: 1, enabled: true, description: "Native administration smoke" };
  const headers = { authorization: "Bearer fixture-only-admin-key", "content-type": "application/json" };
  const create = () => fetch(`${fixture.url}${path}`, { method: "POST", headers, body: JSON.stringify(body) });
  const remove = (id: string) => fetch(`${fixture.url}${path}/${id}`, { method: "DELETE", headers });
  const registry = getOperationRegistry();
  const errors: unknown[] = [];
  const executor = createAdminExecutor({
    registry,
    readTarget: async context => {
      const adapter = registry.require(context.readOperation.operationId);
      const input = adapter.validate(mapRelationInput(context.relation.inputs, context.payload));
      assertSafetyReadRequest(context.readCompleteness, adapter.descriptor, input);
      const response = await invokeJsonAdapter({ descriptor: { ...adapter.descriptor, adapterId: adapter.adapterId }, endpoint: context.auth.endpoint,
        ...(context.auth.credential === undefined ? {} : { credential: context.auth.credential }), resolvedPath: adapter.buildPath(input), queryParameters: adapter.buildQuery(input) });
      assertSafetyReadResponse(context.readCompleteness, adapter.descriptor, response.data);
      const snapshot = projectRelationSnapshot(context.relation, response.data, context.payload);
      return { snapshot, digest: createHash("sha256").update(canonicalizeJson(snapshot)).digest("hex") };
    },
    dispatch: async (request, context) => {
      const adapter = registry.require(request.operationId);
      expect(context.retryAllowed).toBe(false);
      expect(context.maxAttempts).toBe(1);
      try {
        const response = await invokeJsonAdapter({ descriptor: { ...adapter.descriptor, adapterId: adapter.adapterId }, endpoint: context.auth.endpoint,
          ...(context.auth.credential === undefined ? {} : { credential: context.auth.credential }), resolvedPath: request.path, queryParameters: request.queryParameters,
          ...(request.body === undefined ? {} : { body: request.body }) });
        return { kind: "response", status: response.status, body: response.data };
      } catch (error) {
        errors.push(error);
        throw Object.assign(new Error("operation outcome could not be observed"), { code: "network-lost-response", uncertain: true });
      }
    },
  });
  executor.bindCredential({ profileId: "omniroute", endpoint: fixture.url, apiKey: "fixture-only-admin-key" });
  const dispatch = async (method: "POST" | "DELETE", id?: string) => {
    const plan = await executor.plan(`${method} ${path}${id ? "/{id}" : ""}`, method === "POST" ? { body } : { path: { id } });
    const result = await executor.apply(plan.planId, { confirmed: true });
    expect(result).toMatchObject({ status: "unknown", plan: { state: "unknown" }, error: { code: "uncertain-outcome" } });
    await expect(executor.apply(plan.planId, { confirmed: true })).rejects.toMatchObject({ code: "plan-already-applied" });
  };
  const list = async () => (await fetch(`${fixture.url}${path}`, { headers })).json() as Promise<{ mappings: Array<{ id: string }>; total: number }>;
  try {
    expect(await list()).toEqual({ mappings: [], total: 0 });
    const normal = await create();
    expect(normal.status).toBe(201);
    const created = await normal.json() as { mapping: { id: string } };
    expect((await remove(created.mapping.id)).status).toBe(200);
    const mutationStart = fixture.requests.length;
    fixture.setMappingAcknowledgementLoss(true);
    await dispatch("POST");
    const afterCreate = await list();
    expect(afterCreate.total).toBe(1);
    expect(afterCreate.mappings[0]?.id).toBe(created.mapping.id);
    const item = await fetch(`${fixture.url}${path}/${created.mapping.id}`, { headers });
    expect(item.status).toBe(200);
    expect(await item.json()).toEqual({ mapping: created.mapping });
    expect(afterCreate.mappings[0]).toEqual(created.mapping);
    await dispatch("DELETE", created.mapping.id);
    expect(await list()).toEqual({ mappings: [], total: 0 });
    expect(fixture.requests.slice(mutationStart).filter(request => request.method === "POST" || request.method === "DELETE").map(request => request.method)).toEqual(["POST", "DELETE"]);
    expect(errors).toHaveLength(2);
    expect(errors.every(error => error instanceof Error && "code" in error && error.code === "request_failed" && error.message === "response was not valid JSON")).toBe(true);
    const lost = fixture.requests.filter(request => request.acknowledgementLostAfterMutation);
    expect(lost.map(request => request.method)).toEqual(["POST", "DELETE"]);
    expect(lost[0]?.body).toEqual(body);
    expect(lost[1]?.body).toBeUndefined();
    expect(lost.map(request => request.status)).toEqual([201, 200]);
    expect(lost.every(request => request.completedAt !== undefined && request.closedAt !== undefined && request.incompleteAcknowledgementBody === true)).toBe(true);
  } finally {
    executor.shutdown();
    await fixture.close();
  }
});

test("native apply confirmation matches the visible question and selected Yes after a long preview scrolls the title away", () => {
  const question = "Confirm this exact target, side effect, and irreversible consequence?";
  const modal = `│ ${question} │\r\r\n│  ❯ Yes  │\r\r\n│    No   │`;
  expect(nativeAdminApplyConfirmationPattern.test(modal)).toBe(true);
  expect(nativeAdminApplyConfirmationPattern.test(`╭─ Apply administration plan ─╮\n│  ❯ Yes  │\n│    No   │`)).toBe(false);
  expect(nativeAdminApplyConfirmationPattern.test(modal.replace("❯ Yes", "❯ No"))).toBe(false);
  expect(nativeAdminApplyConfirmationPattern.test(modal.replace("│    No", "│    Cancel"))).toBe(false);
  expect(nativeAdminApplyConfirmationPattern.test(`Enable OmniRoute administration\n│  ❯ Yes  │\n│    No   │`)).toBe(false);
});

test("native mutation dialogue advances only on an unknown outcome warning", () => {
  expect(nativeAdminUnknownOutcomePattern.test("administration outcome is unknown; reconcile before retrying (fixture-a1b2)"))
    .toBe(true);
  expect(nativeAdminUnknownOutcomePattern.test("administration plan applied: fixture-a1b2"))
    .toBe(false);
  expect(nativeAdminUnknownOutcomePattern.test("administration plan was not applied (fixture-a1b2)"))
    .toBe(false);
});

test("native administration warnings belong to both distinct plans despite terminal redraws", () => {
  const first = "p-first";
  const second = "p-second";
  const warning = (id: string) => `administration outcome is unknown; reconcile before retrying (${id})`;
  expect(hasNativeUnknownOutcomes([warning(first), warning(first), warning(first)].join("\n"), [first, second]))
    .toBe(false);
  expect(hasNativeUnknownOutcomes([warning(first), warning(second), warning(first), warning(second)].join("\n"), [first, second]))
    .toBe(true);
  expect(hasNativeUnknownOutcomes([warning(first), warning(second)].join("\n"), [first, first]))
    .toBe(false);
  expect(hasNativeUnknownOutcomes([warning(first), warning(second), warning("p-other")].join("\n"), [first, second]))
    .toBe(false);
});

test("dynamic native warning matcher ignores a redraw of the first plan", async () => {
  const written: string[] = [];
  let expectedPlan = "p-first";
  const scheduler = createDialogueScheduler([
    { when: () => new RegExp(`reconcile before retrying \\(${expectedPlan}\\)`), text: "next", afterMs: 0 },
    { when: () => new RegExp(`reconcile before retrying \\(${expectedPlan}\\)`), text: "done", afterMs: 0 },
  ], async (_step, _index, value) => { written.push(value); });
  expect(scheduler.observe("reconcile before retrying (p-first)")).toBe(true);
  await Bun.sleep(5);
  expectedPlan = "p-second";
  expect(scheduler.observe("reconcile before retrying (p-first)")).toBe(false);
  expect(scheduler.observe("reconcile before retrying (p-second)")).toBe(true);
  await Bun.sleep(5);
  expect(written).toEqual(["next", "done"]);
  scheduler.cancel();
});

test("research provider overlay changes only three verified disposable installed sources", async () => {
  const directory = await mkdtemp(join(tmpdir(), "research-provider-overlay-"));
  const files = ["src/index.ts", "src/config.ts", "src/private-path.ts"];
  const originals = await Promise.all(files.map(file => readFile(join(import.meta.dir, "..", file))));
  const patch = join(import.meta.dir, "../scripts/windows-research-provider-overlay.patch");
  const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
  try {
    await mkdir(join(directory, "src"));
    for (const [index, file] of files.entries()) await writeFile(join(directory, file), originals[index]!);
    await writeFile(join(directory, "untouched.txt"), "preserve");
    const result = await applyWindowsResearchOverlay(directory, patch);
    expect(result).toMatchObject({ researchOnly: true, archiveStillVerifiedAfterOverlay: false, patchSha256: hash(await readFile(patch)) });
    const entries = result.files as Array<{ file: string; originalSha256: string; resultingSha256: string }>;
    expect(entries.map(entry => entry.file)).toEqual(files);
    for (const [index, file] of files.entries()) {
      const modified = await readFile(join(directory, file));
      expect(entries[index]!.originalSha256).toBe(hash(originals[index]!));
      expect(entries[index]!.resultingSha256).toBe(hash(modified));
      expect(modified).not.toEqual(originals[index]!);
      expect(await readFile(join(import.meta.dir, "..", file))).toEqual(originals[index]!);
    }
    const instrumented = await readFile(join(directory, "src/index.ts"), "utf8");
    expect(instrumented).toContain('pi.on("session_start", async (_event, ctx) => {\n\t\tresearchStartup(19);');
    expect(instrumented).toContain('researchStartup(28);\n\t\t\tconst flight = updateConfig');
    expect(instrumented).toContain('() => { researchStartup(29); }');
    expect(instrumented).toContain('error => {\n\t\t\t\t\tresearchStartup(40);');
    const loginStart = instrumented.indexOf("login: async callbacks => {");
    const loginEnd = instrumented.indexOf("\n\t\t},\n\t};", loginStart);
    expect(loginStart).toBeGreaterThanOrEqual(0);
    expect(loginEnd).toBeGreaterThan(loginStart);
    const loginExpression = instrumented.slice(loginStart + "login: ".length, loginEnd + "\n\t\t}".length);
    const compiled = new Bun.Transpiler({ loader: "ts" }).transformSync(`const run = ${loginExpression};`);
    const state = globalThis as typeof globalThis & { [key: symbol]: unknown };
    const setupKey = Symbol.for("cruxomni.windowsResearch.setup.v1");
    for (const reject of [false, true]) {
      const { promise: gate, resolve: settle } = Promise.withResolvers<void>();
      const observed: boolean[] = [];
      const failure = new Error("login failed");
      const nativeLogin = { login: async () => {
        observed.push(state[setupKey] === true); // pre-prompt configuration load
        await gate;
        observed.push(state[setupKey] === true); // persistence
        observed.push(state[setupKey] === true); // activation refresh
        if (reject) throw failure;
        return "complete";
      } };
      const run = new Function("nativeLogin", "settleInvitation", "researchStartup", `${compiled}\nreturn run;`)(
        nativeLogin, async () => undefined, () => undefined,
      ) as (callbacks: object) => Promise<string>;
      const pending = run({});
      await Promise.resolve();
      expect(state[setupKey]).toBe(true);
      settle();
      if (reject) await expect(pending).rejects.toBe(failure);
      else await expect(pending).resolves.toBe("complete");
      expect(observed).toEqual([true, true, true]);
      expect(state[setupKey]).toBe(false);
    }
    delete state[setupKey];
    const privatePath = await readFile(join(directory, "src/private-path.ts"), "utf8");
    for (const marker of [80, 81, 82, 83, 84, 85]) expect(privatePath).toContain(`researchMarker(${marker}, invocation)`);
    expect(privatePath).toContain("const invocation = ++researchInvocation;");
    expect(await readFile(join(directory, "untouched.txt"), "utf8")).toBe("preserve");
    for (const [index, file] of files.entries()) await writeFile(join(directory, file), originals[index]!);
    for (const [index, file] of files.entries()) {
      await writeFile(join(directory, file), "drift");
      await expect(applyWindowsResearchOverlay(directory, patch)).rejects.toThrow("original source mismatch");
      expect(await readFile(join(directory, file), "utf8")).toBe("drift");
      await writeFile(join(directory, file), originals[index]!);
    }
    const invalid = join(directory, "invalid.patch");
    await writeFile(invalid, `${await readFile(patch, "utf8")}--- a/untouched.txt\n+++ b/untouched.txt\n`);
    await expect(applyWindowsResearchOverlay(directory, invalid)).rejects.toThrow("file allowlist mismatch");
    await writeFile(invalid, `${await readFile(patch, "utf8")}\n`);
    await expect(applyWindowsResearchOverlay(directory, invalid)).rejects.toThrow("patch digest mismatch");
    for (const [index, file] of files.entries()) expect(await readFile(join(directory, file))).toEqual(originals[index]!);
    expect(await readFile(join(directory, "untouched.txt"), "utf8")).toBe("preserve");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("research ACL events correlate invocations and use the sample's monotonic clock", async () => {
  const directory = await mkdtemp(join(tmpdir(), "research-trace-timing-"));
  const key = Symbol.for("cruxomni.windowsResearch.trace.v1");
  const state = globalThis as typeof globalThis & { [key: symbol]: unknown };
  const previousSink = state[key];
  const previousEnabled = process.env.OMP_RESEARCH_INPUT_TRACE;
  try {
    const patch = await readFile(join(import.meta.dir, "../scripts/windows-research-input-instrumentation.patch"), "utf8");
    const section = patch.split("+++ b/packages/tui/src/research-trace.ts\n")[1]?.split("--- a/packages/tui/src/terminal.ts\n")[0];
    if (!section) throw new Error("research trace patch section missing");
    const lines = section.trimEnd().split("\n");
    expect(lines.shift()).toBe("@@ -0,0 +1,63 @@");
    expect(lines.every(line => line.startsWith("+"))).toBe(true);
    const modulePath = join(directory, "research-trace.ts");
    await writeFile(modulePath, lines.map(line => line.slice(1)).join("\n"));
    process.env.OMP_RESEARCH_INPUT_TRACE = "1";
    // The module is generated from the patch at a temporary runtime path.
    const trace = await import(modulePath);
    const sink = state[key] as (marker: unknown, invocation?: unknown) => void;
    sink(80, 1);
    sink(81, 1);
    sink(80, 2);
    sink(83, 2);
    sink(80, 257);
    sink(80, "2");
    sink(86, 2);
    const first = trace.researchRead(0);
    expect(first.available).toBe(true);
    expect(first.events.map((event: { a: number; id: number }) => [event.a, event.id])).toEqual([[80, 1], [81, 1], [80, 2], [83, 2], [86, 0]]);
    const elapsed = (event: { b: number; c: number; d: number }) => event.b * 65536 + event.c * 256 + event.d;
    const times = first.events.map(elapsed);
    expect(times[1]).toBeGreaterThanOrEqual(times[0]);
    expect(times).toEqual([...times].sort((a: number, b: number) => a - b));
    expect(first.overflow).toBe(false);
    const second = trace.researchRead(first.cursor);
    expect(second.events.map((event: { a: number }) => event.a)).toEqual([86]);
    expect(elapsed(second.events[0])).toBeGreaterThanOrEqual(times[4]);
  } finally {
    if (previousEnabled === undefined) delete process.env.OMP_RESEARCH_INPUT_TRACE;
    else process.env.OMP_RESEARCH_INPUT_TRACE = previousEnabled;
    if (previousSink === undefined) delete state[key];
    else state[key] = previousSink;
    await rm(directory, { recursive: true, force: true });
  }
});


test("Windows admin frame binds the painted selector and reviewed fixture plan", () => {
  const endpoint = "http://127.0.0.1:32123";
  const make = (kind: "enable" | "post" | "delete") => {
    const enable = kind === "enable";
    const title = enable ? "Enable OmniRoute administration" : "Apply administration plan";
    const question = enable ? title : "Confirm this exact target, side effect, and irreversible consequence?";
    const operation = kind === "post" ? "POST /api/model-combo-mappings" : "DELETE /api/model-combo-mappings/{id}";
    const plan = { digest: "a".repeat(64), operation, method: kind === "post" ? "POST" : "DELETE", path: kind === "post" ? "/api/model-combo-mappings" : "/api/model-combo-mappings/{id}", resolvedPath: kind === "post" ? "/api/model-combo-mappings" : "/api/model-combo-mappings/row-1", change: kind === "post" ? { body: { pattern: "fixture" } } : { path: { id: "row-1" } } };
    const detail = enable ? `Exact endpoint: ${endpoint}\nPersist non-secret adminEnabled for this profile?` : `${JSON.stringify({ target: { endpoint }, operation: plan.operation, method: plan.method, path: plan.path, resolvedPath: plan.resolvedPath, planDigest: plan.digest, change: plan.change }, null, 2)}\n\n${question}`;
    const picker = { k: "picker", p: { title, subtitle: detail, items: [{ id: "0", label: "Yes" }, { id: "1", label: "No" }], selected: "0" } };
    return { text: { ok: true, lines: [question, "│ ❯ Yes │", "│   No  │"] }, doc: { ok: true, doc: { main: [], dock: [picker], layer: [] } }, picker, expected: { endpoint, plan } };
  };
  const enable = make("enable");
  expect(nativeAdminFrameObservation(enable.text, enable.doc, 1, enable.expected)?.accepted).toBe(true);
  expect(nativeAdminFrameObservation(enable.text, enable.doc, 0, enable.expected)).toBeUndefined();
  expect(nativeAdminFrameObservation(enable.text, enable.doc, 1, { endpoint: "http://wrong" })?.accepted).toBe(false);
  expect(nativeAdminFrameObservation({ ok: true, lines: [enable.text.lines[0], "│ Yes │", "│ ❯ No │"] }, enable.doc, 1, enable.expected)?.accepted).toBe(false);
  expect(nativeAdminFrameObservation({ ok: true, lines: [enable.text.lines[0], "│ Yes │", "│ No │"] }, enable.doc, 1, enable.expected)?.accepted).toBe(false);
  enable.picker.p.selected = "1";
  expect(nativeAdminFrameObservation(enable.text, enable.doc, 1, enable.expected)?.accepted).toBe(false);
  expect(JSON.stringify(nativeAdminFrameObservation(enable.text, enable.doc, 1, enable.expected))).not.toContain(endpoint);
  const post = make("post");
  const del = make("delete");
  expect(nativeAdminFrameObservation(post.text, post.doc, 8, post.expected)?.accepted).toBe(true);
  expect(nativeAdminFrameObservation(del.text, del.doc, 15, del.expected)?.accepted).toBe(true);
  for (const plan of [ { ...post.expected.plan, digest: "b".repeat(64) }, { ...post.expected.plan, change: { body: { pattern: "other" } } }, { ...post.expected.plan, resolvedPath: "/other" } ])
    expect(nativeAdminFrameObservation(post.text, post.doc, 8, { endpoint, plan })?.accepted).toBe(false);
  expect(nativeAdminFrameObservation(del.text, del.doc, 15, { endpoint, plan: { ...del.expected.plan, resolvedPath: "/api/model-combo-mappings/row-2" } })?.accepted).toBe(false);
  expect(nativeAdminFrameObservation(post.text, post.doc, 15, post.expected)?.accepted).toBe(false);
  expect(nativeAdminFrameObservation(post.text, { ok: true, doc: { main: [], dock: [post.picker, post.picker], layer: [] } }, 8, post.expected)?.accepted).toBe(false);
});


test("Windows plan review binds presented IDs, live input and the actual warning preview", () => {
  const first = `p-${"a".repeat(32)}`, second = `p-${"b".repeat(32)}`;
  const history = (lines: string[]) => ({ ok: true, lines });
  expect(nativeAdminPlanIdObservation(history([`plan ${first} created`])).id).toBe(first);
  expect(nativeAdminPlanIdObservation(history([`plan ${first} created`]), first).id).toBeUndefined();
  expect(nativeAdminPlanIdObservation(history([`plan ${first} created`, `plan ${second} created`]), first).id).toBe(second);
  expect(nativeAdminPlanIdObservation(history([`plan ${first} created`, `plan ${second} created`])).id).toBeUndefined();
  const endpoint = "http://fixture.invalid", title = `Type APPLY to confirm plan ${first}`;
  const candidate = { operation: "POST /api/model-combo-mappings", method: "POST", path: "/api/model-combo-mappings", resolvedPath: "/api/model-combo-mappings", change: { path: {}, query: {}, body: { pattern: "fixture" } } };
  const preview = { target: { endpoint }, ...candidate, planDigest: "c".repeat(64), privateExtra: "private-example" };
  const notice = `Exact administration target and redacted change: ${JSON.stringify(preview)} This preview will be re-read for drift before dispatch.`;
  const warning = { k: "row", p: { role: "omp.notice.warning" }, c: [{ k: "text", p: { spans: [{ t: notice }] } }] };
  const input = { k: "col", p: { role: "omp.overlay.hook-input" }, c: [{ k: "text", p: { role: "omp.hook-input.title", spans: [{ t: title }] } }, { k: "input", p: {} }] };
  const doc = { ok: true, doc: { main: [warning], dock: [input], layer: [] } };
  const frame = history([title]);
  const shown = history([notice]);
  const expected = { endpoint, candidate };
  const result = nativeAdminPreviewObservation(frame, shown, doc, first, expected);
  expect(result.plan?.digest).toBe("c".repeat(64));
  expect(JSON.stringify(result.flags)).not.toContain("private-example");
  expect(nativeAdminPreviewObservation(frame, shown, doc, second, expected).plan).toBeUndefined();
  expect(nativeAdminPreviewObservation(frame, history([]), doc, first, expected).plan).toBeUndefined();
  expect(nativeAdminPreviewObservation(frame, shown, doc, first, { ...expected, endpoint: "wrong" }).plan).toBeUndefined();
  expect(nativeAdminPreviewObservation(frame, shown, doc, first, { ...expected, candidate: { ...candidate, change: { body: { pattern: "other" } } } }).plan).toBeUndefined();
  expect(nativeAdminPreviewObservation(frame, shown, { ok: true, doc: { main: [warning], dock: [], layer: [] } }, first, expected).plan).toBeUndefined();
  const deleteCandidate = { operation: "DELETE /api/model-combo-mappings/{id}", method: "DELETE", path: "/api/model-combo-mappings/{id}", resolvedPath: "/api/model-combo-mappings/row-one", change: { path: { id: "row-one" }, query: {} } };
  const deleteTitle = `Type APPLY to confirm plan ${second}`;
  const deleteNotice = `Exact administration target and redacted change: ${JSON.stringify({ target: { endpoint }, ...deleteCandidate, planDigest: "d".repeat(64) })} This preview will be re-read for drift before dispatch.`;
  const deleteDoc = { ok: true, doc: { main: [{ k: "row", p: { role: "omp.notice.warning" }, c: [{ k: "text", p: { spans: [{ t: deleteNotice }] } }] }], dock: [{ k: "col", p: { role: "omp.overlay.hook-input" }, c: [{ k: "text", p: { role: "omp.hook-input.title", spans: [{ t: deleteTitle }] } }, { k: "input" }] }], layer: [] } };
  const deleteFrame = history([deleteTitle]);
  expect(nativeAdminPreviewObservation(deleteFrame, history([deleteNotice]), deleteDoc, second, { endpoint, candidate: deleteCandidate }).plan?.digest).toBe("d".repeat(64));
  expect(nativeAdminPreviewObservation(deleteFrame, history([deleteNotice]), deleteDoc, second, { endpoint, candidate: { ...deleteCandidate, resolvedPath: "/api/model-combo-mappings/row-two" } }).plan).toBeUndefined();
  expect(nativeAdminPreviewObservation(deleteFrame, shown, doc, second, { endpoint, candidate: deleteCandidate }).plan).toBeUndefined();
});
