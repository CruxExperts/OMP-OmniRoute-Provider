"""Focused static checks for the fixed SQLite image profile; no container is started."""
import importlib.util
import json
from pathlib import Path
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('official_image_sqlite', ROOT / 'scripts/official-image-ingress.py')
owner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(owner)


class SqliteProfileTest(unittest.TestCase):
    def test_reviewed_group_binds_fixed_driver_and_canonical_native_capsule(self):
        group = owner.reviewed_sqlite_group('projections')
        native = ROOT / 'provenance/qualification' / ('sqlite-read-native-' + group['nativeSha256'] + '.json')
        driver, capsule = owner.verified_inputs(native, 'sqlite-read', 'projections')
        self.assertEqual(owner.sha(driver), group['driverSha256'])
        self.assertEqual(owner.sha(capsule), group['nativeSha256'])
        with self.assertRaises(ValueError):
            owner.verified_inputs(ROOT / 'test/fixtures/ingress-cohorts/sqlite-read-projections/scenarios.json', 'sqlite-read', 'projections')

    def test_group_names_are_closed_and_existing_group_binding_is_stable(self):
        expected = owner.reviewed_sqlite_group('projections')
        for group in ('../other', '/tmp/a', 'unknown', 'projections/other', ''):
            with self.subTest(group=group), self.assertRaises(ValueError):
                owner.reviewed_sqlite_group(group)
        original = owner.read_file
        def plus_unrelated_group(path, limit=2_000_000):
            data = original(path, limit)
            if path.name == 'sqlite-read-profiles.json':
                catalog = json.loads(data)
                catalog['groups']['future'] = '0' * 64
                return json.dumps(catalog).encode()
            return data
        with patch.object(owner, 'read_file', side_effect=plus_unrelated_group):
            self.assertEqual(owner.reviewed_sqlite_group('projections'), expected)
        def tamper_descriptor(path, limit=2_000_000):
            data = original(path, limit)
            return data + b' ' if path.name == 'projections.json' else data
        with patch.object(owner, 'read_file', side_effect=tamper_descriptor), self.assertRaises(ValueError):
            owner.reviewed_sqlite_group('projections')
        closure = json.loads((ROOT / 'test/sqlite-read-candidates.test.ts.inputs.json').read_text())['files']
        self.assertIn('test/fixtures/official-image/sqlite-read-groups/projections.json', closure)
        self.assertNotIn('test/fixtures/official-image/sqlite-read-profiles.json', closure)
        with self.assertRaises(ValueError):
            owner.verified_inputs(ROOT / 'test/fixtures/ingress-cohorts/sqlite-read-projections/scenarios.json', 'usage-models', 'projections')


if __name__ == '__main__':
    unittest.main()
