#!/usr/bin/env python3
"""Stage the reviewed offline image owner for the two held routes."""
import hashlib
import json
from pathlib import Path
import shutil
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[4]
def sha(data): return hashlib.sha256(data).hexdigest()

def main():
    if len(sys.argv) != 2: raise SystemExit('usage: stage.py EXISTING_NATIVE_CAPSULE')
    capsule = Path(sys.argv[1]).resolve(strict=True)
    capsule_bytes = capsule.read_bytes()
    if sha(capsule_bytes) != 'f97505c43cefb21ba1985c0ac5bd20bbbb7d158bc18a52adde9a09016b157b44':
        raise ValueError('native anchor digest')
    native = json.loads(capsule_bytes)
    if native.get('status') != 'research-observed' or native.get('qualification') is not False:
        raise ValueError('native anchor identity')
    source = json.loads((ROOT / 'provenance/route-sources.json').read_bytes())['root']
    state = ROOT / '.agents/state/held-bodyless'
    state.mkdir(parents=True, exist_ok=True, mode=0o700)
    stage = Path(tempfile.mkdtemp(prefix='http-stage-', dir=state))
    for path in ('scripts', 'provenance', 'test/fixtures/ingress-cohorts/sqlite-read-held-bodyless'):
        (stage / path).mkdir(parents=True, exist_ok=True)
    owner = (ROOT / 'scripts/official-image-ingress.py').read_text()
    if sha(owner.encode()) != 'ef60b41d82cdd36b16330351efeddb595b9c6fb1a2edf0f4ed14a9e564c4d118': raise ValueError('image owner drift')
    condition = "result.get('rowsUnchanged') is True"
    if owner.count(condition) != 1: raise ValueError('image owner shape')
    owner = owner.replace(condition, "isinstance(result.get('rowsUnchanged'), bool)")
    (stage / 'scripts/official-image-ingress.py').write_text(owner)
    shutil.copy2(ROOT / 'provenance/route-sources.json', stage / 'provenance')
    shutil.copytree(ROOT / 'test/fixtures/official-image', stage / 'test/fixtures/official-image')
    driver = ROOT / 'test/fixtures/held-bodyless/stock/http-driver.mjs'
    shutil.copy2(driver, stage / 'test/fixtures/ingress-cohorts/sqlite-read-held-bodyless/http-driver.mjs')
    group = {'driverSha256':sha(driver.read_bytes()), 'nativeSha256':sha(capsule.read_bytes()), 'sourceArchiveSha256':source['sourceArchiveSha256'], 'effectiveTreeSha256':source['effectiveTreeSha256'], 'seedCounts':{'synthetic_home':0}, 'caseKeys':['health_head','a2a_options']}
    descriptor = (json.dumps(group, indent=2)+'\n').encode()
    fixture = stage / 'test/fixtures/official-image'
    (fixture / 'sqlite-read-groups/held-bodyless.json').write_bytes(descriptor)
    (fixture / 'sqlite-read-profiles.json').write_text(json.dumps({'schemaVersion':1,'groups':{'held-bodyless':sha(descriptor)}},indent=2)+'\n')
    print(stage)

if __name__ == '__main__': main()
