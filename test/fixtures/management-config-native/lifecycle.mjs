// Direct pinned source and native SQLite research; no HTTP or authorization claim.
import { writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
const name = process.argv[2], phase = process.argv[3];
const allowed = ['task-routing', 'background-degradation', 'cli-versions', 'ip-filter', 'tier-config'];
if (!allowed.includes(name) || !['cold', 'warm'].includes(phase) || process.cwd() !== '/work/app'
    || process.env.INGRESS_APPROVED_SANDBOX !== '1' || process.env.DATA_DIR !== `/work/management-read-${name}`) throw Error('invalid isolated management fixture');
const snapshot = () => ({ databasePresent: existsSync(path.join(process.env.DATA_DIR, 'storage.sqlite')),
  taskInitialized: Object.hasOwn(globalThis, '__omniroute_taskRouting_config__'),
  backgroundInitialized: Object.hasOwn(globalThis, '__omniroute_backgroundDegradation_config__') });
const beforeImport = snapshot();
if (phase === 'cold' && beforeImport.databasePresent) throw Error('cold database already exists');
const route = await import(`../../app/api/settings/${name}/route.ts`);
const afterImport = snapshot();
// The upstream guard treats an absent Request as a trusted in-process call.
// HTTP and authorization are proven separately by the matched proxy fixture.
const response = await route.GET(), body = await response.json(), afterGet = snapshot();
if (response.status !== 200) throw Error(`unexpected management settings status: ${response.status}`);
const count = value => { if (!Array.isArray(value)) throw Error('invalid list'); return value.length; };
const object = value => { if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('invalid object'); return value; };
let projection;
if (name === 'task-routing') projection = { enabled: body.enabled, detectionEnabled: body.detectionEnabled, taskModelCount: Object.keys(object(body.taskModelMap)).length };
else if (name === 'background-degradation') projection = { enabled: body.enabled, mappingCount: Object.keys(object(body.degradationMap)).length, patternCount: count(body.detectionPatterns) };
else if (name === 'cli-versions') projection = { sources: body.items.map(item => item.source) };
else if (name === 'ip-filter') projection = { enabled: body.enabled, mode: body.mode, blacklistCount: count(body.blacklist), whitelistCount: count(body.whitelist), tempBanCount: count(body.tempBans) };
else projection = { providerOverrideCount: count(body.providerOverrides), modelOverrideCount: count(body.modelOverrides), freeProviderCount: count(body.freeProviders) };
await writeFile(`/work/management-read-${name}-${phase}.json`, JSON.stringify({ name, phase, beforeImport, afterImport, afterGet, status: response.status, projection }) + '\n', { mode: 0o600, flag: 'wx' });
const { closeDbInstance } = await import('./core.ts');
await closeDbInstance();
