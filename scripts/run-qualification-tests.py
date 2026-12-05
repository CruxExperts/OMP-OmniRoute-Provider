#!/usr/bin/env python3
"""Run the combined direct tests for a release candidate on the prepared fixture host."""
import argparse
import json
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]


def git(*args):
    return subprocess.check_output(['git', '-C', str(ROOT), *args], text=True).strip()


def test_files(inventory, additions):
    rows = inventory['operations']
    if inventory['recordKind'] != 'omniroute-release-eligibility' or not rows:
        raise ValueError('invalid qualification inventory')
    if any(row['status'] != 'verified' for row in rows):
        raise ValueError('unexpected eligibility record')
    files = sorted({row['test']['id'] for row in rows} | set(additions))
    for name in files:
        path = ROOT / name
        if (not re.fullmatch(r'test/(?:[\w-]+/)*[\w.-]+\.test\.ts', name)
                or path.resolve() != path or not path.is_file()):
            raise ValueError(f'invalid qualification test file: {name}')
    return files


def run_supervised(command, cwd, log):
    """Run tests in their own process group and forward cancellation to that group."""
    received = None
    process = None

    def cancel(signum, _frame):
        nonlocal received
        if received is None:
            received = signum
        if process is not None:
            try:
                os.killpg(process.pid, received)
            except ProcessLookupError:
                pass

    signals = (signal.SIGTERM, signal.SIGINT, signal.SIGHUP)
    previous = {sig: signal.signal(sig, cancel) for sig in signals}
    try:
        process = subprocess.Popen(command, cwd=cwd, stdout=log, stderr=subprocess.STDOUT,
                                   start_new_session=True)
        while received is None:
            try:
                code = process.wait(timeout=0.1)
                if received is None:
                    return code
            except subprocess.TimeoutExpired:
                pass
        # A signal may have arrived while Popen was still returning the child.
        try:
            os.killpg(process.pid, received)
        except ProcessLookupError:
            pass
        deadline = time.monotonic() + 2.0
        while time.monotonic() < deadline:
            process.poll()
            try:
                os.killpg(process.pid, 0)
            except ProcessLookupError:
                break
            time.sleep(0.05)
        else:
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
        process.wait()
    finally:
        for sig, handler in previous.items():
            signal.signal(sig, handler)
    # Preserve the original terminating signal for callers and shell status.
    signal.signal(received, signal.SIG_DFL)
    os.kill(os.getpid(), received)
    raise AssertionError('terminating signal returned')


def main():
    cpus = len(os.sched_getaffinity(0)) if hasattr(os, 'sched_getaffinity') else os.cpu_count() or 1
    budget = max(1, cpus // 3)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('run_name', help='new directory name under .agents/state')
    parser.add_argument('--add-test', action='append', default=[], help='test file for a new operation')
    parser.add_argument('--workers', type=int, default=budget, help='share the available test-worker budget')
    parser.add_argument('--list', action='store_true', help='print the selected files without running tests')
    args = parser.parse_args()
    if not re.fullmatch(r'[a-z0-9][a-z0-9-]{0,79}', args.run_name) or not 1 <= args.workers <= budget:
        parser.error(f'use a short lowercase run name and 1 to {budget} workers')
    inventory = json.loads((ROOT / 'contracts/release-eligibility.json').read_bytes())
    files = test_files(inventory, args.add_test)
    if args.list:
        print('\n'.join(files))
        return 0
    revision = git('rev-parse', 'HEAD')
    if git('status', '--porcelain', '--untracked-files=all'):
        raise ValueError('commit candidate changes before collecting direct evidence')
    git('ls-files', '--error-unmatch', '--', *files)
    state = ROOT / '.agents/state'
    if state.resolve() != state:
        raise ValueError('private state must be inside the checkout')
    state.mkdir(parents=True, exist_ok=True, mode=0o700)
    out = state / args.run_name
    out.mkdir(mode=0o700)
    (out / 'files.txt').write_text('\n'.join(files) + '\n')
    print(f'Running {len(files)} test files with {args.workers} workers. Log: {out / "direct.log"}', flush=True)
    with (out / 'direct.log').open('x') as log:
        print(f'Source {revision} files {len(files)}', file=log, flush=True)
        result = run_supervised(['bun', 'test', f'--max-concurrency={args.workers}',
                                 f'--parallel={args.workers}', '--timeout=120000', *files],
                                cwd=ROOT, log=log)
    if git('rev-parse', 'HEAD') != revision or git('status', '--porcelain', '--untracked-files=all'):
        raise ValueError('candidate changed during the run')
    code = result if result >= 0 else 128 - result
    (out / 'direct.exit').write_text(f'{code}\n')
    return code


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (ValueError, OSError, KeyError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
