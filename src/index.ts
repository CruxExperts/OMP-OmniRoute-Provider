import type { ExtensionAPI, ExtensionContext, ProviderConfig } from "@oh-my-pi/pi-coding-agent";
import { registerCustomApi, unregisterCustomApis, type Api } from "@oh-my-pi/pi-ai";
import { buildModel } from "@oh-my-pi/pi-catalog/build";
import { randomUUID } from "node:crypto";
import { getPluginSettings } from "@oh-my-pi/pi-coding-agent/extensibility/plugins/loader";
import { DISPLAY_NAME, PACKAGE_NAME, PROVIDER_LIST_NAME } from "./identity.ts";
import { OptionalCredentials } from "./credentials.ts";
import { createSetupWizard } from "./setup.ts";
import { clearPendingCandidate, registerNativeLogin, recoverPendingAfterPersistence, recoverPendingInteractively, resolveRuntimeCredential, resolveStartupRuntimeCredential } from "./auth.ts";
import { allowsEnvironmentOptionalCredentials, type PluginConfig, loadConfig, resolveEnvironmentBinding, updateConfig } from "./config.ts";
import { projectCatalog, type CatalogOptions, type CatalogProjection } from "./catalog.ts";
import { loadCatalogMetadata, getCatalogSourceStatus, type CatalogMetadataSnapshot } from "./catalog-sources.ts";
import { DiscoveryManager, type DiscoveryBinding, type HealthSnapshot } from "./health.ts";
import { readSellerPricing, PRICING_WARNING, type SellerPricing } from "./pricing.ts";
import { requestJson, TransportError } from "./transport.ts";
import type { AdminRuntime } from "./admin/runtime.ts";
import { createBoundInferenceStream, OMNIROUTE_GUARDED_API, parseLiveInferenceSetting, parseReconnectSettings, parseVscodeInferenceAliasSetting, type VscodeInferenceAlias } from "./inference.ts";
import { formatReadiness, type CredentialPresence, type ReadinessIssue } from "./readiness.ts";
import { diagnosticElapsed, windowsDiagnostic } from "./private-path.ts";
import { readSessionDetail, readSessions, readUsage } from "./usage.ts";

const PROVIDER_ID = "omniroute";
const RUNTIME_ENV = "OMP_OMNIROUTE_API_KEY";
const METADATA_ENV = "OMP_OMNIROUTE_METADATA_API_KEY";
const PRICING_ENV = "OMP_OMNIROUTE_PRICING_FILE";
const MAX_BODY_BYTES = 8 * 1024 * 1024;
const MAX_JSON_DEPTH = 24;

type ContextLike = ExtensionContext;

// Extension instances can share a ModelRegistry, while their stream callbacks
// live in the process-wide API registry. Keep each registry's live owners apart.
type ProviderOwner = { current: ProviderConfig; restore(): void };
const ownerKey = Symbol.for("cruxomni.provider-owners.v1");
const processState = globalThis as typeof globalThis & { [ownerKey]?: WeakMap<object, ProviderOwner[]> };
const owners = processState[ownerKey] ??= new WeakMap<object, ProviderOwner[]>();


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

function modelsUrl(endpoint: string): string {
	return `${endpointRoot(endpoint)}/v1/models`;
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

export default async function registerOmniRouteProvider(pi: ExtensionAPI): Promise<void> {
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
		pi.registerCommand("omniroute", diagnosticCommand);
		pi.registerCommand("cruxomni", diagnosticCommand);
		return;
	}
	let pricing: SellerPricing | undefined;
	const optionalCredentials = new OptionalCredentials();
	let metadataState = "not configured";
	let pricingCurrent = false;
	let latestProjection: CatalogProjection | undefined;
	let transitionNotifications = true;
	let reconnectSettings = parseReconnectSettings({});
	let liveInference = false;
	let vscodeInferenceAlias: VscodeInferenceAlias | "invalid" | undefined;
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
	let credentialRevision = 0;
	let credentialPresence: CredentialPresence = "unknown";
	let readinessIssue: ReadinessIssue | undefined;
	let pendingFailure: "rejected" | "offline" | "unavailable" | undefined;
	let pendingChecking = false;
	let observedAuthStorage: ContextLike["modelRegistry"]["authStorage"] | undefined;
	let observedNativeKey: string | undefined;
	let unsubscribeCredentials: (() => void) | undefined;
	let lastNotifiedState: HealthSnapshot["state"] | undefined;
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
		if (owner && registry) {
			owner.current = next;
			const group = owners.get(registry)!;
			group.splice(group.indexOf(owner), 1);
			group.push(owner);
		}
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
	const nativeLogin = registerNativeLogin({ providerName: PROVIDER_LIST_NAME, onSetupComplete });
	const oauth: NonNullable<ProviderConfig["oauth"]> = {
		name: nativeLogin.name,
		login: async callbacks => {
			await settleInvitation();
			return nativeLogin.login({
			...(callbacks.signal ? { signal: callbacks.signal } : {}),
			onPrompt: async options => callbacks.onPrompt({
				message: options.message,
				...(options.placeholder === undefined ? {} : { placeholder: options.placeholder }),
				...(options.secret === undefined ? {} : { secret: options.secret }),
			}),
			onConfirm: async options => {
				const answer = await callbacks.onPrompt({
					message: `${options.message}${options.detail ? `\n${options.detail}` : ""}`,
					placeholder: "yes/no",
				});
				return typeof answer === "string" && /^(?:y|yes)$/i.test(answer.trim());
			},
			onMessage: message => callbacks.onProgress?.(message),
			});
		},
	};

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
	const discover = async (binding: DiscoveryBinding, signal: AbortSignal) => {
		const sourceConfig = config;
		const source = runtimeEnvironment ? resolveEnvironmentBinding(sourceConfig) : sourceConfig.pending ?? sourceConfig.active;
		const metadataBinding = source?.endpoint === binding.endpoint
			? { endpoint: binding.endpoint, generation: source.generation }
			: undefined;
		const pricingFile = sourceConfig.pricingFile ?? process.env[PRICING_ENV]?.trim();
		const environmentMetadataKey = (): string | undefined => metadataBinding && allowsEnvironmentOptionalCredentials(sourceConfig, binding.endpoint)
			? process.env[METADATA_ENV]?.trim()
			: undefined;
		const initialEnvironmentMetadataKey = environmentMetadataKey();
		const rememberedMetadata = sourceConfig.optionalCredentials?.metadata?.state === "ready";
		const sessionMetadata = metadataBinding !== undefined && optionalCredentials.hasSession("metadata", metadataBinding);
		const requestSignal = startupSignal ? AbortSignal.any([signal, startupSignal]) : signal;
		const limits = { totalBudgetMs: 10_000, maxBytes: MAX_BODY_BYTES, maxDepth: MAX_JSON_DEPTH };
		const retry = { maxRetries: 1, safeRead: true, retryStatuses: [429, 502, 503, 504] as const };
		const live = await requestJson(modelsUrl(binding.endpoint), binding.credential, limits, requestSignal, retry);
		const projection = projectCatalog(live);
		const catalogSources = sourceConfig.catalogSources ?? [];
		if (!pricingFile && !initialEnvironmentMetadataKey && !rememberedMetadata && !sessionMetadata && catalogSources.length === 0) return { projection };
		const enrichment = (async (): Promise<CatalogProjection> => {
			const optionalSignal = AbortSignal.any([signal, AbortSignal.timeout(5_000)]);
			let pricingError = false;
			let metadataError: string | undefined;
			let availability = "not configured";
			let metadataIsCurrent = (): boolean => true;
			const catalogsPromise = Promise.all(catalogSources.map(source =>
				loadCatalogMetadata(source, optionalSignal).catch(() => undefined)));
			const pricingPromise = pricingFile
				? readSellerPricing(pricingFile).catch(() => { pricingError = true; return undefined; })
				: Promise.resolve(undefined);
			const metadataPromise = (async (): Promise<unknown> => {
				if (!environmentMetadataKey() && !rememberedMetadata && !sessionMetadata) return undefined;
				availability = "checking";
				if (manager.currentBinding?.generation === binding.generation) metadataState = availability;
				try {
					const environmentMetadata = environmentMetadataKey();
					const owner = environmentMetadata ? undefined : await metadataContext(optionalSignal);
					const credential = metadataBinding
						? await optionalCredentials.resolve("metadata", metadataBinding, owner?.modelRegistry.authStorage,
							environmentMetadata ? { kind: "apiKey", value: environmentMetadata } : undefined)
						: undefined;
					const key = credential?.value;
					if (!key) {
						metadataError = "metadata_credentials_unavailable";
						availability = "unavailable";
						return undefined;
					}
					const epoch = optionalCredentials.getEpoch("metadata");
					const credentialSignal = optionalCredentials.getSignal("metadata");
					metadataIsCurrent = () => !stopped && !credentialSignal.aborted
						&& optionalCredentials.getEpoch("metadata") === epoch
						&& environmentMetadataKey() === environmentMetadata;
					const metadataSignal = AbortSignal.any([optionalSignal, credentialSignal]);
					const value = await requestJson(`${endpointRoot(binding.endpoint)}/api/models/catalog`, key,
						{ ...limits, totalBudgetMs: 5_000 }, metadataSignal, retry);
					if (!metadataIsCurrent()) throw new TransportError("aborted", "metadata credential changed");
					availability = "available";
					return value;
				} catch (error) {
					metadataError = "metadata_unavailable";
					availability = "unavailable";
					return undefined;
				}
			})();
			const [loadedPricing, loadedMetadata, catalogs] = await Promise.all([pricingPromise, metadataPromise, catalogsPromise]);
			if (catalogSources.length) await settleInvitation();
			const enabledCatalogSources = catalogSources.length === 0
				? catalogSources
				: (await loadConfig()).catalogSources ?? [];
			if (signal.aborted) throw new TransportError("aborted", "enrichment binding cancelled");
			const metadata = metadataIsCurrent() ? loadedMetadata : undefined;
			if (loadedMetadata !== undefined && metadata === undefined) {
				metadataError = "metadata_credentials_changed";
				availability = "unavailable";
			}
			const externalMetadata = catalogs.filter((snapshot): snapshot is CatalogMetadataSnapshot =>
				snapshot !== undefined && enabledCatalogSources.includes(snapshot.source));
			const options: CatalogOptions = {
				pricingCurrent: loadedPricing !== undefined,
				externalMetadata,
				...(loadedPricing === undefined ? {} : { pricing: loadedPricing }),
			};
			let enriched: CatalogProjection;
			try {
				enriched = projectCatalog(live, { ...options, ...(metadata === undefined ? {} : { metadata }) });
			} catch {
				metadataError = "metadata_invalid";
				availability = "unavailable";
				enriched = projectCatalog(live, options);
			}
			const diagnostics = [...enriched.diagnostics];
			for (let index = 0; index < catalogSources.length; index++) {
				const source = catalogSources[index]!;
				if (enabledCatalogSources.includes(source) && !catalogs[index]) {
					diagnostics.push({ code: "external_catalog_unavailable", detail: source });
				}
			}
			if (pricingError) diagnostics.push({ code: "pricing_unavailable" });
			if (metadataError) diagnostics.push({ code: metadataError });
			if (manager.currentBinding?.generation === binding.generation && manager.currentResult?.projection === projection) {
				if (loadedPricing) pricing = loadedPricing;
				pricingCurrent = loadedPricing !== undefined;
				metadataState = availability;
			}
			return { ...enriched, diagnostics };
		})();
		return { projection, enrichment };
	};

	const manager = new DiscoveryManager(discover, [snapshot => {
		publishCurrent();
		const changed = snapshot.state !== lastNotifiedState;
		lastNotifiedState = snapshot.state;
		if (!changed || !transitionNotifications || stopped || snapshot.state === "unconfigured") return;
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
	): ProviderConfig => providerConfig(
		oauth,
		endpoint,
		models?.map(model => ({ ...model, api: guardedApi })),
		runtimeEnvironment ? RUNTIME_ENV : undefined,
		endpoint ? createBoundInferenceStream({
			expectedApi: guardedApi,
			expectedEndpoint: endpoint,
			expectedGeneration: manager.currentBinding?.generation ?? manager.status.generation,
			currentBinding: () => manager.currentBinding,
			currentModelApi: id => manager.getModelApi(id),
			currentSignal: () => manager.bindingSignal,
			reconnectSettings: () => reconnectSettings,
			liveDelivery: () => liveInference,
			vscodeAlias: () => vscodeInferenceAlias,
			stopped: () => stopped,
		}) : undefined,
		guardedApi,
	);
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
	pi.registerCommand("omniroute-admin", administrationCommand);
	pi.registerCommand("cruxomni-admin", administrationCommand);
	function publishCurrent(): void {
		if (stopped) return;
		const binding = manager.currentBinding;
		const pending = !runtimeEnvironment && config.pending;
		const projection = pending || !binding ? undefined : manager.currentResult?.projection;
		const endpoint = pending ? undefined : binding?.endpoint ?? runtimeEndpoint;
		const generation = manager.status.generation;
		latestProjection = projection;
		if (projection === publishedProjection && endpoint === publishedEndpoint && generation === publishedGeneration) return;
		publishedProjection = projection;
		publishedEndpoint = endpoint;
		publishedGeneration = generation;
		replaceProvider(runtimeProviderConfig(endpoint, projection?.models), !projection?.models.length);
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
			await synchronizeAdministration(config);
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
			} else if (pending || manager.currentBinding?.endpoint !== active?.endpoint || previousActiveGeneration !== active?.generation) {
				manager.reset();
				metadataState = "not configured";
				pricingCurrent = false;
			}
			publishCurrent();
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
			if (!synchronized.pendingValidated) await manager.refresh({ force: manual });
			if (manual) notify(ctx, `omniroute: ${readiness()}`, manager.status.stale ? "warning" : "info");
		} catch (error) {
			if (manual) notify(ctx, `omniroute: ${readiness()}`, "warning");
		}
		await synchronizeAdministration(config);
	}

	const setup = createSetupWizard({
		credentials: optionalCredentials,
		refresh: ctx => refresh(ctx, true),
		status: () => `${readiness()}; metadata=${metadataState}; catalogs=${catalogStatus()}`,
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
			else if (command === "usage" || command === "sessions" || command === "session") {
				const binding = manager.currentBinding;
				if (stopped || recoveryBlocked || bindingSyncFlight || (!runtimeEnvironment && config.pending) || !binding) {
					notify(ctx, `omniroute ${command} unavailable: no confirmed runtime connection.`, "warning");
					return;
				}
				const read = { usage: readUsage, sessions: readSessions, session: readSessionDetail }[command];
				const result = await read(binding, manager.bindingSignal, commandParts.slice(1));
				if (!stopped && !recoveryBlocked && !bindingSyncFlight && manager.currentBinding === binding && (runtimeEnvironment || !config.pending)) notify(ctx, result);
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
	pi.registerCommand("omniroute", providerCommand);
	pi.registerCommand("cruxomni", providerCommand);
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
	pi.registerCommand("omniroute-pricing", pricingCommand);
	pi.registerCommand("cruxomni-pricing", pricingCommand);

	const rebindCurrentModel = async (ctx: ContextLike): Promise<void> => {
		const current = ctx.model;
		if (!current || current.provider !== PROVIDER_ID || current.api === guardedApi
			|| !current.api.startsWith(`${OMNIROUTE_GUARDED_API}-`)) return;
		// A resumed worker can retain a model from its disposed extension instance.
		// Only the same model in this instance's validated catalog may be rebound.
		if (stopped || !manager.getModelApi(current.id)) throw Object.assign(new Error("OmniRoute model is not in the active live catalog"), { code: "inference-model-invalid" });
		const thinking = pi.getThinkingLevel();
		const rebound = buildModel({ ...current, api: guardedApi, compat: current.compatConfig });
		if (!await pi.setModel(rebound)) throw Object.assign(new Error("OmniRoute model could not be rebound to the active connection"), { code: "inference-binding-invalid" });
		if (thinking !== undefined && pi.getThinkingLevel() !== thinking) pi.setThinkingLevel(thinking);
	};
	pi.on("before_agent_start", async (_event, ctx) => {
		await rebindCurrentModel(ctx);
	});
	pi.on("session_start", async (_event, ctx) => {
		if (bindingSyncFlight) await bindingSyncFlight.catch(() => undefined);
		stopped = false;
		if (!owner) {
			registry = ctx.modelRegistry;
			owner = { current: lastProviderConfig ?? runtimeProviderConfig(), restore: () => installProvider(owner!.current) };
			const group = owners.get(registry) ?? [];
			group.push(owner);
			owners.set(registry, group);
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
		if (stopped) return;
		const settings = typeof ctx.cwd === "string" ? await getPluginSettings(PACKAGE_NAME, ctx.cwd).catch(() => ({} as Record<string, unknown>)) : {};
		if (stopped) return;
		reconnectSettings = parseReconnectSettings(settings);
		liveInference = parseLiveInferenceSetting(settings);
		vscodeInferenceAlias = parseVscodeInferenceAliasSetting(settings);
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
	});
	pi.on("session_shutdown", async (_event, ctx) => {
		if (stopped) return;
		stopped = true;
		recoveryAborter?.abort();
		invitationAborter?.abort();
		// Retire ownership before asynchronous administration cleanup can block or
		// fail. A cancelled startup may have published without joining the group.
		const retiringRegistry = registry ?? ctx?.modelRegistry;
		const group = retiringRegistry ? owners.get(retiringRegistry) : undefined;
		if (group && owner) {
			const wasCurrent = group[group.length - 1] === owner;
			const index = group.indexOf(owner);
			if (index >= 0) group.splice(index, 1);
			if (wasCurrent) {
				pi.unregisterProvider(PROVIDER_ID);
				group[group.length - 1]?.restore();
			}
			if (!group.length) owners.delete(retiringRegistry!);
		} else if (retiringRegistry) {
			pi.unregisterProvider(PROVIDER_ID);
			group?.[group.length - 1]?.restore();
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
	});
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
}

export { registerOmniRouteProvider };
