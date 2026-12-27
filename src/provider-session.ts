import { RUNTIME_ACTIONS } from "./runtime-actions.ts";
import type { ExtensionAPI, ExtensionContext, ProviderConfig } from "@oh-my-pi/pi-coding-agent";
import { registerCustomApi, unregisterCustomApis, type Api } from "@oh-my-pi/pi-ai";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { DISPLAY_NAME, PACKAGE_NAME } from "./identity.ts";
import { OptionalCredentials } from "./credentials.ts";
import { createSetupWizard } from "./setup.ts";
import { clearPendingCandidate, recoverPendingAfterPersistence, recoverPendingInteractively, resolveRuntimeCredential, resolveStartupRuntimeCredential } from "./auth.ts";
import { allowsEnvironmentOptionalCredentials, type PluginConfig, loadConfig, resolveEnvironmentBinding, updateConfig } from "./config.ts";
import type { CatalogProjection } from "./catalog.ts";
import { createDiscovery } from "./discovery.ts";
import { createProviderLogin } from "./provider-login.ts";
import { getCatalogSourceStatus } from "./catalog-sources.ts";
import { DiscoveryManager, type DiscoveryBinding, type HealthSnapshot } from "./health.ts";
import { readSellerPricing, PRICING_WARNING, type SellerPricing } from "./pricing.ts";
import { TransportError } from "./transport.ts";
import { addProviderOwner, isProviderOwner, updateProviderOwner, retireProviderOwner, type ProviderOwner } from "./provider-owners.ts";
import type { AdminRuntime } from "./admin/runtime.ts";
import { createBoundInferenceStream, projectedModel, OMNIROUTE_GUARDED_API, parseReconnectSettings } from "./inference.ts";
import { catalogFailureReason, formatReadiness, type CredentialPresence, type ReadinessIssue } from "./readiness.ts";
import { diagnosticElapsed, windowsDiagnostic } from "./private-path.ts";

const PROVIDER_ID = "omniroute";
const RUNTIME_ENV = "OMP_OMNIROUTE_API_KEY";
const METADATA_ENV = "OMP_OMNIROUTE_METADATA_API_KEY";
const PRICING_ENV = "OMP_OMNIROUTE_PRICING_FILE";

type ContextLike = ExtensionContext;

async function optionalPluginSettings(name: string, cwd: string): Promise<Record<string, unknown>> {
  // Older hosts exposed this internal loader. Newer hosts may remove it;
  // preserve their startup with the documented setting defaults in that case.
  try {
    const path = "@oh-my-pi/pi-coding-agent/extensibility/plugins/loader";
    const loader = await import(path);
    if (typeof loader.getPluginSettings === "function") return await loader.getPluginSettings(name, cwd);
  } catch { /* Optional host capability. */ }
  return {};
}

function safeDetail(error: unknown): string {
	if (error instanceof TransportError) return error.code;
	if (error && typeof error === "object" && "code" in error && typeof error.code === "string" && /^[a-z][a-z0-9_-]*$/.test(error.code)) return error.code;
	return "request_failed";
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}


function endpointRoot(endpoint: string): string {
	return endpoint.replace(/\/+$/, "").replace(/\/v1$/, "");
}



function baseApi(endpoint: string): string {
	return `${endpointRoot(endpoint)}/v1`;
}

function providerConfig(
	oauth: NonNullable<ProviderConfig["oauth"]>,
	endpoint?: string,
	models: NonNullable<ProviderConfig["models"]> = [],
	apiKeyEnvironment?: string,
	streamSimple?: ProviderConfig["streamSimple"],
	api: Api = OMNIROUTE_GUARDED_API,
): ProviderConfig {
	const result: ProviderConfig = { oauth, models };
	if (endpoint) {
		result.baseUrl = baseApi(endpoint);
		result.api = api;
		result.authHeader = true;
		if (apiKeyEnvironment) result.apiKey = apiKeyEnvironment;
		if (streamSimple) result.streamSimple = streamSimple;
	}
	return result;
}

function notify(context: ExtensionContext | undefined, text: string, type: "info" | "warning" | "error" = "info"): void {
	if (!context) return;
	const safe = text.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 2000);
	if (context.hasUI) context.ui.notify(safe, type);
	else process.stderr.write(`${safe}\n`);
}
function envBinding(config: PluginConfig): { endpoint: string; credential: string; generation: number } | undefined {
	const binding = resolveEnvironmentBinding(config);
	if (!binding) return undefined;
	return { endpoint: binding.endpoint, credential: binding.credential.value, generation: binding.generation };
}

async function loadStartupConfig(signal?: AbortSignal): Promise<PluginConfig> {
	const started = performance.now();
	const abortedAtEntry = signal?.aborted ?? false;
	try {
		const result = await loadConfig();
		windowsDiagnostic({ kind: "config", elapsedMs: diagnosticElapsed(started), outcome: "ok", abortedAtEntry });
		return result;
	} catch (error) {
		windowsDiagnostic({ kind: "config", elapsedMs: diagnosticElapsed(started), outcome: "error", abortedAtEntry });
		throw error;
	}
}

export async function createProviderSession(pi: ExtensionAPI) {
	const guardedApi = `${OMNIROUTE_GUARDED_API}-${randomUUID()}` as Api;
	let context: ContextLike | undefined;
	let stopped = false;
	let config: PluginConfig;
	try {
		config = await loadStartupConfig();
	} catch (error) {
		const reason = safeDetail(error);
		const issue = reason === "config-conflict" || reason === "corrupt-config" || reason === "insecure-permissions" ? reason : "config";
		process.stderr.write(`omniroute: ${formatReadiness({ source: "unknown", environmentUrl: false, environmentKey: false, profileConfigured: false, pending: false, recoveryBlocked: false, credential: "unknown", issue, health: { state: "unconfigured", modelCount: 0, rawModelCount: 0, stale: false } })}\n`);
		const diagnosticCommand: Parameters<ExtensionAPI["registerCommand"]>[1] = {
			description: `${DISPLAY_NAME} configuration diagnostics`,
			handler: async (_args, ctx) => notify(ctx, `${DISPLAY_NAME}: configuration blocked (${reason}). Repair the private omniroute/config.json in this OMP profile, then restart. No credentials or requests were sent.`, "warning"),
		};
		return { diagnosticCommand };

	}
	let pricing: SellerPricing | undefined;
	const optionalCredentials = new OptionalCredentials();
	let metadataState = "not configured";
	let pricingCurrent = false;
	let latestProjection: CatalogProjection | undefined;
	let transitionNotifications = true;
	let reconnectSettings = parseReconnectSettings({});
	let pendingCandidateKey: string | undefined;
	let pendingCandidateEndpoint: string | undefined;
	let runtimeEndpoint: string | undefined;
	let runtimeEnvironment = false;
	let providerRegistered = false;
	let lastProviderConfig: ProviderConfig | undefined;
	let registry: object | undefined;
	let owner: ProviderOwner | undefined;
	let publishedProjection: CatalogProjection | undefined;
	let publishedGeneration = -1;
	let catalogTimer: NodeJS.Timeout | undefined;
	let selectionFlight: Promise<void> | undefined;
	let publishedEndpoint: string | undefined;
	let startupSignal: AbortSignal | undefined;
	let startupAborter: AbortController | undefined;
	let bindingSyncFlight: Promise<{ pendingValidated: boolean }> | undefined;
	let recoveryAborter: AbortController | undefined;
	let invitationAborter: AbortController | undefined;
	let invitationFlight: Promise<unknown> | undefined;
	let invitationAllowed = true;
	const settleInvitation = async (): Promise<void> => {
		invitationAllowed = false;
		const flight = invitationFlight;
		if (!flight) return;
		invitationAborter?.abort();
		const timeout = Promise.withResolvers<false>();
		const timer = setTimeout(() => timeout.resolve(false), 2_000);
		try {
			const result = await Promise.race([flight.then(() => true), timeout.promise]);
			if (!result) throw Object.assign(new Error("invitation preference transaction is still settling"), { code: "config-unavailable" });
		} finally { clearTimeout(timer); }
	};
	let recoveryBlocked = false;
	let recoveryEpoch = 0;
	let runtimeController: AbortController | undefined;
	let credentialRevision = 0;
	let credentialPresence: CredentialPresence = "unknown";
	let readinessIssue: ReadinessIssue | undefined;
	let pendingFailure: "rejected" | "offline" | "unavailable" | undefined;
	let pendingChecking = false;
	let observedAuthStorage: ContextLike["modelRegistry"]["authStorage"] | undefined;
	let observedNativeKey: string | undefined;
	let unsubscribeCredentials: (() => void) | undefined;
	let lastNotifiedState: HealthSnapshot["state"] | undefined;
	let stalePending = false;
	let manualDiscovery: DiscoveryBinding | undefined;
	const contextWaiters = new Set<(value: ContextLike | undefined) => void>();
	const setContext = (value: ContextLike | undefined): void => {
		context = value;
		for (const receive of contextWaiters) receive(value);
		contextWaiters.clear();
	};
	const metadataContext = (signal: AbortSignal): Promise<ContextLike | undefined> => {
		if (signal.aborted || context) return Promise.resolve(signal.aborted ? undefined : context);
		const { promise, resolve } = Promise.withResolvers<ContextLike | undefined>();
		const receive = (value: ContextLike | undefined): void => {
			signal.removeEventListener("abort", abort);
			contextWaiters.delete(receive);
			resolve(value);
		};
		const abort = (): void => receive(undefined);
		contextWaiters.add(receive);
		signal.addEventListener("abort", abort, { once: true });
		if (signal.aborted) abort();
		return promise;
	};
	const installProvider = (next: ProviderConfig): void => {
		pi.registerProvider(PROVIDER_ID, next);
		// The host clears registrations by extension path when loading another
		// session. Own this callback by instance so that cleanup stays isolated.
		if (next.api && next.streamSimple) registerCustomApi(next.api, next.streamSimple, guardedApi);
	};
	const replaceProvider = (next: ProviderConfig, invalidate = false): void => {
		lastProviderConfig = next;
		if (owner && registry && !updateProviderOwner(registry, owner, next)) return;
		if (!providerRegistered || invalidate) pi.unregisterProvider(PROVIDER_ID);
		installProvider(next);
		providerRegistered = true;
	};

	const onSetupComplete = async (endpoint: string, candidateKey: string): Promise<void> => {
		if (stopped) return;
		recoveryEpoch++;
		recoveryBlocked = false;
		// Activation still requires the native store to contain this candidate;
		// the shared refresh leaves an unpersisted candidate auth-only.
		pendingCandidateEndpoint = endpoint;
		pendingCandidateKey = candidateKey;
		manager.reset();
		await refresh(context, false);
	};
	const oauth = createProviderLogin(settleInvitation, onSetupComplete);

	const loadPricing = async (file: string | undefined): Promise<void> => {
		pricingCurrent = false;
		if (!file) return;
		try {
			pricing = await readSellerPricing(file);
			pricingCurrent = true;
		} catch {
			// Keep the last parsed view for inspection, but never use it for
			// numeric totals while the current file is unavailable.
		}
	};
	const catalogStatus = (): string => {
		const sources = config.catalogSources ?? [];
		if (sources.length === 0) return "disabled";
		const now = Date.now();
		return sources.map(source => {
			const status = getCatalogSourceStatus(source);
			const age = status.fetchedAt === undefined ? "" : `; age=${Math.max(0, Math.floor((now - status.fetchedAt) / 1_000))}s`;
			return `${source}=${status.state}${age}${status.errorCode ? `; detail=${status.errorCode}` : ""}`;
		}).join(", ");
	};
	const discover = createDiscovery({
		config: () => config,
		runtimeEnvironment: () => runtimeEnvironment,
		optionalCredentials,
		startupSignal: () => startupSignal,
		metadataContext,
		stopped: () => stopped,
		settleInvitation,
		manager: () => manager,
		setMetadataState: value => { metadataState = value; },
		setPricing: value => {
			if (value) pricing = value;
			pricingCurrent = value !== undefined;
		},
	});

	const manager = new DiscoveryManager(discover, [snapshot => {
		publishCurrent();
		// Publish immediately, but only announce a retained roster if the next
		// automatic check also fails. A single miss must not announce recovery.
		const previous = lastNotifiedState;
		const manual = manualDiscovery !== undefined && manager.currentBinding === manualDiscovery;
		const retained = snapshot.state === "offline" && snapshot.stale && snapshot.modelCount > 0;
		if (retained && previous === "ready" && !stalePending && !manual) {
			stalePending = true;
			return;
		}
		stalePending = false;
		lastNotifiedState = snapshot.state;
		if (manual || previous === snapshot.state || !transitionNotifications || stopped || snapshot.state === "unconfigured") return;
		if (retained) {
			notify(context, `omniroute: catalog refresh failed (${catalogFailureReason(snapshot.lastError)}); ${snapshot.modelCount} models are stale. Retry /omniroute refresh.`, "warning");
			return;
		}
		if (previous === "offline" && snapshot.state === "ready") {
			notify(context, `omniroute: catalog refreshed; ${snapshot.modelCount} chat models available.`);
			return;
		}
		const kind = snapshot.state === "checking" || snapshot.state === "ready" || snapshot.state === "no-models" ? "info" : snapshot.state === "unauthorized" ? "warning" : "error";
		notify(context, `omniroute: ${readiness(snapshot)}`, kind);
	}]);
	function readiness(health = manager.status): string {
		const environmentUrl = Boolean(process.env.OMP_OMNIROUTE_BASE_URL?.trim());
		const environmentKey = Boolean(process.env.OMP_OMNIROUTE_API_KEY?.trim());
		const source = config.runtimeSource === "native" ? "native" : environmentUrl || environmentKey ? "environment" : "legacy";
		let credential: CredentialPresence = source === "environment" && environmentUrl && environmentKey ? "present" : credentialPresence;
		if (source === "native" && context) {
			try {
				const rows = context.modelRegistry.authStorage.credentials.list(PROVIDER_ID).filter(row => row.provider === PROVIDER_ID);
				credential = rows.length > 1 ? "multiple" : !rows[0] ? "missing" : rows[0].disabledCause !== null || rows[0].credential.type !== "api_key" || !rows[0].credential.key.trim() ? "unsupported" : "present";
			} catch { credential = "unavailable"; }
		}
		return formatReadiness({ source, environmentUrl, environmentKey, profileConfigured: Boolean(config.active), pending: Boolean(config.pending && source !== "environment"), recoveryBlocked, credential, pendingFailure, pendingChecking, issue: readinessIssue, health });
	}
	const runtimeProviderConfig = (
		endpoint?: string,
		models?: CatalogProjection["models"],
	): ProviderConfig => {
		const binding = manager.currentBinding;
		const result = providerConfig(
			oauth,
			endpoint,
			models?.map(model => ({ ...model, api: guardedApi })),
			runtimeEnvironment ? RUNTIME_ENV : undefined,
			endpoint ? createBoundInferenceStream({
				expectedApi: guardedApi,
				expectedEndpoint: endpoint,
				expectedGeneration: binding?.generation ?? manager.status.generation,
				currentBinding: () => manager.currentBinding,
				currentCapabilities: id => manager.getCapabilities(id),
				watchCatalog: listener => manager.addListener(listener),
				currentSignal: () => manager.bindingSignal,
				reconnectSettings: () => reconnectSettings,
				stopped: () => stopped,
			}) : undefined,
			guardedApi,
		);
		// Without a live roster, native discovery could restore a legacy provider-name cache.
		if (endpoint && binding && models?.length) {
			result.fetchDynamicModels = async () => {
				if (ownsRegistry() && manager.currentBinding === binding) {
					await manager.refresh({ force: true });
				}
				// The refresh publishes the runtime overlay. Returning model rows here
				// would also put them in OMP's cache keyed only by provider name.
				return [];
			};
		}
		return result;
	};
	// Cut over any previous package registration before startup discovery.
	replaceProvider(providerConfig(oauth));
	let administration: AdminRuntime | undefined;
	let administrationFlight: Promise<AdminRuntime | undefined> | undefined;
	let administrationEpoch = 0;
	let administrationRetirement: Promise<void> = Promise.resolve();
	const ensureAdministration = (diagnoseEnable = false): Promise<AdminRuntime | undefined> => {
		if (stopped || recoveryBlocked) return Promise.resolve(undefined);
		if (administration) return Promise.resolve(administration);
		if (administrationFlight) return administrationFlight;
		const epoch = administrationEpoch;
		const started = performance.now();
		if (diagnoseEnable) windowsDiagnostic({ kind: "admin", elapsedMs: diagnosticElapsed(started), phase: "import", outcome: "start" });
		const flight = administrationRetirement.then(() => import("./admin/runtime.ts")).then(async ({ createAdminRuntime }) => {
			if (diagnoseEnable) windowsDiagnostic({ kind: "admin", elapsedMs: diagnosticElapsed(started), phase: "import", outcome: "ok" });
			if (stopped || recoveryBlocked || epoch !== administrationEpoch) return undefined;
			const created = createAdminRuntime({
				pi,
				credentials: optionalCredentials,
				context: () => context,
				binding: () => manager.currentBinding,
				bindingSignal: () => manager.bindingSignal,
				stopped: () => stopped || recoveryBlocked,
				onConfig: current => { config = current; },
			});
			try {
				if (diagnoseEnable) windowsDiagnostic({ kind: "admin", elapsedMs: diagnosticElapsed(started), phase: "synchronize", outcome: "start" });
				await created.synchronize();
				if (diagnoseEnable) windowsDiagnostic({ kind: "admin", elapsedMs: diagnosticElapsed(started), phase: "synchronize", outcome: "ok" });
				if (stopped || recoveryBlocked || epoch !== administrationEpoch) {
					await created.shutdown();
					return undefined;
				}
				administration = created;
				return created;
			} catch (error) {
				if (diagnoseEnable) windowsDiagnostic({ kind: "admin", elapsedMs: diagnosticElapsed(started), phase: "synchronize", outcome: "error" });
				try { await created.shutdown(); } catch { /* Preserve the synchronization failure. */ }
				throw error;
			}
		});
		administrationFlight = flight;
		void flight.finally(() => { if (administrationFlight === flight) administrationFlight = undefined; }).catch(() => undefined);
		return flight;
	};
	const synchronizeAdministration = async (source: PluginConfig): Promise<void> => {
		if (administration) await administration.synchronize(source);
		else if (source.adminEnabled) await ensureAdministration();
	};
	const administrationCommand: Parameters<ExtensionAPI["registerCommand"]>[1] = {
		description: "Inspect, enable, and human-confirm optional OmniRoute operations",
		handler: async (args, ctx) => {
			const enableDiagnostic = args.trim().split(/\s+/, 1)[0] === "enable";
			const enableStarted = performance.now();
			const enablePhase = (phase: string, outcome: string): void => {
				if (enableDiagnostic) windowsDiagnostic({ kind: "admin", elapsedMs: diagnosticElapsed(enableStarted), phase, outcome });
			};
			enablePhase("entry", "ok");
			setContext(ctx);
			if (recoveryBlocked) {
				notify(ctx, "omniroute operations unavailable: connection activation is unconfirmed; complete verified setup or recovery first.", "warning");
				return;
			}
			try {
				enablePhase("invitation", "start");
				await settleInvitation();
				enablePhase("invitation", "ok");
				enablePhase("config", "start");
				const source = await loadConfig();
				enablePhase("config", "ok");
				config = source;
				const command = args.trim().split(/\s+/, 1)[0] ?? "";
				if (command === "status" || command === "help" || (!source.adminEnabled && command !== "enable")) {
					if (administration) await administration.synchronize(source);
					notify(ctx, `omniroute operations: ${source.adminEnabled ? "enabled" : "disabled"}; /omniroute-admin enable, disable, or search; mutations require an interactive human confirmation`);
					return;
				}
				enablePhase("runtime", "start");
				const runtime = await ensureAdministration(enableDiagnostic);
				enablePhase("runtime", runtime ? "ok" : "unavailable");
				if (runtime) enablePhase("command", "start");
				if (runtime) await runtime.command(args, ctx);
			} catch (error) {
				enablePhase("handler", "error");
				notify(ctx, `omniroute operations unavailable (${safeDetail(error)}); no request was sent`, "warning");
			}
		},
	};
	function publishCurrent(): void {
		if (stopped) return;
		const binding = manager.currentBinding;
		const pending = !runtimeEnvironment && config.pending;
		const projection = pending || !binding ? undefined : manager.currentResult?.projection;
		const endpoint = pending ? undefined : binding?.endpoint ?? runtimeEndpoint;
		const generation = manager.status.generation;
		latestProjection = projection;
		if (endpoint === publishedEndpoint && generation === publishedGeneration && projection === publishedProjection) return;
		publishedProjection = projection;
		publishedEndpoint = endpoint;
		publishedGeneration = generation;
		replaceProvider(runtimeProviderConfig(endpoint, projection?.models), !projection?.models.length);
		if (projection && context?.isIdle?.()) void reconcileSelection(context).catch(reportSelectionFailure);
	}

	function ownsRegistry(): boolean {
		return !stopped && registry !== undefined && owner !== undefined && isProviderOwner(registry, owner);
	}

	function reportSelectionFailure(): void {
		if (ownsRegistry()) notify(context, "omniroute: reselect the model to apply updated capabilities", "warning");
	}

	async function reconcileSelection(ctx: ContextLike): Promise<void> {
		while (selectionFlight) await selectionFlight;
		const selected = ctx.models ? ctx.models.current() : ctx.model;
		if (!ownsRegistry() || ctx.modelRegistry !== registry || selected?.provider !== PROVIDER_ID ||
			!manager.getCapabilities(selected.id)?.chat || manager.status.stale || !ctx.isIdle()) return;
		const next = ctx.modelRegistry.find(PROVIDER_ID, selected.id);
		if (!next || next.api !== guardedApi || next.id !== selected.id || next.provider !== PROVIDER_ID || next === selected) return;
		if (selected.api === next.api && selected.contextWindow === next.contextWindow && selected.maxTokens === next.maxTokens &&
			selected.reasoning === next.reasoning && selected.supportsTools === next.supportsTools &&
			isDeepStrictEqual(selected.input, next.input) && isDeepStrictEqual(selected.thinking, next.thinking)) return;
		const flight = pi.setModel(next).then(ok => { if (!ok) reportSelectionFailure(); }, reportSelectionFailure);
		selectionFlight = flight;
		try { await flight; } finally { if (selectionFlight === flight) selectionFlight = undefined; }
	}

	async function refreshCapabilities(ctx: ContextLike, force: boolean): Promise<void> {
		if (!ownsRegistry() || ctx.modelRegistry !== registry || !manager.currentBinding || recoveryBlocked || (!runtimeEnvironment && config.pending) || manager.status.state === "unauthorized") return;
		try { await manager.refresh({ force }); } catch { return; }
		await reconcileSelection(ctx);
	}

	function observeCredentials(ctx: ContextLike): void {
		const storage = ctx.modelRegistry.authStorage;
		if (storage === observedAuthStorage) return;
		unsubscribeCredentials?.();
		observedAuthStorage = storage;
		const nativeKey = (): string | undefined => {
			const saved = storage.credentials.get(PROVIDER_ID);
			return saved?.type === "api_key" ? saved.key : undefined;
		};
		observedNativeKey = nativeKey();
		let optionalReconciliation = Promise.resolve();
		const reconcileOptional = async (): Promise<void> => {
			if (stopped || observedAuthStorage !== storage) return;
			await settleInvitation();
			const loaded = await loadConfig();
			const active = resolveEnvironmentBinding(loaded) ?? loaded.active;
			if (active) {
				const environment = allowsEnvironmentOptionalCredentials(loaded, active.endpoint)
					? process.env[METADATA_ENV]?.trim()
					: undefined;
				await optionalCredentials.resolve("metadata", active, storage,
					environment ? { kind: "apiKey", value: environment } : undefined);
			}
			if (administration) await administration.synchronize();
		};
		unsubscribeCredentials = storage.credentials.onGeneration(() => {
			if (stopped) return;
			recoveryAborter?.abort();
			// Optional-store changes revoke only their own authority. They must
			// never cancel chat streams or invalidate the runtime discovery cache.
			optionalReconciliation = optionalReconciliation.then(reconcileOptional, reconcileOptional);
			void optionalReconciliation.catch(async () => {
				optionalCredentials.clear();
				await administration?.disable();
			}).catch(() => undefined);
			const next = nativeKey();
			if (next === observedNativeKey) return;
			observedNativeKey = next;
			if (stopped || runtimeEnvironment) return;
			credentialRevision++;
			manager.reset();
			// A replacement cancels streams immediately. Resolve the new native
			// credential only after an older binding synchronization has settled.
			const settled = bindingSyncFlight ?? Promise.resolve();
			void settled.then(() => refresh(context, false), () => refresh(context, false));
		});
	}

	async function synchronizeBinding(ctx: ContextLike | undefined): Promise<{ pendingValidated: boolean }> {
		const revision = credentialRevision;
		const epoch = recoveryEpoch;
		let validConfiguration = false;
		let phase: "config" | "credential" = "config";
		try {
			if (invitationFlight) await settleInvitation();
			readinessIssue = undefined;
			pendingFailure = undefined;
			const previousRuntimeSource = config.runtimeSource;
			const previousActiveGeneration = config.active?.generation;
			const loaded = ctx ? await loadConfig() : await loadStartupConfig(startupSignal);
			config = loaded;
			if (recoveryBlocked) {
				runtimeEndpoint = undefined;
				runtimeEnvironment = false;
				manager.reset();
				publishCurrent();
				return { pendingValidated: false };
			}
			// Revoke stale runtime authority before optional administration work awaits.
			const environment = envBinding(config);
			const pending = environment ? undefined : config.pending;
			const active = environment ?? config.active;
			runtimeEnvironment = environment !== undefined;
			runtimeEndpoint = pending ? undefined : active?.endpoint;
			validConfiguration = true;
			if (environment) {
				if (manager.setBinding(environment.endpoint, environment.credential, environment.generation)) {
					metadataState = "not configured";
					pricingCurrent = false;
				}
			} else if (pending || manager.currentBinding?.endpoint !== active?.endpoint || previousActiveGeneration !== active?.generation || previousRuntimeSource !== config.runtimeSource) {
				manager.reset();
				metadataState = "not configured";
				pricingCurrent = false;
			}
			publishCurrent();
			await synchronizeAdministration(config);
			if (pending && !pendingCandidateKey && pending.status === "validated" && loaded.runtimeSource === "native" && ctx && loaded.revision !== undefined) {
				const controller = new AbortController();
				recoveryAborter = controller;
				pendingChecking = true;
				let verifiedCredential: string | undefined;
				try {
					await recoverPendingInteractively({
						credentials: ctx.modelRegistry.authStorage.credentials,
						signal: controller.signal,
						isCurrent: () => !stopped && revision === credentialRevision && recoveryAborter === controller,
						onVerified: credential => { verifiedCredential = credential; },
						expected: { pending, revision: loaded.revision },
						confirm: async () => true,
					});
				} finally {
					pendingChecking = false;
					if (recoveryAborter === controller) recoveryAborter = undefined;
				}
				config = await loadConfig();
				if (stopped || revision !== credentialRevision || config.pending || config.runtimeSource !== "native"
					|| config.active?.endpoint !== pending.endpoint || config.active.generation !== pending.generation) {
					throw Object.assign(new Error("recovered binding changed before discovery"), { code: "binding_changed" });
				}
				const credential = await resolveRuntimeCredential(ctx.modelRegistry, config);
				const rows = ctx.modelRegistry.authStorage.credentials.list(PROVIDER_ID).filter(row => row.provider === PROVIDER_ID);
				if (stopped || revision !== credentialRevision || !verifiedCredential || credential !== verifiedCredential
					|| rows.length !== 1 || rows[0]?.disabledCause !== null || rows[0].credential.type !== "api_key"
					|| rows[0].credential.key !== verifiedCredential) {
					throw Object.assign(new Error("recovered credential changed before discovery"), { code: "binding_changed" });
				}
				credentialPresence = "present";
				runtimeEndpoint = config.active.endpoint;
				manager.setBinding(config.active.endpoint, credential, config.active.generation);
				publishCurrent();
				return { pendingValidated: false };
			}
			if ((!active && !pending) || (pending && (!pendingCandidateKey || pendingCandidateEndpoint !== pending.endpoint))) {
				credentialPresence = "unknown";
				manager.setBinding(undefined, undefined);
				publishCurrent();
				return { pendingValidated: false };
			}
			phase = "credential";
			const credential = environment?.credential ?? (ctx
				? await resolveRuntimeCredential(ctx.modelRegistry, loaded)
				: await resolveStartupRuntimeCredential(
					() => pi.pi.discoverAuthStorage(),
					startupSignal ? AbortSignal.any([startupSignal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000),
					loaded,
				));
			credentialPresence = credential ? "present" : "missing";
			phase = "config";
			const confirmed = ctx ? await loadConfig() : await loadStartupConfig(startupSignal);
			if (stopped || revision !== credentialRevision || loaded.revision !== confirmed.revision) {
				validConfiguration = false;
				throw Object.assign(new Error("binding changed during credential resolution"), { code: "binding_changed" });
			}
			config = confirmed;
			if (pending) {
				const candidateKey = pendingCandidateKey;
				if (!candidateKey || credential !== candidateKey || pendingCandidateEndpoint !== pending.endpoint) {
					manager.reset();
					publishCurrent();
					return { pendingValidated: false };
				}
				manager.setBinding(pending.endpoint, credential, pending.generation);
				const validation = await manager.refresh({ force: true });
				if (!validation || validation.stale || revision !== credentialRevision) {
					throw Object.assign(new Error("pending validation did not return a current live catalog"), { code: "pending_validation_failed" });
				}
				if (ctx) {
					await recoverPendingAfterPersistence(ctx.modelRegistry, candidateKey);
				} else {
					manager.reset();
					publishCurrent();
					return { pendingValidated: false };
				}
				config = await loadConfig();
				if (config.pending || !config.active || config.active.endpoint !== manager.currentBinding?.endpoint || revision !== credentialRevision) {
					throw Object.assign(new Error("pending binding changed during validation"), { code: "binding_changed" });
				}
				pendingCandidateKey = undefined;
				pendingCandidateEndpoint = undefined;
				runtimeEndpoint = config.active.endpoint;
				publishCurrent();
				return { pendingValidated: true };
			}
			const changed = manager.setBinding(active?.endpoint, credential, active?.generation);
			if (changed) {
				metadataState = "not configured";
				pricingCurrent = false;
			}
			publishCurrent();
			return { pendingValidated: false };
		} catch (error) {
			const code = safeDetail(error);
			const uncertain = code === "activation-uncertain";
			if (!stopped && epoch === recoveryEpoch && (revision === credentialRevision || uncertain)) {
				if (uncertain) {
					recoveryBlocked = true;
					administrationEpoch++;
					runtimeEndpoint = undefined;
					runtimeEnvironment = false;
				}
				if (config.pending) pendingFailure = code === "unauthorized" ? "rejected" : code === "network-failure" ? "offline" : "unavailable";
				readinessIssue = code === "environment-partial" ? "environment-partial" : code === "config-conflict" || code === "corrupt-config" || code === "insecure-permissions" ? code : phase === "credential" || code === "persistence-failed" && !config.pending ? "credential-lookup" : code === "invalid-endpoint" || code === "insecure-http" ? "environment-invalid" : validConfiguration && !config.pending ? "binding" : validConfiguration ? undefined : "config";
				if (!validConfiguration) {
					runtimeEndpoint = undefined;
					runtimeEnvironment = false;
				}
				metadataState = "unavailable";
				pricingCurrent = false;
				manager.reset();
				await administration?.disable();
				publishCurrent();
			}
			throw error;
		}
	}

	async function refresh(ctx: ContextLike | undefined, manual: boolean): Promise<void> {
		if (stopped) return;
		if (ctx) {
			setContext(ctx);
			observeCredentials(ctx);
		}
		let synchronized: { pendingValidated: boolean };
		try {
			if (!bindingSyncFlight) {
				const flight = synchronizeBinding(ctx);
				bindingSyncFlight = flight;
				const clear = (): void => { if (bindingSyncFlight === flight) bindingSyncFlight = undefined; };
				void flight.then(clear, clear);
			}
			synchronized = await bindingSyncFlight;
		} catch (error) {
			if (manual || config.pending) notify(ctx, `omniroute: ${readiness()}`, "warning");
			return;
		}
		if (stopped) return;
		if (!manager.currentBinding) {
			if (manual || config.pending) notify(ctx, `omniroute: ${readiness()}`, config.pending ? "warning" : "info");
			return;
		}
		try {
			if (!synchronized.pendingValidated) {
				const binding = manager.currentBinding;
				if (manual) manualDiscovery = binding;
				try { await manager.refresh({ force: manual }); }
				finally { if (manual && manualDiscovery === binding) manualDiscovery = undefined; }
				if (stopped || manager.currentBinding !== binding) return;
			}
			if (ctx && manual) await reconcileSelection(ctx);
			if (manual) notify(ctx, `omniroute: ${readiness()}`, manager.status.stale ? "warning" : "info");
		} catch (error) {
			if (manual) notify(ctx, `omniroute: ${readiness()}`, "warning");
		}
		await synchronizeAdministration(config);
	}

	const setup = createSetupWizard({
		credentials: optionalCredentials,
		refresh: ctx => refresh(ctx, true),
		status: () => `${readiness()}; metadata=${metadataState}; catalogs=${catalogStatus()}${publishedProjection && !manager.status.stale ? "; capabilities | run | usage" : ""}`,
		synchronizeAdmin: async ctx => {
			setContext(ctx);
			await synchronizeAdministration(await loadConfig());
		},
	});
	const providerCommand: Parameters<ExtensionAPI["registerCommand"]>[1] = {
		description: "Refresh or inspect OmniRoute provider state",
		handler: async (args, ctx) => {
			const commandParts = args.trim().split(/\s+/);
			const command = commandParts[0] ?? "status";
			const help = ["-h", "--help", "-?", "--?"];
			if (help.includes(command) || command === "help") {
				notify(ctx, "Usage: /omniroute status | setup | refresh | recover | pricing | capabilities [ID] | run [action] | usage [1d|7d|30d|90d] | cancel");
				return;
			}
			if (command === "cancel") {
				if (commandParts.length > 1) notify(ctx, "Usage: /omniroute cancel");
				else if (runtimeController) runtimeController.abort();
				else notify(ctx, "no_runtime_request");
				return;
			}
			if (command === "capabilities") {
				const id = args.trimStart().replace(/^capabilities(?:\s|$)/, "");
				if (help.includes(id)) { notify(ctx, "Usage: /omniroute capabilities [exact ID]"); return; }
				const { showCapabilities } = await import("./runtime-command.ts");
				if (!stopped) await showCapabilities(ctx, id, publishedProjection, manager.status.stale,
					manager.bindingSignal ?? AbortSignal.abort(), manager.currentBinding?.credential);
				return;
			}
			if (command === "run" || command === "usage") {
				const arg = commandParts[1];
				if (commandParts.length > 2 || arg && (command === "run" ? !Object.hasOwn(RUNTIME_ACTIONS, arg) : !["1d", "7d", "30d", "90d"].includes(arg))) {
					notify(ctx, command === "run" ? "Usage: /omniroute run [action]" : "Usage: /omniroute usage [1d|7d|30d|90d]");
					return;
				}
				if (!ctx.hasUI || ctx.mode !== "tui") { notify(ctx, "OmniRoute runtime requires an interactive OMP terminal", "warning"); return; }
				if (runtimeController) { notify(ctx, "runtime_busy", "warning"); return; }
				const revision = credentialRevision;
				const binding = manager.currentBinding;
				const generationSignal = manager.bindingSignal;
				const eligible = () => !stopped && !recoveryBlocked && !config.pending && credentialRevision === revision &&
					manager.currentBinding === binding && manager.bindingSignal === generationSignal;
				if (!binding || !generationSignal || !eligible()) { notify(ctx, "No active connection; try /omniroute refresh", "warning"); return; }
				const controller = new AbortController();
				runtimeController = controller;
				const signal = AbortSignal.any([controller.signal, generationSignal]);
				const authorized = () => eligible() && !!publishedProjection && publishedProjection === manager.currentResult?.projection &&
					!manager.status.stale && (manager.status.state === "ready" || manager.status.state === "no-models");
				const remove = manager.addListener(() => { if (!authorized()) controller.abort(); });
				try {
					await refresh(ctx, false);
					if (signal.aborted || !authorized()) { notify(ctx, "Current catalog unavailable; try /omniroute refresh", "warning"); return; }
					const { runRuntimeCommand } = await import("./runtime-command.ts");
					if (authorized() && !signal.aborted) await runRuntimeCommand(ctx, args.trim(), manager, signal, authorized);
				} catch { if (!stopped) notify(ctx, signal.aborted ? "cancelled" : "request failed", "warning"); }
				finally { remove(); if (runtimeController === controller) runtimeController = undefined; }
				return;
			}
			if (command === "recover" && (!ctx.hasUI || ctx.mode !== "tui")) {
				notify(ctx, "omniroute: recovery requires an interactive OMP terminal; run /omniroute recover there, or sign in again.", "warning");
				return;
			}
			setContext(ctx);
			if (command === "setup" || command === "refresh" || command === "recover") {
				try { await settleInvitation(); }
				catch (error) {
					notify(ctx, safeDetail(error) === "config-unavailable"
						? "omniroute: configuration unavailable while the invitation preference transaction is settling; try again after it finishes."
						: `omniroute: configuration unavailable (${safeDetail(error)}); inspect configuration and restart before retrying.`, "warning");
					return;
				}
			}
			observeCredentials(ctx);
			const typed = ctx;
			if (command === "setup") {
				try { await setup(typed); }
				catch (error) { notify(ctx, `omniroute: setup unavailable (${safeDetail(error)}); inspect configuration before retrying.`, "warning"); }
			}
			else if (command === "refresh") await refresh(typed, true);
			else if (command === "recover") {
				while (bindingSyncFlight) {
					const previous = bindingSyncFlight;
					await previous.catch(() => undefined);
					if (bindingSyncFlight === previous) bindingSyncFlight = undefined;
				}
				if (stopped) return;
				const controller = new AbortController();
				recoveryAborter = controller;
				const revision = credentialRevision;
				let validation: { raw: number; usable: number } | undefined;
				const flight = (async () => {
					validation = await recoverPendingInteractively({
						credentials: ctx.modelRegistry.authStorage.credentials,
						signal: controller.signal,
						isCurrent: () => !stopped && credentialRevision === revision && recoveryAborter === controller,
						confirm: pending => ctx.ui.confirm("Recover pending connection", `Verify the saved native key for ${pending.endpoint} in this OMP profile (generation ${pending.generation})? The saved key cannot prove it was the original candidate. This checks the key and live catalog before activation.`),
					});
					return { pendingValidated: false };
				})();
				bindingSyncFlight = flight;
				try {
					await flight;
				} catch (error) {
					const detail = safeDetail(error);
					if (detail === "activation-uncertain") {
						recoveryBlocked = true;
						administrationEpoch++;
						void administration?.disable().catch(() => undefined);
						manager.reset();
						runtimeEndpoint = undefined;
						publishCurrent();
					}
					notify(ctx, detail === "activation-uncertain"
						? "omniroute: activation was saved, but its current binding could not be confirmed; inspect setup and sign in again before use."
						: detail === "activation-restored"
						? "omniroute: binding changed during activation; the pending setup was restored. Sign in again or retry recovery."
						: `omniroute: recovery not completed (${detail}); check the current setup and sign in again if the saved key cannot be verified.`, "warning");
					return;
				} finally {
					if (bindingSyncFlight === flight) bindingSyncFlight = undefined;
					if (recoveryAborter === controller) recoveryAborter = undefined;
				}
				if (!stopped) {
					recoveryEpoch++;
					recoveryBlocked = false;
					await refresh(ctx, false);
					const state = manager.status.state;
					notify(ctx, state === "ready" || state === "no-models"
						? `omniroute: pending connection recovered; ${validation?.usable ?? 0} chat models from ${validation?.raw ?? 0} verified live rows; current state ${state}.`
						: `omniroute: activation saved, but current discovery is ${state}; use /omniroute refresh to retry.`, state === "ready" || state === "no-models" ? "info" : "warning");
				}
			}
			else if (command === "pricing") {
				const file = config.pricingFile ?? process.env[PRICING_ENV]?.trim();
				await loadPricing(file);
				const modelId = commandParts[1];
				const inspection = modelId ? latestProjection?.pricing.get(modelId) : undefined;
				if (modelId && !inspection) notify(ctx, "omniroute: model_not_in_live_catalog", "warning");
				else if (inspection) notify(ctx, `omniroute pricing ${modelId}: ${inspection.state}; fields=${JSON.stringify(inspection.fields)}; cost=${JSON.stringify(inspection.cost)}; reasons=${inspection.reasons.join(",")}; ${PRICING_WARNING}`);
				else notify(ctx, `omniroute pricing: ${pricingCurrent ? "current file" : "unavailable"}; ${PRICING_WARNING}`);
			} else {
				notify(ctx, `omniroute: ${readiness()}; catalogs=${catalogStatus()}`);
			}
		},
	};
	const pricingCommand: Parameters<ExtensionAPI["registerCommand"]>[1] = {
		description: "Inspect source-backed OmniRoute pricing",
		handler: async (args, ctx) => {
			const file = config.pricingFile ?? process.env[PRICING_ENV]?.trim();
			await loadPricing(file);
			const modelId = args.trim();
			const inspection = modelId ? latestProjection?.pricing.get(modelId) : undefined;
			if (modelId && !inspection) notify(ctx, "omniroute: model_not_in_live_catalog", "warning");
			else if (inspection) notify(ctx, `omniroute pricing ${modelId}: ${inspection.state}; fields=${JSON.stringify(inspection.fields)}; cost=${JSON.stringify(inspection.cost)}; reasons=${inspection.reasons.join(",")}; ${PRICING_WARNING}`);
			else notify(ctx, `omniroute pricing: ${pricingCurrent ? "current file" : "unavailable"}; ${PRICING_WARNING}`);
		},
	};

	const rebindCurrentModel = async (ctx: ContextLike): Promise<void> => {
		if (!ownsRegistry()) return;
		const current = ctx.model;
		if (!current || current.provider !== PROVIDER_ID || !current.api.startsWith(`${OMNIROUTE_GUARDED_API}-`)) return;
		const row = manager.getCapabilities(current.id)?.chat;
		const binding = manager.currentBinding;
		if (stopped || !row || !binding || publishedProjection !== manager.currentResult?.projection) throw Object.assign(new Error("OmniRoute model is not in the active live catalog"), { code: "inference-model-invalid" });
		const rebound = projectedModel(row, guardedApi, baseApi(binding.endpoint), binding.generation);
		const fields = ["name", "api", "baseUrl", "requestModelId", "headers", "compatConfig", "compat", "input", "reasoning", "thinking", "supportsTools", "contextWindow", "maxTokens", "cost"] as const;
		if (fields.every(key => isDeepStrictEqual(current[key], rebound[key]))) return;
		const thinking = pi.getThinkingLevel();
		if (!await pi.setModel(rebound)) throw Object.assign(new Error("OmniRoute model could not be rebound to the active connection"), { code: "inference-binding-invalid" });
		if (thinking === undefined || !row.reasoning) return;
		const levels = row.thinking?.efforts;
		const desired = levels && thinking !== "off" && !levels.some(level => level === thinking) ? row.thinking?.defaultLevel ?? levels[0] : thinking;
		if (desired !== undefined && pi.getThinkingLevel() !== desired) pi.setThinkingLevel(desired);
	};
	const beforeAgentStart = async (ctx: ContextLike): Promise<void> => {
		if (!ownsRegistry()) return;
		if (ctx.model?.provider === PROVIDER_ID) await refreshCapabilities(ctx, true);
		await rebindCurrentModel(ctx);
	};
	const sessionStart = async (ctx: ContextLike): Promise<void> => {
		if (bindingSyncFlight) await bindingSyncFlight.catch(() => undefined);
		stopped = false;
		if (!owner) {
			registry = ctx.modelRegistry;
			owner = { current: lastProviderConfig ?? runtimeProviderConfig(), restore: () => installProvider(owner!.current) };
			addProviderOwner(registry, owner);
		}
		// Startup registrations may have been queued by the host and assigned its
		// shared source path after our initial installation.
		if (lastProviderConfig) installProvider(lastProviderConfig);
		setContext(ctx);
		transitionNotifications = false;
		manager.resume();
		await refresh(ctx, false);
		if (stopped) return;
		await rebindCurrentModel(ctx);
		await reconcileSelection(ctx);
		if (ctx.mode === "tui" && !catalogTimer && !stopped) {
			catalogTimer = setInterval(() => {
				if (!runtimeController && ctx.isIdle?.()) return refreshCapabilities(ctx, false).catch(reportSelectionFailure);
			}, 30_000);
			catalogTimer.unref();
		}
		if (stopped) return;
		const settings = typeof ctx.cwd === "string" ? await optionalPluginSettings(PACKAGE_NAME, ctx.cwd) : {};
		if (stopped) return;
		reconnectSettings = parseReconnectSettings(settings);
		transitionNotifications = settings.notifyTransitions !== false;
		if (ctx.mode === "tui" && settings.showSetupInvitation !== false && !config.invitationDismissed && !config.active && !config.pending && !envBinding(config) && invitationAllowed && !invitationFlight) {
			notify(ctx, `${DISPLAY_NAME}: connect your gateway with /omniroute setup. You can open setup at any time.`);
			// An informational preference must not hold the host's startup gate open.
			// In particular, Windows ACL checks can involve several child processes.
			const controller = new AbortController();
			invitationAborter = controller;
			const flight = updateConfig(current => ({ ...current, invitationDismissed: true }), { signal: controller.signal }).then(
				() => undefined,
				error => {
					let cause: unknown = error;
					while (cause instanceof Error && cause.cause) cause = cause.cause;
					if (controller.signal.aborted && cause === controller.signal.reason) return;
					if (!stopped) notify(ctx, `${DISPLAY_NAME}: could not save the setup invitation preference; it may appear again.`, "warning");
					throw error;
				},
			);
			invitationFlight = flight;
			void flight.then(() => {
				if (invitationFlight === flight) { invitationFlight = undefined; invitationAborter = undefined; }
			}, () => {
				if (invitationAborter === controller) invitationAborter = undefined;
			});
		}
	};
	const sessionShutdown = async (ctx: ContextLike): Promise<void> => {
		if (stopped) return;
		stopped = true;
		clearInterval(catalogTimer);
		catalogTimer = undefined;
		runtimeController?.abort();
		runtimeController = undefined;
		recoveryAborter?.abort();
		invitationAborter?.abort();
		// Retire ownership before asynchronous administration cleanup can block or
		// fail. A cancelled startup may have published without joining the group.
		const retiringRegistry = registry ?? ctx?.modelRegistry;
		if (retiringRegistry) {
			retireProviderOwner(retiringRegistry, owner, () => pi.unregisterProvider(PROVIDER_ID));
		}
		owner = undefined;
		registry = undefined;
		providerRegistered = false;
		credentialRevision++;
		recoveryEpoch++;
		startupAborter?.abort();
		unsubscribeCredentials?.();
		unsubscribeCredentials = undefined;
		observedAuthStorage = undefined;
		observedNativeKey = undefined;
		latestProjection = undefined;
		publishedProjection = undefined;
		publishedEndpoint = undefined;
		publishedGeneration = -1;
		pendingCandidateKey = undefined;
		pendingCandidateEndpoint = undefined;
		clearPendingCandidate();
		transitionNotifications = false;
		setContext(undefined);
		manager.shutdown();
		unregisterCustomApis(guardedApi);
		optionalCredentials.clear();
		administrationEpoch++;
		const retired = administration;
		const retiredFlight = administrationFlight;
		administration = undefined;
		administrationFlight = undefined;
		const retirement = administrationRetirement.then(async () => {
			await retired?.shutdown();
			await retiredFlight?.catch(() => undefined);
		});
		administrationRetirement = retirement.catch(() => undefined);
		await retirement;
	};
	const start = async (): Promise<void> => {
		const controller = new AbortController();
		startupAborter = controller;
		startupSignal = controller.signal;
		try {
			await refresh(undefined, false);
			if (!stopped && ((config.pending && !runtimeEnvironment) || readinessIssue || recoveryBlocked || manager.status.state === "checking" || manager.status.state === "no-models" || manager.status.state === "unauthorized" || manager.status.state === "offline" || manager.status.state === "degraded" || (config.active && !manager.currentBinding))) {
				process.stderr.write(`omniroute: ${readiness()}\n`);
			}
		} finally {
			startupAborter = undefined;
			startupSignal = undefined;
		}
	};
	return { administrationCommand, providerCommand, pricingCommand, beforeAgentStart, sessionStart, sessionShutdown, start };
}
