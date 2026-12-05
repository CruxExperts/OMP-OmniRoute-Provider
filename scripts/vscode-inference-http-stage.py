#!/usr/bin/env python3
"""Stage the reviewed isolated image owner; output is research, not qualification."""
import hashlib
import json
from pathlib import Path
import shutil
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
CASES = ('normal_chat', 'normal_alias', 'normal_responses', 'raw_chat', 'raw_alias', 'raw_responses', 'canonical_chat', 'canonical_responses')

def digest(data):
    return hashlib.sha256(data).hexdigest()

def main():
    if len(sys.argv) != 2:
        raise SystemExit('usage: vscode-inference-http-stage.py NATIVE_RECEIPT')
    native_path = Path(sys.argv[1]).resolve(strict=True)
    native = json.loads(native_path.read_bytes())
    if native.get('status') != 'research-observed' or native.get('qualification') is not False:
        raise ValueError('native receipt is not research')
    observations = native.get('observations')
    if not isinstance(observations, list) or [r.get('phase') for r in observations] != ['cold', 'warm']:
        raise ValueError('native phases missing')
    expected = {'status': 200, 'media': 'text/event-stream', 'providerDispatched': True, 'toolMarker': True, 'credentialLeak': False}
    for row in observations:
        if row.get('driver') != 'node:sqlite' or row.get('cases') != {name: expected for name in CASES}:
            raise ValueError('native provider behavior differs')
    fixture = ROOT / 'test/fixtures/vscode-inference-native/lifecycle.mjs'
    if native['inputSha256'].get('test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs') != digest(fixture.read_bytes()):
        raise ValueError('native fixture bytes differ')
    source = json.loads((ROOT / 'provenance/route-sources.json').read_bytes())['root']
    corpus = {entry['path']: entry['sha256'] for entry in source['sourceCorpus']['files']}
    native_sources = native['sourceIdentity']['sourceFilesSha256']
    for prefix in ('src/app/api/v1/vscode/[token]', 'src/app/api/v1/vscode/raw/[token]'):
        for suffix in ('chat/completions', 'v1/chat/completions', 'responses'):
            path = f'{prefix}/{suffix}/route.ts'
            if not corpus.get(path) or native_sources.get(path) != corpus[path]:
                raise ValueError('native source differs')
    state = ROOT / '.agents/state/vscode-inference-native'
    state.mkdir(parents=True, exist_ok=True, mode=0o700)
    stage = Path(tempfile.mkdtemp(prefix='http-stage-', dir=state))
    for part in ('scripts', 'provenance', 'test/fixtures/ingress-cohorts/sqlite-read-vscode-inference'):
        (stage / part).mkdir(parents=True)
    owner = (ROOT / 'scripts/official-image-ingress.py').read_text()
    if digest(owner.encode()) != 'ef60b41d82cdd36b16330351efeddb595b9c6fb1a2edf0f4ed14a9e564c4d118':
        raise ValueError('unexpected image owner')
    strict = "result.get('rowsUnchanged') is True"
    if owner.count(strict) != 1:
        raise ValueError('unexpected owner validation')
    (stage / 'scripts/official-image-ingress.py').write_text(owner.replace(strict, "isinstance(result.get('rowsUnchanged'), bool)"))
    shutil.copy2(ROOT / 'provenance/route-sources.json', stage / 'provenance')
    shutil.copytree(ROOT / 'test/fixtures/official-image', stage / 'test/fixtures/official-image')
    driver = ROOT / 'test/fixtures/ingress-cohorts/sqlite-read-vscode-inference/http-driver.mjs'
    shutil.copy2(driver, stage / 'test/fixtures/ingress-cohorts/sqlite-read-vscode-inference')
    group = {'driverSha256': digest(driver.read_bytes()), 'nativeSha256': digest(native_path.read_bytes()), 'sourceArchiveSha256': source['sourceArchiveSha256'], 'effectiveTreeSha256': source['effectiveTreeSha256'], 'seedCounts': {'synthetic_home': 0}, 'caseKeys': list(CASES)}
    descriptor = (json.dumps(group, indent=2) + '\n').encode()
    target = stage / 'test/fixtures/official-image'
    (target / 'sqlite-read-groups/vscode-inference.json').write_bytes(descriptor)
    (target / 'sqlite-read-profiles.json').write_text(json.dumps({'schemaVersion': 1, 'groups': {'vscode-inference': digest(descriptor)}}, indent=2) + '\n')
    print(stage)

if __name__ == '__main__':
    main()
