#!/usr/bin/env python3
"""Build a private stock probe from the pinned image owner and native receipt."""
import hashlib,json,shutil,sys,tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
sha=lambda b:hashlib.sha256(b).hexdigest()
def main():
 if len(sys.argv)!=2:raise ValueError('expected native receipt')
 capsule=Path(sys.argv[1]).resolve(strict=True);data=capsule.read_bytes();native=json.loads(data);inputs=native['inputSha256']
 for source,staged in [('test/fixtures/management-proxy-native/lifecycle.mjs','test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'),('src/admin/source-management-proxy-views.ts','test/fixtures/pinned-ingress/sqlite-read-projection.ts')]:
  if inputs.get(staged)!=sha((ROOT/source).read_bytes()):raise ValueError('fixture mismatch')
 if native.get('status')!='research-observed' or native.get('qualification') is not False or [x.get('phase') for x in native.get('observations',[])]!=['cold','warm']:raise ValueError('native phases')
 route=json.loads((ROOT/'provenance/route-sources.json').read_bytes())['root'];corpus={x['path']:x['sha256'] for x in route['sourceCorpus']['files']}
 for path in ['src/app/api/v1/management/proxies/route.ts','src/app/api/v1/management/proxies/assignments/route.ts','src/app/api/v1/management/proxies/health/route.ts','src/app/api/v1/management/proxy-subscriptions/route.ts','src/app/api/v1/management/proxy-subscriptions/[id]/route.ts','src/app/api/v1/management/proxy-subscriptions/[id]/nodes/route.ts']:
  if native['sourceIdentity']['sourceFilesSha256'].get(path)!=corpus.get(path):raise ValueError('route mismatch')
 state=ROOT/'.agents/state/management-proxy-native';state.mkdir(parents=True,exist_ok=True,mode=0o700);stage=Path(tempfile.mkdtemp(prefix='image-stage-',dir=state));(stage/'scripts').mkdir();(stage/'provenance').mkdir();(stage/'test/fixtures/ingress-cohorts/sqlite-read-management-proxy').mkdir(parents=True)
 owner=(ROOT/'scripts/official-image-ingress.py').read_text();probe="result_bytes = command(wrapper, 'exec', '--workdir', '/app', cid, 'node', f'/qualification/{mount}/{filename}', timeout=240).stdout"
 if owner.count(probe)!=1:raise ValueError('unexpected stock owner')
 owner=owner.replace(probe,"""probe_result = subprocess.run([str(wrapper), 'exec', '--workdir', '/app', cid, 'node', f'/qualification/{mount}/{filename}'], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=240, check=False)
        require(len(probe_result.stdout) <= 2_000_000, 'probe output too large')
        if probe_result.returncode != 0:
            (output / 'probe-failure.private').write_bytes(probe_result.stdout)
            raise ValueError('management-proxy probe failed')
        result_bytes = probe_result.stdout""")
 (stage/'scripts/official-image-ingress.py').write_text(owner);shutil.copy2(ROOT/'provenance/route-sources.json',stage/'provenance');shutil.copytree(ROOT/'test/fixtures/official-image',stage/'test/fixtures/official-image')
 driver=(ROOT/'test/fixtures/ingress-cohorts/sqlite-read-management-proxy/http-driver.mjs').read_bytes();placeholder=b'0'*64
 if driver.count(placeholder)!=1:raise ValueError('unexpected driver')
 driver=driver.replace(placeholder,sha(data).encode());(stage/'test/fixtures/ingress-cohorts/sqlite-read-management-proxy/http-driver.mjs').write_bytes(driver)
 group={'driverSha256':sha(driver),'nativeSha256':sha(data),'sourceArchiveSha256':route['sourceArchiveSha256'],'effectiveTreeSha256':route['effectiveTreeSha256'],'seedCounts':{'proxies':2,'assignments':5,'subscriptions':2},'caseKeys':['proxies','assignments','health','subscriptions','subscription','nodes']};descriptor=(json.dumps(group,indent=2)+'\n').encode();fixture=stage/'test/fixtures/official-image';(fixture/'sqlite-read-groups/management-proxy.json').write_bytes(descriptor);(fixture/'sqlite-read-profiles.json').write_text(json.dumps({'schemaVersion':1,'groups':{'management-proxy':sha(descriptor)}},indent=2)+'\n');print(stage)
if __name__=='__main__':main()
