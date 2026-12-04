import { afterEach, expect, test } from "bun:test";
import { formatSessions, formatUsage, readSessionDetail, readSessions, readUsage } from "../src/usage.ts";

const servers: Array<{ stop(): void }> = [];
afterEach(() => { for (const server of servers.splice(0)) server.stop(); });

const payload = {
	apiKey: { id: "secret-id", name: "secret-name" },
	usage: {
		cost: { usedUsd: 4, limitUsd: 10, remainingUsd: 6 },
		daily: { costUsd: 1, requests: 2, tokens: { total: 3 } },
		weekly: { costUsd: 4, requests: 5, tokens: { total: 6 } },
	},
	limits: [{ source: "budget", window: "monthly", metric: "usd", scope: { type: "global", value: "secret-value" }, used: 4, limit: 10, remaining: 6, exceeded: false }],
	accountQuotas: [{ name: "secret-account" }],
};

test("reads current-key usage with bearer authentication and emits only safe fields", async () => {
	let method = "";
	let path = "";
	let authorization = "";
	const server = Bun.serve({ port: 0, fetch(request) {
		method = request.method; path = new URL(request.url).pathname; authorization = request.headers.get("authorization") ?? "";
		return Response.json(payload);
	} });
	servers.push(server);
	const output = await readUsage({ endpoint: `http://127.0.0.1:${server.port}/v1`, credential: "secret-key", generation: 1 }, undefined);
	expect([method, path, authorization]).toEqual(["GET", "/v1/me/status", "Bearer secret-key"]);
	expect(output).toContain("today UTC: $1, requests=2, tokens=3");
	expect(output).toContain("budget/monthly/usd/global: used=4, limit=10, remaining=6, exceeded=false");
	expect(output).not.toContain("secret");
});

test("paginates all limits within the notification bound and rejects bad pages before requesting", async () => {
	let requests = 0;
	const limits = Array.from({ length: 22 }, (_, index) => ({ ...payload.limits[0], used: 100000000 + index }));
	const server = Bun.serve({ port: 0, fetch(request) {
		requests++;
		expect(request.headers.get("authorization")).toBe("Bearer secret-key");
		return Response.json({ ...payload, limits });
	} });
	servers.push(server);
	const binding = { endpoint: `http://127.0.0.1:${server.port}`, credential: "secret-key", generation: 1 };
	for (const args of [["0"], ["-1"], ["1.5"], ["2", "extra"], ["9007199254740992"]]) {
		expect(await readUsage(binding, undefined, args)).toContain("positive whole page number");
	}
	expect(requests).toBe(0);
	const pages = await Promise.all([readUsage(binding, undefined), readUsage(binding, undefined, ["2"]), readUsage(binding, undefined, ["3"])]);
	for (const [index, output] of pages.entries()) {
		expect(output.length).toBeLessThanOrEqual(2000);
		expect(output).toContain(`limits total=22, page=${index + 1}/3`);
		expect(output).not.toContain("secret");
		if (index < 2) expect(output).toContain(`next: /omniroute usage ${index + 2}`);
	}
	for (let index = 0; index < limits.length; index++) {
		expect(pages[Math.floor(index / 8)]).toContain(`used=${100000000 + index},`);
	}
	expect(await readUsage(binding, undefined, ["4"])).toContain("page out of range; total pages=3");
	expect(formatUsage({ ...payload, limits: [] }, 2)).toContain("page out of range; total pages=1");
});

test("maximum-width finite numbers cannot overflow a usage notification", () => {
	const maximum = 1.7976931348623157e+308;
	const extreme = { costUsd: maximum, requests: maximum, tokens: { total: maximum } };
	const row = { source: "usage_limit", window: "monthly", metric: "requests", scope: { type: "provider" }, used: maximum, limit: maximum, remaining: maximum, exceeded: false };
	const output = formatUsage({ usage: { daily: extreme, weekly: extreme, cost: { usedUsd: maximum, limitUsd: maximum, remainingUsd: maximum } }, limits: Array(16).fill(row) });
	expect(output.length).toBeLessThanOrEqual(2000);
	expect(output).toContain("next: /omniroute usage 2");
	expect(output.match(/usage_limit\/monthly\/requests\/provider/g)).toHaveLength(8);
});

test("handles absent route, denied key, malformed response and cancellation safely", async () => {
	let status = 404;
	const server = Bun.serve({ port: 0, fetch() { return status === 200 ? Response.json({ error: "secret" }) : new Response("secret", { status }); } });
	servers.push(server);
	const binding = { endpoint: `http://127.0.0.1:${server.port}`, credential: "secret", generation: 1 };
	expect(await readUsage(binding, undefined)).toContain("does not expose");
	status = 403;
	expect(await readUsage(binding, undefined)).toContain("not authorized");
	status = 200;
	expect(await readUsage(binding, undefined)).toContain("request or response failed");
	const controller = new AbortController(); controller.abort();
	expect(await readUsage(binding, controller.signal)).not.toContain("secret");
});

test("does not echo untrusted text or invalid numeric values", () => {
	const output = formatUsage({ ...payload, limits: [{ ...payload.limits[0], source: "secret", used: "secret" }] });
	expect(output).toContain("other/monthly/usd/global: used=unavailable");
	expect(output).not.toContain("secret");
});

test("reads a bounded session list using the active key and preserves the endpoint prefix", async () => {
	let seen = "";
	const row = { id: "secret-id", apiKeyName: "secret-key-name", projectPath: "/private/path", lastProvider: "secret-provider", lastModel: "secret-model", lastSeenAt: "2026-11-17T12:30:00Z", requestCount: 4, errorCount: 1, tokens: { total: 300 }, costUsd: 0.25, unpricedCount: 2 };
	const server = Bun.serve({ port: 0, fetch(request) {
		const url = new URL(request.url);
		seen = `${request.method} ${url.pathname}${url.search} ${request.headers.get("authorization")}`;
		return Response.json({ total: 20, sessions: Array(11).fill(row), limit: 10, offset: 0 });
	} });
	servers.push(server);
	const output = await readSessions({ endpoint: `http://127.0.0.1:${server.port}/prefix/v1`, credential: "secret-key", generation: 1 }, undefined);
	expect(seen).toBe("GET /prefix/v1/me/sessions?limit=10 Bearer secret-key");
	expect(output).toContain("total=20, showing=10");
	expect(output).toContain("last seen=2026-11-17T12:30:00.000Z, requests=4, errors=1, tokens=300, cost=$0.25, unpriced=2");
	expect(output).toContain("additional sessions omitted");
	expect(output).not.toContain("#11");
	expect(output).not.toContain("secret");
	expect(output).not.toContain("/private/path");
});

test("session responses handle empty, malformed, unauthorized, missing and cancelled reads", async () => {
	let status = 404;
	const server = Bun.serve({ port: 0, fetch() { return status === 200 ? Response.json({ sessions: "secret" }) : new Response("secret", { status }); } });
	servers.push(server);
	const binding = { endpoint: `http://127.0.0.1:${server.port}`, credential: "secret", generation: 1 };
	expect(formatSessions({ total: 0, sessions: [] })).toContain("total=0, showing=0; none reported");
	expect(formatSessions({ total: 1, sessions: [{ lastSeenAt: "secret", requestCount: "secret" }] })).toContain("last seen=unavailable, requests=unavailable");
	expect(await readSessions(binding, undefined)).toContain("does not expose");
	status = 403;
	expect(await readSessions(binding, undefined)).toContain("not authorized");
	status = 200;
	expect(await readSessions(binding, undefined)).toContain("request or response failed");
	const controller = new AbortController(); controller.abort();
	expect(await readSessions(binding, controller.signal)).not.toContain("secret");
});


test("session pages request the correct offset and reject invalid input before sending credentials", async () => {
	const urls: string[] = [];
	const server = Bun.serve({ port: 0, fetch(request) {
		urls.push(new URL(request.url).search);
		return Response.json({ total: 15, sessions: [{ requestCount: 4 }] });
	} });
	servers.push(server);
	const binding = { endpoint: `http://127.0.0.1:${server.port}`, credential: "test-key", generation: 1 };
	expect(await readSessions(binding, undefined, ["2"])).toContain("#11: last seen=");
	for (const args of [["-1"], ["0"], ["1.5"], ["2", "extra"], ["9007199254741000"]]) {
		expect(await readSessions(binding, undefined, args)).toContain("positive whole page number");
	}
	expect(urls).toEqual(["?limit=10&offset=10"]);
});

test("fetches one key-owned session and displays only request metrics", async () => {
	const id = "as_" + "a".repeat(32);
	const seen: string[] = [];
	let status = 200;
	const server = Bun.serve({ port: 0, fetch(request) {
		seen.push(new URL(request.url).pathname);
		expect(request.headers.get("authorization")).toBe("Bearer fixture-key");
		return Response.json({ session: { requestCount: 4, errorCount: 1, id },
			recentRequests: [{ timestamp: "2026-11-17T12:30:00Z", success: true, tokens: { input: 6, output: 2 }, latencyMs: 42, connectionId: "private-field" }] }, { status });
	} });
	servers.push(server);
	const binding = { endpoint: `http://127.0.0.1:${server.port}/prefix`, credential: "fixture-key", generation: 1 };
	expect(await readSessionDetail(binding, undefined, ["../other"])).toContain("session ID");
	const detail = await readSessionDetail(binding, undefined, [id]);
	expect(detail).toContain("success, input=6, output=2, latency=42 ms");
	expect(detail).not.toContain(id);
	expect(detail).not.toContain("private-field");
	status = 404;
	expect(await readSessionDetail(binding, undefined, [id])).toContain("no matching session");
	expect(seen).toEqual(Array(2).fill(`/prefix/v1/me/sessions/${id}`));
});
