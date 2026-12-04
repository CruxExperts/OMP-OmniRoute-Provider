import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location('cohort', Path(__file__).resolve().parents[1] / 'scripts/ingress-cohort.py')
cohort = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cohort)


class ReadinessCohortTest(unittest.TestCase):
    def test_readiness_has_separate_alias_and_shared_source_closure(self):
        _, profile = cohort.profile_input('public-readiness')
        self.assertEqual([(op['method'], op['path'], op['source']) for op in profile['operations']], [
            ('GET', '/readyz', 'src/app/readyz/route.ts'), ('HEAD', '/readyz', 'src/app/readyz/route.ts')])
        self.assertEqual(set(profile['sources']), {'src/app/readyz/route.ts', 'src/app/healthz/route.ts',
                                                   'src/lib/serverLifecycle.ts', 'src/lib/healthzLag.ts'})
        self.assertEqual(profile['phases']['ready'], {'status': 200, 'body': 'ok\n'})


if __name__ == '__main__':
    unittest.main()
