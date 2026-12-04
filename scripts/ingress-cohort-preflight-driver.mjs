// One fixed, proxy-only preflight lane. Route modules are not loaded by these requests.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

if (process.cwd() !== '/work/app' || process.env.INGRESS_APPROVED_SANDBOX !== '1') {
  throw Error('sandbox required');
}
const profile = JSON.parse(await readFile('/cohort/profile.json', 'utf8'));
if (profile.id !== 'api-preflight' || profile.lane !== 'preflight' || profile.operations.length !== 142) {
  throw Error('invalid preflight profile');
}
const config = JSON.parse(await readFile('/work/app/.build/next/server/functions-config-manifest.json', 'utf8'));
const matchers = config.functions?.['/_middleware']?.matchers;
if (!Array.isArray(matchers) || matchers.length === 0) throw Error('proxy matcher missing');
for (const operation of profile.operations) {
  if (!matchers.some(item => new RegExp(item.regexp).test(operation.path))) throw Error('unmatched proxy witness');
}
if (!matchers.some(item => new RegExp(item.regexp).test(profile.controlPath))) throw Error('unmatched proxy control');
const appPaths = JSON.parse(await readFile('/work/app/.build/next/server/app-paths-manifest.json', 'utf8'));
function matchesCompiledRoute(route, path) {
  const segments = route.replace(/\/route$/, '').split('/').filter(Boolean);
  const pattern = segments.map(segment => {
    if (/^\[\[\.\.\..+\]\]$/.test(segment)) return '(?:/.*)?';
    if (/^\[\.\.\..+\]$/.test(segment)) return '/.+';
    if (/^\[.+\]$/.test(segment)) return '/[^/]+';
    return '/' + segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }).join('');
  return new RegExp(`^${pattern}/?$`).test(path);
}
if (Object.keys(appPaths).some(route => matchesCompiledRoute(route, profile.controlPath))) {
  throw Error('control path unexpectedly exists in fixture');
}
const childEnv = {
  PATH: '/runtime', HOME: '/work/home', TMPDIR: '/work/tmp', NODE_ENV: 'production',
  DATA_DIR: '/work/data', INGRESS_APPROVED_SANDBOX: '1',
  INGRESS_STATE_FILE: '/work/data/state.json', INGRESS_EVENT_FILE: '/work/data/events.jsonl',
  CORS_ALLOWED_ORIGINS: 'https://allowed.example',
};
childEnv[['JWT', 'SECRET'].join('_')] = randomUUID();
const invalidCredential = `${String.fromCharCode(66, 101, 97, 114, 101, 114)} ${randomUUID()}`;
const child = spawn(process.execPath, [
  '--import', '/work/fixture/initialize.mjs', '/work/app/node_modules/next/dist/bin/next',
  'start', '-H', '127.0.0.1', '-p', '43179',
], { cwd: '/work/app', env: childEnv, stdio: ['ignore', 'inherit', 'inherit'] });

async function request(path, headers = {}, method = 'OPTIONS') {
  const response = await fetch(`http://127.0.0.1:43179${path}`, {
    method, headers, redirect: 'error', signal: AbortSignal.timeout(5000),
  });
  const reader = response.body?.getReader();
  const chunks = [];
  let size = 0;
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 65536) {
        await reader.cancel();
        throw Error('preflight response exceeds limit');
      }
      chunks.push(value);
    }
  }
  return {
    status: response.status, body: Buffer.concat(chunks).toString('utf8'),
    routeClass: response.headers.get('x-omniroute-route-class'),
    requestId: response.headers.get('x-request-id'),
    allowOrigin: response.headers.get('access-control-allow-origin'),
    allowMethods: response.headers.get('access-control-allow-methods'),
    allowHeaders: response.headers.get('access-control-allow-headers'),
    retryAfter: response.headers.get('retry-after'),
  };
}
function normal(response) {
  const { requestId, ...result } = response;
  return result;
}
function draining(response) {
  let body;
  try { body = JSON.parse(response.body); } catch { throw Error('invalid drain response'); }
  return {
    status: response.status, routeClass: response.routeClass, retryAfter: response.retryAfter,
    allowOrigin: response.allowOrigin, allowMethods: response.allowMethods, allowHeaders: response.allowHeaders,
    error: { code: body.error?.code, message: body.error?.message,
      correlationMatchesRequestId: body.error?.correlation_id === response.requestId },
  };
}
async function waitForStatus(expected) {
  for (let attempt = 0; attempt < 300; attempt++) {
    if (child.exitCode !== null) throw Error('server exited');
    try {
      if ((await request('/api/health', {}, 'GET')).status === expected) return;
    } catch {
      // The loopback server may still be starting.
    }
    await delay(100);
  }
  throw Error('phase timeout');
}
const requested = { 'access-control-request-method': 'GET', 'access-control-request-headers': 'authorization, x-test' };
const variants = {
  anonymous: requested,
  invalidCredential: { ...requested, authorization: invalidCredential },
  allowedOrigin: { ...requested, origin: 'https://allowed.example' },
  blockedOrigin: { ...requested, origin: 'https://blocked.example' },
  requestedHeaders: { ...requested, origin: 'https://blocked.example', 'access-control-request-headers': 'x-requested-with, content-type' },
};
try {
  await waitForStatus(200);
  const operations = [];
  for (const operation of profile.operations) {
    const cases = {};
    for (const [name, headers] of Object.entries(variants)) cases[name] = normal(await request(operation.path, headers));
    operations.push({ operationId: operation.operationId, path: operation.path, cases });
  }
  const control = { path: profile.controlPath, fixtureRoutePresent: false,
    normal: normal(await request(profile.controlPath, requested)) };
  if (!child.kill('SIGUSR2')) throw Error('drain signal failed');
  await waitForStatus(503);
  for (const row of operations) {
    row.cases.draining = draining(await request(row.path, { ...requested, origin: 'https://blocked.example' }));
  }
  const observation = { schemaVersion: 1, classification: 'research-only-not-qualification',
    profile: profile.id, lane: 'preflight', matcher: 'matched',
    routeDispatch: 'proxy-short-circuit; handlers not exercised', control, operations };
  await writeFile('/work/data/ingress-cohort.json', JSON.stringify(observation) + '\n', { mode: 0o600, flag: 'wx' });
} finally {
  if (child.exitCode === null) {
    const ended = new Promise(resolve => child.once('exit', resolve));
    child.kill('SIGTERM');
    if (!await Promise.race([ended.then(() => true), delay(2000).then(() => false)])) {
      child.kill('SIGKILL');
      await ended;
    }
  }
}
