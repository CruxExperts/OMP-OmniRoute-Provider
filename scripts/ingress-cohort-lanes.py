#!/usr/bin/env python3
"""Run isolated ingress captures on disjoint, inherited CPU affinities."""
import json
import os
from pathlib import Path
import signal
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


def available_lanes():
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
    worker = [sys.executable, str(Path(__file__).resolve()), '--worker',
              ','.join(map(str, cpus)) if cpus else '-', *command]
    process = subprocess.Popen(worker, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                               stderr=subprocess.DEVNULL, start_new_session=True)
    deadline = time.monotonic() + timeout
    while True:
        try:
            code = process.wait(timeout=.1)
            return code == 0 and not cancelled()
        except subprocess.TimeoutExpired:
            if not cancelled() and time.monotonic() < deadline:
                continue
            # This thread alone reaps the child; its PID cannot be reused before
            # signaling. SIGINT lets the pinned owner stop its transient unit.
            try:
                os.killpg(process.pid, signal.SIGINT)
            except ProcessLookupError:
                pass
            try:
                process.wait(timeout=30)
            except subprocess.TimeoutExpired:
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                process.wait()
            return False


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
    if not isinstance(commands, list) or not all(isinstance(c, list) and c and
            all(isinstance(arg, str) for arg in c) for c in commands):
        raise ValueError('invalid cohort command batch')
    if not run_batches(commands, available_lanes()) or cancelled():
        raise SystemExit(1)


if __name__ == '__main__':
    main()
