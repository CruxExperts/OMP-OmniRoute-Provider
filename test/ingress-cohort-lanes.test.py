import importlib.util
import json
import os
import signal
import subprocess
import time
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('cohort_lanes', ROOT / 'scripts/ingress-cohort-lanes.py')
lanes = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lanes)


class CohortLanesTest(unittest.TestCase):
    def test_distinct_physical_cores_and_conservative_fallback(self):
        cpus = list(range(8))
        topology = {cpu: (0, cpu // 2) for cpu in cpus}
        self.assertEqual(lanes.affinity_lanes(cpus, topology), [[0, 2], [4, 6]])
        self.assertEqual(lanes.affinity_lanes(cpus[:5], topology), [None])
        self.assertEqual(lanes.affinity_lanes(cpus, {}), [None])
        self.assertEqual(lanes.affinity_lanes(cpus, {cpu: (0, cpu // 4) for cpu in cpus}), [None])

    def test_capture_is_exclusive_bounded_and_uses_cwd(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / 'out'
            cmd = {'argv': [sys.executable, '-c', 'import os;print(os.getcwd())'],
                   'cwd': directory, 'stdout': str(output), 'timeout': 900}
            self.assertTrue(lanes.run_lane(cmd, None))
            self.assertEqual(output.read_text().strip(), directory)
            with self.assertRaises(FileExistsError):
                lanes.run_lane(cmd, None)
            cmd['stdout'] = str(Path(directory) / 'large')
            cmd['argv'] = [sys.executable, '-c', 'print("x" * (1024 * 1024))']
            self.assertFalse(lanes.run_lane(cmd, None))
            self.assertLessEqual(Path(cmd['stdout']).stat().st_size, 1024 * 1024)

    def test_capture_failures_stop_only_owned_group_and_close_reader(self):
        unrelated = subprocess.Popen([sys.executable, '-c', 'import time;time.sleep(60)'],
                                     start_new_session=True)
        try:
            for mode in ('overflow', 'inherited', 'timeout'):
                with self.subTest(mode=mode), tempfile.TemporaryDirectory() as directory:
                    pidfile = Path(directory) / 'pid'
                    child = ('import os,pathlib,signal,sys,time;'
                             'signal.signal(signal.SIGINT,signal.SIG_IGN);'
                             'pathlib.Path(sys.argv[1]).write_text(str(os.getpid()));time.sleep(60)')
                    leader = ('import pathlib,signal,subprocess,sys,time;'
                              'subprocess.Popen([sys.executable,"-c",sys.argv[1],sys.argv[2]]);'
                              'p=pathlib.Path(sys.argv[2]);'
                              'exec("while not p.exists():\\n time.sleep(.01)");')
                    if mode == 'overflow':
                        leader += ('signal.signal(signal.SIGINT,signal.SIG_IGN);'
                                   'sys.stdout.write("x" * (1024 * 1024 + 1));sys.stdout.flush();time.sleep(60)')
                    elif mode == 'timeout':
                        leader += 'time.sleep(60)'
                    command = {'argv': [sys.executable, '-c', leader, child, str(pidfile)],
                               'cwd': directory, 'stdout': str(Path(directory) / 'out'),
                               'timeout': .5 if mode == 'timeout' else 900}
                    started = time.monotonic()
                    self.assertFalse(lanes.run_lane(command, None))
                    self.assertLess(time.monotonic() - started, 8)
                    pid = int(pidfile.read_text())
                    stat = Path(f'/proc/{pid}/stat')
                    self.assertTrue(not stat.exists() or stat.read_text().split()[2] == 'Z')
                    self.assertIsNone(unrelated.poll())
                    self.assertFalse(any(t.name.startswith('ingress-capture-') for t in threading.enumerate()))
                    self.assertFalse(any(os.path.realpath(f'/proc/self/fd/{fd}') == command['stdout']
                                         for fd in os.listdir('/proc/self/fd')))
        finally:
            unrelated.terminate()
            unrelated.wait(timeout=5)

    def test_capture_read_error_terminates_live_producer(self):
        with tempfile.TemporaryDirectory() as directory:
            command = {'argv': [sys.executable, '-c', 'import sys,time;print("ready",flush=True);time.sleep(60)'],
                       'cwd': directory, 'stdout': str(Path(directory) / 'out'), 'timeout': 900}
            read = os.read
            def failing_read(fd, size):
                if threading.current_thread().name.startswith('ingress-capture-'):
                    raise OSError('test read failure')
                return read(fd, size)
            started = time.monotonic()
            with patch.object(lanes.os, 'read', side_effect=failing_read):
                self.assertFalse(lanes.run_lane(command, None))
            self.assertLess(time.monotonic() - started, 4)
            self.assertFalse(any(t.name.startswith('ingress-capture-') for t in threading.enumerate()))

    def test_memory_gate_falls_back_to_serial(self):
        with patch.object(lanes, 'memory_sufficient', return_value=False):
            self.assertEqual(lanes.available_lanes(require_memory=True), [None])

    def test_worker_inherits_assigned_affinity(self):
        selected = lanes.available_lanes()
        if selected == [None]:
            self.skipTest('host lacks four identified physical cores')
        with tempfile.TemporaryDirectory() as directory:
            outputs = [Path(directory) / str(i) for i in range(2)]
            commands = [[sys.executable, '-c',
                         'import json,os,sys;open(sys.argv[1],"w").write(json.dumps(sorted(os.sched_getaffinity(0))))',
                         str(path)] for path in outputs]
            self.assertTrue(lanes.run_batches(commands, selected))
            self.assertEqual([json.loads(path.read_text()) for path in outputs], selected)
            self.assertTrue(set(selected[0]).isdisjoint(selected[1]))

    def test_timeout_allows_worker_cleanup(self):
        with tempfile.TemporaryDirectory() as directory:
            done = Path(directory) / 'cleaned'
            script = ('import pathlib,sys,time\ntry:\n time.sleep(30)\n'
                      'finally:\n pathlib.Path(sys.argv[1]).touch()')
            self.assertFalse(lanes.run_lane([sys.executable, '-c', script, str(done)], None, timeout=.3))
            self.assertTrue(done.exists())

    def test_helper_signal_reaps_both_owned_workers(self):
        if lanes.available_lanes() == [None]:
            self.skipTest('host lacks two safe affinity lanes')
        for sig in (signal.SIGINT, signal.SIGTERM):
            with self.subTest(signal=sig), tempfile.TemporaryDirectory() as directory:
                ready = [Path(directory) / f'ready-{i}' for i in range(2)]
                done = [Path(directory) / f'done-{i}' for i in range(2)]
                script = ('import pathlib,sys,time\npathlib.Path(sys.argv[1]).touch()\n'
                          'try:\n time.sleep(30)\nfinally:\n pathlib.Path(sys.argv[2]).touch()')
                commands = [[sys.executable, '-c', script, str(ready[i]), str(done[i])] for i in range(2)]
                helper = subprocess.Popen([sys.executable, str(ROOT / 'scripts/ingress-cohort-lanes.py')],
                                          stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                try:
                    helper.stdin.write(json.dumps(commands).encode())
                    helper.stdin.close()
                    deadline = time.monotonic() + 10
                    while not all(path.exists() for path in ready) and time.monotonic() < deadline:
                        time.sleep(.05)
                    self.assertTrue(all(path.exists() for path in ready))
                    helper.send_signal(sig)
                    self.assertNotEqual(helper.wait(timeout=10), 0)
                    self.assertTrue(all(path.exists() for path in done))
                finally:
                    if helper.poll() is None:
                        helper.send_signal(signal.SIGTERM)
                        helper.wait(timeout=35)

    def test_outer_owner_exit_cancels_workers(self):
        if lanes.available_lanes() == [None]:
            self.skipTest('host lacks two safe affinity lanes')
        with tempfile.TemporaryDirectory() as directory:
            ready = [Path(directory) / f'ready-{i}' for i in range(2)]
            done = [Path(directory) / f'done-{i}' for i in range(2)]
            worker = ('import pathlib,sys,time\npathlib.Path(sys.argv[1]).touch()\n'
                      'try:\n time.sleep(30)\nfinally:\n pathlib.Path(sys.argv[2]).touch()')
            commands = [[sys.executable, '-c', worker, str(ready[i]), str(done[i])] for i in range(2)]
            owner_script = ('import json,subprocess,sys,time\n'
                            'p=subprocess.Popen([sys.executable,sys.argv[1]],stdin=subprocess.PIPE)\n'
                            'p.stdin.write(sys.argv[2].encode());p.stdin.close()\n'
                            'time.sleep(30)')
            owner = subprocess.Popen([sys.executable, '-c', owner_script,
                                      str(ROOT / 'scripts/ingress-cohort-lanes.py'), json.dumps(commands)],
                                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            try:
                deadline = time.monotonic() + 10
                while not all(path.exists() for path in ready) and time.monotonic() < deadline:
                    time.sleep(.05)
                self.assertTrue(all(path.exists() for path in ready))
                owner.terminate()
                owner.wait(timeout=5)
                deadline = time.monotonic() + 10
                while not all(path.exists() for path in done) and time.monotonic() < deadline:
                    time.sleep(.05)
                self.assertTrue(all(path.exists() for path in done))
            finally:
                if owner.poll() is None:
                    owner.terminate()
                    owner.wait(timeout=5)

    def test_failure_waits_for_active_lane_and_does_not_start_next(self):
        with tempfile.TemporaryDirectory() as directory:
            done, unexpected = Path(directory) / 'done', Path(directory) / 'unexpected'
            commands = [[sys.executable, '-c', 'raise SystemExit(1)'],
                        [sys.executable, '-c', 'import pathlib,sys,time;time.sleep(.15);pathlib.Path(sys.argv[1]).touch()', str(done)],
                        [sys.executable, '-c', 'import pathlib,sys;pathlib.Path(sys.argv[1]).touch()', str(unexpected)]]
            self.assertFalse(lanes.run_batches(commands, [None, None]))
            self.assertTrue(done.exists())
            self.assertFalse(unexpected.exists())


if __name__ == '__main__':
    unittest.main()
