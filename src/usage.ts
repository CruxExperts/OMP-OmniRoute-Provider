import { requestJson, TransportError } from "./transport.ts";
import type { DiscoveryBinding } from "./health.ts";

const record = (value: unknown): Record<string, unknown> | undefined =>
	value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const number = (value: unknown): string => typeof value === "number" && Number.isFinite(value) && value >= 0 ? String(value) : "unavailable";
const choice = (value: unknown, allowed: readonly string[]): string => typeof value === "string" && allowed.includes(value) ? value : "other";

/** Render only known numeric fields and fixed labels; never echo upstream strings. */
export function formatUsage(value: unknown): string {
	const root = record(value);
	const usage = record(root?.usage);
	const daily = record(usage?.daily);
	const weekly = record(usage?.weekly);
	const cost = record(usage?.cost);
	if (!daily || !weekly || !cost || !Array.isArray(root?.limits)) throw new Error("invalid_usage");
	const window = (name: string, item: Record<string, unknown>): string =>
		`${name}: $${number(item.costUsd)}, requests=${number(item.requests)}, tokens=${number(record(item.tokens)?.total)}`;
	const limits = root.limits.slice(0, 20).map((entry: unknown) => {
		const item = record(entry);
		if (!item) return "invalid limit";
		const source = choice(item.source, ["usage_limit", "budget", "token_limit", "key_quota"]);
		const metric = choice(item.metric, ["usd", "tokens", "requests"]);
		const period = choice(item.window, ["minute", "daily", "weekly", "monthly"]);
		const scope = choice(record(item.scope)?.type, ["global", "provider", "model"]);
		return `${source}/${period}/${metric}/${scope}: used=${number(item.used)}, limit=${number(item.limit)}, remaining=${number(item.remaining)}, exceeded=${typeof item.exceeded === "boolean" ? item.exceeded : "unknown"}`;
	});
	return `omniroute usage: ${window("today UTC", daily)}; ${window("week UTC", weekly)}; budget: used=$${number(cost.usedUsd)}, limit=${cost.limitUsd === null ? "none" : `$${number(cost.limitUsd)}`}, remaining=${cost.remainingUsd === null ? "none" : `$${number(cost.remainingUsd)}`}; limits: ${limits.length ? limits.join("; ") : "none reported"}${root.limits.length > 20 ? "; additional limits omitted" : ""}`;
}

export async function readUsage(binding: DiscoveryBinding, signal: AbortSignal | undefined): Promise<string> {
	try {
		const root = binding.endpoint.replace(/\/+$/, "").replace(/\/v1$/, "");
		const value = await requestJson(`${root}/v1/me/status`, binding.credential, { totalBudgetMs: 10_000, maxBytes: 256 * 1024, maxDepth: 24 }, signal);
		return formatUsage(value);
	} catch (error) {
		if (error instanceof TransportError && error.code === "http") {
			if (error.status === 404 || error.status === 405) return "omniroute usage unavailable: this gateway does not expose current-key usage.";
			if (error.status === 401 || error.status === 403) return "omniroute usage unavailable: the current key is not authorized for self-usage.";
		}
		return "omniroute usage unavailable: the gateway request or response failed.";
	}
}
