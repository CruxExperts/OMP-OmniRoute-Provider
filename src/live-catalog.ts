import { audioPair, CatalogError } from "./catalog.ts";
import { eligibleId } from "./runtime-actions.ts";
import { requestJson, TransportError } from "./transport.ts";

function invalid(): never { throw new CatalogError("invalid_live_data"); }
export class CatalogSnapshotError extends TransportError {
	constructor(readonly reason: "catalog_incomplete" | "catalog_changed") {
		super("network", "catalog snapshot unavailable");
	}
}
function record(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Nothing escapes this read until the last page belongs to the same snapshot. */
export async function readLiveCatalog(endpoint: string, key: string, signal?: AbortSignal,
	request: typeof requestJson = requestJson, path: "/v1/models" | "/v1/systemone/models" = "/v1/models",
): Promise<{ data: unknown[] }> {
	const deadline = performance.now() + 10_000;
	const data: unknown[] = [];
	const seen = new Map<string, { page: number; row: Record<string, unknown>; paired: boolean }>();
	const cursors = new Set<string>();
	let after: string | undefined;
	let legacy = false;
	let remaining = 32 * 1024 * 1024;
	let version: string | undefined;
	let restarted = false;
	for (let page = 0; page < 64; page++) {
		signal?.throwIfAborted();
		const totalBudgetMs = Math.floor(deadline - performance.now());
		if (totalBudgetMs <= 0) throw new TransportError("budget-exhausted", "catalog deadline exceeded");
		if (remaining <= 0) invalid();
		let result: unknown;
		let responseVersion: string | undefined;
		function onResponse(headers: Headers, size: number) {
			remaining -= size;
			if (/last-good|stale|build-timeout/i.test(headers.get("x-omniroute-catalog") ?? "") ||
				headers.get("x-omniroute-catalog-status")?.toLowerCase() === "partial") throw new CatalogSnapshotError("catalog_incomplete");
			responseVersion = headers.get("x-model-catalog-version") ?? undefined;
		}
		try {
			result = await request({ endpoint, path, credentials: "omit", ...(legacy ? {} : {
				catalogPage: { limit: 500, ...(after === undefined ? {} : { after }) },
			}) }, key, { totalBudgetMs, maxBytes: Math.min(remaining, 8 * 1024 * 1024), maxDepth: 24, onResponse },
			signal, { safeRead: true, maxRetries: 1 });
		} catch (error) {
			if (!legacy && page === 0 && error instanceof TransportError && (error.status === 400 || error.status === 422)) {
				legacy = true;
				page--;
				continue;
			}
			throw error;
		}
		signal?.throwIfAborted();
		if (!record(result) || !Array.isArray(result.data) || "error" in result || remaining < 0) invalid();
		const rows: unknown[] = result.data;
		const unpaged = after === undefined && !("has_more" in result) && !("last_id" in result) && !("first_id" in result);
		if (!unpaged) {
			if (typeof result.has_more !== "boolean") invalid();
			const last = rows.at(-1);
			if (result.has_more || result.last_id != null) {
				if (!eligibleId(result.last_id) || !record(last) || last.id !== result.last_id) invalid();
			}
		}
		// Restart only on a successful page with explicit version drift, not on
		// stale/partial headers, parse failures or transport errors. Keep the
		// original deadline, remaining bytes and cumulative page counter.
		if (restarted && !responseVersion?.trim()) throw new CatalogSnapshotError("catalog_changed");
		if (responseVersion !== undefined && version !== undefined && responseVersion !== version) {
			if (restarted) throw new CatalogSnapshotError("catalog_changed");
			restarted = true;
			data.length = 0;
			seen.clear();
			cursors.clear();
			after = undefined;
			version = undefined;
			continue;
		}
		if (responseVersion !== undefined) version = responseVersion;
		for (const row of rows) {
			if (record(row) && eligibleId(row.id)) {
				const previous = seen.get(row.id);
				if (!previous) seen.set(row.id, { page, row, paired: false });
				else if (previous.page !== page) {
					if (previous.paired || !audioPair(previous.row, row)) invalid();
					previous.paired = true;
				} else if (audioPair(previous.row, row)) previous.paired = true;
			}
			data.push(row);
		}
		if (performance.now() >= deadline) throw new TransportError("budget-exhausted", "catalog deadline exceeded");
		if (unpaged || result.has_more === false) return { data };
		if (legacy || !eligibleId(result.last_id) || cursors.has(result.last_id)) invalid();
		after = result.last_id;
		cursors.add(after);
	}
	return invalid();
}
