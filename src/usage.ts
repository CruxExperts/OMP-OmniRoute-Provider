import { requestJson, TransportError } from "./transport.ts";
import type { DiscoveryBinding } from "./health.ts";
import { endpointUrl } from "./config.ts";

const record = (value: unknown): Record<string, unknown> | undefined =>
	value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const number = (value: unknown): string => typeof value === "number" && Number.isFinite(value) && value >= 0 ? String(value) : "unavailable";
const choice = (value: unknown, allowed: readonly string[]): string => typeof value === "string" && allowed.includes(value) ? value : "other";

// Eight rows leave room for the summary and navigation even at maximum finite number widths.
const USAGE_PAGE_SIZE = 8;

/** Render only known numeric fields and fixed labels; never echo upstream strings. */
export function formatUsage(value: unknown, page = 1): string {
	const root = record(value);
	const usage = record(root?.usage);
	const daily = record(usage?.daily);
	const weekly = record(usage?.weekly);
	const cost = record(usage?.cost);
	if (!daily || !weekly || !cost || !Array.isArray(root?.limits)) throw new Error("invalid_usage");
	const window = (name: string, item: Record<string, unknown>): string =>
		`${name}: $${number(item.costUsd)}, requests=${number(item.requests)}, tokens=${number(record(item.tokens)?.total)}`;
	const pages = Math.max(1, Math.ceil(root.limits.length / USAGE_PAGE_SIZE));
	if (!Number.isSafeInteger(page) || page < 1 || page > pages) return `omniroute usage: page out of range; total pages=${pages}.`;
	const start = (page - 1) * USAGE_PAGE_SIZE;
	const limits = root.limits.slice(start, start + USAGE_PAGE_SIZE).map((entry: unknown) => {
		const item = record(entry);
		if (!item) return "invalid limit";
		const source = choice(item.source, ["usage_limit", "budget", "token_limit", "key_quota"]);
		const metric = choice(item.metric, ["usd", "tokens", "requests"]);
		const period = choice(item.window, ["minute", "daily", "weekly", "monthly"]);
		const scope = choice(record(item.scope)?.type, ["global", "provider", "model"]);
		return `${source}/${period}/${metric}/${scope}: used=${number(item.used)}, limit=${number(item.limit)}, remaining=${number(item.remaining)}, exceeded=${typeof item.exceeded === "boolean" ? item.exceeded : "unknown"}`;
	});
	return `omniroute usage: ${window("today UTC", daily)}; ${window("week UTC", weekly)}; budget: used=$${number(cost.usedUsd)}, limit=${cost.limitUsd === null ? "none" : `$${number(cost.limitUsd)}`}, remaining=${cost.remainingUsd === null ? "none" : `$${number(cost.remainingUsd)}`}; limits: ${limits.length ? limits.join("; ") : "none reported"}${pages > 1 ? `; limits total=${root.limits.length}, page=${page}/${pages}${page < pages ? `; next: /omniroute usage ${page + 1}` : ""}` : ""}`;
}

const timestamp = (value: unknown): string => {
	if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return "unavailable";
	const parsed = Date.parse(value);
	return Number.isFinite(parsed) ? new Date(parsed).toISOString() : "unavailable";
};

/** Do not expose session IDs, project paths, account names, models or providers. */
export function formatSessions(value: unknown, offset = 0): string {
	const root = record(value);
	if (!root || !Array.isArray(root.sessions)) throw new Error("invalid_sessions");
	const sessions = root.sessions.slice(0, 10).map((entry: unknown, index: number) => {
		const item = record(entry);
		if (!item) return `#${offset + index + 1}: unavailable`;
		return `#${offset + index + 1}: last seen=${timestamp(item.lastSeenAt)}, requests=${number(item.requestCount)}, errors=${number(item.errorCount)}, tokens=${number(record(item.tokens)?.total)}, cost=$${number(item.costUsd)}, unpriced=${number(item.unpricedCount)}`;
	});
	return `omniroute sessions: total=${number(root.total)}, showing=${sessions.length}; ${sessions.length ? sessions.join("; ") : "none reported"}${root.sessions.length > 10 ? "; additional sessions omitted" : ""}`;
}

function formatSessionDetail(value: unknown, page: number): string {
	const root = record(value);
	const session = record(root?.session);
	if (!session || !Array.isArray(root?.recentRequests)) throw new Error("invalid_session");
	const total = Math.min(50, root.recentRequests.length);
	const start = (page - 1) * 10;
	const recent = root.recentRequests.slice(start, start + 10).map((entry: unknown) => {
		const row = record(entry);
		if (!row) throw new Error("invalid_session_request");
		const outcome = row.success === true ? "success" : row.success === false ? "failure" : "unknown";
		return `${timestamp(row.timestamp)} ${outcome}, input=${number(record(row.tokens)?.input)}, output=${number(record(row.tokens)?.output)}, latency=${number(row.latencyMs)} ms`;
	});
	return `omniroute session: requests=${number(session.requestCount)}, errors=${number(session.errorCount)}, recent=${total}, page=${page}, showing=${recent.length}; ${recent.join("; ") || "none reported"}`;
}

async function readSelfService(
	binding: DiscoveryBinding, signal: AbortSignal | undefined, kind: "usage" | "sessions" | "session",
	path: string, format: (value: unknown) => string, query?: string,
): Promise<string> {
	try {
		const endpoint = endpointUrl(binding.endpoint, path);
		const value = await requestJson(query ? { endpoint, query } : endpoint, binding.credential, { totalBudgetMs: 10_000, maxBytes: 256 * 1024, maxDepth: 24 }, signal);
		return format(value);
	} catch (error) {
		if (error instanceof TransportError && error.code === "http") {
			if (kind === "session" && error.status === 404) return "omniroute session unavailable: no matching session for this key or gateway.";
			if (error.status === 404 || error.status === 405) return `omniroute ${kind} unavailable: this gateway does not expose current-key ${kind}.`;
			if (error.status === 401 || error.status === 403) return `omniroute ${kind} unavailable: the current key is not authorized for self-usage.`;
		}
		return `omniroute ${kind} unavailable: the gateway request or response failed.`;
	}
}

export function readUsage(binding: DiscoveryBinding, signal: AbortSignal | undefined, args: readonly string[] = []): Promise<string> {
	const page = args.length ? Number(args[0]) : 1;
	if (args.length > 1 || (args.length === 1 && !/^[1-9][0-9]*$/.test(args[0]!)) || !Number.isSafeInteger(page)) {
		return Promise.resolve("Use /omniroute usage [page] with a positive whole page number.");
	}
	return readSelfService(binding, signal, "usage", "/v1/me/status", value => formatUsage(value, page));
}
export function readSessions(binding: DiscoveryBinding, signal: AbortSignal | undefined, args: readonly string[] = []): Promise<string> {
	const page = args.length ? Number(args[0]) : 1;
	const offset = (page - 1) * 10;
	if (args.length > 1 || (args.length === 1 && !/^[1-9][0-9]*$/.test(args[0]!)) || !Number.isSafeInteger(offset + 10)) {
		return Promise.resolve("Use /omniroute sessions [page] with a positive whole page number.");
	}
	return readSelfService(binding, signal, "sessions", "/v1/me/sessions", value => formatSessions(value, offset), offset ? `limit=10&offset=${offset}` : "limit=10");
}

export function readSessionDetail(binding: DiscoveryBinding, signal: AbortSignal | undefined, args: readonly string[]): Promise<string> {
	const [id, page = "1"] = args;
	if (args.length > 2 || !id || !/^as_[0-9a-f]{32}$/.test(id) || !/^[1-5]$/.test(page)) {
		return Promise.resolve("Use /omniroute session <OmniRoute session ID> [page 1–5].");
	}
	return readSelfService(binding, signal, "session", `/v1/me/sessions/${id}`, value => formatSessionDetail(value, Number(page)));
}
