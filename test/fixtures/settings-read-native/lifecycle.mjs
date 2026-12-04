// Direct source and native SQLite research only; no HTTP or authorization claim.
import { writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
const name = process.argv[2], phase = process.argv[3];
const allowed = ['auto-disable-accounts', 'combo-defaults', 'thinking-budget', 'system-prompt', 'payload-rules'];
if (!allowed.includes(name) || !['cold', 'warm'].includes(phase) || process.cwd() !== '/work/app'
    || process.env.INGRESS_APPROVED_SANDBOX !== '1' || process.env.DATA_DIR !== `/work/settings-read-${name}`) throw Error('invalid isolated settings fixture');
const globals = ['__omniroute_thinkingBudget_config__', '__omniroute_systemPrompt_config__'];
const snapshot = () => ({ databasePresent: existsSync(path.join(process.env.DATA_DIR, 'storage.sqlite')),
  thinkingInitialized: Object.hasOwn(globalThis, globals[0]), systemInitialized: Object.hasOwn(globalThis, globals[1]) });
const beforeImport = snapshot();
if (phase === 'cold' && beforeImport.databasePresent) throw Error('cold database already exists');
if (phase === 'warm' && !beforeImport.databasePresent && ['auto-disable-accounts', 'combo-defaults'].includes(name)) throw Error('warm database missing');
const route = await import(`../../app/api/settings/${name}/route.ts`);
const afterImport = snapshot();
// The upstream guard explicitly treats an absent Request as a trusted in-process caller.
// This establishes the handler/core boundary only, not the real HTTP auth boundary.
const response = await route.GET();
const body = await response.json();
const afterGet = snapshot();
let projection;
const errors = { 'auto-disable-accounts': 'Failed to read auto-disable accounts config', 'combo-defaults': 'Failed to fetch combo defaults', 'thinking-budget': 'Failed to read thinking budget config', 'system-prompt': 'Failed to read system prompt config', 'payload-rules': 'Failed to read payload rules config' };
if (response.status === 500 && body?.error === errors[name]) projection = { error: errors[name] };
else if (response.status !== 200) throw Error('unexpected settings source response');
else if (name === 'auto-disable-accounts') projection = { enabled: body.enabled, threshold: body.threshold, scope: body.scope };
else if (name === 'combo-defaults') {
  const fields = ['maxRetries','retryDelayMs','fallbackDelayMs','handoffThreshold','maxMessagesForSummary','maxComboDepth','trackMetrics','reasoningTokenBufferEnabled','zeroLatencyOptimizationsEnabled'];
  projection = { comboDefaults: Object.fromEntries(fields.filter(key => typeof body.comboDefaults?.[key] === 'number' || typeof body.comboDefaults?.[key] === 'boolean').map(key => [key, body.comboDefaults[key]])) };
} else if (name === 'thinking-budget') projection = { mode: body.mode, customBudget: body.customBudget, effortLevel: body.effortLevel };
else if (name === 'system-prompt') projection = { enabled: body.enabled };
else projection = Object.fromEntries(['default','override','filter','defaultRaw'].map(key => [key, Array.isArray(body[key]) ? body[key].length : null]));
await writeFile(`/work/settings-read-${name}-${phase}.json`, JSON.stringify({ name, phase, beforeImport, afterImport, afterGet, status: response.status, projection }) + '\n', { mode: 0o600, flag: 'wx' });
const { closeDbInstance } = await import('./core.ts');
await closeDbInstance();
