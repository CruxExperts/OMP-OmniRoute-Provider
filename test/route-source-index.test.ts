import { expect, test } from 'bun:test';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

test('source lookup rechecks changed manifest bytes and invalidates derived indexes', async () => {
  const root = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), 'route-source-index-'));
  try {
    // The copied generator resolves its manifest in this private tree. Copy its
    // sibling scripts too, so this test also works when new imports are added.
    cpSync(resolve(root, 'scripts'), join(dir, 'scripts'), { recursive: true });
    mkdirSync(join(dir, 'provenance'));
    for (const name of ['src', 'contracts', 'test', 'node_modules']) {
      symlinkSync(resolve(root, name), join(dir, name), process.platform === 'win32' ? 'junction' : 'dir');
    }
    const generator = await import(pathToFileURL(join(dir, 'scripts/generate-contracts.ts')).href);
    const path = join(dir, 'provenance/route-sources.json');
    const fixture = {
      sourceFile: 'fixture.ts',
      routeTemplate: '/probe',
      exports: { resolved: ['GET'] },
      classification: 'internal',
    };
    const write = (routes: unknown[]) => writeFileSync(path, JSON.stringify({ routeFiles: routes }));

    cpSync(resolve(root, 'provenance/route-sources.json'), path);
    const live = generator.operationContractTemplate('GET /livez');
    expect(generator.operationContractTemplate('GET /livez')).toEqual(live);
    write([{ ...fixture, routeTemplate: '/livez', classification: 'external' }]);
    expect(() => generator.operationContractTemplate('GET /livez')).toThrow('manifest.frameworkContext must be an object');

    write([fixture]);
    expect(() => generator.operationContractTemplate('GET /probe')).toThrow('not externally invokable');
    expect(() => generator.operationContractTemplate('TRACE /probe')).toThrow('invalid operation method');
    expect(() => generator.operationContractTemplate('HEAD /probe')).toThrow('absent from pinned source inventory');

    write([{ ...fixture, classification: 'external' }]);
    expect(() => generator.operationContractTemplate('GET /probe')).toThrow('manifest.frameworkContext must be an object');
    write([{ ...fixture, classification: 'external' }, { ...fixture, classification: 'external' }]);
    expect(() => generator.operationContractTemplate('GET /probe')).toThrow('ambiguously');
    write([{ ...fixture, routeTemplate: '/changed' }]);
    expect(() => generator.operationContractTemplate('GET /probe')).toThrow('absent from pinned source inventory');
    write([fixture]);
    expect(() => generator.operationContractTemplate('GET /probe')).toThrow('not externally invokable');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
