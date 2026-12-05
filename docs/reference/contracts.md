# Contracts and qualification

OmniRoute source establishes what its handlers do. OpenAPI descriptions help with
schemas, but they do not override actual source behavior. A route inventory entry
is not permission to call that route.

## Reproduce the source inventory

Use the pinned toolchain and immutable source receipt:

```sh
bun run prepare:upstream
bun run scripts/acquire-route-corpus.ts --check
bun run verify:contracts
```

Source preparation verifies the official archive checksum before extraction.
Without `qualification_source`, the collector checks captured source files and
framework authorization context against that archive. A configured signed
derivation selects the separately reconstructed effective tree; the collector
authenticates its complete receipt before consuming files. The content-addressed
store shares repeated import closures and provenance records; readers verify
each record digest and the expanded manifest digest.

The candidate source pin is OmniRoute v3.8.54 at commit
`1c880c5c95b3f0240d5e4c6c8f0947ec46b5d25e`. The release source asset remains
the immutable base. The configured startup derivation is separate provenance,
not a replacement release commit. A refreshed source inventory does not itself
qualify operations or make earlier receipts current. The 3.8.54 source inventory
contains 1,326 operations across 819 route files. The collector matched 1,070
operations to the upstream OpenAPI document. For current qualification counts
and source-justified exclusions by route family, see the
[generated operation inventory](generated.md#operation-inventory).

The Linux x64 release image lists all 819 source route files in its compiled
Next.js app manifest. Its one additional entry serves the generated web app
manifest at `/manifest.webmanifest`. Route presence establishes that the handler
was packaged. Operation tests establish authorization, effects and returned data.

Literal `Response` constructors can contribute status and media evidence through
returned local helpers with unambiguous literal arguments. Mutable bindings,
spread arguments and unresolved response bodies do not establish content.
Method-specific conditions are resolved only from unchanged literal bindings.
HEAD response variants may explicitly mark `body: "empty"` when complete
source-return evidence establishes it. Media and advertised headers remain
separate from entity presence. The qualified HEAD transport does not read an
entity or interpret advertised Content-Length as bytes to download.

For private repair research only, source preparation accepts the explicit
`--derivation-record PATH --repair-repository PATH --derived-output PATH` options
together. The private record and repair repository are required. Preparation
checks the official archive and base identity, repair commit parent and changed
files, and input and output digests before creating a separate derived tree.
Signature evidence is recorded as prior independent verification; preparation
does not verify the signature again. The default official source remains unchanged,
and a derived startup result cannot qualify the official source.

The candidate startup repair capsule lives under
`provenance/derivations/omniroute-3.8.54-startup/`. Its owner-signed manifest
retains the official release identity and records exactly three regular payloads,
their before/after hashes, and the signed repair commit. The payloads were extracted
from the verified repair commit, not a working tree. The detached manifest signature
is verified against `.github/crux-experts-release-signing-key.asc` and the full pinned
owner fingerprint. CI verifies the capsule and exact archive/before/after bytes;
historical Git-tree linkage is an owner-signed attestation, not an independently
fetched Git history. This is a qualification-source derivation, not an official
OmniRoute release or a server deployment.

Portable preparation rejects undeclared payloads, unsafe paths, links, executable
or special files, and mismatched bytes before exposing a separate effective tree.
The official extraction is never patched. Existing output is reusable only when
its complete sorted path/digest receipt, effective-tree digest, signed derivation,
and official archive agree; extra, missing, or modified files fail closed.

`provenance/upstreams.json` selects the capsule through the closed optional
`qualification_source` record. Missing or malformed configured inputs are errors,
never a fallback to official bytes. Default preparation materializes only the
managed `upstream/derived-<manifest-sha256>` location. The adjacent receipt records
every relative regular-file path and SHA-256; its canonical sorted-file digest
is carried separately as `effectiveTreeSha256`. `sourceDerivation` binds the
manifest path and digest into route, operation, test-observation, runtime
eligibility, and release comparisons. Changed imported core bytes invalidate
receipts even if handler text is unchanged.

All previously active official-source observations are retained unchanged in
eligibility history during this cutover. They do not authorize derived-source
operations. Actual affected producers must execute again before any operation
is re-enabled; an empty active collection is not release acceptance.

Database-initialization-dependent handlers also bind a shared cold/warm lifecycle
prerequisite. The existing isolated producer executes the four signed startup
regressions, then starts separate processes that initialize the real database,
persist a settings marker, close it, and observe that marker after restart.
The exported research artifact is not an operation receipt. Its exact producer
inputs, approved runtime/dependencies, derived source, migrations, worker build,
isolation, and ordered observations must match independent recomputation before
an operation can join `lifecycleEvidence`. Runtime eligibility compares the resulting
`lifecycleSha256`; missing, stale, or official-only evidence cannot enable a
derived database-dependent operation. Shared recomputation is cached only under
the complete verified input-byte digest and checked for drift before reuse.

The lifecycle entry runs as native source modules with the approved `tsx/esm`
loader; only the health worker uses the production esbuild recipe. Bundling the
whole lifecycle entry can transform a static ESM cycle into mutually awaiting
initializers, so that transformed entry is not accepted as source behavior.
Cold execution also observes a harmless CLI-version setting through its actual
runtime getter after `updateSettings`; both phases reject runtime reload failures.

Native family observation staging also includes the upstream-locked
`bottleneck@2.19.5` rate limiter with exact archive integrity. It has no runtime
dependencies and runs only inside the existing isolated test environment; this
does not add a client dependency, Redis service, lifecycle script, or host install.
The native family graph additionally binds the exact upstream-locked MCP, provider,
validation, compression, and browser-library import closure in the test manifest.
The isolated staging does not download browser binaries or models, execute package
lifecycle scripts, or grant external networking. Locked Hono dependencies carry
disclosed routing/request-handling advisories; this isolated research allowance
is not approval to deploy them or a production dependency-security claim. Native
key creation uses a fixture-only secret, never inherited production credentials.

Hosted ingress and lifecycle stages retain their outputs independently. A failed
lifecycle exports only its cold/warm phase, fixed diagnostic categories, the last
allowlisted await checkpoint, and recognized public module identities. Raw
database contents and private process logs are never exported. A successful ingress run does not
stand in for the failed lifecycle prerequisite.

The closure also includes numbered SQL migrations discovered at runtime by the
pinned database migration runner. They are opaque source bytes, verified against
the same archive and included in the route and framework digests. External
migration directories need separate evidence.

The earlier pinned 3.8.52 OpenAPI document has an unquoted comma in the `news` description
for `GET /api/system/version`. The generator records this discrepancy and repairs
only that annotation when the exact source commit, document digest, location, and
malformed value match. It infers no response type or runtime behavior from the typo.
Other unsupported schema keywords still fail verification.

The pinned v3.8.53 `GET /api/system/version` remains unqualified. With update
notifications enabled, its handler fetches the external news feed and calls
`response.json()` without a response-size limit, timeout, or request cancellation
signal. Client-side response limits and timeouts do not bound that server-side
fetch and parsing. The separate version-metadata lookup has its own bounded HTTP
reader and timeout, but can also invoke npm; it does not bound the news fetch.
Disabling notifications in an isolated fixture is not proof of the normal
production path. The handler also inspects update configuration and can execute
runtime probes depending on deployment mode. Its current version comes from the
pinned package version through `APP_CONFIG`, not from a version-manager query.
Source inspection alone does not establish the handler's HTTP error responses or
its complete ingress authorization behavior.

## Qualify behavior independently

Implement the operation contract, strict input checks, authorization domain,
response projection, and reconciliation in their existing owners. Exercise the
actual pinned upstream handler or an independently reviewed source-derived oracle.
A server fixture that calls the client's own validator or normalizer can test
integration, but cannot independently establish that the client matches upstream.
Expected outcomes must not be generated by the client helper under test.

Cover permission failures, invalid input, secret-safe output, and the relevant
mutation lifecycle. Mutation cases include cancellation, expired approval, competing
plans, target changes, credential rotation, duplicate application, and lost responses.
An external writer can race a target reread when the server lacks conditional writes;
document that limit rather than treating the reread as an atomic lock.

Tests write raw observations under ignored task state. Only sanitized, reviewed
reference evidence belongs in `provenance/qualification/`, named by its canonical
content digest. Active eligibility records bind the exact handler, import closure,
framework context, contract, test source closure, and observed result. A changed
source, test, contract, or outcome invalidates the previous qualification.
Each producer records a required case as complete only after every assertion
establishing that case has passed. Cleanup hooks can run after a failed test;
an early completion mark must not authorize a receipt for an unfinished proof.

The compression settings reads require separate native and HTTP evidence.
The settings projection exposes only validated modes, token and cache limits,
system-prompt preservation, the ultra engine and prewarm flag, and the nested
aggressive per-message token limit. Custom identifiers and patterns are omitted.
Their source uses dashboard sessions or management-scoped API keys; the handler
rejects OMA access tokens even when the central proxy accepts their read scope.
Cold reads can initialize storage, seed a default combo, cache settings, and request
optional SLM prewarming. The HTTP fixture records that request at a non-executing
boundary; it does not prove that a model warmed. Telemetry returns the same zero
summary for an empty store and a storage failure, so its projected availability is
unknown. These operations require both evidence inputs and a fresh replay matching the
qualification workflow.

The local gamification read candidates cover anomalies, badge definitions,
earned badges, aggregate level, and leaderboard counts. Their projections omit
key identifiers and display names. Cold database initialization is a lifecycle
operation; the first badge read also seeds built-in definitions. Confirmation
is required, automatic retry is disabled, and an interrupted response remains
unknown. Native storage faults propagate from the source handlers; no HTTP
error-body or deployment guarantee follows from that observation. These
candidates remain held until source-bound native and stock-image receipts and
the final combined qualification replay are accepted. The private candidate builder
binds each direct result to those receipts; fresh qualification replays both native
lanes and the isolated image observation for the complete five-operation group.

The memory, Qdrant and quota-store settings reads are held candidates. Their
projections expose only enabled or configured flags; for Qdrant, `configured`
means that an API key is present. Hostnames, credentials, connection strings
and backend configuration are omitted. Cold initialization requires
confirmation, and an interrupted result stays unknown without automatic retry.
Their qualification requires separately bound native, controlled-fault and
offline image observations plus fresh replay of the complete three-route group.
The source handlers can expose fault details upstream; the client transport
discards error bodies. The candidate remains held until combined acceptance.

Key-template reads remain candidates pending the final qualification replay.
Retained cold and warm native observations and an isolated official-image run
cover the list, item and policy preview. A policy preview takes a deferred database snapshot and
can report source warnings, unreadable settings, and unresolved references.
The projection retains reviewed policy configuration, warning codes, reference
issue codes and revisions while omitting free-form descriptions and messages.
Policy strings are bounded and recognizable credential forms and unsafe
path-like values are rejected.

Template creation, revision-checked update and deletion remain held. Their
source commits the change before requesting a backup; the backup helper may
skip or fail and performs its copy asynchronously. A successful response does
not prove that a backup completed. Audit is best effort. A lost response is not
a reason to repeat a write, and a stale revision must be re-read and reviewed.
The candidate permits explicit-policy creation and revision-checked name updates only;
creation from a key and deletion remain unavailable without a safe target preflight.
A missing acknowledgement remains unknown and is never retried automatically.
In a disposable SQLite fixture, failures injected after an insert and a
revision-checked update caused the source transaction to roll back. A separate
connection saw the previous committed rows throughout, and the client kept the
500 response unknown without retrying. This does not establish HTTP or storage
failure behavior in the stock image.
The candidate observation compares acknowledged creates, revision updates, conflicts
and deletes with a separate item read; it returns only an observation status and
does not settle a lost response or prove audit or backup completion. The isolated
official-image profile remains research evidence until a final-source replay.

The test fingerprint includes the complete `package.json` and available Bun
lockfiles, as well as the local import closure. Version and tested-host metadata
changes therefore require fresh receipts even when runtime behavior is unchanged.
Subprocess and dynamic-file consumers declare additional inputs in a sibling
`<source-file>.inputs.json` file with `schemaVersion: 1` and a nonempty `files`
array. Each entry is a unique, normalized repository-relative regular-file path;
private state, dependency trees, symbolic links, and escaping paths are rejected.
The declaration and declared opaque bytes enter the same canonical closure hash as
imports. A changed Python driver or runtime manifest therefore invalidates its
consuming receipt even when the HTTP observation is unchanged. Unrelated cases
without that dependency retain their existing fingerprint.
The source-owned ingress runner uses explicit `--bwrap`, `--node`,
`--source-archive`, `--dependency-dir`, and `--output-dir` paths. Its fixture
manifests bind the exact Node executable, dependency tarballs, source archive,
selected source files, and bubblewrap package. With explicit SHA256 approval,
`--preflight-only --bwrap-stage-dir` downloads only the 56,876-byte Debian
bubblewrap 0.12.0-1~deb13u1 amd64 package, verifies its exact digest, and extracts
only the binary and copyright under `RUNNER_TEMP` in CI. Already-installed
libc6 >= 2.38, libcap2 >= 1:2.10, and libselinux1 >= 3.1~ are required; no
packages or dependencies are installed or upgraded. Without a staged `--bwrap`
or explicit helper approval, preflight fails. On disposable GitHub-hosted Linux
runners, the separate `approve_ci_apparmor` dispatch approval allows a temporary
AppArmor profile attached only to that exact staged executable path. The runner
checks the pinned binary before loading it through the existing `apparmor_parser`
with sudo, records the profile and binary digests, and removes the profile in an
always-run cleanup step. It does not disable AppArmor or change global sysctls.
Missing prerequisites or uncertain load/removal fail the job. The actual
user-systemd, cgroup v2 memory and CPU, namespace, and private loopback checks
still run before any Node, source, or dependency acquisition. Other kernel or
host policy restrictions remain failures; there is no weakened fallback.
`--stage-dir` repeats the full preflight, then stages the
explicitly approved pinned Node archive, source and manifest tarballs. The
runner separately verifies actual isolation and resource readbacks.
Qualification dispatch offers `preflight-only` and `ingress-only` modes before
the full archive and native targets; neither mode creates a qualification receipt.
These build-only inputs are excluded from the runtime npm package and its
TypeScript program. The isolated runner uses the upstream production-default
Next bundler with explicitly verified disposable source overlays and pinned
declaration extractions for the authentication read dependency closure. Original
and executed hashes are retained; the source archive is unchanged. Extracted
API-key validation, encryption/backfill, feature-flag reads, and cache resets
retain their source declarations rather than placeholder exports.
Auth/settings still use bounded fixture storage and selected disposable
`node:sqlite` queries, not native production persistence or the full application.
SSO provisioning SQL and audit writes remain unsupported; a compiled import
does not establish a successful effect or qualify those operations.

The pinned cache-metrics reset function warns and delegates to the metrics read;
it does not reset metrics. Warm fixture observations do not cover cold database
initialization, recovery, migrations, or scheduler effects. Cache metrics and the
database ping therefore remain pending until their cold lifecycle is qualified.

The separate `--real-core` research runner invokes the pinned core and settings
directly in isolated cold and warm processes, without changing the upstream source
or pre-seeding the migration ledger. In the observed cold run,
`ensureDbInitialized` opens and creates the database file before
`getDbInstance` checks freshness. Initialization then seeds migration 001 and
creates `quota_snapshots` inline; the pending migration 221 guard aborts. The
warm process was not reached, so warm behavior is unobserved. This is an upstream
cold-initialization failure, not evidence qualifying database ping or cache
metrics reset; both operations remain pending.

Successful complete ingress runs export one allowlisted `observed-outcomes.json`
with exact input hashes, approved-archive source and declaration identities,
validated executed backend-overlay hashes, isolation checks, and bounded HTTP
outcomes. Authentication flags come from the recorded responses and events;
contradictory denied-case success or usage markers prevent export.
CI uploads only that file, never scratch directories, credentials,
mount tables, events, or private logs. Missing, partial, or contradictory inputs
prevent export. This retained prerequisite is not an operation qualification
receipt; the existing per-operation producer and reviewed eligibility still gate use.

The same isolated ingress research also exercises the pinned
`GET /api/health/degradation` route and its source registry. A disposable import
in the route copy reads a private sandbox control file after a signal; it drives
the actual in-process registry, not an HTTP control endpoint or an authorization
bypass. The export binds the original and executed route hashes, the unchanged
domain hash, and the control fixture bytes. It records management denials, the
authorized empty and populated reports, exact `summary=true` behavior versus
`false` and `True`, and recovery. The hosted handler's 500 branch is unobserved.
The separate pinned-handler test injects a JSON response failure and observes
the handler's 500 response; this is not evidence of a hosted 500. Both the
source-bound handler receipt and the ingress export are required for eligibility.

The pinned `/livez` GET and HEAD source observations distinguish the exact GET
text body from HEAD's empty body while retaining its advertised content length.
GET qualification binds these observations to separately retained real Next
ingress. HEAD requires its own retained method-specific ingress and independent
handler receipt before qualification; GET evidence is not a substitute.

The isolated ingress producer records GET and HEAD `/livez` responses separately
for anonymous, invalid-bearer and session requests. Its consumer requires the
unchanged handler and proxy identities, compiled matcher exclusion, method-specific
body and cache headers, and no route-class stamp. HEAD retains advertised length
without an entity. Changed producer inputs invalidate older exports; independent
handler evidence and runtime eligibility binding still gate use.

The `/api/docs` source-only test observes the pinned static HTML response and
headers without running its scripts. The page references a mutable external
Redoc bundle; no browser, CDN availability or central ingress behavior is
established. This HTML route remains unqualified.

The agent-skills catalog, detail, and coverage candidates use source-bound handlers
and the pinned catalog against a disposable skills directory. Tests cover query and
path serialization, known and unknown IDs, coverage counts, and unchanged files.
The ingress producer requires management denials and authorized reads at each exact
path. Raw remote fetch and skill-generation writes are not qualified. Current
eligibility requires both a complete hosted run on the current shared ingress
inputs and independently produced handler receipts; copying identities onto old
observations is not evidence. External entries do not count toward coverage totals.

The five model-combo-mapping candidates use the pinned v3.8.53 collection and
item handlers with the actual SQLite repository, persistence facade, and read-cache
generation signals. Their disposable schema is assembled for the fixture; it is
not evidence that a cold application database initializes successfully. The ingress
run probes the exact five methods and paths with a management reachability control,
including anonymous and invalid-credential denial and an authorized session. This
probes shared policy, not the real mapping handlers. The current five records bind
the separately observed handler outcomes and the retained hosted ingress export.
Changing shared ingress inputs invalidates the ingress evidence and requires a new
complete run; it does not establish cold database initialization.

The five combo reads and metrics reset likewise bind independent pinned-handler
observations and a retained hosted policy export for each exact method and path.
The ingress policy responses exercise a reachability control, not those handlers.
The handler fixture uses disposable SQLite storage and configured catalog and
metrics inputs, not a successful cold application database lifecycle. Metrics
reset retains its documented visibility and uncertain-settlement limits; the
other combo mutations remain unavailable.

The model-capability-overrides read binds an independently exercised pinned
handler to the separately retained management policy ingress observation. The
handler fixture supplies disposable capability and provider data and tests prefix
ordering, UUID suppression, and authorization boundaries; it does not establish
cold application database initialization. Capability mutations remain unavailable.

The fallback-chain read binds the pinned handler and process-local fallback map
observations to a separate hosted management policy observation. Its fixture
uses a disposable storage seam. The pinned policy can swallow an initial database
load failure without retrying; an empty result does not prove durable storage is
empty. The read does not qualify fallback writes or the cold database lifecycle.

The provider read fixtures exercise pinned handlers against a disposable, already
initialized database. Their raw handler responses can contain provider URLs,
paths, icons, and arbitrary JSON custom headers. The client response projection
removes sensitive fields from public output; its private target projection is not
the raw response and, for the provider-nodes fixture's unconstrained header schema,
does not retain object header entries. These warm fixture observations do not cover
cold database initialization or migrations. Provider reads remain unqualified
until their cold database lifecycle and the other required evidence are established.

The ACP agents GET candidate executes pinned registry, manifest, route and direct
authentication logic with intercepted subprocesses and in-memory settings. It
observes version-argument rejection, cache behavior, fixed errors and a confirmed
executor invocation with an unknown outcome. Its projected response contains only
boolean agent status and aggregate counts. The operation is not a pure read: it
can update the process-local registry and launch version probes, and requires
local-only explicit enablement and human confirmation with no automatic replay.
Qualification additionally requires independently reviewed Linux ingress, database
lifecycle and signed-retained native Windows proof for both architectures. The
owned process fixture does not confine arbitrary production executables; without
all current evidence the operation remains unavailable.


For `GET /api/health`, `GET /api/health/degradation`, the three agent-skills reads,
the five model-combo-mapping operations, the six qualified combo operations, the
model-capability-overrides read, and the fallback-chain read, a verified eligibility
record additionally names a retained
`provenance/qualification/ingress-<sha256>.json` export and its SHA-256 over the
exact file bytes. The generator checks the pinned source archive, proxy and
extracted declaration identities, and the runner's recomputed disposable overlay
identities, as well as declared runner input bytes, runtime, isolation, and the
public HTTP observations before putting the ingress digest in the generated
qualification. For degradation it also checks the exact management denial,
authorized report, summary, recovery and unobserved hosted-failure fields.
The handler observation remains a separate receipt; neither it nor the
research-only ingress export alone qualifies the operation. Missing, mismatched,
or stale ingress evidence fails closed.
The runtime compares the recorded ingress digest with the generated qualification;
it does not independently re-run the ingress experiment.

The public liveness observation additionally checks the timestamp against its
request window, drain error envelope and retry header, request/correlation ID
relationship, recovery, and configured versus unlisted CORS origins. Public
authentication includes separate anonymous observations with the bypass at its
source default and disabled. It does not imply that proxy cache warmup or IP
filtering avoids storage. The IP-filter observation requires the configuration
read and forwarded-address rejection and recovery, with request ID and CORS
evidence. It covers an unstamped, unknown peer; it does not prove authenticated
socket-peer stamping or proxy trust. Changed runner inputs require a new isolated
build and HTTP observation before acceptance.

Canonical API response metadata includes source-witnessed pipeline draining and
IP-filter rejection branches before route policy evaluation. This does not
qualify an operation or prove exclusive response shapes: another applicable
policy or handler may return the same status with a different body or headers.
HEAD, OPTIONS, dynamic paths, and rewritten aliases need their own method/path
proof rather than inferred JSON outcomes.

Failed isolated runs retain only `failure.json`: an allowlisted stage and error
class, exit code or signal, and source/runtime/tracked-input digests. CI uploads
that exact file when present, never the private compiler or HTTP logs.


After the final manifest edits, rerun every suite named by the active eligibility
records. Compare each fresh observation and source binding with its reviewed
reference before updating any receipt. An unchanged observation may be rebound
to the current test fingerprint in a new content-addressed record; retain the
old record and review any behavioral difference separately. Update eligibility
references before running the checks below. When rebuilding the inventory, use
`bun scripts/verify-contracts.ts --update` in place of `bun run verify:contracts`.
That command generates the inventory once, checks its source, descriptors and
operation counts, then atomically replaces `contracts/operations.json`. On an
unchanged checkout, the default command compares the file with fresh output.

After tests run, compare fresh observations and check deterministic output:

```sh
bun run verify:qualification
bun run scripts/acquire-route-corpus.ts --check
bun run verify:contracts
bun run docs:check
```

The raw agent-skill handler also has a disposable-filesystem check for its
Markdown body, cache/source headers, missing catalog ID, and sanitized handler
errors. The direct invalid-parameter checks are not HTTP ingress evidence.
GitHub fallback fetching and its upstream-failure response remain unobserved;
this check does not qualify `GET /api/agent-skills/{id}/raw` or change its
runtime availability.

Active qualification is being rebuilt for the current source and mutation-safety
contract. Earlier evidence for fallback chain mutations, capability override
mutations, provider aliases, and provider configuration is historical; it cannot
authorize the new candidate. Source-backed fixture checks do not by themselves restore eligibility
or prove clean framework ingress. Combo metrics retain the pinned source's separate
fallback-request count and skips-per-request fields. Held mutations still require
their available dependency reads and independent effect evidence. The
[generated inventory](generated.md#operation-inventory) owns the current counts.

Combo mutation preflight reads the complete collection with both pagination keys
omitted, checks its row count and unique identities, and rejects oversized or
incomplete responses before selecting targets. Duplicate and probe plans also
bind the exposed auto-combo and provider catalogs. These reads detect observable
drift; they do not lock external writers or expose cloud settings, key grants,
proxy assignments, or all provider state. Mutations retain unknown settlement
where hidden effects cannot be independently observed. The loopback probe fixture
does not qualify a real charged provider request or restore active eligibility.

Portable combo import uses a separate exact `import-preflight` view of the bounded
complete collection. It hashes each raw private row before public projection, so
hidden-state, passthrough configuration, and otherwise undisplayed field changes
invalidate confirmation without disclosing those fields in the preview. The
view is valid only for the import mutation and its collection read. It is not
proof of key-grant or proxy cleanup; those independent reads and effect
observations remain necessary before import eligibility can be restored.

Pinned-source checks show that selected and default auto-combo GET responses do
not include the capability resolution used by duplicate POST. Changing model
capabilities can change the duplicate's normalized weights without changing
either GET response. These reads therefore do not establish capability-resolved
duplicate-target equivalence; duplicate qualification must not rely on that
assumption.

The ingress producer records 39 exact family method/path cases across combos,
capability overrides, fallback chains, provider connections, provider nodes,
provider configuration, aliases, and supporting key/model/proxy reads. Each
uses a management reachability control instead of the route body. The export's
`familyPolicy` records anonymous and invalid-token denial, an authorized session,
and read/write/admin token outcomes for each exact method and path. Provider
connection mutations require admin scope; provider-node mutations require write
scope. A read token or sibling route never certifies a mutation's authorization.

These controls bind original route and policy digests, not handler semantics or
durable effects. The existing native cold/warm runner also exercises source
provider and combo handlers and stores against the initialized real database.
Its allowlisted family exports remain research observations, separate from both
ingress and operation-specific executor safety receipts. Direct handler execution
disables authentication only in the disposable database; it cannot establish
production authorization. Shared producer changes invalidate every receipt bound
to their previous input bytes. No family observation alone restores eligibility.

Approval-state checks and outcome reconciliation have separate responsibilities.
Read and bind the relevant target state that upstream exposes, even when a
later read cannot prove whether a lost-response mutation completed. An upstream
visibility limit alone must not prevent a supported operation. Record that
limit in the source-bound contract and show it alongside the operation's exact
scope and observed state in the confirmation. This does not excuse an unfinished
client read, a failed available read, or omitted observable routing dependencies.
A missing target row cannot prove that all dependent cleanup succeeded.

The pinned proxy-assignment store maps a missing table to an empty successful
read. A complete `items`/`total` response proves response coverage, not that the
underlying table exists. Bind the observable assignment rows and disclose this
source visibility limit; never present an empty result as independent proof of
store health or complete cleanup, and retain unknown settlement when necessary.

The pinned settings GET is not universally side-effect-free: with an initial
password configured and onboarding incomplete, its store reader persists
`setupComplete` and `requireLogin`. Do not silently use it as an automatic cloud
state preflight or relabel it as a read in a synthetic descriptor. The source
fixture records those initialization effects; dependent mutations remain held
until a source-correct observation path is available.

For example, a metrics reset can cover all counters for the selected combo even
when upstream omits some counter values from its GET response. Read and bind the
exposed metrics, disclose that hidden counters are also cleared, and retain an
unknown outcome when complete success cannot be established. A reset of all
metrics also stops upstream's periodic cleanup timer until the module reloads;
that consequence belongs in its confirmation. Neither a partial observation nor
a successful HTTP response should be presented as proof of complete state.

The migration also distinguishes a response that proves complete success from
one that requires verified postconditions or leaves an unknown outcome. A
dispatched error can follow partial writes. Neither an HTTP success status nor
a server error alone establishes the complete result of a cascading operation.
Unknown outcomes must never trigger an automatic replay.

The version 3 contract binds these decisions in `mutationSafety`. Its `preflight`
contains named observations, an evidenced reason that target reads do not apply,
or an explicit unavailable dependency. Its `reconciliation` either names all
required postconditions or declares an unknown outcome. `settlement` lists only
response statuses independently proven to acknowledge every required effect.
Legacy contracts cannot authorize mutations. Pagination without a verified
complete-read contract remains blocked; a partial page cannot prove absence.

For the source-qualified mapping collection read, `unpaginated-list` requires
omitted pagination inputs, a raw row count matching the source's total, unique
identities, and bounded response size before selecting a target. It does not
implement page traversal. Incomplete, duplicate, oversized, or paginated results
cannot be used to approve a mutation or establish absence.

Key and proxy source fixtures use the same executor and version 3 safety contract.
Key output is limited to identifiers and effective combo grants; schema-declared
noncredential policy fields remain private confirmation inputs. Creation never
publishes its one-time raw key through that projection. Key deletion also affects
operator-only budget and cost history, so management-key observations cannot prove
those dependent records were absent or removed; settlement remains unknown.

Proxy preflight binds source-visible registry and assignment state separately from
public output. Exact source-qualified unpaginated reads require empty collection
queries, matching totals and unique identities, including finite numeric assignment
IDs. A delete-specific read injects `whereUsed=1` only for its closed source view.
Masked credentials and unexposed rotation cursors remain visibility limits, not
claims of complete cleanup. These synthetic fixture authorities are not release
receipts and do not remove any operation's qualification hold.

Provider parameter-filter mutations can select the reserved `__global__` row.
Its auto-learning policy affects all providers, not only the path's apparent
provider identifier. Confirmations disclose this scope; selected-row preflight
rechecks the global row before dispatch. Independent source-handler cases exercise
the downstream recovery branch for two providers, global-row drift, and lost
responses without replay. This reread is not an atomic lock against other writers.

An empty active eligibility list is a valid fail-closed development state. It does
not satisfy release acceptance. Historical qualification is retained separately
when a new source release invalidates its bindings.

## Release acceptance

Every applicable operation needs qualification. A source-justified exception needs
its source evidence and reason; unfinished work is not an exception. Each of the
eight native OMP targets must also test the same final package archive. See the
[release guide](release.md) for receipt and publication requirements.

The local usage summary, banked-reset history and new-model inbox each need
three kinds of evidence. The direct tests bind the operation to its original
handler. Native SQLite tests record cold and warm behavior, storage errors
and recovery. HTTP tests exercise real credentials and compare the returned
values with those observed in SQLite. A storage error can produce the same
empty history as a successful read.

The image verifier binds the OCI index, platform manifest and registry
provenance to the upstream revision. The controller records the running
image, isolation settings and test input hashes. The HTTP probe checks that
a model appears in the inbox and compares row counts across its final three
session reads. The fault test injects a storage error into the native
handlers. Registration and a fresh replay of the reviewed producer remain
required before enabling these operations.

Provider inference is a separate execution surface from the admin registry. A
qualified provider operation carries its closed route mapping and a dedicated
`executionSha256` receipt; it has no admin adapter. The generator and release
gate require the operation-specific provider evidence, including its source,
runtime, native and stock observations, before accepting that coverage. The
registered mapping binds method, source and request paths, protocol, and route
selector; an unknown or altered mapping is rejected. Provider retry limits describe
the inference client and do not change the admin executor's retry limits. Existing
unqualified routes remain held until their own fresh evidence is validated.

Fresh evaluation, database-inventory, and key-group qualification stages the native
and induced-failure inputs independently. Their producers may run on two disjoint
physical-core lanes when CPU topology and memory headroom qualify; otherwise they
run serially. Both captured receipts and observations must match before the stock
image replay runs. Each producer retains its original timeout.
