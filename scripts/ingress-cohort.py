#!/usr/bin/env python3
"""Replay an allowlisted data-only cohort in the existing isolated ingress owner."""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
from pathlib import Path
import importlib.util

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / 'test/fixtures/ingress-cohorts'
OWNER_SHA = '903a27bceb8cc358cae5ccc764b1888f96c6aa17f7e1facfce80c7a883a24c63'
PATCH_SHA = '23dafcfe0c2a6e125081ab9f99bd734a5760de2a9791d0b0645739065ab85245'
PATCHED_SHA = '42f04d05082b0fa789182aa63bc2a87f4581e85e918b50ca95f703d8045512fc'
PREFLIGHT_VALIDATOR_SHA = '9969d2442a27d347e90dabc3dc78b51b7ed833ea0fc1a04de625c29adbc48060'
PREFLIGHT_DRIVER_SHA = '16ef2df979e50f7f405ac716fa2dee9916361cc14019b2aad2499c1df21cf594'
PREFLIGHT_SOURCE_READER_SHA = '966d2a6104faf6c2e09229d08fa1f1c5f526c56e93b25e8256111aac667b27a9'
ROUTE_STORE_SHA = 'b5552ad9ed411597795719857b728883e14106d6b9f81050f8aebadd505362e7'
ROUTE_MANIFEST_SHA = '287b346b447f446224ac8cbbd23c360375c5c8de849a214f40517a4a60f38d29'
PREFLIGHT_PATCH_SHA = '8a167ea4b6769ad19164e9d36b0acc6b908ffaf5432e4bc8b4198cef6ab5b9af'
PREFLIGHT_PATCHED_SHA = '7d69baf29a20969772422c9050c744af117cee0a4314a26603b995dabeb13669'
THINKING_OWNER = 'a8071700a283c2a0aed42f8a8fc18a57779b67c703f7342a9968b945cb2992aa'
THINKING_INPUTS = {
    'test/fixtures/ingress-cohorts/thinking-owner.patch': '89594f118d087407bbebb618838011ae10bc9dd2724e4495e6cd7c0eda071f22',
    'test/fixtures/ingress-cohorts/thinking-capabilities-abort.ts': 'b2107afbb9ccbd0505625c78759ae4e30ae0607c8c29230f425ad2fc5a34e65e',
    'test/fixtures/ingress-cohorts/thinking-alias-map.json': 'e7c5dead8497f5b16af1f4a79739b5196971261eb81160c4d796deacb3306bbc',
    'test/fixtures/ingress-cohorts/thinking-inputs.json': '6ba6c4a9e8ff8eba65c5cf62fcd7e5df9caba7318ba8cafa3925831afea03f58',
}
MANAGEMENT_PATCH = '38b42d6ab2a2f685e1086f56d9dd9de2d76ec0c8edd8a64d3b5759f3503796c3'
MANAGEMENT_FILES = {
    'test/fixtures/pinned-ingress/backend/core.ts': ('4cde80719d6a59084f888673b6b61e2c95e097aeaa5e4f2752c908585032a84a', 'd5f46bba1e736b9a0fee53236bb0e2a9d03b4fc53b8642975146aba41a2a774d'),
    'test/fixtures/pinned-ingress/alias-map.json': ('073e4fe5f6b8ad283f2b1ba2446d020b18d0737912b009e528d7f429edcb0a5a', 'eab192ee173cb23ab12ccea0d3594c6177e883e7103e7ef8277e2dbfe2127ef7'),
    'test/fixtures/pinned-ingress/source-manifest.json': ('fcae6c7ef50ba8f6dfe2f04e30cf7b182c0e95084d32adc17495d8f5c02dcedd', '3df67b4f15614c3778a65853d01763d7df2e7617b441c547df0b09726e0ff526'),
}
STORED_PROFILE_SHA = 'c90e65761a5d1e9da45563e53107aa2511a35a5b0ab0aeed95ff2487901761e2'
STORED_PATCH_SHA = '2613017f1527a2e29112c52bfcadec664f048bea13fbf7b4f2a063e3ea761a2d'
STORED_PATCHED = {'scripts/pinned-ingress.py': '78ff13b8bb12809f14ba6b45ff6f3b7ecd626dc2326d15720d165caf42c97b4b', 'scripts/pinned-ingress-driver.mjs': 'e3609949979f615355986cae5d8bfc9e97f24a72541b6d4ad659d823a58b3009', 'test/fixtures/pinned-ingress/alias-map.json': 'da9e77021f6c781abec27728f1ae4d9a74a948534ed1cd6145cb447d6d80b924', 'test/fixtures/pinned-ingress/backend/core.ts': '49cf9ba564a62fbe326451d30dc590946ba35c930a75f14e99b48d1458b53618', 'test/pinned-ingress.test.ts.inputs.json': '99677fa111ca32bd00afaef5f643900eab83c8584f132fcb5a24f4165a870320'}
STORED_FILES = ('stored-usage-cases.mjs', 'stored-usage-native-init.mjs', 'stored-usage-pilot.mjs')
STORED_FIXTURE_SHA = dict(zip(STORED_FILES, ('de380851812917f44a11a2408f329512c7ca287a77191c2d61bcc9ad15200ef2', '0b696dbd9f59e4f9a5ab921444660fce0c9bd77adda3994a18cc84f5d7924240', '04d693e24458128823420974c6688bba074633cdbc11fa9802a1886aba57f684')))
SOURCE_COMMIT = '1c880c5c95b3f0240d5e4c6c8f0947ec46b5d25e'
COHORT_INPUTS = (
    'scripts/ingress-cohort.py',
    'scripts/ingress-cohort-driver.mjs',
    'scripts/ingress-cohort-bootstrap.mjs',
    'test/fixtures/ingress-cohorts/catalog.json',
    'test/fixtures/ingress-cohorts/owner.patch',
)


def load_preflight():
    path = ROOT / 'scripts/ingress_cohort_preflight.py'
    if digest(path) != PREFLIGHT_VALIDATOR_SHA:
        raise ValueError('preflight validator identity mismatch')
    spec = importlib.util.spec_from_file_location('ingress_cohort_preflight', path)
    if spec is None or spec.loader is None:
        raise ValueError('preflight validator unavailable')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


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
    if identifier == 'api-preflight':
        path = FIXTURE / 'api-preflight.json'
        require(digest(path) == '703e0d6117ed79e56b716a27a316db64234c2710052fbb28fc896f733e4ee1ec',
                'preflight manifest digest mismatch')
        profile = json.loads(path.read_bytes())
        require(digest(ROOT / 'provenance/route-sources.json') == ROUTE_MANIFEST_SHA,
                'route source manifest identity mismatch')
        require(digest(ROOT / 'scripts/route-source-store.ts') == ROUTE_STORE_SHA,
                'route source decoder identity mismatch')
        reader = ROOT / 'scripts/ingress-preflight-sources.ts'
        require(digest(reader) == PREFLIGHT_SOURCE_READER_SHA, 'preflight source reader identity mismatch')
        require(digest(ROOT / 'scripts/ingress-cohort-preflight-driver.mjs') == PREFLIGHT_DRIVER_SHA,
                'preflight driver identity mismatch')
        result = subprocess.run(['bun', str(reader)], cwd=ROOT, capture_output=True, check=True, timeout=120)
        require(len(result.stdout) <= 1024 * 1024, 'preflight source projection too large')
        return path, load_preflight().validate_profile(profile, json.loads(result.stdout))
    catalog_path = FIXTURE / 'catalog.json'
    digest(catalog_path)
    catalog = json.loads(catalog_path.read_bytes())
    require(set(catalog) == {'schemaVersion', 'profiles'} and catalog['schemaVersion'] == 1,
            'invalid cohort catalog')
    require(identifier in catalog['profiles'], 'unregistered cohort')
    registered = catalog['profiles'][identifier]
    require(set(registered) == {'manifestSha256', 'lane'} and registered['lane'] in ('lifecycle-read', 'matched-json-read', 'stored-usage-read'),
            'unsupported cohort lane')
    path = FIXTURE / (identifier + '.json')
    require(digest(path) == registered['manifestSha256'], 'cohort manifest digest mismatch')
    profile = json.loads(path.read_bytes())
    expected_fields = {'schemaVersion', 'id', 'lane', 'sourceCommit', 'sources', 'operations'} | ({'phases'} if registered['lane'] == 'lifecycle-read' else {'native', 'cases', 'closure'} if registered['lane'] == 'stored-usage-read' else {'readyStatus', 'cases'})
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
    if profile['lane'] == 'stored-usage-read':
        require(identifier == 'stored-usage' and digest(path) == STORED_PROFILE_SHA and len(operations) == 2, 'unreviewed stored usage profile')
        return path, profile
    if profile['lane'] == 'matched-json-read':
        require(profile['readyStatus'] in (200, 401, 403) and isinstance(profile['cases'], list)
                and len(profile['cases']) == len(operations) * 3, 'invalid JSON cases')
        for index, case in enumerate(profile['cases']):
            op = operations[index // 3]
            require(isinstance(case, dict) and set(case) == {'method', 'path', 'credential', 'result'}
                    and case['method'] == op['method'] and case['path'] == op['path']
                    and case['credential'] == ('anonymous', 'invalidCredential', 'session')[index % 3], 'invalid JSON case identity')
            result = case['result']
            require(isinstance(result, dict) and set(result) == {'status', 'bodySha256', 'bytes', 'contentType', 'routeClass', 'correlated'}
                    and type(result['status']) is int and 200 <= result['status'] <= 599
                    and isinstance(result['bodySha256'], str) and re.fullmatch(r'[0-9a-f]{64}', result['bodySha256'])
                    and type(result['bytes']) is int and 0 <= result['bytes'] <= 524288
                    and isinstance(result['contentType'], str) and result['contentType'].startswith('application/json')
                    and result['routeClass'] in ('PUBLIC', 'MANAGEMENT') and type(result['correlated']) is bool, 'invalid JSON case result')
        return path, profile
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
    extra = []
    if profile_path.stem == 'stored-usage':
        extra = [f'test/fixtures/ingress-cohorts/stored-usage/{name}' for name in ('owner.patch', *STORED_FILES)]
    if profile_path.stem == 'api-preflight':
        extra = ['scripts/ingress-preflight-sources.ts', 'scripts/route-source-store.ts', 'scripts/ingress_cohort_preflight.py',
                 'scripts/ingress-cohort-preflight-driver.mjs',
                 'test/fixtures/ingress-cohorts/preflight-owner.patch']
    if profile_path.stem == 'settings-thinking-budget':
        extra = list(THINKING_INPUTS)
    if profile_path.stem == 'management-config-reads':
        extra = ['test/fixtures/ingress-cohorts/management-fixture.patch']
    paths = dict.fromkeys([
        'test/pinned-ingress.test.ts', 'test/pinned-ingress.test.ts.inputs.json',
        *default, *COHORT_INPUTS, *extra, str(profile_path.relative_to(ROOT)),
    ])
    return {name: digest(ROOT / name) for name in paths}


def validate_capture(export, profile, original):
    require(set(export) == {'inputs', 'sourceIdentity', 'observation'}, 'invalid export fields')
    require(export['sourceIdentity'] == profile['sources'], 'cohort source evidence mismatch')
    preflight_extra = {'scripts/ingress-preflight-sources.ts', 'scripts/route-source-store.ts', 'scripts/ingress_cohort_preflight.py',
                       'scripts/ingress-cohort-preflight-driver.mjs'}
    baseline = {
        name: value for name, value in original.items()
        if name not in COHORT_INPUTS and name not in preflight_extra
        and not name.startswith('test/fixtures/ingress-cohorts/')
    }
    if profile['lane'] == 'stored-usage-read':
        baseline.update(STORED_PATCHED)
        for name in STORED_FILES:
            baseline[f'test/fixtures/pinned-ingress/{name}'] = original[f'test/fixtures/ingress-cohorts/stored-usage/{name}']
        require(export['inputs'] == baseline, 'stored usage baseline inputs mismatch')
        observed = export['observation']
        require(set(observed) == {'schemaVersion', 'classification', 'profile', 'lane', 'matcher', 'native', 'cases', 'sourceDerivation', 'effectiveTreeSha256', 'closure'} and observed['schemaVersion'] == 1 and observed['classification'] == 'research-only-not-qualification' and observed['profile'] == profile['id'] and observed['lane'] == profile['lane'] and observed['matcher'] == 'matched' and observed['native'] == profile['native'] and observed['cases'] == profile['cases'] and observed['closure'] == profile['closure'], 'stored usage observation mismatch')
        require(isinstance(observed['sourceDerivation'], dict) and re.fullmatch(r'[0-9a-f]{64}', observed['effectiveTreeSha256']), 'stored usage derivation mismatch')
        return
    baseline['scripts/pinned-ingress.py'] = PREFLIGHT_PATCHED_SHA if profile['lane'] == 'preflight' else PATCHED_SHA
    if profile['id'] == 'settings-thinking-budget':
        baseline['scripts/pinned-ingress.py'] = THINKING_OWNER
        baseline['test/pinned-ingress.test.ts.inputs.json'] = THINKING_INPUTS['test/fixtures/ingress-cohorts/thinking-inputs.json']
        baseline['test/fixtures/pinned-ingress/alias-map.json'] = THINKING_INPUTS['test/fixtures/ingress-cohorts/thinking-alias-map.json']
        baseline['test/fixtures/pinned-ingress/extracted/model-capabilities-abort.ts'] = THINKING_INPUTS['test/fixtures/ingress-cohorts/thinking-capabilities-abort.ts']
        baseline['scripts/ingress-cohort-profile.json'] = original['test/fixtures/ingress-cohorts/settings-thinking-budget.json']
        baseline['scripts/ingress-cohort-driver.mjs'] = original['scripts/ingress-cohort-driver.mjs']
        baseline['scripts/ingress-cohort-bootstrap.mjs'] = original['scripts/ingress-cohort-bootstrap.mjs']
    if profile['id'] == 'management-config-reads':
        for name, (_, expected) in MANAGEMENT_FILES.items(): baseline[name] = expected
    require(export['inputs'] == baseline, 'cohort baseline inputs mismatch')
    observed = export['observation']
    if profile['lane'] == 'matched-json-read':
        require(observed == {'schemaVersion': 1, 'classification': 'research-only-not-qualification', 'profile': profile['id'], 'lane': profile['lane'], 'matcher': 'matched', 'cases': profile['cases']}, 'JSON cohort mismatch')
        return
    if profile['lane'] == 'preflight':
        load_preflight().validate_observation(observed, profile)
        return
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


def stage_thinking_boundary(checkout, original):
    require(all(original[name] == expected and digest(ROOT / name) == expected for name, expected in THINKING_INPUTS.items()), 'unreviewed thinking boundary')
    require(digest(checkout / 'scripts/pinned-ingress.py') == PATCHED_SHA, 'thinking base owner changed')
    subprocess.run(['patch', '--batch', '--forward', '-p1', '-i', str(FIXTURE / 'thinking-owner.patch')], cwd=checkout, check=True, stdout=subprocess.DEVNULL)
    require(digest(checkout / 'scripts/pinned-ingress.py') == THINKING_OWNER, 'thinking adapter changed')
    for source, target in (
        ('thinking-inputs.json', 'test/pinned-ingress.test.ts.inputs.json'),
        ('thinking-alias-map.json', 'test/fixtures/pinned-ingress/alias-map.json'),
        ('thinking-capabilities-abort.ts', 'test/fixtures/pinned-ingress/extracted/model-capabilities-abort.ts'),
    ):
        destination = checkout / target
        destination.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        shutil.copyfile(FIXTURE / source, destination)

def stage_management_boundary(checkout, original):
    patch_name = 'test/fixtures/ingress-cohorts/management-fixture.patch'
    require(original[patch_name] == MANAGEMENT_PATCH and digest(ROOT / patch_name) == MANAGEMENT_PATCH, 'unreviewed management fixture')
    require(all(original[name] == expected and digest(checkout / name) == expected for name, (expected, _) in MANAGEMENT_FILES.items()), 'management fixture base changed')
    subprocess.run(['patch', '--batch', '--forward', '-p1', '-i', str(ROOT / patch_name)], cwd=checkout, check=True, stdout=subprocess.DEVNULL)
    require(all(digest(checkout / name) == expected for name, (_, expected) in MANAGEMENT_FILES.items()), 'management fixture patch changed')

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
    is_preflight = profile['lane'] == 'preflight'
    is_stored = profile['lane'] == 'stored-usage-read'
    patch_name = 'stored-usage/owner.patch' if is_stored else 'preflight-owner.patch' if is_preflight else 'owner.patch'
    if is_stored:
        require(original['test/fixtures/ingress-cohorts/stored-usage/owner.patch'] == STORED_PATCH_SHA, 'unreviewed stored usage sandbox adapter')
        for name, expected in STORED_FIXTURE_SHA.items():
            require(original[f'test/fixtures/ingress-cohorts/stored-usage/{name}'] == expected, 'unreviewed stored usage fixture')
    if is_preflight:
        require(original['test/fixtures/ingress-cohorts/preflight-owner.patch'] == PREFLIGHT_PATCH_SHA,
                'unreviewed preflight sandbox adapter')
    output = args.output_dir.resolve()
    require(not output.exists() and not output.is_relative_to(ROOT),
            'output must be a fresh private directory outside checkout')
    output.mkdir(mode=0o700, parents=True)
    checkout = output / 'checkout'
    runs = output / 'runs'
    runs.mkdir(mode=0o700)
    stage_inputs(checkout, original)
    subprocess.run(['patch', '--batch', '--forward', '-p1', '-i', str(FIXTURE / patch_name)],
                   cwd=checkout, check=True, stdout=subprocess.DEVNULL)
    expected_owner = STORED_PATCHED['scripts/pinned-ingress.py'] if is_stored else PREFLIGHT_PATCHED_SHA if is_preflight else PATCHED_SHA
    require(digest(checkout / 'scripts/pinned-ingress.py') == expected_owner, 'sandbox adapter changed')
    if profile['id'] == 'settings-thinking-budget':
        stage_thinking_boundary(checkout, original)
    if profile['id'] == 'management-config-reads':
        stage_management_boundary(checkout, original)
    if is_stored:
        for name in STORED_FILES:
            shutil.copyfile(checkout / 'test/fixtures/ingress-cohorts/stored-usage' / name, checkout / 'test/fixtures/pinned-ingress' / name)
        for name, expected in STORED_PATCHED.items():
            require(digest(checkout / name) == expected, 'stored usage staged owner mismatch')
    if is_preflight:
        shutil.copyfile(checkout / 'scripts/ingress-cohort-preflight-driver.mjs',
                        checkout / 'scripts/ingress-cohort-driver.mjs')
    shutil.copyfile(profile_path, checkout / 'scripts/ingress-cohort-profile.json')
    command = [
        'python3', str(checkout / 'scripts/pinned-ingress.py'),
        '--node', str(args.node.resolve(strict=True)),
        '--source-archive', str(args.source_archive.resolve(strict=True)),
        '--dependency-dir', str(args.dependency_dir.resolve(strict=True)),
        '--bwrap', str(args.bwrap.resolve(strict=True)), '--output-dir', str(runs),
    ]
    if is_stored:
        command.append('--stored-usage-only')
    subprocess.run(command, cwd=checkout, check=True)
    require(inputs(profile_path) == original, 'cohort input changed during run')
    if is_stored:
        results = list(runs.glob('ingress-run-*/stored-usage-pilot-observation.json'))
        require(len(results) == 1, 'ambiguous stored usage result')
        result = results[0]
        require(result.is_file() and not result.is_symlink() and result.stat().st_size < 2 * 1024 * 1024, 'invalid stored usage result')
        pilot = json.loads(result.read_bytes())
        identity = json.loads((result.parent / 'data/pinned-ingress-identity.json').read_bytes())
        require(pilot['classification'] == 'research-only-not-qualification' and pilot['archiveSha256'] == identity['archiveSha256'] and pilot['nodeSha256'] == identity['nodeSha256'] and identity['sourceCommit'] == SOURCE_COMMIT, 'stored usage source mismatch')
        closure = {name: identity['addedSourceSha256'][name] for name in profile['closure']}
        observed = {'schemaVersion': 1, 'classification': 'research-only-not-qualification', 'profile': profile['id'], 'lane': profile['lane'], 'matcher': 'matched', 'native': pilot['native'], 'cases': pilot['storedUsageHttp'], 'sourceDerivation': identity['sourceDerivation'], 'effectiveTreeSha256': identity['effectiveTreeSha256'], 'closure': closure}
        export = {'inputs': pilot['inputSha256'], 'sourceIdentity': profile['sources'], 'observation': observed}
    else:
        results = list(runs.glob('ingress-run-*/export/ingress-cohort.json'))
        require(len(results) == 1, 'ambiguous cohort result')
        result = results[0]
        require(result.is_file() and not result.is_symlink() and result.stat().st_size < 2 * 1024 * 1024, 'invalid cohort result')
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
