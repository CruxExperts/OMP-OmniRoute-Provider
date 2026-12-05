// Private research-only matched Next ingress; no raw response is persisted.
import assert from 'node:assert/strict';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { readFile, writeFile, unlink } from 'node:fs/promises';
import { connect } from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
if (process.cwd() !== '/work/app' || process.env.INGRESS_APPROVED_SANDBOX !== '1') throw Error('sandbox required');
const paths = ['/api/settings/compression', '/api/settings/compression/mcp-accessibility', '/api/settings/compression/run-telemetry'];
const config = JSON.parse(await readFile('/work/app/.build/next/server/functions-config-manifest.json', 'utf8'));
const matchers = config.functions?.['/_middleware']?.matchers;
if (!Array.isArray(matchers) || paths.some(path => !matchers.some(item => new RegExp(item.regexp).test(path)))) throw Error('proxy matcher missing');
const secret = randomBytes(32).toString('hex');
const now = Math.floor(Date.now() / 1000);
const enc = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const message = `${enc({ alg: 'HS256' })}.${enc({ authenticated: true, iat: now, exp: now + 3600, jti: 'fixture-session' })}`;
const cookie = `auth_token=${message}.${createHmac('sha256', secret).update(message).digest('base64url')}`;
const roleKeys = Object.fromEntries(['manage', 'admin', 'unscoped'].map(role => [role, `fixture-compression-key-${role}`]));
const roleTokens = Object.fromEntries(['read', 'write', 'admin'].map(role => [role, `oma_live_fixture_${role}_only`]));
const state = JSON.parse(await readFile('/work/data/state.json', 'utf8'));
const hash = value => createHash('sha256').update(value).digest('hex');
state.apiKeys = Object.entries(roleKeys).map(([role, key]) => ({ id: `key-${role}`, key_hash: hash(key), is_active: 1, is_banned: 0, scopes: JSON.stringify(role === 'unscoped' ? [] : [role]) }));
state.tokens = Object.entries(roleTokens).map(([scope, token]) => ({ id: `token-${scope}`, token_hash: hash(token), token_prefix: 'oma_live_fixtu', name: `token-${scope}`, scope, created_at: '2025-01-01T00:00:00.000Z', last_used_at: null, expires_at: null, revoked_at: null }));
await writeFile('/work/data/state.json', JSON.stringify(state), { mode: 0o600 });
const db = new DatabaseSync('/work/compression-config-http-data/storage.sqlite');
const child = spawn(process.execPath, ['--import', '/work/fixture/initialize.mjs', '/work/app/node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '43179'], {
 cwd: '/work/app', env: { PATH: '/runtime', HOME: '/work/home', TMPDIR: '/work/tmp', NODE_ENV: 'production', DATA_DIR: '/work/data', INGRESS_STATE_FILE: '/work/data/state.json', INGRESS_EVENT_FILE: '/work/data/events.jsonl', JWT_SECRET: secret, INITIAL_PASSWORD: 'fixture-only-initial-password' }, stdio: ['ignore', 'inherit', 'inherit'],
});
const project = (index, body) => {
 const num = n => { assert.equal(typeof n, 'number'); assert.ok(Number.isFinite(n)); return n; };
 const bool = b => { assert.equal(typeof b, 'boolean'); return b; };
 if (index === 0) return { enabled: bool(body.enabled), defaultMode: body.defaultMode, autoTriggerMode: body.autoTriggerMode, autoTriggerTokens: num(body.autoTriggerTokens), cacheMinutes: num(body.cacheMinutes), preserveSystemPrompt: bool(body.preserveSystemPrompt), preserveSystemPromptMode: body.preserveSystemPromptMode, ultraEngine: body.ultraEngine, ultraSlmPrewarm: bool(body.ultraSlmPrewarm), aggressive: { maxTokensPerMessage: num(body.aggressive.maxTokensPerMessage) } };
 if (index === 1) return { enabled: bool(body.enabled), maxTextChars: num(body.maxTextChars) };
 return Object.fromEntries(['totalRuns', 'totalTokensSaved', 'runsWithStyles', 'bypassCount', 'totalOutputTokens'].map(k => [k, num(body[k])]));
};
async function get(index, credential, expected) {
 const headers = credential === 'session' ? { cookie } : credential === 'invalid' ? { authorization: `Bearer ${randomBytes(16).toString('hex')}` } : credential.startsWith('key-') ? { authorization: `Bearer ${roleKeys[credential.slice(4)]}` } : credential.startsWith('oma-') ? { authorization: `Bearer ${roleTokens[credential.slice(4)]}` } : {};
 const response = await fetch(`http://127.0.0.1:43179${paths[index]}`, { headers, redirect: 'error', signal: AbortSignal.timeout(10000) });
 assert.equal(response.status, expected); assert.equal(response.headers.get('x-omniroute-route-class'), 'MANAGEMENT');
 assert.match(response.headers.get('content-type') ?? '', /^application\/json(?:;|$)/i);
 const raw = await response.text(); assert.ok(Buffer.byteLength(raw) <= 65536);
 return JSON.parse(raw);
}
const table = () => db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'compression_run_telemetry'").get().n === 1;
try {
 const deadline = Date.now() + 45000; let ready = false;
 while (Date.now() < deadline && !ready) {
  if (child.exitCode !== null || child.signalCode !== null) throw Error('server exited');
  ready = await new Promise(resolve => { const socket = connect({ host: '127.0.0.1', port: 43179 }); socket.once('connect', () => { socket.destroy(); resolve(true); }); socket.once('error', () => resolve(false)); });
  if (!ready) await delay(100);
 }
 if (!ready) throw Error('server start timeout');
 const tableBefore = table(); assert.equal(tableBefore, false);
 for (let i = 0; i < paths.length; i++) { await get(i, 'anonymous', 401); await get(i, 'invalid', 403); }
 assert.equal(table(), false);
 const defaults = []; for (let i = 0; i < paths.length; i++) defaults.push(project(i, await get(i, 'session', 200)));
 assert.deepEqual(defaults, [{ enabled: false, defaultMode: 'off', autoTriggerMode: 'lite', autoTriggerTokens: 0, cacheMinutes: 5, preserveSystemPrompt: true, preserveSystemPromptMode: 'always', ultraEngine: 'heuristic', ultraSlmPrewarm: false, aggressive: { maxTokensPerMessage: 2048 } }, { enabled: true, maxTextChars: 50000 }, { totalRuns: 0, totalTokensSaved: 0, runsWithStyles: 0, bypassCount: 0, totalOutputTokens: 0 }]);
 assert.equal(table(), true);
 const roles = {};
 for (const [name, expected] of [['key-manage', 200], ['key-admin', 200], ['key-unscoped', 403], ['oma-read', 401], ['oma-write', 401], ['oma-admin', 401]]) {
  for (let i = 0; i < paths.length; i++) await get(i, name, expected);
  roles[name] = expected;
 }
 const comboDefaultPresent = db.prepare('SELECT count(*) AS n FROM compression_combos WHERE is_default = 1').get().n === 1;
 assert.equal(comboDefaultPresent, true);
 const put = db.prepare("INSERT OR REPLACE INTO key_value(namespace,key,value) VALUES ('compression',?,?)");
 put.run('enabled', 'true'); put.run('defaultMode', '"ultra"'); put.run('autoTriggerMode', '"standard"'); put.run('autoTriggerTokens', '512'); put.run('cacheMinutes', '15'); put.run('preserveSystemPrompt', 'false'); put.run('preserveSystemPromptMode', '"never"'); put.run('ultraEngine', '"slm"'); put.run('ultraSlmPrewarm', 'true'); put.run('aggressiveConfig', '{"maxTokensPerMessage":4000}'); put.run('aggressive', '{"maxTokensPerMessage":5000}');
 put.run('mcpAccessibility', '{"enabled":false,"maxTextChars":700,"private":"fixture-private"}');
 db.prepare('INSERT INTO compression_run_telemetry(timestamp,tokens_before,tokens_after,output_styles,output_style_bypass,output_tokens) VALUES (?,?,?,?,?,?)').run(1,100,40,'[{"id":"fixture-private"}]','fixture-private',5);
 assert.deepEqual(project(0, await get(0, 'session', 200)), defaults[0]);
 await delay(5200);
 const populated = []; for (let i = 0; i < paths.length; i++) { const body = await get(i, 'session', 200); if (i === 2) assert.ok(JSON.stringify(body).includes('fixture-private')); populated.push(project(i, body)); }
 assert.deepEqual(populated, [{ enabled: true, defaultMode: 'ultra', autoTriggerMode: 'standard', autoTriggerTokens: 512, cacheMinutes: 15, preserveSystemPrompt: false, preserveSystemPromptMode: 'never', ultraEngine: 'slm', ultraSlmPrewarm: true, aggressive: { maxTokensPerMessage: 5000 } }, { enabled: false, maxTextChars: 700 }, { totalRuns: 1, totalTokensSaved: 60, runsWithStyles: 1, bypassCount: 1, totalOutputTokens: 5 }]);
 put.run('mcpAccessibility', '{broken'); assert.deepEqual(project(1, await get(1, 'session', 200)), defaults[1]);
 await writeFile('/work/data/compression-config-fail', '1', { mode: 0o600, flag: 'wx' });
 try {
  await delay(5200); await get(0, 'session', 500); await get(1, 'session', 500);
  assert.deepEqual(project(2, await get(2, 'session', 200)), defaults[2]);
 } finally { await unlink('/work/data/compression-config-fail'); }
 const events = (await readFile('/work/data/events.jsonl', 'utf8')).split('\n').filter(Boolean).map(line => JSON.parse(line));
 assert.equal(events.filter(item => String(item.event).startsWith('unsupported:')).length, 0);
 const prewarmBoundaryCalls = events.filter(item => item.event === 'compression:prewarm-boundary').length;
 assert.ok(prewarmBoundaryCalls >= 1);
 const observation = { prewarmBoundaryObserved: true, roles, comboDefaultPresent, unsupportedOperations: 0, matched: true, denied: [401,401,401], invalid: [403,403,403], defaults, populated, malformedMcpDefaults: true, warmCacheObserved: true, tableBefore, tableAfter: table(), failure: [500,500,200], telemetryFailureEqualsEmpty: true, projectedPrivateTextExcluded: true };
 assert.ok(!JSON.stringify(observation).includes('fixture-private'));
 await writeFile('/work/data/compression-config-http.json', JSON.stringify(observation) + '\n', { mode: 0o600, flag: 'wx' });
} finally {
 db.close();
 if (child.exitCode === null && child.signalCode === null) {
  const exited = new Promise(resolve => child.once('exit', resolve)); child.kill('SIGTERM');
  if (!await Promise.race([exited.then(() => true), delay(2000).then(() => false)])) { child.kill('SIGKILL'); if (!await Promise.race([exited.then(() => true), delay(2000).then(() => false)])) throw Error('server stop timeout'); }
 }
}
