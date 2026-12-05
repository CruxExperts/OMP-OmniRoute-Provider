import {afterAll, expect, test} from 'bun:test';
import {exec} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {promisify} from 'node:util';
import ts from 'typescript';
import {CLI_SETTINGS_IDENTITIES, projectCliSettings} from '../src/admin/source-cli-settings-reads.ts';
import { projectOmpSettings } from '../src/admin/source-omp-settings.ts';
import { ompSettingsContract } from '../src/admin/source-omp-settings-contract.ts';
import { canonicalizeJson } from '../src/admin/registry.ts';
import { operationContractTemplate, operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from '../scripts/generate-contracts.ts';
import type { OperationSourceContract } from '../src/admin/eligibility.ts';
import { resolveQualificationSource } from '../scripts/route-source-store.ts';

const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const deny = (): never => { throw Error('unapproved fixture boundary'); };
const defaultSource = resolveQualificationSource(process.cwd()).root;
const sourceRoot = process.env.CLI_SETTINGS_SOURCE_ROOT ?? (existsSync(defaultSource) ? defaultSource : undefined);
let observed: unknown;
afterAll(async () => {
  if (!observed) return;
  const id = 'GET /api/cli-tools/omp-settings', testId = 'test/cli-settings-omp-detection.test.ts';
  const contract = ompSettingsContract(id, operationContractTemplate(id) as unknown as OperationSourceContract);
  const binding = operationEvidenceBinding(id, contract), caseSha256 = testCaseSourceHash(testId), output = outcomeArtifactPath(id);
  await fs.mkdir(path.dirname(output), { recursive: true, mode: 0o700 });
  await fs.writeFile(output, `${canonicalizeJson({ operationId: id, testId, caseSha256, binding, observation: observed })}\n`, { mode: 0o600 });
  testOutcomeHash(id, testId, caseSha256, binding, contract, output);
});
function compile(text: string, load: (id: string) => unknown, fakeProcess: unknown): Record<string, any> {
  const code = ts.transpileModule(text, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true}}).outputText;
  const module = {exports: {} as Record<string, any>};
  new Function('require', 'module', 'exports', 'process', 'console', code)(load, module, module.exports, fakeProcess, {log() {}, error() {}, warn() {}});
  return module.exports;
}

test.skipIf(!sourceRoot || process.platform !== 'linux')('OMP pinned GET uses real which against inert disposable PATH entries', async () => {
  const state = realpathSync(path.resolve('.agents/state'));
  const root = realpathSync(sourceRoot!);
  expect(path.isAbsolute(sourceRoot!)).toBe(true);
  expect(root).toBe(sourceRoot!);
  expect(path.relative(state, root)).not.toMatch(/^(?:\.\.(?:\/|$)|$)/);
  const source = (name: string, digest: string) => {
    const file = path.resolve(root, name);
    expect(path.relative(root, file)).not.toMatch(/^(?:\.\.(?:\/|$)|$)/);
    expect(realpathSync(file)).toBe(file);
    const bytes = readFileSync(file);
    expect(sha(bytes)).toBe(digest);
    return bytes.toString('utf8');
  };
  const parent = path.join(state, 'cli-settings-which-fixtures');
  mkdirSync(parent, {recursive: true, mode: 0o700});
  const home = mkdtempSync(path.join(parent, 'omp-'));
  const bin = path.join(home, 'path');
  mkdirSync(bin, {mode: 0o700});
  symlinkSync(realpathSync('/usr/bin/which'), path.join(bin, 'which'));
  let calls = 0, backendCalls = 0, fault = false;
  try {
    const confined = (value: unknown) => {
      if (typeof value !== 'string' || !path.isAbsolute(value)) return deny();
      const p = path.resolve(value), rel = path.relative(home, p);
      if (!rel || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) return deny();
      return p;
    };
    const sandboxFs = {
      access: async (file: unknown) => fs.access(confined(file)),
      readFile: async (file: unknown, encoding: BufferEncoding) => {
        const p = confined(file);
        if (fault) throw Object.assign(Error('private-fixture-fault'), {code: 'EACCES'});
        return fs.readFile(p, encoding);
      },
      writeFile: deny, mkdir: deny, rm: deny, unlink: deny,
    };
    const os = {homedir: () => home, platform: () => 'linux'};
    const processStub = {env: {HOME: home}};
    const next = {NextResponse: {json: (v: unknown, init?: ResponseInit) => Response.json(v, init)}};
    const guard = compile(source('src/lib/api/requireCliToolsAuth.ts', 'b891b8933256a5ad01d9c7b54ee8a366479adadcaa41e9b486784a270d91e010'), id => id === '@/lib/api/requireManagementAuth' ? {requireManagementAuth: async (r: Request) => r.headers.get('authorization') === 'Bearer fixture-manage' ? null : Response.json({error: 'denied'}, {status: 401})} : deny(), processStub);
    const helperModules: Record<string, unknown> = {'fs/promises': sandboxFs, path, os, 'next/server': next, 'js-yaml': {load: JSON.parse}, '@omniroute/open-sse/utils/error': {sanitizeErrorMessage: () => 'fixture-sanitized'}};
    const helper = compile(source('src/app/api/cli-tools/_lib/readExistingConfig.ts', 'd72eb584ffdb91311d43266b1f145f1062661c86c5d84759f9a5062e251138b4'), id => Object.hasOwn(helperModules, id) ? helperModules[id] : deny(), processStub);
    const safeExec = (command: string, options: unknown, callback: (...args: any[]) => void) => {
      expect(command).toBe('which omp');
      expect(options).toEqual({windowsHide: true});
      calls++;
      return exec(command, {env: {PATH: bin, HOME: home}, timeout: 3000}, callback);
    };
    const modules: Record<string, unknown> = {
      'next/server': next, 'child_process': {exec: safeExec}, util: {promisify}, path, os, 'fs/promises': sandboxFs,
      'js-yaml': {dump: deny}, '@/lib/api/requireCliToolsAuth': guard,
      '@/lib/db/omp': {getOmpCredentials: () => {backendCalls++; return {baseUrl: 'fixture-private', apiKey: 'fixture-private', hasOmniRoute: false};}, saveOmpCredentials: deny, deleteOmpCredentials: deny},
      '@/shared/constants/ompRoles': {OMP_ROLE_IDS: ['default']}, '../_lib/readExistingConfig': helper,
      '@omniroute/open-sse/utils/error': {sanitizeErrorMessage: () => 'fixture-sanitized'},
    };
    const identity = CLI_SETTINGS_IDENTITIES['GET /api/cli-tools/omp-settings']!;
    const route = compile(source('src/app/api/cli-tools/omp-settings/route.ts', identity[0]), id => Object.hasOwn(modules, id) ? modules[id] : id.startsWith('@/') ? new Proxy({}, {get: () => deny}) : deny(), processStub);
    const request = async (authorized: boolean) => {
      const response = await route.GET(new Request('http://fixture.invalid/api/cli-tools/omp-settings', {headers: authorized ? {authorization: 'Bearer fixture-manage'} : {}}));
      return {status: response.status, body: await response.json()};
    };
    const project = (body: unknown) => projectCliSettings({operationId: 'GET /api/cli-tools/omp-settings', sha256: identity[0], gitBlobSha: identity[1]}, body);
    expect((await request(false)).status).toBe(401);
    expect(calls).toBe(0);
    expect(backendCalls).toBe(0);
    expect(project((await request(true)).body)).toEqual({installed: false, runnable: null, configured: null});
    const fake = path.join(bin, 'omp');
    writeFileSync(fake, Buffer.alloc(64), {mode: 0o700});
    chmodSync(fake, 0o700);
    const inertHash = sha(readFileSync(fake));
    const whichPresent = await request(true);
    expect(project(whichPresent.body)).toEqual({installed: true, runnable: null, configured: null});
    const projected = projectOmpSettings({operationId: 'GET /api/cli-tools/omp-settings', sha256: identity[0], gitBlobSha: identity[1]}, whichPresent.body);
    expect(projected).toEqual({detected: true, runnable: null, configured: null});
    const whichUnchanged = sha(readFileSync(fake)) === inertHash;
    expect(whichUnchanged).toBe(true);
    const agent = path.join(home, '.omp', 'agent');
    mkdirSync(agent, {recursive: true, mode: 0o700});
    writeFileSync(path.join(agent, 'models.yml'), JSON.stringify({providers: {omniroute: {baseUrl: 'fixture-private', apiKey: 'fixture-private'}}}), {mode: 0o600});
    expect(project((await request(true)).body)).toEqual({installed: true, runnable: null, configured: true});
    writeFileSync(path.join(agent, 'models.yml'), '{malformed', {mode: 0o600});
    expect(project((await request(true)).body)).toEqual({installed: true, runnable: null, configured: null});
    fault = true;
    const failed = await request(true);
    expect(failed.status).toBe(500);
    expect(JSON.stringify(failed.body)).not.toContain('private-fixture-fault');
    expect(sha(readFileSync(fake))).toBe(inertHash);
    expect(calls).toBe(5);
    rmSync(fake);
    fault = false;
    writeFileSync(path.join(agent, 'agent.db'), '', {mode: 0o600});
    expect(project((await request(true)).body).installed).toBe(true);
    expect(calls).toBe(6);
    rmSync(path.join(agent, 'agent.db'));
    const localBin = path.join(home, '.omp', 'bin');
    mkdirSync(localBin, {recursive: true, mode: 0o700});
    writeFileSync(path.join(localBin, 'omp'), Buffer.alloc(64), {mode: 0o600});
    expect(project((await request(true)).body).installed).toBe(true);
    expect(calls).toBe(7);
    observed = { before: { whichFixturePresent: true }, after: { whichFixtureUnchanged: whichUnchanged }, result: { status: whichPresent.status, body: projected } };
  } finally { rmSync(home, {recursive: true, force: true}); }
});
