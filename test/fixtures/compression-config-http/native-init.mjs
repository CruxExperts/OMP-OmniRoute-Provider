// Executed in private scratch against the verified effective source.
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { ensureDbInitialized, getDbInstance, closeDbInstance, DATA_DIR, SQLITE_FILE } from '/work/effective-source/src/lib/db/core.ts';
if (process.env.INGRESS_APPROVED_SANDBOX !== '1' || DATA_DIR !== '/work/compression-config-http-data' || SQLITE_FILE !== '/work/compression-config-http-data/storage.sqlite') throw new Error('compression config native initialization isolation mismatch');
try {
  await ensureDbInitialized();
  const db = getDbInstance();
  if (db.driver !== 'node:sqlite') throw new Error('compression config native driver mismatch');
  const table = db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'compression_run_telemetry'").get().n;
  if (table !== 0) throw new Error('telemetry table already present');
  const migrations = db.prepare('SELECT version, name FROM _omniroute_migrations ORDER BY version').all();
  if (!migrations.length) throw new Error('native migrations missing');
  await writeFile('/work/compression-config-http-native.json', JSON.stringify({ driver: db.driver, migrationCount: migrations.length, migrationSha256: createHash('sha256').update(JSON.stringify(migrations)).digest('hex'), empty: true }) + '\n', { mode: 0o600, flag: 'wx' });
} finally { await closeDbInstance(); }
