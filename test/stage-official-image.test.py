import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('stage_official_image', ROOT / 'scripts/stage-official-image.py')
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class StageImageTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name).resolve()
        self.podman = self.path / 'podman-bin'
        self.podman.write_text('fake')
        self.podman.chmod(0o700)
        self.env = patch.dict(os.environ, {'CI': 'true', 'GITHUB_ACTIONS': 'true',
            'GITHUB_EVENT_NAME': 'workflow_dispatch', 'RUNNER_ENVIRONMENT': 'github-hosted',
            'RUNNER_OS': 'Linux', 'GITHUB_REPOSITORY': 'CruxExperts/OMP-OmniRoute-Provider',
            'GITHUB_WORKFLOW': 'release-qualification', 'GITHUB_REF': 'refs/heads/fix/omp19-mainline',
            'GITHUB_WORKFLOW_REF': 'CruxExperts/OMP-OmniRoute-Provider/.github/workflows/qualification.yml@refs/heads/fix/omp19-mainline'}, clear=True)
        self.env.start()
        self.addCleanup(self.env.stop)
        self.calls = []
        def invoke(argv, timeout=30):
            self.calls.append(argv)
            if argv[0] == '/usr/bin/du': return '1024\tcase'
            if argv[1] == 'info': return 'true'
            if argv[1] == 'pull': return 'downloaded'
            if argv[1:3] == ['image', 'inspect']:
                return f'sha256:{m.DIGEST} {m.CONFIG} amd64 linux'
            raise AssertionError(argv)
        self.invoke = patch.object(m, 'invoke', side_effect=invoke)
        self.invoke.start()
        self.addCleanup(self.invoke.stop)
        uid = patch.object(m.os, 'getuid', return_value=1000)
        uid.start()
        self.addCleanup(uid.stop)
        space = patch.object(m.shutil, 'disk_usage', return_value=shutil_usage(m.LIMIT))
        space.start()
        self.addCleanup(space.stop)

    def test_single_pinned_pull_and_private_wrapper(self):
        wrapper, used = m.stage(self.path, self.podman, m.DIGEST, 'full')
        self.assertEqual(used, 1024)
        self.assertEqual(wrapper.stat().st_mode & 0o777, 0o700)
        pulls = [c for c in self.calls if len(c) > 1 and c[1] == 'pull']
        self.assertEqual(len(pulls), 1)
        self.assertEqual(pulls[0][2:], ['--platform', 'linux/amd64', m.REF])
        self.assertIn('--root', wrapper.read_text())
        with self.assertRaises(FileExistsError): m.stage(self.path, self.podman, m.DIGEST, 'full')
        self.assertEqual(len([c for c in self.calls if len(c) > 1 and c[1] == 'pull']), 1)

    def test_nonmanual_runner_rejected_before_pull(self):
        os.environ['GITHUB_EVENT_NAME'] = 'push'
        with self.assertRaises(ValueError): m.stage(self.path, self.podman, m.DIGEST, 'full')
        self.assertEqual(self.calls, [])

    def test_approval_and_source_boundaries_reject_before_pull(self):
        for digest, mode in [('', 'full'), ('0' * 64, 'full'), (m.DIGEST, 'preflight-only'),
                             (m.DIGEST, 'ingress-only')]:
            with self.subTest(digest=digest, mode=mode):
                with self.assertRaises(ValueError): m.stage(self.path, self.podman, digest, mode)
        for key in ('GITHUB_REPOSITORY', 'GITHUB_WORKFLOW', 'GITHUB_REF', 'GITHUB_WORKFLOW_REF',
                    'RUNNER_ENVIRONMENT', 'GITHUB_EVENT_NAME'):
            with self.subTest(key=key):
                with patch.dict(os.environ, {key: 'unexpected'}):
                    with self.assertRaises(ValueError): m.stage(self.path, self.podman, m.DIGEST, 'full')
        self.assertEqual(self.calls, [])

    def test_existing_trusted_refs_accepted(self):
        for ref in ('refs/heads/main', 'refs/heads/release/windows-recovery-20261110'):
            with self.subTest(ref=ref):
                temp = self.path / ref.rsplit('/', 1)[-1]
                temp.mkdir()
                with patch.dict(os.environ, {'GITHUB_REF': ref, 'GITHUB_WORKFLOW_REF':
                    'CruxExperts/OMP-OmniRoute-Provider/.github/workflows/qualification.yml@' + ref}):
                    wrapper, _ = m.stage(temp, self.podman, m.DIGEST, 'full')
                self.assertTrue(wrapper.is_file())

    def test_wrong_image_fails_closed(self):
        original = m.invoke
        def wrong(argv, timeout=30):
            if argv[1:3] == ['image', 'inspect']: return 'wrong image amd64 linux'
            return original(argv, timeout=timeout)
        with patch.object(m, 'invoke', side_effect=wrong):
            with self.assertRaises(ValueError): m.stage(self.path, self.podman, m.DIGEST, 'full')
        self.assertFalse((self.path / 'official-image-store' / 'result.json').exists())

    def test_oversized_store_fails_closed(self):
        original = m.invoke
        def oversized(argv, timeout=30):
            if argv[0] == '/usr/bin/du': return str(m.STORE_LIMIT + 1) + '\tcase'
            return original(argv, timeout=timeout)
        with patch.object(m, 'invoke', side_effect=oversized):
            with self.assertRaises(ValueError): m.stage(self.path, self.podman, m.DIGEST, 'full')


def shutil_usage(free):
    return type('Usage', (), {'free': free})()


if __name__ == '__main__': unittest.main()
