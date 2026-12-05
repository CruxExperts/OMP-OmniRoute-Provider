import { Database } from 'bun:sqlite';
import { readPinnedSource } from './pinned-handler.fixture.ts';
import { resolveQualificationSource } from '../../scripts/route-source-store.ts';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
/** Production primitive tests' schema and the exact migration; no raw key is created. */
export function keyTemplateDatabase(): Database {
 const source=readFileSync(resolve(resolveQualificationSource(process.cwd()).root,'tests/unit/key-templates-core.test.mjs'),'utf8');
 if(createHash('sha256').update(source).digest('hex')!=='fef51f8347edd1d5383b29dbb401eaf0ec53246db7bbfd6d49e984b067724afe')throw Error('upstream test schema identity changed');
 const begin=source.indexOf('  db.exec(`\n  CREATE TABLE api_keys (');
 const end=source.indexOf('  INSERT INTO provider_connections VALUES',begin);
 if(begin<0||end<0)throw Error('upstream fixture schema boundary changed');
 const sql=source.slice(begin+'  db.exec(`\n'.length,end);
 const db=new Database(':memory:'); db.exec(sql); db.exec(readPinnedSource('src/lib/db/migrations/236_key_templates.sql'));return db;
}
