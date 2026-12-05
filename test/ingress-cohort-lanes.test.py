import importlib.util
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest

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
