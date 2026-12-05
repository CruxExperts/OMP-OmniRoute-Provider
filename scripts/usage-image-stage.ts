import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const driverPath = 'test/fixtures/official-image/usage-models.mjs';
const ownerPath = 'scripts/official-image-ingress.py';
const oldNative = '31e8b219ac9a44850f1e2d4f04550a6619f99cc724e51e32a880dff846867fba';
const oldDriver = '4414d08c6db7f708a4dbff210ae3e13c1667b68bb3beef69db7886797ed24c06';
const oldProducer = 'ef60b41d82cdd36b16330351efeddb595b9c6fb1a2edf0f4ed14a9e564c4d118';
const currentNative = 'b396c30521352764747ec87d4ba6d6f1270cd919f14480536304544ff55ca42b';
const currentDriver = '61505419e5153c1f977f800cda754635f53c1b5c3bbc2239e65aa13c05bea544';
const currentProducer = '0a7de55a1080d744026ee1cc5d9f19a9ad75ce0eeacfb5800f0e507d18c38415';

export function knownUsageImageDriver(digest: string): boolean {
  return digest === oldDriver || digest === currentDriver;
}

export function usageImageDriverMatches(nativeDigest: string, driverDigest: string): boolean {
  return (nativeDigest === oldNative && driverDigest === oldDriver)
    || (nativeDigest === currentNative && driverDigest === currentDriver);
}

/** Rebind the shared producer in private staging, retaining the original fixture. */
export function usageImageInputs(root: string, nativeDigest: string) {
  const driver = readFileSync(resolve(root, driverPath));
  const producer = readFileSync(resolve(root, ownerPath));
  if (sha(driver) !== oldDriver || sha(producer) !== oldProducer) throw Error('Usage image fixture changed');
  if (nativeDigest === oldNative) return { driver, producer };
  if (nativeDigest !== currentNative) throw Error('Unknown usage native receipt');
  const updatedDriver = Buffer.from(driver.toString().replace(oldNative, currentNative));
  const updatedProducer = Buffer.from(producer.toString().replace(oldNative, currentNative).replace(oldDriver, currentDriver));
  if (sha(updatedDriver) !== currentDriver || sha(updatedProducer) !== currentProducer) throw Error('Usage image staging mismatch');
  return { driver: updatedDriver, producer: updatedProducer };
}

export function stageUsageImage(root: string, parent: string, nativeDigest: string) {
  const inputs = usageImageInputs(root, nativeDigest);
  const stage = resolve(parent, 'image-stage');
  mkdirSync(stage, { mode: 0o700 });
  mkdirSync(resolve(stage, 'scripts'), { mode: 0o700 });
  const fixture = resolve(stage, 'test/fixtures/official-image');
  mkdirSync(fixture, { recursive: true, mode: 0o700 });
  cpSync(resolve(root, 'test/fixtures/official-image/registry'), resolve(fixture, 'registry'), { recursive: true });
  writeFileSync(resolve(stage, driverPath), inputs.driver, { mode: 0o600 });
  const script = resolve(stage, ownerPath);
  writeFileSync(script, inputs.producer, { mode: 0o600 });
  return { ...inputs, script };
}
