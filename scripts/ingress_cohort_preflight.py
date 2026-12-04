"""Source-bound, proxy-only preflight cohort validation.

The proxy intercepts OPTIONS before route dispatch. Signed source inventory and
route-template checks establish which operation each concrete path witnesses;
HTTP 204 by itself is not treated as proof of route existence.
"""
import re

METHODS = 'GET, POST, PUT, DELETE, PATCH, OPTIONS'
REQUESTED = 'authorization, x-test'
CUSTOM = 'x-requested-with, content-type'
ALLOWED = 'https://allowed.example'
BLOCKED = 'https://blocked.example'
CONTROL = '/api/fixture-preflight-nonexistent-control'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def template_matches(template, path):
    pattern = ''
    position = 0
    for match in re.finditer(r'\{[A-Za-z][A-Za-z0-9]*\}', template):
        pattern += re.escape(template[position:match.start()]) + r'[^/]+'
        position = match.end()
    pattern += re.escape(template[position:])
    return re.fullmatch(pattern, path) is not None


def validate_profile(profile, source_records):
    require(set(profile) == {'schemaVersion', 'id', 'lane', 'sourceCommit', 'sources', 'operations', 'controlPath'}, 'preflight profile fields')
    require(profile['schemaVersion'] == 1 and profile['id'] == 'api-preflight' and profile['lane'] == 'preflight'
            and profile['sourceCommit'] == '1c880c5c95b3f0240d5e4c6c8f0947ec46b5d25e'
            and profile['controlPath'] == CONTROL, 'preflight profile identity')
    require(isinstance(source_records, list), 'source records invalid')
    source_ops = {}
    for operation in source_records:
        require(isinstance(operation, dict) and set(operation) == {
            'operationId', 'template', 'source', 'sha256', 'gitBlobSha'
        }, 'invalid source record')
        key = operation['operationId']
        require(key not in source_ops, 'duplicate signed operation')
        source_ops[key] = operation
    require(isinstance(profile['operations'], list) and len(profile['operations']) == 142,
            'preflight operation count')
    sources, ids, paths = {}, set(), set()
    for operation in profile['operations']:
        require(isinstance(operation, dict) and set(operation) == {'operationId', 'template', 'path', 'routeClass', 'reason', 'source'}, 'preflight operation fields')
        identifier = operation['operationId']
        require(identifier in source_ops and identifier not in ids, 'preflight operation missing or duplicated')
        signed = source_ops[identifier]
        require(identifier == 'OPTIONS ' + operation['template'] and signed['template'] == operation['template']
                and signed['source'] == operation['source'], 'route mapping differs from signed source')
        path = operation['path']
        require(isinstance(path, str) and re.fullmatch(r'/api/[a-z0-9_-]+(?:/[a-z0-9_-]+)*', path)
                and template_matches(operation['template'], path) and path not in paths and path != CONTROL,
                'invalid or duplicate witness path')
        if path == '/api/v1' or path.startswith(('/api/v1/', '/api/v1beta/')):
            expected_class, expected_reason = 'CLIENT_API', 'client_api_v1'
        elif path == '/api/usage/om-usage':
            expected_class, expected_reason = 'PUBLIC', 'public_prefix'
        else:
            expected_class, expected_reason = 'MANAGEMENT', 'management_api'
        require(operation['routeClass'] == expected_class and operation['reason'] == expected_reason,
                'route classification mismatch')
        identity = [signed['sha256'], signed['gitBlobSha']]
        require(operation['source'] not in sources or sources[operation['source']] == identity, 'source identity conflict')
        sources[operation['source']] = identity
        ids.add(identifier)
        paths.add(path)
    require(profile['sources'] == sources, 'preflight source coverage mismatch')
    return profile


def normal_result(route_class, origin, headers=REQUESTED):
    if origin == 'allowed':
        allowed = ALLOWED
    elif route_class == 'CLIENT_API':
        allowed = BLOCKED if origin == 'blocked' else '*'
    else:
        allowed = None
    return {'status': 204, 'body': '', 'routeClass': route_class, 'allowOrigin': allowed,
            'allowMethods': METHODS, 'allowHeaders': headers, 'retryAfter': None}


def expected_cases(route_class):
    return {
        'anonymous': normal_result(route_class, 'none'),
        'invalidCredential': normal_result(route_class, 'none'),
        'allowedOrigin': normal_result(route_class, 'allowed'),
        'blockedOrigin': normal_result(route_class, 'blocked'),
        'requestedHeaders': normal_result(route_class, 'blocked', CUSTOM),
        'draining': {'status': 503, 'routeClass': route_class, 'retryAfter': '5',
                     'allowOrigin': BLOCKED if route_class == 'CLIENT_API' else None,
                     'allowMethods': METHODS, 'allowHeaders': REQUESTED,
                     'error': {'code': 'SERVICE_UNAVAILABLE', 'message': 'Server is shutting down',
                               'correlationMatchesRequestId': True}},
    }


def validate_observation(observation, profile):
    fields = {'schemaVersion', 'classification', 'profile', 'lane', 'matcher', 'routeDispatch', 'control', 'operations'}
    require(isinstance(observation, dict) and set(observation) == fields, 'preflight observation fields')
    require(observation['schemaVersion'] == 1 and observation['classification'] == 'research-only-not-qualification'
            and observation['profile'] == profile['id'] and observation['lane'] == 'preflight'
            and observation['matcher'] == 'matched' and observation['routeDispatch'] == 'proxy-short-circuit; handlers not exercised',
            'preflight observation identity')
    expected = [{'operationId': op['operationId'], 'path': op['path'], 'cases': expected_cases(op['routeClass'])}
                for op in profile['operations']]
    require(observation['operations'] == expected, 'preflight per-operation cases mismatch')
    control = {'path': CONTROL, 'fixtureRoutePresent': False,
               'normal': normal_result('MANAGEMENT', 'none')}
    require(observation['control'] == control, 'preflight nonexistent-path control mismatch')
