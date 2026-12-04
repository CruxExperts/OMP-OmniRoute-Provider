import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('owned_cleanup', Path(__file__).resolve().parents[1] / 'scripts/owned-cleanup.py')
cleanup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cleanup)

class OwnedCleanupTests(unittest.TestCase):
    def test_owned_tree_is_removed_and_missing_is_success(self):
        with tempfile.TemporaryDirectory() as parent:
            root = Path(parent) / 'private-tree'; (root / 'workspace').mkdir(parents=True)
            (root / 'workspace' / 'private-file').write_text('fixture')
            result = cleanup.remove_owned(root)
            self.assertEqual((result['status'], result['stage']), ('ok', 'removed'))
            self.assertFalse(root.exists())
            self.assertEqual(cleanup.remove_owned(root)['stage'], 'already-absent')
            self.assertNotIn('private', json.dumps(result))

    def test_nested_reparse_is_not_followed(self):
        with tempfile.TemporaryDirectory() as parent:
            parent = Path(parent); root = parent / 'owned'; root.mkdir()
            outside = parent / 'outside'; outside.mkdir(); (outside / 'protected').write_text('fixture')
            try: (root / 'link').symlink_to(outside, target_is_directory=True)
            except OSError: self.skipTest('symlink creation is unavailable')
            result = cleanup.remove_owned(root)
            self.assertEqual((result['status'], result['stage'], result['kind']), ('error', 'scan', 'reparse'))
            self.assertTrue((outside / 'protected').is_file())
            self.assertTrue(root.exists())
            self.assertNotIn('link', json.dumps(result))

    def test_failure_reports_fixed_category_and_numeric_codes(self):
        with tempfile.TemporaryDirectory() as parent:
            root = Path(parent) / 'owned'; (root / 'workspace').mkdir(parents=True)
            target = root / 'workspace' / 'private-name'; target.write_text('fixture')
            error = PermissionError(13, 'private text', str(target)); error.winerror = 32
            with patch.object(cleanup.shutil, 'rmtree', side_effect=error): result = cleanup.remove_owned(root)
            self.assertEqual((result['status'], result['stage'], result['category'], result['kind'], result['winError']), ('error', 'remove', 'workspace', 'file', 32))
            self.assertNotIn('private', json.dumps(result))
            self.assertIs(result['reparse'], False)
            self.assertIs(result['readOnly'], False)
            self.assertTrue(target.exists())
            target.chmod(0o400)
            with patch.object(cleanup.shutil, 'rmtree', side_effect=error): readonly = cleanup.remove_owned(root)
            self.assertTrue(readonly['readOnly'])
            target.chmod(0o600)

if __name__ == '__main__': unittest.main()
