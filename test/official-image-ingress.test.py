import importlib.util
import json
import os
import subprocess
from pathlib import Path
import tempfile
import types
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('official_image', ROOT / 'scripts/official-image-ingress.py')
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class OfficialImageTest(unittest.TestCase):
    def test_inputs_are_pinned_and_private_case_is_new(self):
        for name, expected in m.REGISTRY.items():
            self.assertEqual(m.sha((m.FIXTURE / 'registry' / name).read_bytes()), expected)
        self.assertEqual(m.sha((m.FIXTURE / 'usage-models.mjs').read_bytes()), m.DRIVER_SHA)
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / 'case'
            m.private_output(target)
            self.assertEqual(target.stat().st_mode & 0o777, 0o700)
            with self.assertRaises(FileExistsError): m.private_output(target)

    def exercise(self, failure=None, profile='usage-models'):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            wrapper = root / 'wrapper'
            wrapper.write_text('fixture')
            wrapper.chmod(0o700)
            out = root / 'case'
            cid = 'a' * 64
            calls = []
            result = {'stage': 'complete', 'qualification': False, 'imageClaim': m.MANIFEST, 'setup': [{'stage': 'fresh', 'counts': {k: 0 for k in ('provider_connections', 'usage_history', 'seen_models', 'bankedRows', 'api_keys', 'cli_access_tokens')}}]}
            if profile == 'key-templates':
                result = {'stage': 'complete', 'qualification': False, 'imageClaim': m.MANIFEST, 'snapshots': [{'stage': 'fresh', 'counts': {k: 0 for k in ('api_keys', 'key_templates', 'cli_access_tokens')}}]}
            mount = 'usage' if profile == 'usage-models' else 'templates'
            def fake_text(_wrapper, *args):
                calls.append(args)
                if args[0] == 'info': return 'true'
                if args[:2] == ('image', 'inspect'): return f'{m.MANIFEST} {m.CONFIG} amd64 linux'
                if args[0] == 'create':
                    if failure == 'create': raise subprocess.TimeoutExpired('create', 30)
                    return cid
                if args[0] == 'start': return cid
                if args[0] == 'rm':
                    if failure == 'rm': raise subprocess.TimeoutExpired('rm', 30)
                    return cid
                if args[0] == 'inspect':
                    fmt = args[2]
                    if fmt == '{{.Image}}': return m.CONFIG
                    if fmt == '{{json .Mounts}}': return json.dumps([{'Destination': '/qualification/' + mount, 'Type': 'bind', 'RW': False, 'Source': str(out / 'input')}])
                    if 'CpuQuota' in fmt: return 'running none 1000:1000 200000 4294967296 true'
                    if 'NetworkMode' in fmt: return 'created none 1000:1000 true'
                    return 'running' if failure == 'stop' else 'exited'
                raise AssertionError(args)
            def fake_command(_wrapper, *args, **kwargs):
                calls.append(args)
                if args[0] == 'stop' and failure == 'stop': raise subprocess.TimeoutExpired('stop', 55)
                if args[:2] == ('container', 'exists'): return types.SimpleNamespace(returncode=1, stdout=b'')
                if args[:2] == ('exec', '--workdir'): return types.SimpleNamespace(returncode=0, stdout=(json.dumps(result)+'\n').encode())
                return types.SimpleNamespace(returncode=0, stdout=b'')
            with patch.dict(os.environ, {'PINNED_INGRESS_PODMAN': str(wrapper)}), patch.object(m.os, 'getuid', return_value=1000), patch.object(m, 'verified_inputs', return_value=(b'driver', b'native')), patch.object(m, 'text', side_effect=fake_text), patch.object(m, 'command', side_effect=fake_command):
                if failure:
                    with self.assertRaises(subprocess.TimeoutExpired): m.run(profile, out, root / 'native')
                else:
                    m.run(profile, out, root / 'native')
            if failure:
                state = json.loads((out / 'state.json').read_text())
                self.assertEqual(state['phase'], {'create': 'create-pending', 'stop': 'stop-pending', 'rm': 'remove-pending'}[failure])
                self.assertRegex(state['name'], r'^omniroute-(usage|templates)-[a-f0-9]{16}$')
                self.assertEqual(state.get('containerId'), None if failure == 'create' else cid)
                self.assertFalse((out / 'synthetic.env').exists())
                self.assertFalse((out / 'controller.json').exists())
                self.assertTrue((out / 'input').is_dir())
                self.assertEqual(sum(args[0] == 'create' for args in calls), 1)
                self.assertEqual(sum(args[0] == 'rm' for args in calls), 1 if failure == 'rm' else 0)
                return
            record = json.loads((out / 'controller.json').read_text())
            self.assertTrue(record['completed'] and record['freshData'] and record['removed'])
            self.assertEqual(record['resultSha256'], m.sha((out / 'result.json').read_bytes()))
            self.assertEqual(record['producerSha256'], m.sha((ROOT / 'scripts/official-image-ingress.py').read_bytes()))
            self.assertNotIn('dispatcherSha256', record)
            self.assertNotIn(str(root), json.dumps(record))
            self.assertFalse((out / 'synthetic.env').exists())
            self.assertFalse((out / 'input').exists())
            self.assertFalse((out / 'state.json').exists())
            self.assertEqual(sum(args[0] == 'create' for args in calls), 1)
            self.assertEqual(sum(args[0] == 'rm' for args in calls), 1)
            create = next(args for args in calls if args[0] == 'create')
            self.assertIn('--pull=never', create)
            self.assertIn('none', create)

    def test_controller_record_requires_success_and_removal(self):
        self.exercise()

    def test_key_template_profile_isolated_and_pinned(self):
        self.assertEqual(m.sha((m.FIXTURE / 'key-templates.mjs').read_bytes()), m.PROFILES['key-templates'][1])
        self.exercise(profile='key-templates')

    def test_uncertain_operations_keep_identity_without_replay(self):
        for failure in ('create', 'stop', 'rm'):
            with self.subTest(failure=failure): self.exercise(failure)

if __name__ == '__main__': unittest.main()
