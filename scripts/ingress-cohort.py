#!/usr/bin/env python3
"""Replay an allowlisted data-only cohort in the existing isolated ingress owner."""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / 'test/fixtures/ingress-cohorts'
OWNER_SHA = '903a27bceb8cc358cae5ccc764b1888f96c6aa17f7e1facfce80c7a883a24c63'
PATCH_SHA = '0a3cca98910200315066296785c52a7c09c3a540bc817ffb176598ebb59d8a1d'
PATCHED_SHA = '5163375b4a51257248eb1f2ce41d933bdb1ba6639d0f8bc000117938d542d3c4'
SOURCE_COMMIT = '1c880c5c95b3f0240d5e4c6c8f0947ec46b5d25e'
COHORT_INPUTS = (
    'scripts/ingress-cohort.py',
    'scripts/ingress-cohort-driver.mjs',
    'scripts/ingress-cohort-bootstrap.mjs',
    'test/fixtures/ingress-cohorts/catalog.json',
    'test/fixtures/ingress-cohorts/owner.patch',
)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(path):
    require(path.is_file() and not path.is_symlink(), 'invalid input: ' + str(path))
    require(path.resolve(strict=True) == path.absolute(), 'symlinked input path: ' + str(path))
    return hashlib.sha256(path.read_bytes()).hexdigest()


def profile_input(identifier):
    require(re.fullmatch(r'[a-z][a-z0-9-]{0,63}', identifier) is not None,
            'invalid profile id')
    catalog_path = FIXTURE / 'catalog.json'
    digest(catalog_path)
    catalog = json.loads(catalog_path.read_bytes())
    require(set(catalog) == {'schemaVersion', 'profiles'} and catalog['schemaVersion'] == 1,
            'invalid cohort catalog')
    require(identifier in catalog['profiles'], 'unregistered cohort')
    registered = catalog['profiles'][identifier]
    require(set(registered) == {'manifestSha256', 'lane'} and registered['lane'] == 'lifecycle-read',
            'unsupported cohort lane')
    path = FIXTURE / (identifier + '.json')
    require(digest(path) == registered['manifestSha256'], 'cohort manifest digest mismatch')
    profile = json.loads(path.read_bytes())
    expected_fields = {'schemaVersion', 'id', 'lane', 'sourceCommit', 'sources', 'operations', 'phases'}
    require(set(profile) == expected_fields and profile['schemaVersion'] == 1,
            'invalid cohort profile fields')
    require(profile['id'] == identifier and profile['lane'] == registered['lane']
            and profile['sourceCommit'] == SOURCE_COMMIT, 'cohort profile identity mismatch')
    sources = profile['sources']
    require(isinstance(sources, dict) and 0 < len(sources) <= 1024, 'invalid source set')
    for name, identity in sources.items():
        valid_path = re.fullmatch(r'src/[A-Za-z0-9_./\[\]-]+', name) is not None
        require(valid_path and '..' not in Path(name).parts, 'invalid source path')
        require(isinstance(identity, list) and len(identity) == 2, 'invalid source identity')
        for value, length in zip(identity, (64, 40)):
            require(isinstance(value, str) and re.fullmatch(r'[0-9a-f]{%d}' % length, value),
                    'invalid source digest')
    operations = profile['operations']
    require(isinstance(operations, list) and 0 < len(operations) <= 128, 'invalid operation set')
    identities = set()
    for operation in operations:
        require(isinstance(operation, dict) and set(operation) == {'method', 'path', 'source'},
                'invalid operation fields')
        require(operation['method'] in ('GET', 'HEAD') and operation['source'] in sources,
                'invalid operation identity')
        require(re.fullmatch(r'/[a-z0-9-]+(?:/[a-z0-9-]+)*', operation['path']) is not None,
                'invalid operation path')
        key = (operation['method'], operation['path'])
        require(key not in identities, 'duplicate operation')
        identities.add(key)
    phases = profile['phases']
    require(set(phases) == {'starting', 'ready', 'stopping'}, 'invalid phases')
    for phase in phases.values():
        require(set(phase) == {'status', 'body'} and phase['status'] in (200, 503),
                'invalid phase status')
        require(isinstance(phase['body'], str) and len(phase['body']) <= 64
                and phase['body'].isascii(), 'invalid phase body')
    return path, profile


def inputs(profile_path):
    sidecar = ROOT / 'test/pinned-ingress.test.ts.inputs.json'
    default = json.loads(sidecar.read_text())['files']
    paths = dict.fromkeys([
        'test/pinned-ingress.test.ts', 'test/pinned-ingress.test.ts.inputs.json',
        *default, *COHORT_INPUTS, str(profile_path.relative_to(ROOT)),
    ])
    return {name: digest(ROOT / name) for name in paths}


def validate_capture(export, profile, original):
    require(set(export) == {'inputs', 'sourceIdentity', 'observation'}, 'invalid export fields')
    require(export['sourceIdentity'] == profile['sources'], 'cohort source evidence mismatch')
    baseline = {
        name: value for name, value in original.items()
        if name not in COHORT_INPUTS and not name.startswith('test/fixtures/ingress-cohorts/')
    }
    baseline['scripts/pinned-ingress.py'] = PATCHED_SHA
    require(export['inputs'] == baseline, 'cohort baseline inputs mismatch')
    observed = export['observation']
    expected_fields = {'schemaVersion', 'classification', 'profile', 'lane', 'matcher',
                       'lifecycleControl', 'phases'}
    require(set(observed) == expected_fields and observed['schemaVersion'] == 1,
            'invalid observation fields')
    require(observed['classification'] == 'research-only-not-qualification'
            and observed['profile'] == profile['id'] and observed['lane'] == profile['lane']
            and observed['matcher'] == 'not-matched'
            and observed['lifecycleControl'] == 'fixture signal sets source lifecycle global'
            and set(observed['phases']) == set(profile['phases']), 'observation identity mismatch')
    for phase, spec in profile['phases'].items():
        expected = []
        for operation in profile['operations']:
            for credential in ('anonymous', 'invalidCredential'):
                result = {
                    'status': spec['status'],
                    'body': spec['body'] if operation['method'] == 'GET' else '',
                    'contentType': 'text/plain; charset=utf-8',
                    'cacheControl': 'no-store',
                    'contentLength': str(len(spec['body'])),
                    'routeClass': None,
                }
                expected.append({'method': operation['method'], 'path': operation['path'],
                                 'credential': credential, 'result': result})
        require(observed['phases'][phase] == expected, 'cohort cases mismatch')


def stage_inputs(checkout, original):
    """Stage the exact declared source files, preserving the original input boundary."""
    checkout.mkdir(mode=0o700)
    for name, expected in original.items():
        target = checkout / name
        target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        shutil.copyfile(ROOT / name, target)
        require(digest(target) == expected, 'copied input mismatch: ' + name)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--profile', required=True)
    for flag in ('node', 'source-archive', 'dependency-dir', 'bwrap', 'output-dir'):
        parser.add_argument('--' + flag, type=Path, required=True)
    args = parser.parse_args()
    profile_path, profile = profile_input(args.profile)
    original = inputs(profile_path)
    require(original['scripts/pinned-ingress.py'] == OWNER_SHA
            and original['test/fixtures/ingress-cohorts/owner.patch'] == PATCH_SHA,
            'unreviewed sandbox adapter')
    output = args.output_dir.resolve()
    require(not output.exists() and not output.is_relative_to(ROOT),
            'output must be a fresh private directory outside checkout')
    output.mkdir(mode=0o700, parents=True)
    checkout = output / 'checkout'
    runs = output / 'runs'
    runs.mkdir(mode=0o700)
    stage_inputs(checkout, original)
    subprocess.run(['patch', '--batch', '--forward', '-p1', '-i', str(FIXTURE / 'owner.patch')],
                   cwd=checkout, check=True, stdout=subprocess.DEVNULL)
    require(digest(checkout / 'scripts/pinned-ingress.py') == PATCHED_SHA, 'sandbox adapter changed')
    shutil.copyfile(profile_path, checkout / 'scripts/ingress-cohort-profile.json')
    command = [
        'python3', str(checkout / 'scripts/pinned-ingress.py'),
        '--node', str(args.node.resolve(strict=True)),
        '--source-archive', str(args.source_archive.resolve(strict=True)),
        '--dependency-dir', str(args.dependency_dir.resolve(strict=True)),
        '--bwrap', str(args.bwrap.resolve(strict=True)), '--output-dir', str(runs),
    ]
    subprocess.run(command, cwd=checkout, check=True)
    require(inputs(profile_path) == original, 'cohort input changed during run')
    results = list(runs.glob('ingress-run-*/export/ingress-cohort.json'))
    require(len(results) == 1, 'ambiguous cohort result')
    result = results[0]
    require(result.is_file() and not result.is_symlink() and result.stat().st_size < 2 * 1024 * 1024,
            'invalid cohort result')
    export = json.loads(result.read_bytes())
    validate_capture(export, profile, original)
    receipt = {
        'schemaVersion': 1, 'classification': 'research-only-not-qualification',
        'producer': 'ingress-cohort', 'profile': profile['id'], 'inputs': original, 'export': export,
    }
    target = output / 'ingress-cohort-replay.json'
    target.write_text(json.dumps(receipt, sort_keys=True, indent=2) + '\n')
    target.chmod(0o600)
    print(json.dumps({'artifact': str(target), 'sha256': digest(target), 'profile': profile['id']}))


if __name__ == '__main__':
    main()
