#!/usr/bin/env python3
"""Run one approved OMP host against the pinned offline image and bind its result."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tarfile

ROOT = Path(__file__).resolve().parents[1]
CASES = ('normal_chat', 'normal_alias', 'normal_responses', 'raw_chat', 'raw_alias', 'raw_responses', 'canonical_chat', 'canonical_responses')
EXPECTED = {'configured': True, 'exitOk': True, 'reply': True, 'exactPath': True, 'requestCount': 1, 'providerRequests': 1, 'keyInOutput': False}
NATIVE_SHA = 'aedcc4707c690ca704e20da60b6fc066eaacb7ad78b22d3d27565f10f7f060d8'
GROUP_SHA = 'bb0a951a1e921ed327317c84d690f3c2bf4e39a13e8d0c273a0af8ea37db6aeb'
HOSTS = {'ea713a087e5627cc4aecfba4385e6a47c8f428df85cf1ba61a8ec103e2f7388d': '19.4.3', '4dd0a99606debdb0cc3bf374583ef687216cf977837d06c6d3cc998ce550f9f6': '19.4.4'}

def sha(data):
    return hashlib.sha256(data).hexdigest()

def require(value):
    if not value:
        raise ValueError('provider inference host observation mismatch')

def main():
    parser = argparse.ArgumentParser()
    for name in ('native', 'archive', 'archive-sha256', 'output-dir'):
        parser.add_argument('--' + name, required=True)
    parser.add_argument('--binary')
    parser.add_argument('--binary-sha256')
    parser.add_argument('--verify-only', action='store_true')
    args = parser.parse_args()
    native, archive = (Path(x).resolve(strict=True) for x in (args.native, args.archive))
    output = Path(args.output_dir)
    require(output.is_absolute() and output.parent.resolve(strict=True) == output.parent)
    if args.verify_only:
        require(args.binary is None and args.binary_sha256 in HOSTS and output.is_dir() and not output.is_symlink())
        binary_sha = args.binary_sha256
        binary = None
    else:
        require(args.binary is not None and args.binary_sha256 is None and not output.exists())
        binary = Path(args.binary).resolve(strict=True)
        binary_sha = sha(binary.read_bytes())
    archive_sha = sha(archive.read_bytes())
    require(binary_sha in HOSTS and archive_sha == args.archive_sha256 and len(archive_sha) == 64)
    with tarfile.open(archive, 'r:gz') as packed:
        for name in ('src/inference.ts', 'src/inference-routes.ts', 'src/index.ts', 'package.json'):
            member = packed.getmember('package/' + name)
            require(member.isfile() and member.size < 2_000_000)
            content = packed.extractfile(member)
            require(content is not None and content.read() == (ROOT / name).read_bytes())
    native_bytes = native.read_bytes()
    native_data = json.loads(native_bytes)
    require(sha(native_bytes) == NATIVE_SHA)
    require(native_data['inputSha256']['test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'] == sha((ROOT / 'test/fixtures/vscode-inference-native/lifecycle.mjs').read_bytes()))
    driver_sha = sha((ROOT / 'test/fixtures/ingress-cohorts/sqlite-read-vscode-inference-omp/http-driver.mjs').read_bytes())
    if not args.verify_only:
        stage_result = json.loads(subprocess.check_output([sys.executable, str(ROOT / 'scripts/vscode-inference-omp-stage.py'), str(native), str(binary), str(archive)], cwd=ROOT, text=True))
        stage = Path(stage_result['stage']).resolve(strict=True)
        require(stage_result['binarySha256'] == binary_sha and stage_result['archiveSha256'] == archive_sha)
        env = dict(os.environ, OMP_PROBE_BINARY=str(binary), OMP_PROBE_BINARY_SHA256=binary_sha, OMP_PROBE_ARCHIVE=str(archive), OMP_PROBE_ARCHIVE_SHA256=archive_sha)
        require(Path(env.get('PINNED_INGRESS_PODMAN', '')).is_absolute())
        owner = stage / 'scripts/official-image-ingress.py'
        require(sha(owner.read_bytes()) == '6573f6451baf5dff04dad3a19eff65a2ba30f28200ac3c1d530f6c9cb6a327ea')
        subprocess.run([sys.executable, str(owner), '--profile', 'sqlite-read', '--group', 'vscode-inference-omp', '--native-capsule', str(native), '--output-dir', str(output)], cwd=ROOT, env=env, check=True, stdout=subprocess.DEVNULL, timeout=900)
    for name in ('controller.json', 'result.json'):
        require((output / name).is_file() and not (output / name).is_symlink())
    controller_bytes, result_bytes = (output / 'controller.json').read_bytes(), (output / 'result.json').read_bytes()
    controller, result = json.loads(controller_bytes), json.loads(result_bytes)
    require(controller['ompBinarySha256'] == binary_sha and controller['packageArchiveSha256'] == archive_sha and controller['nativeCapsuleSha256'] == sha(native_bytes))
    require(controller['groupSha256'] == GROUP_SHA and controller['producerSha256'] == '6573f6451baf5dff04dad3a19eff65a2ba30f28200ac3c1d530f6c9cb6a327ea' and controller['driverSha256'] == driver_sha and controller['resultSha256'] == sha(result_bytes))
    require(controller['backend'] == 'rootless-podman' and controller['profile'] == 'sqlite-read' and controller['group'] == 'vscode-inference-omp' and controller['platform'] == 'linux/amd64' and controller['uid'] == 1000 and controller['network'] == 'none')
    require(controller['manifest'] == 'sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32' and controller['config'] == 'sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680')
    require(controller['cpuQuota'] == 200000 and controller['memoryBytes'] == 4294967296)
    require(all(controller[key] is True for key in ('readonlyBind', 'readonlyRoot', 'isolatedNamespaceChecksPassed', 'removed', 'freshData', 'completed')))
    require(all(result['checks'].get(key) is True for key in ('complete', 'freshDatabase', 'gatewayModelDiscovered', 'ompInstallExit', 'localArchiveFetched', 'ompDiscoveryExit', 'ompModelPresent')))
    require(result['statuses']['initialModels'] == 401 and result['statuses']['login'] == 200 and result['statuses']['nodeCreate'] == 201 and result['statuses']['providerCreate'] == 201 and result['statuses']['runtimeModels'] == 200 and result['statuses']['modelCreate'] in (200, 201) and result['statuses']['keyCreate'] in (200, 201))
    require(result['seedCounts'] == {'synthetic_home': 0} and result['rowsUnchanged'] is False)
    require(result['stage'] == 'complete' and result['classification'] == 'research-only-not-qualification' and result['image'] == controller['manifest'] and 'error' not in result and result['checks']['complete'] is True and set(result['cases']) == set(CASES) and all({k: v for k, v in row.items() if k != 'thinkingProbes'} == EXPECTED and type(row.get('thinkingProbes')) is int and 0 <= row['thinkingProbes'] <= 40 for row in result['cases'].values()))
    print(json.dumps({'status': 'research-observed', 'qualification': False, 'version': HOSTS[binary_sha], 'operations': len(CASES), 'archiveSha256': archive_sha, 'binarySha256': binary_sha, 'controllerSha256': sha(controller_bytes), 'resultSha256': sha(result_bytes)}))

if __name__ == '__main__':
    main()
