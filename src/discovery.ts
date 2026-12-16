import { readLiveCatalog } from "./live-catalog.ts";
import type { ExtensionContext } from "@oh-my-pi/pi-coding-agent";
import { allowsEnvironmentOptionalCredentials, loadConfig, resolveEnvironmentBinding, type PluginConfig } from "./config.ts";
import { projectCatalog, type CatalogOptions, type CatalogProjection } from "./catalog.ts";
import { loadCatalogMetadata, type CatalogMetadataSnapshot } from "./catalog-sources.ts";
import type { OptionalCredentials } from "./credentials.ts";
import type { DiscoveryBinding, DiscoveryManager } from "./health.ts";
import { readSellerPricing, type SellerPricing } from "./pricing.ts";
import { requestJson, TransportError } from "./transport.ts";

const METADATA_ENV = "OMP_OMNIROUTE_METADATA_API_KEY";
const PRICING_ENV = "OMP_OMNIROUTE_PRICING_FILE";
const MAX_BODY_BYTES = 8 * 1024 * 1024;
const MAX_JSON_DEPTH = 24;

function endpointRoot(endpoint: string): string {
	return endpoint.replace(/\/+$/, "").replace(/\/v1$/, "");
}

export function createDiscovery(deps: {
	config(): PluginConfig;
	runtimeEnvironment(): boolean;
	optionalCredentials: OptionalCredentials;
	startupSignal(): AbortSignal | undefined;
	metadataContext(signal: AbortSignal): Promise<ExtensionContext | undefined>;
	stopped(): boolean;
	settleInvitation(): Promise<void>;
	manager(): DiscoveryManager;
	setMetadataState(value: string): void;
	setPricing(value: SellerPricing | undefined): void;
}) {
	return async (binding: DiscoveryBinding, signal: AbortSignal) => {
		const sourceConfig = deps.config();
		const source = deps.runtimeEnvironment() ? resolveEnvironmentBinding(sourceConfig) : sourceConfig.pending ?? sourceConfig.active;
		const metadataBinding = source?.endpoint === binding.endpoint
			? { endpoint: binding.endpoint, generation: source.generation }
			: undefined;
		const pricingFile = sourceConfig.pricingFile ?? process.env[PRICING_ENV]?.trim();
		const environmentMetadataKey = (): string | undefined => metadataBinding && allowsEnvironmentOptionalCredentials(sourceConfig, binding.endpoint)
			? process.env[METADATA_ENV]?.trim()
			: undefined;
		const initialEnvironmentMetadataKey = environmentMetadataKey();
		const rememberedMetadata = sourceConfig.optionalCredentials?.metadata?.state === "ready";
		const sessionMetadata = metadataBinding !== undefined && deps.optionalCredentials.hasSession("metadata", metadataBinding);
		const requestSignal = deps.startupSignal() ? AbortSignal.any([signal, deps.startupSignal()!]) : signal;
		const limits = { totalBudgetMs: 10_000, maxBytes: MAX_BODY_BYTES, maxDepth: MAX_JSON_DEPTH };
		const retry = { maxRetries: 1, safeRead: true, retryStatuses: [429, 502, 503, 504] as const };
		const live = await readLiveCatalog(endpointRoot(binding.endpoint), binding.credential, requestSignal, requestJson);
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
				if (deps.manager().currentBinding?.generation === binding.generation) deps.setMetadataState(availability);
				try {
					const environmentMetadata = environmentMetadataKey();
					const owner = environmentMetadata ? undefined : await deps.metadataContext(optionalSignal);
					const credential = metadataBinding
						? await deps.optionalCredentials.resolve("metadata", metadataBinding, owner?.modelRegistry.authStorage,
							environmentMetadata ? { kind: "apiKey", value: environmentMetadata } : undefined)
						: undefined;
					const key = credential?.value;
					if (!key) {
						metadataError = "metadata_credentials_unavailable";
						availability = "unavailable";
						return undefined;
					}
					const epoch = deps.optionalCredentials.getEpoch("metadata");
					const credentialSignal = deps.optionalCredentials.getSignal("metadata");
					metadataIsCurrent = () => !deps.stopped() && !credentialSignal.aborted
						&& deps.optionalCredentials.getEpoch("metadata") === epoch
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
			if (catalogSources.length) await deps.settleInvitation();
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
			if (deps.manager().currentBinding?.generation === binding.generation && deps.manager().currentResult?.projection === projection) {
				deps.setPricing(loadedPricing);
				deps.setMetadataState(availability);
			}
			return { ...enriched, rows: projection.rows, diagnostics };
		})();
		return { projection, enrichment };
	};

}
