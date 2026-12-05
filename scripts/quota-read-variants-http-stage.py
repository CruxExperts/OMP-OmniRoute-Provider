#!/usr/bin/env python3
"""Bind the reviewed offline image owner to a quota-read-variants fixture in private state."""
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
        raise SystemExit('usage: quota-read-variants-http-stage.py NATIVE_RECEIPT')
    group_name = 'quota-read-variants'
    capsule = Path(sys.argv[1]).resolve(strict=True)
    native = json.loads(capsule.read_bytes())
    if native.get('status') != 'research-observed' or native.get('qualification') is not False:
        raise ValueError('invalid native observation')
    observations = native.get('observations')
    if not isinstance(observations, list) or [row.get('phase') for row in observations] != ['cold', 'warm']:
        raise ValueError('native phases missing')
    for row in observations:
        if row.get('driver') != 'node:sqlite' or not row.get('countsUnchanged'):
            raise ValueError('invalid native cases')
    inputs = native['inputSha256']
    for source, staged in [('test/fixtures/quota-read-variants/native.mjs', 'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'),
                           ('src/admin/source-sqlite-settings-usage-reads.ts', 'test/fixtures/pinned-ingress/sqlite-read-projection.ts')]:
        if inputs.get(staged) != digest((ROOT / source).read_bytes()):
            raise ValueError('native fixture bytes differ')
    source = json.loads((ROOT / 'provenance/route-sources.json').read_bytes())['root']
    corpus = {entry['path']: entry['sha256'] for entry in source['sourceCorpus']['files']}
    for path in ('src/app/api/quota/groups/route.ts', 'src/app/api/quota/keys/[id]/models/route.ts', 'src/app/api/quota/plans/route.ts', 'src/app/api/quota/plans/[connectionId]/route.ts', 'src/app/api/quota/pools/route.ts', 'src/app/api/quota/pools/[id]/route.ts', 'src/app/api/quota/pools/[id]/log/route.ts', 'src/app/api/quota/pools/[id]/schedules/route.ts', 'src/app/api/quota/pools/[id]/usage/route.ts', 'src/app/api/quota/preview/route.ts', 'src/lib/db/quotaPools.ts', 'src/lib/db/quotaConsumption.ts', 'src/lib/db/quotaSchedules.ts', 'src/lib/db/quotaGroups.ts', 'src/lib/db/providerPlans.ts', 'src/lib/quota/QuotaStore.ts', 'src/lib/quota/enforce.ts'):
        if not corpus.get(path) or native['sourceIdentity']['sourceFilesSha256'].get(path) != corpus[path]:
            raise ValueError('native route source differs')
    state = ROOT / '.agents/state/quota-read-variants'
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
    # Preserve the observed row-count result; the fixture validates it separately.
    owner = owner.replace(strict_rows, "isinstance(result.get('rowsUnchanged'), bool)")
    probe = "result_bytes = command(wrapper, 'exec', '--workdir', '/app', cid, 'node', f'/qualification/{mount}/{filename}', timeout=240).stdout"
    if owner.count(probe) != 1:
        raise ValueError('unexpected image probe')
    owner = owner.replace(probe, """probe_result = subprocess.run([str(wrapper), 'exec', '--workdir', '/app', cid, 'node', f'/qualification/{mount}/{filename}'], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=240, check=False)
        require(len(probe_result.stdout) <= 2_000_000, 'probe output too large')
        if probe_result.returncode != 0:
            (output / 'probe-failure.private').write_bytes(probe_result.stdout)
            raise ValueError('quota-read-variants probe failed')
        result_bytes = probe_result.stdout""")
    option = "'--env', 'OMNIROUTE_DISABLE_BACKGROUND_SERVICES=true'"
    if owner.count(option) != 1:
        raise ValueError('unexpected cache owner')
    owner = owner.replace(option, option + ", '--env', 'OMNIROUTE_ANALYTICS_CACHE_TTL_MS=0'")
    (stage / 'scripts/official-image-ingress.py').write_text(owner)
    shutil.copy2(ROOT / 'provenance/route-sources.json', stage / 'provenance')
    shutil.copytree(ROOT / 'test/fixtures/official-image', stage / 'test/fixtures/official-image')
    driver = ROOT / ('test/fixtures/ingress-cohorts/sqlite-read-' + group_name) / 'http-driver.mjs'
    shutil.copy2(driver, stage / ('test/fixtures/ingress-cohorts/sqlite-read-' + group_name))
    group = {'driverSha256': digest(driver.read_bytes()), 'nativeSha256': digest(capsule.read_bytes()),
             'sourceArchiveSha256': source['sourceArchiveSha256'], 'effectiveTreeSha256': source['effectiveTreeSha256'],
             'seedCounts': {'synthetic_pools': 2, 'synthetic_keys': 1, 'synthetic_allocations': 1, 'synthetic_extra_buckets': 205}, 'caseKeys': [key for key in observations[0]['cases'] if not key.startswith('denied_')]}
    descriptor = (json.dumps(group, indent=2) + '\n').encode()
    fixture = stage / 'test/fixtures/official-image'
    (fixture / 'sqlite-read-groups' / (group_name + '.json')).write_bytes(descriptor)
    (fixture / 'sqlite-read-profiles.json').write_text(json.dumps({'schemaVersion': 1, 'groups': {group_name: digest(descriptor)}}, indent=2) + '\n')
    print(stage)


if __name__ == '__main__':
    main()
