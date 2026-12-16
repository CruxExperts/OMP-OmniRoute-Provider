import type { ExtensionContext } from "@oh-my-pi/pi-coding-agent";
import { flagFields, type CatalogProjection } from "./catalog.ts";
import type { DiscoveryManager } from "./health.ts";
import { actionNames, RUNTIME_ACTIONS, type RuntimeAction } from "./runtime-actions.ts";
import { resultDirectory, saveResults } from "./runtime-files.ts";
import { executeRuntime, type RuntimeInput } from "./runtime-inference.ts";
import { promptRuntimeInput } from "./runtime-input.ts";
import { runtimeListing, usageReadout } from "./runtime-listings.ts";
import { TransportError } from "./transport.ts";

const flags = Object.keys(flagFields) as (keyof typeof flagFields)[];
const cancelled = (): never => { throw new TransportError("aborted", "cancelled"); };
function display(raw: string): string {
  return raw.replace(/[\p{Cc}\p{Bidi_Control}\p{Cs}\p{Zl}\p{Zp}]/gu, "?").match(/.{1,70}/gu)?.join("\n") ?? "";
}
function counts(projection: CatalogProjection) {
  const totals = new Map<RuntimeAction, number>();
  let blocked = 0, unknown = 0;
  for (const info of projection.capabilities.values()) {
    for (const action of info.actions) totals.set(action, (totals.get(action) ?? 0) + 1);
    if (info.blocked) blocked++;
    for (const key of flags) if (info.flags[key] === undefined) unknown++;
  }
  const labels = actionNames.map(action => {
    const source = RUNTIME_ACTIONS[action].eligibility;
    const count = totals.get(action) ?? 0;
    return `${action}: ${source === "service" ? "gateway service — availability unknown" : source === "listing" ? `${count} declared; check on demand` : count}`;
  });
  return { labels, blocked, unknown };
}

async function pick(ctx: ExtensionContext, items: Iterable<string>, signal: AbortSignal, credential: string | undefined, automatic = false): Promise<string | undefined> {
  let ids = [...items].filter(id => !credential || !id.includes(credential)).sort();
  if (ids.length > 50) {
    const filter = await ctx.ui.input("Filter model IDs (blank for all)", undefined, { signal });
    if (filter === undefined || signal.aborted) return;
    ids = ids.filter(id => id.includes(filter));
  }
  if (automatic) ids.unshift("");
  if (!ids.length) { ctx.ui.notify("no_compatible_model; try /omniroute refresh", "warning"); return; }
  let offset = 0;
  while (!signal.aborted) {
    const page = ids.slice(offset, offset + 50);
    const labels = page.map((id, i) => `${offset + i + 1}. ${id ? [...id].slice(0, 66).join("") + ([...id].length > 66 ? "…" : "") : "Automatic"}`);
    const choices = [...labels];
    if (offset > 0) choices.push("Previous");
    if (offset + 50 < ids.length) choices.push("Next");
    const selected = await ctx.ui.select("Select model", choices, { signal });
    if (!selected || !choices.includes(selected) || signal.aborted) return;
    if (selected === "Previous") offset -= 50;
    else if (selected === "Next") offset += 50;
    else return page[labels.indexOf(selected)];
  }
}

export async function showCapabilities(ctx: ExtensionContext, id: string, projection: CatalogProjection | undefined, stale: boolean, signal: AbortSignal, credential?: string) {
  const report = (text: string) => ctx.hasUI ? ctx.ui.notify(text, "info") : process.stderr.write(`${text}\n`);
  if (!projection) { report(id ? "model_not_in_live_catalog" : "Catalog unavailable; try /omniroute refresh"); return; }
  const freshness = stale ? "stale" : "fresh";
  if (!id) {
    const { labels, blocked, unknown } = counts(projection);
    report([`${freshness}; chat=${projection.models.length}; blocked=${blocked}; unknown flags=${unknown}`, ...labels].join("\n"));
    if (!ctx.hasUI || ctx.mode !== "tui" || !projection.rows.size) return;
    const selected = await pick(ctx, projection.rows.keys(), signal, credential);
    if (!selected || signal.aborted) return;
    id = selected;
  }
  const info = projection.capabilities.get(id);
  if (!info) { report("model_not_in_live_catalog"); return; }
  const row = info.chat;
  const codes = projection.diagnostics.filter(d => d.modelId === id).map(d => d.code);
  const limit = (value: number | undefined, code: string) => `${value ?? "unknown"}${codes.includes(code) ? " (default)" : ""}`;
  report([`${freshness}; chat API: ${row?.api ?? "none"}`, `OMP inputs: ${row?.input?.join(", ") ?? "none"}`,
    `Reported input: ${info.input.join(", ") || "unknown"}`, `Reported output: ${info.output.join(", ") || "unknown"}`,
    ...flags.map(key => `${key}: ${info.flags[key] === undefined ? "unknown" : info.flags[key] ? "yes" : "no"}`),
    `Efforts: ${row?.thinking?.efforts.join(", ") ?? "unknown"}`,
    `Context: ${limit(row?.contextWindow, "context_limit_unverified")}; output: ${limit(row?.maxTokens, "output_limit_unverified")}`,
    `Commands: ${info.actions.join(", ") || "none"}`, `Pricing: ${projection.pricing.get(id)?.state ?? "unknown"}`,
    `Diagnostics: ${codes.join(", ") || "none"}`].map(display).join("\n"));
}

function confirmation(input: RuntimeInput, endpoint: string, output: string, credential: string) {
  const selection = "model" in input ? input.model : "provider" in input && input.provider ? input.provider : "gateway service (automatic)";
  const quantity = input.action === "embed" && Array.isArray(input.input) ? input.input.length : input.action === "rerank" ? input.documents.length : 1;
  return [`Operation: ${input.action}`, `Selection: ${selection}`, `Gateway: ${new URL(endpoint).origin}`, `Quantity: ${quantity}`,
    ...("upload" in input ? [`Upload: ${input.upload.name} (${input.upload.data.byteLength} bytes)`] : []),
    `Output: ${output}`, "May incur charges. Send once?"].map(line => display(credential ? line.replaceAll(credential, "[redacted]") : line)).join("\n");
}

function failure(error: unknown, aborted: boolean): string {
  if (aborted || error instanceof TransportError && error.code === "aborted") return "cancelled";
  if (!(error instanceof TransportError)) return "request failed";
  switch (error.status) {
    case 401: return "key rejected";
    case 403: return "access denied";
    case 404: case 405: return "operation unavailable";
    case 429: return "rate limited";
  }
  switch (error.code) {
    case "timeout": case "budget-exhausted": return "request timed out";
    case "payload-too-large": return "size limit exceeded";
    case "depth-limit": case "invalid-json": return "invalid result";
    default: return error.status ? `request failed (HTTP ${error.status})` : "request failed";
  }
}

async function transfer<T>(ctx: ExtensionContext, signal: AbortSignal, operation: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const dialog = new AbortController();
  const cancel = new AbortController();
  const request = AbortSignal.any([signal, cancel.signal]);
  const close = () => { if (!dialog.signal.aborted) cancel.abort(); };
  const pending = ctx.ui.select("OmniRoute request in progress", ["Cancel request"], {
    signal: AbortSignal.any([signal, dialog.signal]),
  }).then(close, close);
  try {
    await Promise.resolve();
    if (request.aborted) return cancelled();
    const result = await operation(request);
    if (request.aborted) return cancelled();
    return result;
  } catch (error) {
    if (request.aborted) return cancelled();
    throw error;
  } finally {
    dialog.abort();
    await pending;
  }
}

export async function runRuntimeCommand(ctx: ExtensionContext, args: string, manager: DiscoveryManager, signal: AbortSignal, authorized: () => boolean): Promise<void> {
  if (!ctx.hasUI || ctx.mode !== "tui") return;
  const binding = manager.currentBinding;
  const snapshot = manager.currentResult?.projection;
  if (!binding || !snapshot || signal.aborted) return;
  const { endpoint, credential } = binding;
  const [verb, arg] = args.split(/\s+/);
  const retired = new AbortController();
  const active = AbortSignal.any([signal, retired.signal]);
  const valid = () => authorized() && manager.currentBinding === binding && manager.currentResult?.projection.rows === snapshot.rows &&
    !manager.status.stale && (manager.status.state === "ready" || manager.status.state === "no-models");
  const unsubscribe = manager.addListener(() => { if (!valid()) retired.abort(); });
  const check = () => { if (!valid() || active.aborted) cancelled(); };
  let dispatched = false;
  try {
    check();
    if (verb === "usage") {
      const report = await transfer(ctx, active, request => { check(); return usageReadout(arg ?? "30d", endpoint, credential, request); });
      check(); ctx.ui.notify(report, "info"); return;
    }
    if (verb !== "run") return;
    let action = actionNames.find(item => item === arg);
    if (!arg) {
      const { labels } = counts(snapshot);
      const selected = await ctx.ui.select("OmniRoute action", labels, { signal: active });
      check();
      action = actionNames[labels.indexOf(selected ?? "")];
    }
    if (!action) return cancelled();
    let model = "";
    let row: Record<string, unknown> = {};
    const modelBound = RUNTIME_ACTIONS[action].eligibility === "model";
    if (action === "search" || action === "upscale" || action === "decide") {
      const choices = await runtimeListing(action, snapshot, endpoint, credential, active);
      check();
      const selected = await pick(ctx, choices.keys(), active, credential, action === "search");
      if (selected === undefined) return;
      model = selected; row = choices.get(model) ?? {};
    } else if (modelBound) {
      const eligible = [...snapshot.capabilities].filter(([, info]) => info.actions.includes(action)).map(([id]) => id);
      const selected = await pick(ctx, eligible, active, credential);
      if (!selected) return;
      model = selected; row = snapshot.rows.get(model)!;
    }
    function authorize() {
      check();
      if (modelBound && !manager.getCapabilities(model)?.actions.includes(action!)) cancelled();
    }
    authorize();
    const input = await promptRuntimeInput(ctx, active, action, model, row, manager.getModelApi(model), credential);
    authorize();
    const directory = action === "tokens" ? "terminal only" : resultDirectory();
    const confirmed = await ctx.ui.confirm("Confirm OmniRoute request", confirmation(input, endpoint, directory, credential), { signal: active });
    authorize();
    if (confirmed !== true) return cancelled();
    const result = await transfer(ctx, active, request => {
      authorize();
      dispatched = true;
      return executeRuntime(input, endpoint, credential, request);
    });
    authorize();
    dispatched = false;
    if (result.files.length) await saveResults(directory, result.files, active);
    authorize();
    ctx.ui.notify(result.summary, "info");
    if (result.files.length) await ctx.ui.select(`Private result\n${display(credential ? directory.replaceAll(credential, "[redacted]") : directory)}`, ["Close"], { signal: active });
  } catch (error) {
    const unknown = dispatched && !(error instanceof TransportError && error.status && error.status < 500);
    ctx.ui.notify(failure(error, active.aborted) + (unknown ? ". Outcome unknown; not retried" : ""), "warning");
  } finally { unsubscribe(); }
}
