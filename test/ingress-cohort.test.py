import copy, importlib.util, json, shutil, subprocess, tempfile, unittest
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


    def test_thinking_actual_raw_export_and_boundary_drift(self):
        path,profile=m.profile_input('settings-thinking-budget'); original=m.inputs(path)
        actual=json.loads((m.FIXTURE/'thinking-pilot-export.json').read_text())
        m.validate_capture(actual,profile,original)
        for change in ('owner','sidecar','alias','stub','profile','source','result'):
            candidate=copy.deepcopy(actual)
            if change=='owner':candidate['inputs']['scripts/pinned-ingress.py']='0'*64
            if change=='sidecar':candidate['inputs']['test/pinned-ingress.test.ts.inputs.json']='0'*64
            if change=='alias':candidate['inputs']['test/fixtures/pinned-ingress/alias-map.json']='0'*64
            if change=='stub':candidate['inputs']['test/fixtures/pinned-ingress/extracted/model-capabilities-abort.ts']='0'*64
            if change=='profile':candidate['inputs']['scripts/ingress-cohort-profile.json']='0'*64
            if change=='source':candidate['sourceIdentity']['src/app/api/settings/thinking-budget/route.ts'][0]='0'*64
            if change=='result':candidate['observation']['cases'][2]['result']['status']=500
            with self.subTest(change=change),self.assertRaises(ValueError):m.validate_capture(candidate,profile,original)

    def test_thinking_staging_requires_exact_inputs_and_base_owner(self):
        path,_=m.profile_input('settings-thinking-budget'); original=m.inputs(path)
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp); target=root/'scripts/pinned-ingress.py';target.parent.mkdir(parents=True)
            shutil.copyfile(m.ROOT/'scripts/pinned-ingress.py',target)
            subprocess.run(['patch','--batch','--forward','-p1','-i',str(m.FIXTURE/'owner.patch')],cwd=root,check=True,stdout=subprocess.DEVNULL)
            self.assertEqual(m.digest(target),m.PATCHED_SHA)
            bad=dict(original);bad['test/fixtures/ingress-cohorts/thinking-owner.patch']='0'*64
            with self.assertRaises(ValueError):m.stage_thinking_boundary(root,bad)
            self.assertEqual(m.digest(target),m.PATCHED_SHA)
            m.stage_thinking_boundary(root,original)
            self.assertEqual(m.digest(target),m.THINKING_OWNER)
            self.assertEqual(m.digest(root/'test/fixtures/pinned-ingress/extracted/model-capabilities-abort.ts'),m.THINKING_INPUTS['test/fixtures/ingress-cohorts/thinking-capabilities-abort.ts'])
            with self.assertRaises(ValueError):m.stage_thinking_boundary(root,original)

    def test_management_staging_is_scoped_and_source_bound(self):
        path,_=m.profile_input('management-config-reads'); original=m.inputs(path)
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for name in m.MANAGEMENT_FILES:
                target=root/name;target.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(m.ROOT/name,target)
            bad=dict(original);bad['test/fixtures/ingress-cohorts/management-fixture.patch']='0'*64
            with self.assertRaises(ValueError):m.stage_management_boundary(root,bad)
            m.stage_management_boundary(root,original)
            for name,(_,expected) in m.MANAGEMENT_FILES.items():self.assertEqual(m.digest(root/name),expected)
            with self.assertRaises(ValueError):m.stage_management_boundary(root,original)

    def test_stored_usage_staging_preserves_other_profile_boundaries(self):
        path,profile=m.profile_input('stored-usage'); original=m.inputs(path)
        self.assertEqual(profile['lane'], 'stored-usage-read')
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/"checkout";m.stage_inputs(root,original)
            subprocess.run(['patch','--batch','--forward','-p1','-i',str(m.FIXTURE/'stored-usage/owner.patch')],cwd=root,check=True,stdout=subprocess.DEVNULL)
            for name in m.STORED_FILES:
                shutil.copyfile(root/'test/fixtures/ingress-cohorts/stored-usage'/name,root/'test/fixtures/pinned-ingress'/name)
            for name,expected in m.STORED_PATCHED.items():self.assertEqual(m.digest(root/name),expected)

if __name__=='__main__':unittest.main()
