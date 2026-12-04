// Shared lane: bounded anonymous read probes against the actual Next transport.
import { spawn } from 'node:child_process';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

if (process.cwd() !== '/work/app' || process.env.INGRESS_APPROVED_SANDBOX !== '1') {
  throw Error('sandbox required');
}
const profile = JSON.parse(await readFile('/cohort/profile.json', 'utf8'));
if (profile.schemaVersion !== 1 || !['lifecycle-read', 'matched-json-read'].includes(profile.lane)
    || !Array.isArray(profile.operations) || profile.operations.length < 1 || profile.operations.length > 128) {
  throw Error('unsupported cohort');
}
const config = JSON.parse(await readFile('/work/app/.build/next/server/functions-config-manifest.json', 'utf8'));
const matchers = config.functions?.['/_middleware']?.matchers;
if (!Array.isArray(matchers) || !matchers.length) throw Error('proxy matcher missing');
for (const operation of profile.operations) {
  const validMethod = ['GET', 'HEAD'].includes(operation.method);
  const validPath = /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(operation.path);
  const matched = matchers.some(item => new RegExp(item.regexp).test(operation.path));
  if (!validMethod || !validPath || matched !== (profile.lane === 'matched-json-read')) throw Error('unsupported cohort route');
}

const childEnv = {
  PATH: '/runtime', HOME: '/work/home', TMPDIR: '/work/tmp', NODE_ENV: 'production',
  DATA_DIR: '/work/data', INGRESS_APPROVED_SANDBOX: '1',
  INGRESS_STATE_FILE: '/work/data/state.json', INGRESS_EVENT_FILE: '/work/data/events.jsonl',
};
childEnv[['JWT', 'SECRET'].join('_')] = randomUUID();
const secret = childEnv[['JWT', 'SECRET'].join('_')];
const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const unsigned = `${b64({ alg: 'HS256' })}.${b64({ authenticated: true, iat: now, exp: now + 3600, jti: 'fixture-session' })}`;
const session = `${unsigned}.${createHmac('sha256', secret).update(unsigned).digest('base64url')}`;
const invalidCredential = `${String.fromCharCode(66, 101, 97, 114, 101, 114)} ${randomUUID()}`;

const child = spawn(process.execPath, [
  '--import', '/work/fixture/initialize.mjs', '--import', '/cohort/bootstrap.mjs',
  '/work/app/node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '43179',
], {
  cwd: '/work/app',
  env: childEnv,
  stdio: ['ignore', 'inherit', 'inherit'],
});

async function request(operation, credential) {
  const response = await fetch(`http://127.0.0.1:43179${operation.path}`, {
    method: operation.method,
    headers: credential === 'invalidCredential' ? { authorization: invalidCredential } : credential === 'session' ? { cookie: `auth_token=${session}` } : {},
    redirect: 'error', signal: AbortSignal.timeout(5000),
  });
  const reader = response.body?.getReader();
  const chunks = [];
  let bytes = 0;
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > (profile.lane === 'matched-json-read' ? 524288 : 65536)) {
        await reader.cancel();
        throw Error('cohort response exceeds limit');
      }
      chunks.push(value);
    }
  }
  return {
    status: response.status,
    body: Buffer.concat(chunks).toString('utf8'),
    contentType: response.headers.get('content-type'),
    cacheControl: response.headers.get('cache-control'),
    contentLength: response.headers.get('content-length'),
    routeClass: response.headers.get('x-omniroute-route-class'),
    ...(profile.lane === 'matched-json-read' ? { requestId: response.headers.get('x-request-id') } : {}),
  };
}

async function waitForStatus(expected) {
  const operation = profile.operations[0];
  for (let attempt = 0; attempt < 300; attempt++) {
    if (child.exitCode !== null) throw Error('server exited');
    try {
      if ((await request(operation, 'anonymous')).status === expected) return;
    } catch {
      // The loopback server may still be starting.
    }
    await delay(100);
  }
  throw Error('phase timeout');
}

try {
  if (profile.lane === 'matched-json-read') {
    await waitForStatus(profile.readyStatus);
    const rows = [];
    for (const operation of profile.operations) for (const credential of ['anonymous', 'invalidCredential', 'session']) {
      const result = await request(operation, credential);
      const parsed = JSON.parse(result.body);
      const correlation = parsed?.error?.correlation_id;
      if (correlation !== undefined && (correlation !== result.requestId || !/^[0-9a-f-]{36}$/i.test(correlation))) throw Error('invalid error correlation');
      if (correlation !== undefined) delete parsed.error.correlation_id;
      const canonical = JSON.stringify(parsed);
      const normalized = { status: result.status, bodySha256: createHash('sha256').update(canonical).digest('hex'), bytes: Buffer.byteLength(canonical), contentType: result.contentType, routeClass: result.routeClass, correlated: correlation !== undefined };
      rows.push({ method: operation.method, path: operation.path, credential, result: normalized });
    }
    if (JSON.stringify(rows) !== JSON.stringify(profile.cases)) throw Error(`unexpected JSON observations: ${JSON.stringify(rows)}`);
    await writeFile('/work/data/ingress-cohort.json', JSON.stringify({ schemaVersion: 1, classification: 'research-only-not-qualification', profile: profile.id, lane: profile.lane, matcher: 'matched', cases: rows }) + '\n', { mode: 0o600, flag: 'wx' });
  } else {
  const phases = {};
  for (const [phase, signal] of [['starting', null], ['ready', 'SIGUSR1'], ['stopping', 'SIGUSR2']]) {
    const expectation = profile.phases[phase];
    if (signal && !child.kill(signal)) throw Error('signal failed');
    await waitForStatus(expectation.status);
    const rows = [];
    for (const operation of profile.operations) {
      for (const [credential, invalid] of [['anonymous', 'anonymous'], ['invalidCredential', 'invalidCredential']]) {
        const result = await request(operation, invalid);
        const expected = {
          status: expectation.status,
          body: operation.method === 'GET' ? expectation.body : '',
          contentType: 'text/plain; charset=utf-8',
          cacheControl: 'no-store',
          contentLength: String(expectation.body.length),
          routeClass: null,
        };
        if (JSON.stringify(result) !== JSON.stringify(expected)) {
          throw Error(`unexpected ${phase} ${operation.method} ${operation.path} ${credential}: ${JSON.stringify(result)}`);
        }
        rows.push({ method: operation.method, path: operation.path, credential, result });
      }
    }
    phases[phase] = rows;
  }
  const observation = {
    schemaVersion: 1, classification: 'research-only-not-qualification',
    profile: profile.id, lane: profile.lane, matcher: 'not-matched',
    lifecycleControl: 'fixture signal sets source lifecycle global', phases,
  };
  await writeFile('/work/data/ingress-cohort.json', JSON.stringify(observation) + '\n', { mode: 0o600, flag: 'wx' });
  }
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
