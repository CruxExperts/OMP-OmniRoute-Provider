#!/usr/bin/env python3
"""Verify a retained preflight cohort and project its operation-specific facts.

This research-only projection grants no runtime authority and is not an
eligibility record. A proxy response does not establish handler execution.
"""
import argparse
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OWNER_PATH = ROOT / 'scripts/ingress-cohort.py'
spec = importlib.util.spec_from_file_location('cohort_owner', OWNER_PATH)
owner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(owner)


def project_receipt(receipt):
    owner.require(isinstance(receipt, dict) and set(receipt) == {
        'schemaVersion', 'classification', 'producer', 'profile', 'inputs', 'export'
    }, 'preflight receipt fields')
    owner.require(receipt['schemaVersion'] == 1
                  and receipt['classification'] == 'research-only-not-qualification'
                  and receipt['producer'] == 'ingress-cohort'
                  and receipt['profile'] == 'api-preflight', 'preflight receipt identity')
    path, profile = owner.profile_input('api-preflight')
    current = owner.inputs(path)
    owner.require(receipt['inputs'] == current, 'preflight receipt inputs are stale')
    owner.validate_capture(receipt['export'], profile, current)
    observations = receipt['export']['observation']['operations']
    projections = []
    for operation, observed in zip(profile['operations'], observations):
        source = operation['source']
        sha256, git_blob = profile['sources'][source]
        projections.append({
            'operationId': operation['operationId'],
            'method': 'OPTIONS',
            'pathTemplate': operation['template'],
            'witnessPath': operation['path'],
            'source': {'file': source, 'sha256': sha256, 'gitBlobSha': git_blob},
            'authorization': {'routeClass': operation['routeClass'], 'reason': operation['reason'],
                              'decision': 'preflight-before-auth',
                              'clientAuthority': 'proposed-uncredentialed-preflight'},
            'contract': {'success': {'status': 204, 'body': 'empty'},
                         'draining': {'status': 503, 'code': 'SERVICE_UNAVAILABLE', 'retryAfter': '5'},
                         'sideEffect': 'read', 'retry': False},
            'observation': observed['cases'],
            'handlerExecuted': False,
        })
    return {'schemaVersion': 1, 'classification': 'research-only-not-qualification',
            'sourceCommit': profile['sourceCommit'], 'operations': projections}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('receipt', type=Path)
    args = parser.parse_args()
    path = args.receipt
    owner.require(path.is_file() and not path.is_symlink() and path.stat().st_size < 2 * 1024 * 1024,
                  'invalid preflight receipt file')
    print(json.dumps(project_receipt(json.loads(path.read_bytes())), sort_keys=True))


if __name__ == '__main__':
    main()
