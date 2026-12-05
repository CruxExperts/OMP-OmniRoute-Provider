// Research-only: one loopback Next server and a fresh native-initialized database.
import { createHmac, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { connect } from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { observeStoredUsage } from '/work/fixture/stored-usage-cases.mjs';

if (process.cwd() !== '/work/app' || process.env.INGRESS_APPROVED_SANDBOX !== '1') throw new Error('INGRESS_SANDBOX_REQUIRED');
const dir = '/work/data';
const secret = randomBytes(32).toString('hex');
const now = Math.floor(Date.now() / 1000);
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const payload = `${encode({ alg: 'HS256' })}.${encode({ authenticated: true, iat: now, exp: now + 3600, jti: 'fixture-session' })}`;
const cookie = `auth_token=${payload}.${createHmac('sha256', secret).update(payload).digest('base64url')}`;
const db = new DatabaseSync('/work/stored-usage-data/storage.sqlite');
const child = spawn(process.execPath, ['--import', '/work/fixture/initialize.mjs', '/work/app/node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '43179'], {
  cwd: '/work/app', env: { PATH: '/runtime', HOME: '/work/home', TMPDIR: '/work/tmp', NODE_ENV: 'production', DATA_DIR: dir, INGRESS_STATE_FILE: `${dir}/state.json`, INGRESS_EVENT_FILE: `${dir}/events.jsonl`, JWT_SECRET: secret, INITIAL_PASSWORD: 'fixture-only-initial-password' }, stdio: ['ignore', 'inherit', 'inherit'],
});
async function request(path, method = 'GET', headers = {}) {
  const response = await fetch(`http://127.0.0.1:43179${path}`, { method, headers, redirect: 'manual', signal: AbortSignal.timeout(10000) });
  const reader = response.body?.getReader();
  const chunks = []; let size = 0;
  if (reader) for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 65536) { await reader.cancel(); throw new Error('INGRESS_BODY_LIMIT'); }
    chunks.push(value);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  let body; try { body = JSON.parse(text); } catch { body = null; }
  return { status: response.status, routeClass: response.headers.get('x-omniroute-route-class'), contentType: response.headers.get('content-type'), text, body };
}
try {
  const deadline = Date.now() + 45000;
  let ready = false;
  while (Date.now() < deadline && !ready) {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error('INGRESS_SERVER_EXITED');
    ready = await new Promise(resolve => { const socket = connect({ host: '127.0.0.1', port: 43179 }); socket.once('connect', () => { socket.destroy(); resolve(true); }); socket.once('error', () => resolve(false)); });
    if (!ready) await delay(100);
  }
  if (!ready) throw new Error('INGRESS_START_TIMEOUT');
  const stored = await observeStoredUsage({ db, request, headers: { cookie } });
  await writeFile(`${dir}/stored-usage-pilot.json`, JSON.stringify(stored) + '\n', { mode: 0o600, flag: 'wx' });
} finally {
  db.close();
  if (child.exitCode === null && child.signalCode === null) {
    const exited = new Promise(resolve => child.once('exit', resolve));
    child.kill('SIGTERM');
    if (!await Promise.race([exited.then(() => true), delay(2000).then(() => false)])) {
      child.kill('SIGKILL');
      if (!await Promise.race([exited.then(() => true), delay(2000).then(() => false)])) throw new Error('INGRESS_STOP_TIMEOUT');
    }
  }
}
