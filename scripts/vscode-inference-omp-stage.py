#!/usr/bin/env python3
"""Prepare a private offline OMP/image research run using approved inputs."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
HOSTS = {
    '4dd0a99606debdb0cc3bf374583ef687216cf977837d06c6d3cc998ce550f9f6': '19.4.4',
    'ea713a087e5627cc4aecfba4385e6a47c8f428df85cf1ba61a8ec103e2f7388d': '19.4.3',
}
CASES = ['normal_chat', 'normal_alias', 'normal_responses', 'raw_chat', 'raw_alias', 'raw_responses', 'canonical_chat', 'canonical_responses']

def sha(data):
    return hashlib.sha256(data).hexdigest()

def main():
    if len(sys.argv) != 4:
        raise SystemExit('usage: vscode-inference-omp-stage.py NATIVE_RECEIPT OMP_BINARY PACKAGE_ARCHIVE')
    native, binary, archive = (Path(value).resolve(strict=True) for value in sys.argv[1:])
    binary_sha, archive_sha = sha(binary.read_bytes()), sha(archive.read_bytes())
    if binary_sha not in HOSTS:
        raise ValueError('OMP binary is not an approved host')
    stage = Path(subprocess.check_output([sys.executable, str(ROOT / 'scripts/vscode-inference-http-stage.py'), str(native)], text=True).strip()).resolve(strict=True)
    owner = stage / 'scripts/official-image-ingress.py'
    source = owner.read_text()
    old = "'-v', str(case) + f':/qualification/{mount}:ro', REF)"
    new = "'-v', str(case) + f':/qualification/{mount}:ro', '-v', str(Path(os.environ['OMP_PROBE_BINARY']).resolve(strict=True)) + ':/qualification/omp:ro', '-v', str(Path(os.environ['OMP_PROBE_ARCHIVE']).resolve(strict=True)) + ':/qualification/provider.tgz:ro', '--env', 'OMP_PROBE_BINARY=/qualification/omp', '--env', 'OMP_PROBE_HOME=/tmp/omp-probe', '--env', 'PROBE_ARCHIVE_SHA256=' + os.environ['OMP_PROBE_ARCHIVE_SHA256'], REF)"
    if source.count(old) != 1:
        raise ValueError('unexpected image owner mount point')
    source = source.replace(old, new)
    marker = "        require(len(matching) == 1 and matching[0].get('Type') == 'bind' and matching[0].get('RW') is False and Path(matching[0].get('Source', '')).resolve() == case.resolve(), 'mount identity mismatch')"
    extra = """
        for dest, env_name, expected in [('/qualification/omp', 'OMP_PROBE_BINARY', os.environ['OMP_PROBE_BINARY_SHA256']), ('/qualification/provider.tgz', 'OMP_PROBE_ARCHIVE', os.environ['OMP_PROBE_ARCHIVE_SHA256'])]:
            rows = [m for m in mounts if m.get('Destination') == dest]
            require(len(rows) == 1 and rows[0].get('Type') == 'bind' and rows[0].get('RW') is False and Path(rows[0].get('Source', '')).resolve() == Path(os.environ[env_name]).resolve(), 'OMP input mount mismatch')
            require(sha(read_file(Path(os.environ[env_name]), 500_000_000)) == expected, 'OMP input digest mismatch')
"""
    if source.count(marker) != 1:
        raise ValueError('unexpected image mount validation')
    source = source.replace(marker, marker + extra)
    old_validation = "and isinstance(result.get('cases'), dict) and set(result['cases']) == set(group_binding['caseKeys']), 'incomplete SQLite read observation')"
    new_validation = "and isinstance(result.get('cases'), dict) and set(result['cases']) == set(group_binding['caseKeys']) and result.get('checks', {}).get('complete') is True and 'error' not in result and all({k: v for k, v in row.items() if k != 'thinkingProbes'} == {'configured': True, 'exitOk': True, 'reply': True, 'exactPath': True, 'requestCount': 1, 'providerRequests': 1, 'keyInOutput': False} and type(row.get('thinkingProbes')) is int and 0 <= row['thinkingProbes'] <= 40 for row in result['cases'].values()), 'incomplete OMP inference observation')"
    if source.count(old_validation) != 1:
        raise ValueError('unexpected image result validation')
    source = source.replace(old_validation, new_validation)
    insertion = "        record.update(group=group, groupSha256=sha(json.dumps(group_binding, sort_keys=True, separators=(',', ':')).encode()))"
    if source.count(insertion) != 1:
        raise ValueError('unexpected image receipt')
    source = source.replace(insertion, insertion + "\n        record.update(ompBinarySha256=os.environ['OMP_PROBE_BINARY_SHA256'], packageArchiveSha256=os.environ['OMP_PROBE_ARCHIVE_SHA256'])")
    owner.write_text(source)
    old_dir = stage / 'test/fixtures/ingress-cohorts/sqlite-read-vscode-inference'
    new_dir = stage / 'test/fixtures/ingress-cohorts/sqlite-read-vscode-inference-omp'
    old_dir.rename(new_dir)
    driver = ROOT / 'test/fixtures/ingress-cohorts/sqlite-read-vscode-inference-omp/http-driver.mjs'
    shutil.copy2(driver, new_dir / 'http-driver.mjs')
    fixture = stage / 'test/fixtures/official-image'
    group = json.loads((fixture / 'sqlite-read-groups/vscode-inference.json').read_bytes())
    group['driverSha256'] = sha(driver.read_bytes())
    group['caseKeys'] = CASES
    data = (json.dumps(group, indent=2) + '\n').encode()
    (fixture / 'sqlite-read-groups/vscode-inference-omp.json').write_bytes(data)
    (fixture / 'sqlite-read-profiles.json').write_text(json.dumps({'schemaVersion': 1, 'groups': {'vscode-inference-omp': sha(data)}}, indent=2) + '\n')
    print(json.dumps({'stage': str(stage), 'binary': str(binary), 'binarySha256': binary_sha, 'version': HOSTS[binary_sha], 'archive': str(archive), 'archiveSha256': archive_sha}))

if __name__ == '__main__':
    main()
