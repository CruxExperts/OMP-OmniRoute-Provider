import copy
import importlib.util
import json
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('preflight', ROOT / 'scripts/ingress_cohort_preflight.py')
preflight = importlib.util.module_from_spec(spec)
spec.loader.exec_module(preflight)


class PreflightCohortTest(unittest.TestCase):
    def setUp(self):
        self.profile = json.loads((ROOT / 'test/fixtures/ingress-cohorts/api-preflight.json').read_text())
        self.inventory = json.loads(subprocess.check_output(['bun', str(ROOT / 'scripts/ingress-preflight-sources.ts')], cwd=ROOT))

    def observation(self):
        return {
            'schemaVersion': 1, 'classification': 'research-only-not-qualification',
            'profile': self.profile['id'], 'lane': 'preflight', 'matcher': 'matched',
            'routeDispatch': 'proxy-short-circuit; handlers not exercised',
            'control': {'path': preflight.CONTROL, 'fixtureRoutePresent': False,
                        'normal': preflight.normal_result('MANAGEMENT', 'none')},
            'operations': [
                {'operationId': operation['operationId'], 'path': operation['path'],
                 'cases': preflight.expected_cases(operation['routeClass'])}
                for operation in self.profile['operations']
            ],
        }

    def test_mapping_matches_every_signed_operation(self):
        preflight.validate_profile(self.profile, self.inventory)
        for mutation in ('missing', 'duplicate', 'template', 'source', 'witness', 'classification'):
            profile = copy.deepcopy(self.profile)
            if mutation == 'missing': profile['operations'].pop()
            if mutation == 'duplicate': profile['operations'][-1] = copy.deepcopy(profile['operations'][0])
            if mutation == 'template': profile['operations'][0]['template'] += '/wrong'
            if mutation == 'source': profile['operations'][0]['source'] = profile['operations'][1]['source']
            if mutation == 'witness': profile['operations'][0]['path'] = '/api/incorrect'
            if mutation == 'classification':
                profile['operations'][0]['routeClass'] = 'PUBLIC'
                profile['operations'][0]['reason'] = 'public_prefix'
            with self.subTest(mutation=mutation), self.assertRaises(ValueError):
                preflight.validate_profile(profile, self.inventory)

    def test_source_drift_rejected_and_promotion_is_independent(self):
        spec = importlib.util.spec_from_file_location('cohort_owner', ROOT / 'scripts/ingress-cohort.py')
        owner = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(owner)
        path, _ = owner.profile_input('api-preflight')
        original = owner.inputs(path)
        self.assertNotIn('contracts/operations.json', original)
        # Exercise the actual owner against a staged tree while the generated
        # downstream inventory is promoted, replaced, and removed.
        with tempfile.TemporaryDirectory() as temporary:
            checkout = Path(temporary) / 'checkout'
            owner.stage_inputs(checkout, original)
            downstream = checkout / 'contracts/operations.json'
            downstream.parent.mkdir(parents=True, exist_ok=True)
            old_root, old_fixture = owner.ROOT, owner.FIXTURE
            try:
                owner.ROOT = checkout
                owner.FIXTURE = checkout / 'test/fixtures/ingress-cohorts'
                for status in ('unqualified', 'qualified', 'removed'):
                    if status == 'removed':
                        downstream.unlink()
                    else:
                        downstream.write_text(json.dumps({'operations': [{'coverage': {'status': status},
                                                                          'receiptDigest': status}]}))
                    staged_path, profile = owner.profile_input('api-preflight')
                    self.assertEqual(profile, self.profile)
                    self.assertEqual(owner.inputs(staged_path), original)
            finally:
                owner.ROOT, owner.FIXTURE = old_root, old_fixture
        for field in ('source', 'template', 'sha256', 'gitBlobSha'):
            records = copy.deepcopy(self.inventory)
            record = next(item for item in records if item['operationId'] == self.profile['operations'][0]['operationId'])
            record[field] += 'drift'
            with self.subTest(field=field), self.assertRaises(ValueError):
                preflight.validate_profile(self.profile, records)
        records = copy.deepcopy(self.inventory)
        records.append(copy.deepcopy(records[0]))
        with self.assertRaises(ValueError):
            preflight.validate_profile(self.profile, records)

    def test_fixed_owner_patch_stages_declared_inputs(self):
        spec = importlib.util.spec_from_file_location('cohort_owner', ROOT / 'scripts/ingress-cohort.py')
        owner = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(owner)
        profile_path, profile = owner.profile_input('api-preflight')
        self.assertEqual(profile, self.profile)
        original = owner.inputs(profile_path)
        self.assertEqual(original['test/fixtures/ingress-cohorts/preflight-owner.patch'], owner.PREFLIGHT_PATCH_SHA)
        with tempfile.TemporaryDirectory() as temporary:
            checkout = Path(temporary) / 'checkout'
            owner.stage_inputs(checkout, original)
            subprocess.run(['patch', '--batch', '--forward', '-p1', '-i',
                            str(ROOT / 'test/fixtures/ingress-cohorts/preflight-owner.patch')],
                           cwd=checkout, check=True, stdout=subprocess.DEVNULL)
            self.assertEqual(owner.digest(checkout / 'scripts/pinned-ingress.py'), owner.PREFLIGHT_PATCHED_SHA)
            self.assertEqual(owner.digest(checkout / 'scripts/ingress-cohort-preflight-driver.mjs'), owner.PREFLIGHT_DRIVER_SHA)

    def test_direct_receipt_projection_checks_all_cases_and_inputs(self):
        spec = importlib.util.spec_from_file_location('projection', ROOT / 'scripts/ingress-preflight-projection.py')
        projection = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(projection)
        owner = projection.owner
        path, profile = owner.profile_input('api-preflight')
        inputs = owner.inputs(path)
        extra = {'scripts/ingress-preflight-sources.ts', 'scripts/route-source-store.ts',
                 'scripts/ingress_cohort_preflight.py', 'scripts/ingress-cohort-preflight-driver.mjs'}
        baseline = {name: digest for name, digest in inputs.items()
                    if name not in owner.COHORT_INPUTS and name not in extra
                    and not name.startswith('test/fixtures/ingress-cohorts/')}
        baseline['scripts/pinned-ingress.py'] = owner.PREFLIGHT_PATCHED_SHA
        receipt = {'schemaVersion': 1, 'classification': 'research-only-not-qualification',
                   'producer': 'ingress-cohort', 'profile': 'api-preflight', 'inputs': inputs,
                   'export': {'inputs': baseline, 'sourceIdentity': profile['sources'], 'observation': self.observation()}}
        result = projection.project_receipt(receipt)
        self.assertEqual(len(result['operations']), 142)
        self.assertEqual({item['authorization']['routeClass'] for item in result['operations']},
                         {'MANAGEMENT', 'CLIENT_API', 'PUBLIC'})
        self.assertTrue(all(not item['handlerExecuted'] and item['authorization']['clientAuthority'] == 'proposed-uncredentialed-preflight'
                            and item['contract']['draining']['status'] == 503 for item in result['operations']))
        for mutation in ('input', 'source', 'case', 'control', 'missing'):
            altered = copy.deepcopy(receipt)
            if mutation == 'input': altered['inputs']['scripts/ingress-cohort.py'] = '0' * 64
            if mutation == 'source': altered['export']['sourceIdentity'][profile['operations'][0]['source']][0] = '0' * 64
            if mutation == 'case': altered['export']['observation']['operations'][0]['cases']['draining']['status'] = 204
            if mutation == 'control': altered['export']['observation']['control']['fixtureRoutePresent'] = True
            if mutation == 'missing': altered['export']['observation']['operations'].pop()
            with self.subTest(mutation=mutation), self.assertRaises(ValueError):
                projection.project_receipt(altered)

    def test_every_observation_and_control_is_required(self):
        observed = self.observation()
        preflight.validate_observation(observed, self.profile)
        for mutation in ('missing', 'extra', 'origin', 'headers', 'credential', 'drain', 'control', 'dispatch'):
            changed = copy.deepcopy(observed)
            if mutation == 'missing': changed['operations'].pop()
            if mutation == 'extra': changed['operations'].append(copy.deepcopy(changed['operations'][0]))
            if mutation == 'origin': changed['operations'][0]['cases']['blockedOrigin']['allowOrigin'] = 'https://unexpected.example'
            if mutation == 'headers': changed['operations'][0]['cases']['requestedHeaders']['allowHeaders'] = 'wrong'
            if mutation == 'credential': changed['operations'][0]['cases']['invalidCredential']['status'] = 401
            if mutation == 'drain': changed['operations'][0]['cases']['draining']['error']['correlationMatchesRequestId'] = False
            if mutation == 'control': changed['control']['fixtureRoutePresent'] = True
            if mutation == 'dispatch': changed['routeDispatch'] = 'handlers executed'
            with self.subTest(mutation=mutation), self.assertRaises(ValueError):
                preflight.validate_observation(changed, self.profile)


if __name__ == '__main__':
    unittest.main()
