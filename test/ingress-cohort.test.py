import copy, importlib.util, unittest
from pathlib import Path
s=importlib.util.spec_from_file_location('cohort',Path(__file__).resolve().parents[1]/'scripts/ingress-cohort.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m)

class CohortTest(unittest.TestCase):
    def test_profile_and_observation_are_closed(self):
        path, profile=m.profile_input('public-lifecycle');inputs=m.inputs(path)
        baseline={k:v for k,v in inputs.items() if k not in ('scripts/ingress-cohort.py','scripts/ingress-cohort-driver.mjs','scripts/ingress-cohort-bootstrap.mjs') and not k.startswith('test/fixtures/ingress-cohorts/')};baseline['scripts/pinned-ingress.py']=m.PATCHED_SHA
        phases={}
        for phase,spec in profile['phases'].items():
            rows=[]
            for op in profile['operations']:
                for credential in ('anonymous','invalidCredential'):
                    rows.append({'method':op['method'],'path':op['path'],'credential':credential,'result':{'status':spec['status'],'body':spec['body'] if op['method']=='GET' else '', 'contentType':'text/plain; charset=utf-8','cacheControl':'no-store','contentLength':str(len(spec['body'])),'routeClass':None}})
            phases[phase]=rows
        artifact={'inputs':baseline,'sourceIdentity':profile['sources'],'observation':{'schemaVersion':1,'classification':'research-only-not-qualification','profile':profile['id'],'lane':profile['lane'],'matcher':'not-matched','lifecycleControl':'fixture signal sets source lifecycle global','phases':phases}}
        m.validate_capture(artifact,profile,inputs)
        for change in ('missing','extra','source','producer','head'):
            x=copy.deepcopy(artifact)
            if change=='missing': x['observation']['phases']['ready'].pop()
            if change=='extra': x['observation']['phases']['ready'].append({})
            if change=='source': x['sourceIdentity']['src/lib/healthzLag.ts'][0]='0'*64
            if change=='producer': x['inputs']['scripts/pinned-ingress.py']='0'*64
            if change=='head': x['observation']['phases']['ready'][2]['result']['body']='ok\n'
            with self.subTest(change=change),self.assertRaises(ValueError):m.validate_capture(x,profile,inputs)
        for identifier in ('../public-lifecycle','unknown','public-lifecycle/../../etc'):
            with self.assertRaises(ValueError):m.profile_input(identifier)

    def test_json_capture_rejects_case_and_source_drift(self):
        path, profile=m.profile_input('local-pricing-defaults'); original=m.inputs(path)
        baseline={k:v for k,v in original.items() if k not in m.COHORT_INPUTS and not k.startswith('test/fixtures/ingress-cohorts/')}; baseline['scripts/pinned-ingress.py']=m.PATCHED_SHA
        observation={'schemaVersion':1,'classification':'research-only-not-qualification','profile':profile['id'],'lane':profile['lane'],'matcher':'matched','cases':copy.deepcopy(profile['cases'])}
        artifact={'inputs':baseline,'sourceIdentity':profile['sources'],'observation':observation}
        m.validate_capture(artifact,profile,original)
        for change in ('missing','digest','source'):
            candidate=copy.deepcopy(artifact)
            if change=='missing': candidate['observation']['cases'].pop()
            if change=='digest': candidate['observation']['cases'][2]['result']['bodySha256']='0'*64
            if change=='source': candidate['sourceIdentity']['src/app/api/pricing/defaults/route.ts'][0]='0'*64
            with self.subTest(change=change),self.assertRaises(ValueError): m.validate_capture(candidate,profile,original)

if __name__=='__main__':unittest.main()
