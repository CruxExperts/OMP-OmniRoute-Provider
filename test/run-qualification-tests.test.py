#!/usr/bin/env python3
import os
from pathlib import Path
import signal
import subprocess
import sys
import tempfile
import time
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / 'scripts/run-qualification-tests.py'
LOAD = "import importlib.util,sys; s=importlib.util.spec_from_file_location('runner',sys.argv[1]); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); "


@unittest.skipUnless(os.name == 'posix', 'process groups require POSIX')
class SupervisionTest(unittest.TestCase):
    def test_normal_exit_is_preserved(self):
        code = LOAD + "sys.exit(m.run_supervised([sys.executable,'-c','raise SystemExit(7)'],None,sys.stdout))"
        result = subprocess.run([sys.executable, '-c', code, str(SCRIPT)], timeout=10)
        self.assertEqual(result.returncode, 7)

    def test_sigterm_stops_owned_delayed_child_only(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            ready, marker, unrelated = (root / name for name in ('ready', 'marker', 'unrelated'))
            fixture = ("import pathlib,signal,sys,time; signal.signal(signal.SIGTERM,signal.SIG_IGN); "
                       "pathlib.Path(sys.argv[1]).write_text('ready'); time.sleep(3); pathlib.Path(sys.argv[2]).write_text('late')")
            leader = ("import subprocess,sys,time; subprocess.Popen([sys.executable,'-c',sys.argv[1],sys.argv[2],sys.argv[3]]); time.sleep(30)")
            code = LOAD + "sys.exit(m.run_supervised([sys.executable,'-c',sys.argv[2],sys.argv[3],sys.argv[4],sys.argv[5]],None,sys.stdout))"
            background = subprocess.Popen([sys.executable, '-c', "import pathlib,sys,time; time.sleep(2.5); pathlib.Path(sys.argv[1]).write_text('ok')", str(unrelated)], start_new_session=True)
            runner = subprocess.Popen([sys.executable, '-c', code, str(SCRIPT), leader, fixture, str(ready), str(marker)])
            try:
                deadline = time.monotonic() + 5
                while not ready.exists() and time.monotonic() < deadline:
                    time.sleep(0.02)
                self.assertTrue(ready.exists(), 'fixture did not start')
                runner.send_signal(signal.SIGTERM)
                self.assertEqual(runner.wait(timeout=8), -signal.SIGTERM)
                self.assertEqual(background.wait(timeout=8), 0)
                time.sleep(0.7)
                self.assertFalse(marker.exists())
                self.assertTrue(unrelated.exists())
            finally:
                if runner.poll() is None:
                    runner.kill()
                    runner.wait()
                if background.poll() is None:
                    background.kill()
                    background.wait()


if __name__ == '__main__':
    unittest.main()
