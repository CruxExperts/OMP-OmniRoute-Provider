import { afterEach, expect, test } from "bun:test";
import { formatUsage, readUsage } from "../src/usage.ts";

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
