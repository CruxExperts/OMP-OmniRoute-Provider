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

## Isolated stock-image observation

The stock fixture runs after the image owner reports readiness, in a fresh
network-isolated rootless container with `REQUIRE_API_KEY=true`. It creates a
synthetic session and key, requests each route anonymously, with an invalid
key, with the synthetic valid key, and with a synthetic Origin. The retained
result and controller record bind the exact image, driver, source anchor and
container cleanup. The existing native capsule is an environment/source anchor;
its observations are not direct observations of these two routes.

Health HEAD returned 401 for anonymous and invalid keys and 200 for the valid
key, with JSON content type. A2A OPTIONS returned 204 in all four cases with
its source-observed headers and no allow-origin header. Renaming the disposable
`key_value` table left those valid-key responses at 200 and 204; both returned
the same statuses after restoration. The two monitored tables did not change
during the normal requests. Other tables and asynchronous effects were not
measured. Fetch's HEAD handling cannot independently prove that a server emitted
no wire body.

The image was probed only after readiness, with background services disabled.
Cold request behavior, draining, other auth configurations and broader storage
failures remain open. These results remain held; they do not qualify an adapter.
To stage the reusable stock lane, pass the retained v1 catalog native capsule to
`stock/stage.py`, then run its staged official-image owner with group
`held-bodyless`, the same capsule and a new private output directory. The owner
uses the already configured rootless image wrapper and does not pull images.

## Private draft and fresh replay

`family.ts` defines conservative, separate proposals for the two routes.
`build.ts` verifies a clean signed baseline and the retained stock observation,
then writes a private held draft under `.agents/state/held-bodyless/`. It does
not create a production eligibility record: direct outcome/effect evidence,
route-specific lifecycle and ingress admission, and integration with the shared
qualification owner remain necessary. In particular, A2A bypasses the proxy
matcher, so its draft leaves the existing authorization policy unresolved
instead of assigning it a proxy route class. `stock/fresh.ts` reruns both
operations together in the existing offline image owner and validates the
observed methods, authentication outcomes, fault recovery and cleanup.

## Dashboard embed disposition

The dashboard route is currently classified as external; the existing source
exception list does not exclude this route. For HEAD, its source resolves the
registered local service, obtains or creates that service's API key, and forwards
caller-selected path and query to the service. The response and service-side
effects cannot be bounded from the wrapper alone. Keep it unqualified pending a
specific safe contract or a reviewed source-justified exclusion. For OPTIONS,
the pinned dashboard matcher ordinarily sends the request through the central
pipeline, whose OPTIONS response precedes handler dispatch; the dashboard
headless gate can run first. This source analysis is not a route-specific stock
ingress observation and does not establish authorization or lifecycle behavior.
No live service was contacted.
