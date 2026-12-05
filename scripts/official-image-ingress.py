#!/usr/bin/env python3
"""Produce one private, disposable official-image usage-models observation.

The configured wrapper must select the controller's existing rootless Podman store.
Registry statements link an image subject and revision; they are not signer proof.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / 'test/fixtures/official-image'
MANIFEST = 'sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'
CONFIG = 'cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'
REF = 'ghcr.io/cheaper-inference/omniroute@' + MANIFEST
DRIVER_SHA = '7b5542517c1ff7a16e33cd006776cc790536d140dba8e938705140b3f7fac446'
NATIVE_SHA = '2c67ebec038c3debf484444b57c10ea4a94d01240b5d7111e1edac47db81aa22'
PROFILES = {
    'usage-models': ('usage-models.mjs', DRIVER_SHA, NATIVE_SHA, 'usage', 'usage-data'),
    'sqlite-read': ('http-driver.mjs', None, None, 'usage', 'usage-data'),
    'key-templates': ('key-templates.mjs', '1040b1c2d4dee8d2663793ea6aeea293cab41c39a7b7f20fe921f69feb00c9b7',
                      'd0613595a3df6137d7dc2fead4395752181f96d1fa4c6c11140077686640bae4', 'templates', 'template-data'),
}
REGISTRY = {'index.json': '2c4c755a54f8ce5341bc1856580b71f47a0f16a9afab4a55f84d540810631f68', 'manifest.json': MANIFEST[7:], 'attestation-manifest.json': 'a99152c0821536db0332b06de9253af8fb92e13d7f499f013c03e672302fb70a', 'provenance.json': '6f5c9b642cab9a5cb34759aca264738a4adb7d6f9a6339c4426f09b0e3f58ea8'}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def read_file(path, limit=2_000_000):
    require(path.is_absolute() and path.is_file() and not path.is_symlink() and path.resolve() == path, 'invalid input file')
    require(path.stat().st_size <= limit, 'input too large')
    return path.read_bytes()


def sha(data):
    return hashlib.sha256(data).hexdigest()


def reviewed_sqlite_group(group):
    require(isinstance(group, str) and re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', group) is not None, 'invalid SQLite read group')
    catalog = json.loads(read_file(FIXTURE / 'sqlite-read-profiles.json'))
    require(isinstance(catalog, dict) and set(catalog) == {'schemaVersion', 'groups'} and catalog['schemaVersion'] == 1
            and isinstance(catalog['groups'], dict) and group in catalog['groups'], 'unknown SQLite read group')
    recorded = catalog['groups'][group]
    require(isinstance(recorded, str) and re.fullmatch(r'[a-f0-9]{64}', recorded) is not None, 'invalid SQLite group digest')
    descriptor = read_file(FIXTURE / 'sqlite-read-groups' / (group + '.json'))
    require(sha(descriptor) == recorded, 'SQLite group descriptor mismatch')
    selected = json.loads(descriptor)
    digest_keys = {'driverSha256', 'nativeSha256', 'sourceArchiveSha256', 'effectiveTreeSha256'}
    require(isinstance(selected, dict) and set(selected) == digest_keys | {'seedCounts', 'caseKeys'}
            and all(isinstance(selected[k], str) and re.fullmatch(r'[a-f0-9]{64}', selected[k]) for k in digest_keys), 'invalid SQLite read group binding')
    counts, cases = selected['seedCounts'], selected['caseKeys']
    require(isinstance(counts, dict) and 1 <= len(counts) <= 32 and all(isinstance(k, str) and re.fullmatch(r'[a-z][a-z0-9_]{0,63}', k) and type(v) is int and 0 <= v <= 1000 for k, v in counts.items())
            and isinstance(cases, list) and 1 <= len(cases) <= 64 and all(isinstance(k, str) and re.fullmatch(r'[a-zA-Z0-9_-]{1,64}', k) for k in cases)
            and len(set(cases)) == len(cases), 'invalid SQLite read group expectations')
    source = json.loads(read_file(ROOT / 'provenance/route-sources.json', 64_000_000))['root']
    require(source.get('sourceArchiveSha256') == selected['sourceArchiveSha256'] and source.get('effectiveTreeSha256') == selected['effectiveTreeSha256'], 'SQLite read source binding mismatch')
    return selected


def verified_inputs(native, profile='usage-models', group=None):
    require(profile in PROFILES, 'unsupported profile')
    filename, driver_sha, native_sha, _, _ = PROFILES[profile]
    if profile == 'sqlite-read':
        binding = reviewed_sqlite_group(group)
        driver_sha, native_sha = binding['driverSha256'], binding['nativeSha256']
        driver_root = ROOT / 'test/fixtures/ingress-cohorts' / ('sqlite-read-' + group)
    else:
        require(group is None, 'group applies only to SQLite read profile')
        driver_root = FIXTURE
    driver = read_file(driver_root / filename)
    capsule = read_file(native)
    require(sha(driver) == driver_sha and sha(capsule) == native_sha, 'driver or native capsule identity mismatch')
    for name, expected in REGISTRY.items():
        require(sha(read_file(FIXTURE / 'registry' / name)) == expected, 'registry identity mismatch')
    return driver, capsule


def command(wrapper, *args, timeout=30, allowed=(0,)):
    # Never relay daemon or container output: it may contain secrets or private paths.
    result = subprocess.run([str(wrapper), *args], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL, timeout=timeout, check=False)
    require(result.returncode in allowed and len(result.stdout) <= 2_000_000, 'container operation failed')
    return result


def text(wrapper, *args):
    return command(wrapper, *args).stdout.decode('utf-8').strip()


def private_output(path):
    require(path.is_absolute() and path.parent.resolve() == path.parent and path.parent.is_dir(), 'invalid output parent')
    path.mkdir(mode=0o700)  # Must be a new case; never reuse a previous run.
    os.chmod(path, 0o700)


def save_state(output, state):
    # Flush the identity before dispatch so a lost acknowledgement can be reconciled.
    temporary = output / 'state.tmp'
    with temporary.open('w') as stream:
        json.dump(state, stream)
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(temporary, output / 'state.json')
    descriptor = os.open(output, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(descriptor)
    finally:
        os.close(descriptor)


def run(profile, output, native, group=None):
    require(profile in PROFILES, 'unsupported profile')
    filename, _, _, mount, data = PROFILES[profile]
    driver, capsule = verified_inputs(native, profile, group)
    group_binding = reviewed_sqlite_group(group) if profile == 'sqlite-read' else None
    producer = read_file(ROOT / 'scripts/official-image-ingress.py')
    os.umask(0o077)
    wrapper = Path(os.environ.get('PINNED_INGRESS_PODMAN', ''))
    require(wrapper.is_absolute() and wrapper.is_file() and os.access(wrapper, os.X_OK), 'private Podman wrapper required')
    require(os.getuid() != 0, 'rootless execution required')
    private_output(output)
    case = output / 'input'
    case.mkdir(mode=0o700)
    (case / filename).write_bytes(driver)
    (case / 'native.json').write_bytes(capsule)
    for file in case.iterdir(): file.chmod(0o600)
    envfile = output / 'synthetic.env'
    cid = None
    result_bytes = None
    removed = False
    state = {'schemaVersion': 1, 'phase': 'preflight'}
    save_state(output, state)
    try:
        envfile.write_text(''.join(f'{key}={secrets.token_hex(32)}\n' for key in ('INITIAL_PASSWORD', 'JWT_SECRET', 'STORAGE_ENCRYPTION_KEY', 'API_KEY_SECRET')))
        envfile.chmod(0o600)
        require(text(wrapper, 'info', '--format', '{{.Host.Security.Rootless}}') == 'true', 'Podman is not rootless')
        image = text(wrapper, 'image', 'inspect', '--format', '{{.Digest}} {{.Id}} {{.Architecture}} {{.Os}}', REF).split()
        require(image == [MANIFEST, CONFIG, 'amd64', 'linux'], 'image identity mismatch')
        name = 'omniroute-' + ('usage' if profile == 'usage-models' else 'sqlite-read' if profile == 'sqlite-read' else 'templates') + '-' + secrets.token_hex(8)
        state.update(phase='create-pending', name=name)
        save_state(output, state)
        container_env = {'NEXT_TELEMETRY_DISABLED': '1'}
        created = text(wrapper, 'create', '--pull=never', '--name', name, '--network', 'none', '--http-proxy=false', '--cap-drop=all', '--security-opt=no-new-privileges', '--read-only', '--userns=keep-id', '--user=1000:1000', '--cpus=2', '--memory=4g', '--memory-swap=4g', '--pids-limit=512', '--log-driver', 'k8s-file', '--log-opt', 'max-size=16mb', '--no-healthcheck', '--stop-timeout=40', '--tmpfs', f'/qualification/{data}:rw,nodev,nosuid,size=384m,mode=1777', '--env', f'DATA_DIR=/qualification/{data}', '--env', 'PROBE_IMAGE_DIGEST=' + MANIFEST, '--tmpfs', '/app/data:rw,nodev,nosuid,size=384m,mode=1777', '--tmpfs', '/tmp:rw,nodev,nosuid,size=768m,mode=1777', '--env-file', str(envfile), '--env', 'HOME=/tmp', '--env', 'HOSTNAME=127.0.0.1', '--env', 'PORT=20128', '--env', 'REQUIRE_API_KEY=true', '--env', 'OMNIROUTE_DISABLE_BACKGROUND_SERVICES=true', *[part for key, value in container_env.items() for part in ('--env', f'{key}={value}')], '--env', 'PROBE_DISPOSABLE=yes', '--env', 'PROBE_IMAGE_MANIFEST=' + MANIFEST, '-v', str(case) + f':/qualification/{mount}:ro', REF)
        require(re.fullmatch(r'[a-f0-9]{64}', created) is not None, 'invalid container identity')
        cid = created
        state.update(phase='created', containerId=cid)
        save_state(output, state)
        require(text(wrapper, 'inspect', '--format', '{{.Image}}', cid).removeprefix('sha256:') == CONFIG, 'container image mismatch')
        require(text(wrapper, 'inspect', '--format', '{{.State.Status}} {{.HostConfig.NetworkMode}} {{.Config.User}} {{.HostConfig.ReadonlyRootfs}}', cid) == 'created none 1000:1000 true', 'container configuration mismatch')
        state['phase'] = 'start-pending'
        save_state(output, state)
        text(wrapper, 'start', cid)
        state['phase'] = 'running'
        save_state(output, state)
        namespace_check = """
          const f = require('node:fs');
          if (process.getuid() !== 1000 ||
              f.readdirSync('/sys/class/net').join() !== 'lo' ||
              f.readFileSync('/sys/fs/cgroup/memory.max', 'utf8').trim() !== '4294967296' ||
              f.readFileSync('/sys/fs/cgroup/cpu.max', 'utf8').trim() !== '200000 100000' ||
              f.readdirSync('/dev').some(x => /^nvidia|^kfd$|^dri$/.test(x))) process.exit(1);
        """
        ready_check = """
          (async () => { for (let n = 0; n < 75; n++) {
            try { let r = await fetch('http://127.0.0.1:20128/livez',
              { signal: AbortSignal.timeout(2000) }); if (r.ok) return; } catch {}
            await new Promise(resolve => setTimeout(resolve, 1200));
          } process.exitCode = 1; })();
        """
        command(wrapper, 'exec', cid, 'node', '-e', namespace_check)
        command(wrapper, 'exec', cid, 'node', '-e', ready_check, timeout=150)
        mounts = json.loads(text(wrapper, 'inspect', '--format', '{{json .Mounts}}', cid))
        matching = [m for m in mounts if m.get('Destination') == f'/qualification/{mount}']
        require(len(matching) == 1 and matching[0].get('Type') == 'bind' and matching[0].get('RW') is False and Path(matching[0].get('Source', '')).resolve() == case.resolve(), 'mount identity mismatch')
        require(text(wrapper, 'inspect', '--format', '{{.State.Status}} {{.HostConfig.NetworkMode}} {{.Config.User}} {{.HostConfig.CpuQuota}} {{.HostConfig.Memory}} {{.HostConfig.ReadonlyRootfs}}', cid) == 'running none 1000:1000 200000 4294967296 true', 'running configuration mismatch')
        require(text(wrapper, 'image', 'inspect', '--format', '{{.Digest}} {{.Id}} {{.Architecture}} {{.Os}}', REF).split() == image, 'image changed')
        state['phase'] = 'probe-pending'
        save_state(output, state)
        result_bytes = command(wrapper, 'exec', '--workdir', '/app', cid, 'node', f'/qualification/{mount}/{filename}', timeout=240).stdout
        result = json.loads(result_bytes)
        if profile == 'sqlite-read':
            require(result.get('stage') == 'complete' and result.get('classification') == 'research-only-not-qualification'
                    and result.get('image') == MANIFEST and result.get('rowsUnchanged') is True
                    and result.get('seedCounts') == group_binding['seedCounts']
                    and isinstance(result.get('cases'), dict) and set(result['cases']) == set(group_binding['caseKeys']), 'incomplete SQLite read observation')
        else:
            require(result.get('stage') == 'complete' and result.get('qualification') is False and result.get('imageClaim') == MANIFEST, 'incomplete observation')
            counts = (result.get('setup', [{}]) if profile == 'usage-models' else result.get('snapshots', [{}]))[0]
            fresh_keys = ('provider_connections', 'usage_history', 'seen_models', 'bankedRows', 'api_keys', 'cli_access_tokens') if profile == 'usage-models' else ('api_keys', 'key_templates', 'cli_access_tokens')
            require(counts.get('stage') == 'fresh' and all(counts.get('counts', {}).get(key) == 0 for key in fresh_keys), 'fresh data not observed')
        require(verified_inputs(native, profile, group) == (driver, capsule) and (profile != 'sqlite-read' or reviewed_sqlite_group(group) == group_binding) and read_file(ROOT / 'scripts/official-image-ingress.py') == producer, 'inputs changed during observation')
    finally:
        envfile.unlink(missing_ok=True)
    # Failed or ambiguous operations stop above, preserving state for observation.
    (output / 'result.json').write_bytes(result_bytes)
    (output / 'result.json').chmod(0o600)
    state['phase'] = 'stop-pending'
    save_state(output, state)
    current = text(wrapper, 'inspect', '--format', '{{.State.Status}}', cid)
    if current == 'running': command(wrapper, 'stop', '-t', '40', cid, timeout=55)
    current = text(wrapper, 'inspect', '--format', '{{.State.Status}}', cid)
    require(current in ('exited', 'created'), 'container cleanup pending')
    state['phase'] = 'remove-pending'
    save_state(output, state)
    require(text(wrapper, 'rm', cid) == cid, 'container removal unconfirmed')
    removed = command(wrapper, 'container', 'exists', cid, allowed=(1,)).returncode == 1
    require(removed, 'container removal unconfirmed')
    record = dict(schemaVersion=1, backend='rootless-podman', manifest=MANIFEST, config='sha256:' + CONFIG, platform='linux/amd64', profile=profile, readonlyBind=True, readonlyRoot=True, uid=1000, network='none', memoryBytes=4294967296, cpuQuota=200000, producerSha256=sha(producer), driverSha256=sha(driver), nativeCapsuleSha256=sha(capsule), isolatedNamespaceChecksPassed=True, resultSha256=sha(result_bytes), removed=True, freshData=True, completed=True)
    if group_binding is not None:
        record.update(group=group, groupSha256=sha(json.dumps(group_binding, sort_keys=True, separators=(',', ':')).encode()))
    shutil.rmtree(case)
    (output / 'state.json').unlink()
    (output / 'controller.json').write_text(json.dumps(record, indent=2) + '\n')
    (output / 'controller.json').chmod(0o600)
    print(json.dumps({'profile': profile, 'completed': True}))


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--profile', required=True, choices=list(PROFILES))
    parser.add_argument('--group', help='reviewed SQLite read group from the source-bound catalogue')
    parser.add_argument('--output-dir', required=True, type=Path)
    parser.add_argument('--native-capsule', required=True, type=Path)
    args = parser.parse_args(argv)
    try:
        run(args.profile, args.output_dir, args.native_capsule, args.group)
    except (OSError, ValueError, subprocess.SubprocessError, json.JSONDecodeError) as error:
        # Preserve no raw tool output or host paths in public diagnostics.
        print('official-image ingress failed; inspect private case and reconcile any uncertain container operation', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
