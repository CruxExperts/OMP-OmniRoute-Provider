import importlib.util
import json
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

spec = importlib.util.spec_from_file_location('report_inputs', Path(__file__).resolve().parents[1] / 'scripts/report-qualification-inputs.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class ReceiptReportTest(unittest.TestCase):
    def test_shared_receipts_and_patched_stage_are_distinct(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'contracts').mkdir()
            (root / 'provenance/qualification').mkdir(parents=True)
            (root / 'source').write_text('current')
            current = __import__('hashlib').sha256(b'current').hexdigest()
            artifact = 'provenance/qualification/ingress-' + 'a' * 64 + '.json'
            receipt = {'producer': 'ingress-cohort', 'profile': 'public-readiness',
                       'inputs': {'source': current}, 'export': {'inputs': {'source': 'b' * 64}}}
            path = root / artifact
            path.write_text(json.dumps(receipt))
            operations = [{'status': 'verified', 'operationId': op, 'ingressEvidence': {'artifact': artifact}}
                          for op in ('GET /a', 'HEAD /a')]
            (root / 'contracts/release-eligibility.json').write_text(json.dumps({'recordKind': 'omniroute-release-eligibility', 'operations': operations}))
            self.assertEqual(module.report(root, 'source')['producers'], [])
            receipt['inputs']['source'] = 'c' * 64
            path.write_text(json.dumps(receipt))
            original_read = Path.read_bytes
            reads = []
            def count_read(value):
                if value == path:
                    reads.append(value)
                return original_read(value)
            with patch.object(Path, 'read_bytes', count_read):
                groups = module.report(root, 'source')['producers']
            self.assertEqual(len(reads), 1)
            self.assertEqual(groups[0]['producer'], 'ingress-cohort:public-readiness')
            self.assertEqual(groups[0]['artifacts'][0]['operations'], ['GET /a', 'HEAD /a'])
            self.assertEqual(groups[0]['artifacts'][0]['bindings'], {'inputs': 'c' * 64, 'export.inputs': 'b' * 64})
            with self.assertRaises(ValueError):
                module.report(root, '../source')


if __name__ == '__main__':
    unittest.main()
