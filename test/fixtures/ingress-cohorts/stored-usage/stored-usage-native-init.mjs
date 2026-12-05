// Executed in private scratch against the verified effective source.
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { ensureDbInitialized, getDbInstance, closeDbInstance, DATA_DIR, SQLITE_FILE } from '/work/effective-source/src/lib/db/core.ts';
if (process.env.INGRESS_APPROVED_SANDBOX !== '1' || DATA_DIR !== '/work/stored-usage-data' || SQLITE_FILE !== '/work/stored-usage-data/storage.sqlite') throw new Error('stored usage native initialization isolation mismatch');
try {
  await ensureDbInitialized();
  const db = getDbInstance();
  if (db.driver !== 'node:sqlite') throw new Error('stored usage native driver mismatch');
  for (const table of ['call_logs', 'usage_history', 'request_cost_ledger']) {
    if (db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n !== 0) throw new Error('stored usage database not empty');
  }
  const migrations = db.prepare('SELECT version, name FROM _omniroute_migrations ORDER BY version').all();
  if (!migrations.length) throw new Error('native migrations missing');
  await writeFile('/work/stored-usage-native.json', JSON.stringify({ driver: db.driver, migrationCount: migrations.length, migrationSha256: createHash('sha256').update(JSON.stringify(migrations)).digest('hex'), empty: true }) + '\n', { mode: 0o600, flag: 'wx' });
} finally { await closeDbInstance(); }
