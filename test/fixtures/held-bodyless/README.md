# Held bodyless routes (OmniRoute 3.8.54)

These are research fixtures, not qualification or runtime authorization. The
operation inventory at the pinned base has four unqualified HEAD/OPTIONS entries.
The other 153 entries are already qualified or explicitly non-invokable.

- `HEAD /api/v1/models/health`: its pinned handler returns 200, an empty body,
  and `content-type: application/json`; the GET dependencies are not called by
  the direct handler. The `/api/` proxy pipeline, authentication, body-size
  guard, and cold/draining lifecycle are outside that direct observation.
- `OPTIONS /a2a`: its pinned handler returns 204 with an empty body, `Allow`
  and `Access-Control-Allow-Methods` both `POST, OPTIONS`, and
  `Access-Control-Allow-Headers: Content-Type, Authorization`. `/a2a` does
  not match the pinned proxy matcher. The direct observation does not establish
  stock-server routing, authentication, or lifecycle behavior.
- The dashboard embed `HEAD` and `OPTIONS` handlers both pass the original
  method and optional path to the reverse proxy. The fixture replaces that edge;
  it never calls a service. Dashboard middleware, headless mode, authorization,
  lifecycle, target effects, and actual upstream responses remain unverified.
  In particular, the proxy pipeline can answer OPTIONS before the handler.

`test/held-bodyless-family.test.ts` binds each case to the exact upstream source
receipt and verifies the direct behavior. It does not promote any operation.
