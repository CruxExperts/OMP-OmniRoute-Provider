#!/usr/bin/env python3
"""Run isolated ingress captures on disjoint, inherited CPU affinities."""
import json
import os
from pathlib import Path
import signal
import selectors
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor


CANCELLED = threading.Event()
PARENT_PID = os.getppid()


def cancelled():
    if os.getppid() != PARENT_PID:
        CANCELLED.set()
    return CANCELLED.is_set()


def affinity_lanes(allowed, topology):
    """Use two pairs of distinct physical cores only when topology is known."""
    cpus = sorted(set(allowed))
    representatives = []
    seen = set()
    for cpu in cpus:
        core = topology.get(cpu)
        if core is None:
            return [None]
        if core not in seen:
            representatives.append(cpu)
            seen.add(core)
    if len(cpus) // 3 < 2 or len(representatives) < 4:
        return [None]
    return [representatives[:2], representatives[2:4]]


def memory_sufficient():
    """Require headroom for both 8 GiB producer limits, including cgroups."""
    try:
        info = dict(line.split(':', 1) for line in Path('/proc/meminfo').read_text().splitlines())
        available = int(info['MemAvailable'].split()[0]) * 1024
        group = next(line.split(':', 2)[2] for line in Path('/proc/self/cgroup').read_text().splitlines()
                     if line.startswith('0::'))
        root = Path('/sys/fs/cgroup')
        current = root / group.lstrip('/')
        if '..' in current.parts:
            return False
        # The producer creates transient user services outside the caller's
        # session scope; qualify that service hierarchy as well.
        service = root / 'user.slice' / f'user-{os.getuid()}.slice' / f'user@{os.getuid()}.service' / 'app.slice'
        for current in (current, service):
            while current != root:
                maximum = (current / 'memory.max').read_text().strip()
                if maximum != 'max':
                    available = min(available, int(maximum) - int((current / 'memory.current').read_text()))
                current = current.parent
        return available >= 16 * 1024**3
    except (OSError, ValueError, KeyError, StopIteration):
        return False


def available_lanes(require_memory=False):
    if require_memory and not memory_sufficient():
        return [None]
    if not hasattr(os, 'sched_getaffinity') or not hasattr(os, 'sched_setaffinity'):
        return [None]
    try:
        cpus = os.sched_getaffinity(0)
        topology = {}
        for cpu in cpus:
            root = Path(f'/sys/devices/system/cpu/cpu{cpu}/topology')
            topology[cpu] = ((root / 'physical_package_id').read_text().strip(),
                             (root / 'core_id').read_text().strip())
        return affinity_lanes(cpus, topology)
    except (OSError, ValueError):
        return [None]


def run_lane(command, cpus, timeout=660):
    if cancelled():
        return False
    capture = None
    cwd = None
    if isinstance(command, dict):
        timeout = command['timeout']
        cwd = command['cwd']
        capture = open(command['stdout'], 'xb')
        command = command['argv']
    worker = [sys.executable, str(Path(__file__).resolve()), '--worker',
              ','.join(map(str, cpus)) if cpus else '-', *command]
    try:
        process = subprocess.Popen(worker, stdin=subprocess.DEVNULL,
                                   stdout=subprocess.PIPE if capture else subprocess.DEVNULL,
                                   stderr=subprocess.DEVNULL, cwd=cwd, start_new_session=True)
    except BaseException:
        if capture:
            capture.close()
        raise
    failed = threading.Event()
    stop_reader = threading.Event()
    def drain():
        try:
            size = 0
            with selectors.DefaultSelector() as selector:
                os.set_blocking(process.stdout.fileno(), False)
                selector.register(process.stdout, selectors.EVENT_READ)
                while not stop_reader.is_set():
                    if not selector.select(timeout=.1):
                        continue
                    chunk = os.read(process.stdout.fileno(), 65536)
                    if not chunk:
                        break
                    size += len(chunk)
                    if size > 1024 * 1024:
                        failed.set()
                        break
                    capture.write(chunk)
        except OSError:
            failed.set()
        finally:
            process.stdout.close()
            try:
                capture.close()
            except OSError:
                failed.set()
    reader = threading.Thread(target=drain, name=f'ingress-capture-{process.pid}') if capture else None
    if reader:
        reader.start()

    # Keep the leader unreaped until all group signals are sent: its PID then
    # cannot be recycled into an unrelated process group, even after exit.
    def leader_exited():
        return os.waitid(os.P_PID, process.pid, os.WEXITED | os.WNOHANG | os.WNOWAIT) is not None

    def signal_group(sig):
        try:
            os.killpg(process.pid, sig)
        except ProcessLookupError:
            pass

    deadline = time.monotonic() + timeout
    drain_deadline = None
    failure = False
    while True:
        exited = leader_exited()
        now = time.monotonic()
        if failed.is_set() or cancelled() or now >= deadline:
            failure = True
            break
        if exited:
            if not reader or not reader.is_alive():
                break
            if drain_deadline is None:
                drain_deadline = now + 5
            elif now >= drain_deadline:
                failure = True
                break
        time.sleep(.1)

    if failure:
        # Give the pinned owner its existing cleanup allowance, then kill the
        # entire still-owned group even if its leader exited after SIGINT.
        signal_group(signal.SIGINT)
        grace = time.monotonic() + (1 if failed.is_set() else 30)
        while not leader_exited() and time.monotonic() < grace:
            time.sleep(.1)
        signal_group(signal.SIGKILL)
        if reader:
            reader.join(timeout=5)
            stop_reader.set()
    if reader:
        reader.join()
    code = process.wait()
    return not failure and code == 0 and not cancelled() and not failed.is_set()


def run_batches(commands, lanes):
    """Finish active lanes before reporting a failure; never launch another batch."""
    with ThreadPoolExecutor(max_workers=len(lanes)) as executor:
        for start in range(0, len(commands), len(lanes)):
            if cancelled():
                return False
            batch = commands[start:start + len(lanes)]
            futures = [executor.submit(run_lane, command, lanes[index])
                       for index, command in enumerate(batch)]
            if not all([future.result() for future in futures]):
                return False
    return True


def main():
    if len(sys.argv) >= 4 and sys.argv[1] == '--worker':
        if sys.argv[2] != '-':
            os.sched_setaffinity(0, {int(cpu) for cpu in sys.argv[2].split(',')})
        os.execvp(sys.argv[3], sys.argv[3:])
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, lambda _signum, _frame: CANCELLED.set())
    commands = json.load(sys.stdin)
    def valid_argv(value):
        return isinstance(value, list) and value and all(isinstance(arg, str) for arg in value)
    def valid_capture(value):
        return (isinstance(value, dict) and set(value) == {'argv', 'cwd', 'stdout', 'timeout'}
                and valid_argv(value['argv']) and isinstance(value['cwd'], str)
                and os.path.isabs(value['cwd']) and isinstance(value['stdout'], str)
                and os.path.isabs(value['stdout']) and type(value['timeout']) is int
                and 900 <= value['timeout'] <= 3600)
    if not isinstance(commands, list) or not (all(valid_argv(c) for c in commands)
            or (len(commands) == 2 and all(valid_capture(c) for c in commands)
                and len({c['stdout'] for c in commands}) == 2)):
        raise ValueError('invalid cohort command batch')
    captures = bool(commands and isinstance(commands[0], dict))
    if not run_batches(commands, available_lanes(require_memory=captures)) or cancelled():
        raise SystemExit(1)


if __name__ == '__main__':
    main()
