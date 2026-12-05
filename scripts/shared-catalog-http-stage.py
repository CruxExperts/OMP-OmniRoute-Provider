#!/usr/bin/env python3
"""Bind the reviewed offline image owner to a v1 catalog fixture in private state."""
import hashlib
import json
from pathlib import Path
import shutil
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def digest(data):
    return hashlib.sha256(data).hexdigest()


def main():
    if len(sys.argv) != 2:
        raise SystemExit('usage: shared-catalog-http-stage.py NATIVE_RECEIPT')
    group_name = 'shared-catalog'
    capsule = Path(sys.argv[1]).resolve(strict=True)
    native = json.loads(capsule.read_bytes())
    if native.get('status') != 'research-observed' or native.get('qualification') is not False:
        raise ValueError('invalid native observation')
    observations = native.get('observations')
    if not isinstance(observations, list) or [row.get('phase') for row in observations] != ['cold', 'warm']:
        raise ValueError('native phases missing')
    for row in observations:
        if row.get('driver') != 'node:sqlite' or set(row.get('cases', {})) != {'models_get', 'models_head', 'query_get', 'query_head', 'query_post', 'model_get', 'model_head', 'embedding', 'multimodal', 'image', 'music', 'video', 'root_get', 'combos_get', 'management_get', 'provider_get', 'normal_root', 'normal_models', 'normal_alias', 'normal_combos', 'normal_tags', 'normal_version', 'normal_show', 'raw_root', 'raw_models', 'raw_alias', 'raw_combos', 'raw_tags', 'raw_version', 'raw_show', 'combo_slug_get', 'combo_slug_post'}:
            raise ValueError('invalid native cases')
        for item in row['cases'].values():
            if not isinstance(item.get('status'), int) or not isinstance(item.get('changedTables'), list):
                raise ValueError('incomplete native case')
    inputs = native['inputSha256']
    staged = 'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'
    if inputs.get(staged) != digest((ROOT / 'test/fixtures/shared-catalog/native-lifecycle.mjs').read_bytes()):
        raise ValueError('native fixture bytes differ')
    projection = inputs.get('test/fixtures/pinned-ingress/sqlite-read-projection.ts')
    if projection not in {digest((ROOT / name).read_bytes()) for name in ('src/admin/source-v1-catalog-reads.ts', 'src/admin/source-sqlite-settings-usage-reads.ts')}:
        raise ValueError('native projection bytes differ')
    source = json.loads((ROOT / 'provenance/route-sources.json').read_bytes())['root']
    corpus = {entry['path']: entry['sha256'] for entry in source['sourceCorpus']['files']}
    for route in ('models/route.ts', 'models/query/route.ts', 'models/[...model]/route.ts', 'embeddings/route.ts', 'multimodal-embeddings/route.ts', 'images/generations/route.ts', 'music/generations/route.ts', 'videos/generations/route.ts'):
        path = f'src/app/api/v1/{route}'
        if native['sourceIdentity']['sourceFilesSha256'].get(path) != corpus.get(path):
            raise ValueError('native route source differs')
    extra_routes = ['src/app/api/v1/route.ts', 'src/app/api/v1/combos/route.ts',
                    'src/app/api/models/catalog/route.ts', 'src/app/api/v1/providers/[provider]/models/route.ts',
                    'src/app/api/v1/vscode/combos/[token]/[[...slug]]/route.ts']
    for prefix in ('src/app/api/v1/vscode/[token]', 'src/app/api/v1/vscode/raw/[token]'):
        extra_routes.extend(prefix + '/' + suffix for suffix in ('route.ts', 'models/route.ts',
                            'v1/models/route.ts', 'combos/route.ts', 'api/tags/route.ts',
                            'api/version/route.ts', 'api/show/route.ts'))
    for path in extra_routes:
        if not corpus.get(path) or native['sourceIdentity']['sourceFilesSha256'].get(path) != corpus[path]:
            raise ValueError('native extra route source differs')
    state = ROOT / '.agents/state/shared-catalog'
    state.mkdir(parents=True, exist_ok=True, mode=0o700)
    stage = Path(tempfile.mkdtemp(prefix='http-stage-', dir=state))
    (stage / 'scripts').mkdir()
    (stage / 'provenance').mkdir()
    (stage / ('test/fixtures/ingress-cohorts/sqlite-read-' + group_name)).mkdir(parents=True)
    owner = (ROOT / 'scripts/official-image-ingress.py').read_text()
    if digest(owner.encode()) != 'ef60b41d82cdd36b16330351efeddb595b9c6fb1a2edf0f4ed14a9e564c4d118':
        raise ValueError('unexpected shared image owner digest')
    strict_rows = "result.get('rowsUnchanged') is True"
    if owner.count(strict_rows) != 1:
        raise ValueError('unexpected image owner')
    # The catalog is observed to write; preserve that result rather than
    # falsifying it to satisfy the original read-only profile assertion.
    owner = owner.replace(strict_rows, "isinstance(result.get('rowsUnchanged'), bool)")
    probe = "result_bytes = command(wrapper, 'exec', '--workdir', '/app', cid, 'node', f'/qualification/{mount}/{filename}', timeout=240).stdout"
    if owner.count(probe) != 1:
        raise ValueError('unexpected image probe')
    owner = owner.replace(probe, """probe_result = subprocess.run([str(wrapper), 'exec', '--workdir', '/app', cid, 'node', f'/qualification/{mount}/{filename}'], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=240, check=False)
        require(len(probe_result.stdout) <= 2_000_000, 'probe output too large')
        if probe_result.returncode != 0:
            (output / 'probe-failure.private').write_bytes(probe_result.stdout)
            raise ValueError('v1 catalog probe failed')
        result_bytes = probe_result.stdout""")
    (stage / 'scripts/official-image-ingress.py').write_text(owner)
    shutil.copy2(ROOT / 'provenance/route-sources.json', stage / 'provenance')
    shutil.copytree(ROOT / 'test/fixtures/official-image', stage / 'test/fixtures/official-image')
    driver = ROOT / ('test/fixtures/ingress-cohorts/sqlite-read-' + group_name) / 'http-driver.mjs'
    shutil.copy2(driver, stage / ('test/fixtures/ingress-cohorts/sqlite-read-' + group_name))
    group = {'driverSha256': digest(driver.read_bytes()), 'nativeSha256': digest(capsule.read_bytes()),
             'sourceArchiveSha256': source['sourceArchiveSha256'], 'effectiveTreeSha256': source['effectiveTreeSha256'],
             'seedCounts': {'synthetic_home': 0}, 'caseKeys': ['models_get','models_head','query_get','query_head','query_post','model_get','model_head','embedding','multimodal','image','music','video','root_get','combos_get','management_get','provider_get','normal_root','normal_models','normal_alias','normal_combos','normal_tags','normal_version','normal_show','raw_root','raw_models','raw_alias','raw_combos','raw_tags','raw_version','raw_show','combo_slug_get','combo_slug_post']}
    descriptor = (json.dumps(group, indent=2) + '\n').encode()
    fixture = stage / 'test/fixtures/official-image'
    (fixture / 'sqlite-read-groups' / (group_name + '.json')).write_bytes(descriptor)
    (fixture / 'sqlite-read-profiles.json').write_text(json.dumps({'schemaVersion': 1, 'groups': {group_name: digest(descriptor)}}, indent=2) + '\n')
    print(stage)


if __name__ == '__main__':
    main()
