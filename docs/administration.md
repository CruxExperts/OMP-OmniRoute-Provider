# Administration

OMP OmniRoute Provider runs inside Oh My Pi. OmniRoute runs the gateway and owns its accounts,
providers, keys, routing rules, and access controls. Installing this client does
not install or configure an OmniRoute server.

Administration qualification is bound to the pinned OmniRoute source and the
mutation-safety contract. Availability depends on current source-bound evidence;
unqualified calls remain blocked. Consult the [generated operation inventory](../contracts/operations.json)
for the current status of each operation. Examples below describe workflows and do
not by themselves establish qualification.

The liveness read has an independently exercised pinned handler and a separate
isolated Next ingress observation of anonymous access, shutdown, CORS, and IP
filter behavior. The handler timestamp is checked before normalization. The IP
filter observation uses forwarding-header fallback with unknown peer locality; it
does not establish reverse-proxy trust or production deployment behavior.

The degradation report has separate observations of the pinned handler and
isolated Next.js ingress. The handler fixture exercises registry transitions,
projection, and a 500 response caused by an injected JSON response failure; it
does not demonstrate a hosted failure. The ingress observation covers management
denials, an authorized session, report and summary branches, and recovery. The
source registry has no cardinality bound. Projection removes reasons that may
contain exception messages; these observations do not establish production
deployment or persistence behavior. Availability still requires matching
source-bound eligibility and qualification receipts.

The source-qualified `GET /api/auth/status` read supports an optional,
endpoint-bound dashboard session cookie. A valid session can persist onboarding
settings, so the read requires confirmation, reports uncertain effects, and never
retries. Anonymous use remains possible; other public routes never receive this
cookie or an API key. Isolated observations exercise actual Next HTTP and native
cold/warm SQLite with the pinned session verifier and an explicit cookie boundary.
Cached revocation and password cutoff visibility are limited to the observed cache
behavior; these observations do not establish production deployment behavior.

The source-qualified `GET /api/auth/mfa/status` view contains only the enabled
flag, remaining recovery-code count, and recovery-switch flag. Database
initialization can write, so the operation requires confirmation, does not
retry, and leaves settlement unknown. It does not expose recovery codes,
encrypted seeds, or enrollment time. Its JSON adapter is bound to independently
observed JSON media; the source constructor alone does not establish effective
response headers. A successful response with a different media type is rejected.
These isolated observations do not establish production deployment behavior.

The source-qualified `GET /api/auth/sso/config` view is public and sends no API key or
session cookie. A cold settings read may initialize the database and persist
onboarding state, so it requires confirmation, never retries, and leaves
settlement unknown. When enabled, the bounded view includes authority, tenant,
client, audience, issuer and scope; malformed or unsafe metadata is rejected,
not reported as disabled. The server can accept configuration that the client
refuses. Public identifiers may still contain sensitive operator-provided text:
format validation cannot detect an arbitrary secret disguised as an identifier.
Graph secrets and group mappings are excluded. Availability requires matching
source, HTTP and native lifecycle evidence. These isolated observations do not
certify an identity-provider login, account action, or production deployment.

The source-qualified `GET /api/settings/require-login` view exposes only authentication,
login and OIDC booleans and a bounded runtime version. Ordinary public dispatch
sends neither a dashboard cookie nor an API key; a separately exercised source
branch accepts an optional session cookie, but this client view does not authorize
forwarding one. The settings read may initialize storage or persist onboarding,
so it requires confirmation, never retries, and leaves settlement unknown. An
HTTP 200 with conservative defaults can mask a settings error and is not proof
of healthy storage. Availability requires matching source, independent HTTP and
native lifecycle evidence. No password/login-setting write or account action is
qualified by this discovery view.

The qualified deprecated-provider inventory read requires confirmation: its first
read may encrypt legacy provider metadata, start a backup, and invalidate caches.
A successful HTTP 200 can hide a caught migration failure, so the effect remains
unknown and the client does not retry. The returned view exposes provider IDs and
names, not secrets. These observations are bound to the pinned source and isolated
environment; they do not establish production deployment behavior.

## Start with read access

Connect with `/omniroute setup`, then use `/omniroute-admin status` to inspect whether
administration is enabled. Enable it with `/omniroute-admin enable`. Use
`/omniroute-admin search` to find available operations. Administration loads when
needed and uses separate management credentials; the runtime key used for chat
does not automatically authorize server changes. See
[What is stored](installation.md#what-is-stored) for credential retention and
storage details.

Search opens a category selector followed by an operation selector. Each
operation shows whether it is available. Use the arrow keys and Enter to
select; long lists also support typing to filter. Press Escape to cancel before
selecting an operation. You can also supply an exact operation ID directly.

Use the [generated operation inventory](reference/generated.md#operation-inventory)
to distinguish qualified operations, unfinished operations, and source-justified
exceptions. A route appearing in that inventory does not make it callable. The
client rejects operations without the required qualification evidence.

## Qualification work pipeline

The previous OmniRoute v3.8.52 inventory contained 1,234 operations:
25 invokable, 16 source-justified non-invokable, and 1,193 unqualified. These
figures describe the previous source baseline, not qualification of the current
v3.8.53 pin. Of the previously unqualified operations, 450 were GET, 7 HEAD,
133 OPTIONS, 414 POST, 62 PUT, 26 PATCH, and 101 DELETE. These are method counts,
not safety classifications. All 1,193 previously had unknown generated authorization and side-effect
semantics; all 603 non-GET/HEAD/OPTIONS entries also had unavailable mutation
preflight. The 222 operations absent from the OpenAPI specification overlapped
these groups. Unknown metadata is not proof that the server lacks a capability.

The remaining work is organized by source behavior, not by assuming every HTTP
method is interchangeable:

1. **Public probes and other non-JSON responses.** Review the pinned ingress
   policy and handler for each route, including exported HEAD and OPTIONS
   handlers. Implement only transports the source actually requires. Bounded
   UTF-8 `text/plain` transport is available only for qualified bodyless GETs
   with an explicit finite response projection; arbitrary raw output remains
   unavailable. The transport does not qualify any operation by itself. Exercise
   actual handlers, response status, headers and body, authorization and error cases in isolated
   fixtures. An exported HEAD or OPTIONS handler is not a non-invokable exception
   merely because its method is shared or its response is empty.
2. **Management reads.** Review each route family's request, authorization,
   response projection, sensitive fields and read completeness against pinned
   source. Exercise allowed and denied credentials and upstream errors using the
   real authorization and handler code with explicitly bounded fixture backends.
   Record independent observations before promoting a family to invokable.
3. **Provider collection writes.** The existing provider family fixture runs
   pinned writes but intentionally holds POST, PATCH and DELETE. Complete
   source-qualified preflight for full provider revision and dependent cleanup
   scope, then demonstrate client planning, drift checks, cancellation, partial
   commits, uncertain replies and secret handling against independent source
   behavior. A source-only write is not evidence that client apply is safe.
4. **Other mutations and external effects.** For each remaining family, identify
   a complete source-qualified read or other defensible preflight, side effects,
   confirmation scope and settlement boundary. Implement missing executor
   support where necessary; exercise concurrent drift, failures after partial
   effects and lost responses without replay. Calls needing external providers,
   services or credentials remain unavailable until an isolated fixture can
   represent those boundaries honestly and the limits are reviewed.
5. **Evidence and release.** For each supported operation bind the reviewed
   request, auth, response, side-effect and safety contract to exact pinned
   source and test bytes; capture independent before/after/result observations,
   review and content-address them, then regenerate the inventory. Re-run the
   operation's fixture and compare fresh observations with reviewed evidence.
   A route may be classified non-invokable only with the existing
   source-justified proof, never because its tests or adapter are missing.
   Release remains blocked until every inventory entry meets the gate and the
   separate native platform qualification requirements are satisfied.

To inventory active receipt bindings affected by a changed checkout input, run
`python3 scripts/report-qualification-inputs.py --input PATH` (the default is
`.github/workflows/qualification.yml`). The report groups shared artifacts by
producer where known and lists each affected operation. For ingress cohorts,
`inputs` describes the original checkout and `export.inputs` describes the
patched staging tree; a staged hash alone is not checkout drift. Unidentified
producers require review. This report does not refresh evidence or replace any
qualification check. Run the owning producer with its approved pinned inputs,
review the new observations, and update the content-addressed references through
existing qualification tooling.

For isolated database research, `scripts/pinned-ingress.py` also accepts
`--real-core` alongside its normal approved `--node`, `--source-archive`,
`--dependency-dir`, `--bwrap`, and `--output-dir` inputs. It runs the pinned
core and settings directly in separate cold and warm Node processes, using the
source migrations and health worker. Its private scratch directory can contain
database contents and logs; only the bounded `export/core-lifecycle.json` is
intended for sharing. This is not an HTTP, authorization, packaged-app, or
operation qualification test, and it does not qualify any route.

The health family now has separately bound pinned-handler and actual isolated
framework-ingress observations. Historical Next.js advisory findings remain
dependency evidence, not a reason to reuse an old runtime or claim a historical
pin was patched. Current research uses its explicitly reviewed runtime and source
identities; the connector itself does not depend on Next.js.

The `/api/health/ping` operation binds a real source `SELECT 1` observation,
including database failures and bounded response projection, to exact ingress
and independent native cold/warm lifecycle evidence. Its direct fixture alone
does not establish durable persistence or production database health. The route
is public in the qualified source and observed ingress; it does not require a
management credential. The pinned ping handler returns a fixed error
body for an unexpected exception but also logs the exception server-side; the
response redaction check is not a claim that server logs are secret-free.

The cache-metrics GET and DELETE routes have source-bound handler and independent
Next.js ingress evidence. Their contracts describe the pinned management guard
and observed responses, not a claim about a production deployment. Both calculate metrics
from usage history; the deprecated DELETE does not clear that history. A query
failure can return zero metrics with HTTP 200, so zero is not proof that no cache
activity occurred. Cost savings are an estimate using fixed source assumptions,
not actual billing. The direct handler fixture uses in-memory SQLite and does not
establish durable storage or production behavior. Error responses are bounded,
but the server also logs exceptions; response redaction does not cover those logs.

## Inspect public agent discovery cards

The two `/.well-known/agent-card.json` and `/.well-known/agent.json` GET endpoints
are outside the pinned proxy matcher. Actual isolated Next.js requests observed
anonymous JSON responses with public cache headers even when login was required;
the cards' advertised protocol security is not an inbound authentication check.

The connector exposes only the fixed name, version and capability view. It omits
URLs and all hub-controlled skill strings. The optional fleet lookup performs a
server-side GET and caches results in process memory; direct source tests cover
controlled hub success, failure and expiry, not a production hub's behavior.
Neither HEAD nor OPTIONS is qualified by these GET observations.

## Inspect reasoning routing rules

`GET /api/settings/reasoning-routing-rules` exposes a filtered view of the pinned
server's routing rules. Key identifiers and token-budget fields are omitted by
the existing secret-field projection; the result is not a complete configuration
backup or an atomic preview for later mutations. The upstream process caches
rules, so direct database changes may remain invisible until cache invalidation.

An isolated actual Next.js request observed an empty HTTP 500 without a content
type when the SQLite query failed. The connector reports that HTTP failure before
JSON projection and does not retry it or expose private backend details. Separate
handler, framework-ingress, and cold/warm lifecycle evidence binds this operation
to its qualified source; it does not certify a production deployment.

Confirmed operations whose effects remain uncertain can return a safely projected
successful response while retaining outcome **unknown**. Returned data is not a
completion receipt and never permits automatic replay.

## Inspect and change fallback chains

Search for `/api/fallback/chains` to inspect or change a model's fallback chain.
The reserved model name `__proto__`, including surrounding whitespace, is
rejected for changes because the source GET cannot expose its current chain.
The client previews the selected model's runtime chain and checks it again before
sending a confirmed change. Another server client can still race that read.

The server updates its in-memory chain before attempting persistence and can
silently ignore a persistence failure. Its GET reads that same memory. For this
reason, both a normal HTTP success and a lost reply leave the client's mutation
outcome **unknown**. A subsequent GET can confirm the runtime value, but cannot
prove it was saved or will survive restart. Direct backing-store changes or
another process's writes may also be invisible to that map. The client sends
one confirmed attempt and never automatically replays it. This qualification
covers conservative invocation, not proof of durable completion.
An initial database load can also fail silently and cache an empty runtime map.
An apparently absent chain therefore does not establish persisted absence; that
visibility limit is shown in the confirmation before a change.

## Work with routing groups

Search for `/api/combos` to inspect stored groups, model candidates, builder
options, and metrics. A combo is a named group of models and routing rules.

Combo creation, updates, deletion, duplication, reordering, and tests are still
awaiting qualification. That work must bind available routing dependencies and
describe effects that upstream cannot expose. Combo tests also send charged
provider requests, so their selected routing targets need a qualified preview.

Duplicate and test previews bind a selected auto group's materialized response,
including exposed model weights, before confirmation and again before dispatch.
A changed response invalidates the preview. Stored non-auto test names remain
bound through the complete stored-group read, not an invalid auto-group lookup.
This does not expose every capability input used internally by duplication or
qualify charged provider tests; those operations remain unavailable.

Metrics reset is available. Supply the `combo` query value to reset a named
combo, or omit it to reset all metrics. The preview binds the selected scope and
exposed metrics; an observed change before apply requires a new preview. Upstream
can omit counters from GET, including bypass-only counters and some map entries.
Those hidden counters are also reset within the confirmed scope. Their omission
does not prevent use, and the preview explains the visibility limit.

Resetting all metrics also stops upstream's periodic metrics cleanup timer until
the module reloads. Inspect that consequence before confirming. A normal success
reply or a lost response leaves the reset outcome unknown; the client makes one
confirmed attempt and does not automatically retry it.

Model-visible results omit configured private diagnostic fields while retaining
typed token limits and reasoning settings. Target checks use the original private
state, so hiding a field from the preview does not hide its changes from the plan.

## Route model patterns to combos

Search for `/api/model-combo-mappings` to list mappings, inspect one mapping,
or create, update, and delete a mapping. Each mapping connects a model-name
pattern to a stored combo, with a priority and an enabled flag.

The server trims a pattern when creating a mapping, after validating the raw
input. A whitespace-only create therefore stores an empty pattern; reads retain
that value. Updates preserve the pattern exactly as supplied. A partial update
retains fields you leave out. The client checks the selected mapping before
writing. Creation checks a complete collection response before deciding which
rows already exist. A lost write response stays unknown and is never replayed.
External writers can still race between the check and write because these routes
provide no atomic conditional update.

## Inspect capability overrides

Search for `/api/model-capability-overrides` to inspect the server's overrides.
Changing or deleting overrides remains blocked while the server's mutable model
prefix and alias resolution cannot be fully bound to a preview. These overrides
do not replace live discovery as the authority for runnable models.

## Configure one provider

Search for `interception-rules` or `param-filters` to inspect a provider's
interception rules or parameter filters. Each family supports reading, replacing,
and deleting that provider's configuration. An absent interception configuration
reads as an empty object; absent parameter filters use empty allow/block lists
and disabled automatic learning.

For interception rules, use the provider ID without leading or trailing
whitespace. Both configuration families reject the reserved provider ID
`__proto__`: the server can store it but cannot return its current state, so the
client cannot safely preview a change. Parameter-filter IDs otherwise retain
the server's exact spelling, including whitespace.

A replacement supplies the complete configuration rather than merging it with
the current value. Inspect the preview carefully, including model-specific
rules. Target checks include private fields hidden from the displayed preview.
Deleting the configuration restores the server's default read result. A lost
write response stays unknown. For deletes, a read cannot distinguish a deleted
row from a stored empty configuration; configuration reads can also use the
server's cached state. The client never repeats an uncertain write automatically.
These operations share the same confirmation and client write queue as other
administration changes.

Preflight detects changes visible through that server process's configuration
API. Upstream caches these values and invalidates its cache through its own
write functions. Direct database changes or writes through another process can
remain invisible to the read. This client cannot prevent those unseen changes
from being overwritten, nor lock external writers between a read and a write.
A received, validated success response acknowledges the source's database write;
a matching cached read alone does not prove that write completed.

## Review changes before applying

Choose an operation and provide its required inputs in the interactive
administration flow. Inspect the target, operation, redacted observed state, change preview, and any
source visibility limits. Approve only the change you intend. Secret-bearing inputs belong in the human
interface, not a model conversation. Server permissions still apply after client
confirmation.

A plan binds its inputs, endpoint, credential identity, and observed target state.
Expired plans and changed credentials or targets require a new preview. The
client checks the target again before dispatch. Where the server has no atomic
conditional write, an external administrator can still change it between that
check and the write. For provider cc-alias updates, the preview and apply check
only the selected provider or model override, so unrelated aliases do not stale
the plan. The client serializes its own mutation plans through preflight,
dispatch, and outcome reconciliation, but this cannot lock another server
client or make the upstream PUT atomic.

If the response is lost, the result can remain unknown even when the server
performed the change. Inspect the current target and reconcile the outcome before
creating another plan. Repeating the request can duplicate a successful change.
For cc-alias updates, a lost reply stays unknown; the client never replays the
PUT or turns a matching later value into proof of that write. The upstream route has no compare-and-set, so an external
writer can still race after the preflight read and before the PUT reaches the
server.

## End an administration session

When an OMP session restarts with administration enabled, the client reloads the
active endpoint and resolves available credentials for the new session. Previous
plans cannot be reused. Credentials held only in the old session may need to be
entered again.

Use `/omniroute-admin disable` when you finish. Keep runtime, metadata, and management
credentials separate. Rotate a compromised credential on the server, replace it
through the owning credential flow, and create fresh plans. See
[troubleshooting](troubleshooting.md) for connection and credential recovery.
