#!/usr/bin/env python3
"""Report active qualification receipts that bind a changed checkout input.

This inventory is informational: it neither validates nor rewrites evidence.
"""
import argparse
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_INPUT = '.github/workflows/qualification.yml'
ARTIFACT = re.compile(r'provenance/qualification/[a-z0-9-]+\.json\Z')
DIGEST = re.compile(r'[a-f0-9]{64}\Z')


def report(root, input_name):
    source = Path(input_name)
    if source.is_absolute() or any(part in ('', '.', '..') for part in input_name.split('/')):
        raise ValueError('input must be a checkout-relative path')
    current = hashlib.sha256((root / source).read_bytes()).hexdigest()
    inventory = json.loads((root / 'contracts/release-eligibility.json').read_bytes())
    if inventory.get('recordKind') != 'omniroute-release-eligibility' or not isinstance(inventory.get('operations'), list):
        raise ValueError('invalid eligibility inventory')
    groups = {}
    receipts = {}
    for operation in inventory['operations']:
        if operation.get('status') != 'verified' or not isinstance(operation.get('operationId'), str):
            raise ValueError('invalid operation')
        for field, reference in operation.items():
            if not isinstance(reference, dict) or not isinstance(reference.get('artifact'), str):
                continue
            artifact = reference['artifact']
            if not ARTIFACT.fullmatch(artifact):
                raise ValueError('invalid qualification artifact path')
            if artifact not in receipts:
                receipts[artifact] = json.loads((root / artifact).read_bytes())
            receipt = receipts[artifact]
            # The export is a patched staging tree. Keep it distinct from the
            # original checkout inputs and never compare its other files to HEAD.
            maps = [('inputSha256', receipt.get('inputSha256')),
                    ('inputs.sha256', (receipt.get('inputs') or {}).get('sha256'))]
            if receipt.get('producer') == 'ingress-cohort':
                maps += [('inputs', receipt.get('inputs')),
                         ('export.inputs', (receipt.get('export') or {}).get('inputs'))]
            bindings = {}
            for label, values in maps:
                if isinstance(values, dict) and input_name in values:
                    value = values[input_name]
                    if not isinstance(value, str) or not DIGEST.fullmatch(value):
                        raise ValueError(f'invalid input digest in {artifact}')
                    bindings[label] = value
            # A staged hash may deliberately differ even when its original is
            # unchanged; it is context, not a checkout drift comparison.
            comparison = {key: value for key, value in bindings.items() if key != 'export.inputs'}
            if not comparison or all(value == current for value in comparison.values()):
                continue
            if receipt.get('producer') == 'ingress-cohort':
                profile = receipt.get('profile')
                if not isinstance(profile, str) or not re.fullmatch(r'[a-z][a-z0-9-]{0,63}', profile):
                    raise ValueError('invalid ingress profile')
                producer = f'ingress-cohort:{profile}'
            elif artifact.startswith(('provenance/qualification/core-lifecycle-', 'provenance/qualification/a2a-lifecycle-', 'provenance/qualification/csrf-lifecycle-', 'provenance/qualification/combo-lifecycle-', 'provenance/qualification/concurrency-lifecycle-', 'provenance/qualification/deprecated-provider-sweep-')):
                producer = 'pinned-ingress:real-core'
            else:
                # Native fixture-specific producers need individual review.
                producer = 'review-producer:' + re.sub(r'-[a-f0-9]{64}\.json\Z', '', source_name(artifact))
            group = groups.setdefault(producer, {})
            item = group.setdefault(artifact, {'artifact': artifact, 'bindings': bindings, 'operations': [], 'fields': []})
            if item['bindings'] != bindings:
                raise ValueError('inconsistent artifact input maps')
            item['operations'].append(operation['operationId'])
            item['fields'].append(field)
    result = []
    for producer, artifacts in sorted(groups.items()):
        entries = list(artifacts.values())
        for item in entries:
            item['operations'] = sorted(set(item['operations']))
            item['fields'] = sorted(set(item['fields']))
        result.append({'producer': producer, 'artifacts': sorted(entries, key=lambda item: item['artifact'])})
    return {'input': input_name, 'currentSha256': current, 'producers': result,
            'limitation': 'Informational only; staged mappings, other inputs, fresh observations and all release gates require separate verification.'}


def source_name(path):
    return Path(path).name


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', default=DEFAULT_INPUT, help='checkout-relative input to compare')
    args = parser.parse_args()
    print(json.dumps(report(ROOT, args.input), indent=2))


if __name__ == '__main__':
    main()
