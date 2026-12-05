#!/usr/bin/env python3
"""Verify paired, source-bound observations; this never grants eligibility."""
import hashlib
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
CASES = ('normal_chat', 'normal_alias', 'normal_responses', 'raw_chat', 'raw_alias', 'raw_responses', 'canonical_chat', 'canonical_responses')

def sha(data):
    return hashlib.sha256(data).hexdigest()

def require(value):
    if not value:
        raise ValueError('inference observation mismatch')

def main():
    if len(sys.argv) != 3:
        raise SystemExit('usage: vscode-inference-observation.py NATIVE_RECEIPT STOCK_DIRECTORY')
    native_path, stock = Path(sys.argv[1]).resolve(strict=True), Path(sys.argv[2]).resolve(strict=True)
    native_bytes = native_path.read_bytes()
    native, result_bytes = json.loads(native_bytes), (stock / 'result.json').read_bytes()
    controller, result = json.loads((stock / 'controller.json').read_bytes()), json.loads(result_bytes)
    expected = {'status': 200, 'media': 'text/event-stream', 'providerDispatched': True, 'toolMarker': True, 'credentialLeak': False}
    require(native['status'] == 'research-observed' and native['qualification'] is False)
    require([r['phase'] for r in native['observations']] == ['cold', 'warm'])
    require(all(r['driver'] == 'node:sqlite' and r['cases'] == {name: expected for name in CASES} for r in native['observations']))
    require(native['inputSha256']['test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'] == sha((ROOT / 'test/fixtures/vscode-inference-native/lifecycle.mjs').read_bytes()))
    source = json.loads((ROOT / 'provenance/route-sources.json').read_bytes())['root']
    corpus = {row['path']: row['sha256'] for row in source['sourceCorpus']['files']}
    require(native['sourceIdentity']['sourceArchiveSha256'] == source['sourceArchiveSha256'])
    native_sources = native['sourceIdentity']['sourceFilesSha256']
    require(all(native_sources.get(path) == digest for path, digest in corpus.items() if path in native_sources))
    for path in ('src/lib/vscode/tokenizedRequest.ts', 'src/lib/vscode/serviceTierVariants.ts', 'src/app/api/v1/vscode/contextSanitizer.ts', 'src/app/api/v1/chat/completions/route.ts', 'src/app/api/v1/responses/route.ts', 'src/sse/handlers/chat.ts'):
        require(path in corpus and native_sources.get(path) == corpus[path])
    for prefix in ('src/app/api/v1/vscode/[token]', 'src/app/api/v1/vscode/raw/[token]'):
        for suffix in ('chat/completions', 'v1/chat/completions', 'responses'):
            path = f'{prefix}/{suffix}/route.ts'
            require(native['sourceIdentity']['sourceFilesSha256'][path] == corpus[path])
    require(controller['schemaVersion'] == 1 and controller['backend'] == 'rootless-podman')
    require(controller['manifest'] == 'sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32')
    require(controller['config'] == 'sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680')
    require(controller['profile'] == 'sqlite-read' and controller['group'] == 'vscode-inference')
    require(controller['platform'] == 'linux/amd64' and controller['network'] == 'none' and controller['uid'] == 1000)
    require(all(controller[key] is True for key in ('readonlyBind', 'readonlyRoot', 'isolatedNamespaceChecksPassed', 'removed', 'freshData', 'completed')))
    owner = (ROOT / 'scripts/official-image-ingress.py').read_text()
    strict = "result.get('rowsUnchanged') is True"
    require(owner.count(strict) == 1)
    require(controller['producerSha256'] == sha(owner.replace(strict, "isinstance(result.get('rowsUnchanged'), bool)").encode()))
    driver_sha = sha((ROOT / 'test/fixtures/ingress-cohorts/sqlite-read-vscode-inference/http-driver.mjs').read_bytes())
    require(controller['driverSha256'] == driver_sha and controller['nativeCapsuleSha256'] == sha(native_bytes) and controller['resultSha256'] == sha(result_bytes))
    descriptor = {'driverSha256': driver_sha, 'nativeSha256': sha(native_bytes), 'sourceArchiveSha256': source['sourceArchiveSha256'], 'effectiveTreeSha256': source['effectiveTreeSha256'], 'seedCounts': {'synthetic_home': 0}, 'caseKeys': list(CASES)}
    require(controller['groupSha256'] == sha(json.dumps(descriptor, sort_keys=True, separators=(',', ':')).encode()))
    require(result['classification'] == 'research-only-not-qualification' and result['stage'] == 'complete' and result['image'] == controller['manifest'])
    require(result['cases'] == {name: expected for name in CASES})
    denied = {'status': 401, 'providerDispatched': False, 'credentialLeak': False}
    cancelled = {'status': 200, 'providerDispatched': True, 'providerClosed': True}
    require(result['auth'] == {name: {'anonymous': denied, 'invalid': denied} for name in CASES})
    require(result['abort'] == {name: cancelled for name in CASES})
    print(json.dumps({'status': 'research-observed', 'qualification': False, 'operations': len(CASES), 'nativeSha256': sha(native_bytes), 'stockSha256': sha(result_bytes)}))

if __name__ == '__main__':
    main()
