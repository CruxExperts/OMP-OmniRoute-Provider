/** Derive the key-template image owner without editing the shared producer. */
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const oldNative = '7c09ab07d1b8d2dec3954236b01b05e834a9b907e7e9526596c12577cf2d75d4';
const newNative = 'db27e8a81b974fa8b2891ad56c0d769a64d1819c5701dd6fdede008183bb2164';
const oldDriver = 'db6ca740ccb93ab28c8913ef2799b8e01f60687ade0bf97c62c8f0b18bc02227';
const newDriver = '8e5ce179aef35341297a6cef617dffd21ff4a58b4d33255db2c5eac537c50b17';
const driverPath = 'test/fixtures/official-image/key-templates.mjs';

export function keyTemplateImageDriver(root: string): Buffer {
  const source = readFileSync(resolve(root, driverPath));
  if (sha(source) !== oldDriver) throw Error('Key-template image driver source drift');
  const bytes = Buffer.from(source.toString('utf8').replace(oldNative, newNative));
  if (sha(bytes) !== newDriver) throw Error('Key-template image driver mismatch');
  return bytes;
}

export function keyTemplateImageProducer(root: string): Buffer {
  const owner = readFileSync(resolve(root, 'scripts/official-image-ingress.py'));
  keyTemplateImageDriver(root);
  if (sha(owner) !== 'ef60b41d82cdd36b16330351efeddb595b9c6fb1a2edf0f4ed14a9e564c4d118') throw Error('Key-template image source drift');
  let text = owner.toString('utf8');
  for (const [before, after] of [[oldNative, newNative], [oldDriver, newDriver]]) {
    if (text.split(before!).length !== 2) throw Error('Key-template image owner mismatch');
    text = text.replace(before!, after!);
  }
  const bytes = Buffer.from(text);
  if (sha(bytes) !== 'aacfd86bf27c1c46df86c56268f3fd77f70c184df71e057a726307a025d966a2') throw Error('Key-template image producer mismatch');
  return bytes;
}

export function stageKeyTemplateImage(root: string, parent: string): string {
  const stage = resolve(parent, 'image-stage');
  mkdirSync(resolve(stage, 'scripts'), { recursive: true, mode: 0o700 });
  mkdirSync(resolve(stage, 'test/fixtures'), { recursive: true, mode: 0o700 });
  cpSync(resolve(root, 'test/fixtures/official-image'), resolve(stage, 'test/fixtures/official-image'), { recursive: true });
  writeFileSync(resolve(stage, driverPath), keyTemplateImageDriver(root), { mode: 0o600 });
  writeFileSync(resolve(stage, 'scripts/official-image-ingress.py'), keyTemplateImageProducer(root), { mode: 0o600 });
  return stage;
}
