#!/usr/bin/env python3
"""Stage one offline stock-image group using the established pinned image owner."""
import hashlib,json,shutil,sys,tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[3]
def sha(b):return hashlib.sha256(b).hexdigest()
def main():
 if len(sys.argv)!=2:raise SystemExit('usage: http-stage.py NATIVE_RECEIPT')
 capsule=Path(sys.argv[1]).resolve(strict=True);native=json.loads(capsule.read_bytes())
 if native.get('status')!='research-observed' or native.get('qualification') is not False or [x.get('phase') for x in native.get('observations',[])]!=['cold','warm']:raise ValueError('native observation')
 names=['9router','bifrost','cliproxy','dario','llmlingua','mux','openwa','singbox'];kinds=['auto-start','auto-restart-adopted']
 ids=[f'POST /api/services/{n}/{k}' for n in names for k in kinds]
 for row in native['observations']:
  if row.get('driver')!='node:sqlite' or set(row.get('cases',{}))!=set(ids):raise ValueError('native cases')
 source=json.loads((ROOT/'provenance/route-sources.json').read_bytes())['root'];corpus={x['path']:x['sha256'] for x in source['sourceCorpus']['files']}
 for id in ids:
  p=f'src/app{id[5:]}/route.ts'
  if native['sourceIdentity']['sourceFilesSha256'].get(p)!=corpus.get(p):raise ValueError('native route source')
 for p in ('src/lib/db/versionManager.ts','src/lib/db/core.ts'):
  if native['sourceIdentity']['sourceFilesSha256'].get(p)!=corpus.get(p):raise ValueError('native storage source')
 state=ROOT/'.agents/state/service-toggles';state.mkdir(parents=True,exist_ok=True,mode=0o700);stage=Path(tempfile.mkdtemp(prefix='http-stage-',dir=state))
 for p in ('scripts','provenance','test/fixtures/ingress-cohorts/sqlite-read-service-toggles'):(stage/p).mkdir(parents=True,exist_ok=True)
 owner=(ROOT/'scripts/official-image-ingress.py').read_text()
 if sha(owner.encode())!='ef60b41d82cdd36b16330351efeddb595b9c6fb1a2edf0f4ed14a9e564c4d118':raise ValueError('owner drift')
 condition="result.get('rowsUnchanged') is True"
 if owner.count(condition)!=1:raise ValueError('owner shape')
 owner=owner.replace(condition,"isinstance(result.get('rowsUnchanged'), bool)")
 probe="result_bytes = command(wrapper, 'exec', '--workdir', '/app', cid, 'node', f'/qualification/{mount}/{filename}', timeout=240).stdout"
 if owner.count(probe)!=1:raise ValueError('probe shape')
 owner=owner.replace(probe,"""probe_result = subprocess.run([str(wrapper), 'exec', '--workdir', '/app', cid, 'node', f'/qualification/{mount}/{filename}'], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=240, check=False)
        require(len(probe_result.stdout) <= 2_000_000, 'probe output too large')
        if probe_result.returncode != 0:
            (output / 'probe-failure.private').write_bytes(probe_result.stdout)
            raise ValueError('service probe failed')
        result_bytes = probe_result.stdout""")
 (stage/'scripts/official-image-ingress.py').write_text(owner);shutil.copy2(ROOT/'provenance/route-sources.json',stage/'provenance');shutil.copytree(ROOT/'test/fixtures/official-image',stage/'test/fixtures/official-image')
 driver=ROOT/'test/fixtures/service-toggles/http-driver.mjs';shutil.copy2(driver,stage/'test/fixtures/ingress-cohorts/sqlite-read-service-toggles/http-driver.mjs')
 group={'driverSha256':sha(driver.read_bytes()),'nativeSha256':sha(capsule.read_bytes()),'sourceArchiveSha256':source['sourceArchiveSha256'],'effectiveTreeSha256':source['effectiveTreeSha256'],'seedCounts':{'synthetic_home':0},'caseKeys':[f'{n}_{k.replace("-","_")}' for n in names for k in kinds]}
 descriptor=(json.dumps(group,indent=2)+'\n').encode();fixture=stage/'test/fixtures/official-image';(fixture/'sqlite-read-groups/service-toggles.json').write_bytes(descriptor);(fixture/'sqlite-read-profiles.json').write_text(json.dumps({'schemaVersion':1,'groups':{'service-toggles':sha(descriptor)}},indent=2)+'\n');print(stage)
if __name__=='__main__':main()
