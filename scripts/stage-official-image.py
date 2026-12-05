#!/usr/bin/env python3
"""Stage the reviewed image in a private store on a disposable hosted runner.

This explicit step makes one network pull. It is never called by offline tests.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shlex
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
DIGEST = '2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'
CONFIG = 'cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'
REF = 'ghcr.io/cheaper-inference/omniroute@sha256:' + DIGEST
LIMIT = 6 * 1024**3
# Reserve one GiB for run state and temporary artifacts outside the image store.
STORE_LIMIT = 5 * 1024**3


def require(condition, message):
    if not condition:
        raise ValueError(message)


def invoke(argv, timeout=30):
    result = subprocess.run(argv, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL, timeout=timeout, check=False)
    require(result.returncode == 0 and len(result.stdout) <= 100000, 'Podman operation failed')
    return result.stdout.decode('utf-8').strip()


def stage(temp, podman, approved_digest, mode):
    require(approved_digest == DIGEST and mode == 'full', 'full qualification and exact image approval required')
    ref = os.environ.get('GITHUB_REF')
    require(os.environ.get('GITHUB_REPOSITORY') == 'CruxExperts/OMP-OmniRoute-Provider'
            and os.environ.get('GITHUB_WORKFLOW') == 'release-qualification'
            and ref in ('refs/heads/main', 'refs/heads/release/windows-recovery-20261110',
                        'refs/heads/fix/omp19-mainline')
            and os.environ.get('GITHUB_WORKFLOW_REF') ==
            'CruxExperts/OMP-OmniRoute-Provider/.github/workflows/qualification.yml@' + ref,
            'untrusted qualification source')
    require(os.environ.get('CI') == 'true' and os.environ.get('GITHUB_ACTIONS') == 'true'
            and os.environ.get('GITHUB_EVENT_NAME') == 'workflow_dispatch'
            and os.environ.get('RUNNER_ENVIRONMENT') == 'github-hosted'
            and os.environ.get('RUNNER_OS') == 'Linux' and sys.platform == 'linux'
            and os.uname().machine == 'x86_64' and os.getuid() != 0,
            'manual disposable hosted Linux x64 runner required')
    require(temp.is_absolute() and temp.is_dir() and temp.resolve() == temp,
            'invalid runner temporary directory')
    require(podman.is_absolute() and podman.is_file() and os.access(podman, os.X_OK),
            'Podman unavailable')
    require(shutil.disk_usage(temp).free >= LIMIT, 'insufficient staging disk')
    manifest = (ROOT / 'test/fixtures/official-image/registry/manifest.json').read_bytes()
    require(hashlib.sha256(manifest).hexdigest() == DIGEST, 'image manifest mismatch')
    metadata = json.loads(manifest)
    require(metadata['config']['digest'] == 'sha256:' + CONFIG
            and sum(layer['size'] for layer in metadata['layers']) < 600 * 1024**2,
            'image staging input exceeds reviewed bounds')
    case = temp / 'official-image-store'
    case.mkdir(mode=0o700)  # Never reuse an uncertain or pre-existing store.
    root, runroot = case / 'root', case / 'runroot'
    root.mkdir(mode=0o700)
    runroot.mkdir(mode=0o700)
    auth = case / 'auth.json'
    auth.write_text('{"auths":{}}\n')
    auth.chmod(0o600)
    wrapper = case / 'podman'
    prefix = [str(podman), '--root', str(root), '--runroot', str(runroot)]
    wrapper.write_text('#!/bin/sh\nexport REGISTRY_AUTH_FILE=' + shlex.quote(str(auth)) + '\nexec '
                       + ' '.join(map(shlex.quote, prefix)) + ' "$@"\n')
    wrapper.chmod(0o700)
    require(invoke([str(wrapper), 'info', '--format', '{{.Host.Security.Rootless}}']) == 'true',
            'rootless Podman unavailable')
    invoke([str(wrapper), 'pull', '--platform', 'linux/amd64', REF], timeout=900)
    identity = invoke([str(wrapper), 'image', 'inspect', '--format',
                       '{{.Digest}} {{.Id}} {{.Architecture}} {{.Os}}', REF]).split()
    require(identity == ['sha256:' + DIGEST, CONFIG, 'amd64', 'linux'], 'image identity mismatch')
    used = int(invoke(['/usr/bin/du', '-s', '-B1', str(case)]).split()[0])
    require(used <= STORE_LIMIT, 'image store exceeds staging allowance')
    return wrapper, used


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--approved-image-sha256', required=True)
    parser.add_argument('--mode', required=True)
    args = parser.parse_args()
    try:
        temp = Path(os.environ.get('RUNNER_TEMP', ''))
        podman = shutil.which('podman')
        require(podman is not None, 'Podman unavailable')
        wrapper, used = stage(temp, Path(podman), args.approved_image_sha256, args.mode)
        print(json.dumps({'wrapper': str(wrapper), 'storeBytes': used}))
    except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError):
        print('official image staging failed; preserve the disposable runner state for diagnosis', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
