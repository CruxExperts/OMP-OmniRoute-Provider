# OMP 19.4.4, OMP 19.4.3 and OmniRoute 3.8.54 release qualification

The release candidate is 1.1.0. Publish to GitHub when every applicable backend operation and all eight native targets pass for the exact archive. The [contract procedure](contracts.md) defines the evidence for individual operations. The [release procedure](release.md) defines archive and publication checks.

## Current source and verified behavior

The signed 3.8.54 source yields 1,326 operations across 819 route files.
The [operation inventory](generated.md#operation-inventory) reports current
coverage. The first verified group covered both methods on `/livez`, health,
degradation and both well-known agent discovery cards. Only the cards' reported
gateway version changed from the previous handler observations in that group.

The [isolated ingress export](../../provenance/qualification/ingress-ab2448f7c2f829c19c6a22acd46c7765fc3550cc7595ee600af4403bdfc18299.json)
records anonymous and credentialed requests and normal and draining OPTIONS
preflights. The [database lifecycle export](../../provenance/qualification/core-lifecycle-b9e1da537c3240c529af3eab125d76d2b58772985e241e15bfc7fd0c40646559.json)
records cold and warm SQLite behavior. Each enabled database-backed operation
must also match its handler and any additional effect evidence. Windows ACP
requires its own native receipt. Package acceptance requires the final archive
on all eight targets.

### Qualification checkpoints

| Revision | Verified result |
| --- | --- |
| `384157e` | Native Windows x64 and ARM64 passed the owned ACP fixture in [run 47315672853](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47315672853). |
| `78f14ec` | The production contract and freshness checks accepted 56 operations against OmniRoute 3.8.54, including ACP discovery. |
| `64a57ae` | The client suite passed 736 tests with five platform skips. OMP 19.4.3 on Linux x64 glibc installed and exercised the archive with SHA-256 `f74d0a4294d9ffc180352deee4cefd27a7cbdc4407c86822f8f016224f93a3a2`. |
| `922c286` | [Native Windows ACP](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47411319682) passed on x64 and ARM64. |
| `8eda86a` | The existing 56 operation outcomes matched fresh observations. GET and HEAD on `/healthz` passed direct handler and independent isolated HTTP checks for all three controlled lifecycle states. |
| `55d26d8` | Production qualification accepted 58 operations, including both methods on `/healthz`. |
| `6595694` | Both Windows architectures passed the [native ACP test](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47417572389) with the OMP 19.4.4 qualification inputs. |
| `2dd1b1c` | Both readiness methods passed direct, independent HTTP and full inventory verification. |
| `dda112c` | Both [Windows ACP jobs](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47428075946) passed with the preflight and pricing changes. |
| `6a9eef3` | Fresh contract replay accepted 207 operations. The full client suite passed 808 tests with five platform skips, and all four walkthrough tests passed. |

At `dac9a2b`, the package job passed 865 tests, skipped five and verified
218 backend operations. OMP 19.4.4 and 19.4.3 both passed on Linux glibc
and musl, macOS and Windows, each on x64 and ARM64. The aggregate receipt
bound all 16 native smoke outputs to the package with SHA-256
`abe86de6a322e39549470c9b7cfa63ab8f30c552eab6e1c62d7bfc2ccfec7375`.
That is the same package tested against the shipped gateway below. The
release gate still requires qualification of the remaining backend operations.
[Eight-platform qualification run](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47478427508)

The provider-validation change in `64a57ae` changed the test inputs for
all 56 operations through a shared import. The fresh observations matched
their recorded behavior. Acceptance for a later revision requires refreshed
input hashes and a native ACP run covering its signed source.

At the 221-operation checkpoint, fresh backend qualification reproduced
all reviewed results.

At signed checkpoint `f960d14`, the contract validator and full fresh backend
replay accepted 240 operations. That inventory recorded 18 source-justified
exclusions and 1,068 operations awaiting qualification. It combined the
221 previously qualified operations with six SQLite
reads, five gamification reads, three settings reads and five key-template
operations. Its 240 direct observations bind to individual test inputs.
Two source-binding tests originally assumed that a read must stay
unqualified. After correcting those assertions, both files passed and the
other 44 files retained the input hashes from their completed run. The
240-operation checkpoint also has a passing [native Windows ACP run on x64 and
ARM64](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47498120043).
Use the generated inventory for current eligibility and the final archive
receipt for platform coverage.

The contract verifier accepted 251 operations, with 18 source-justified
exclusions and 1,057 operations awaiting qualification. The eleven additions
cover catalog and settings operations. The local OMP
settings read reports detection and keeps runnability unknown. The pricing
and provider-model reads return bounded identifiers. Three model HEAD methods
return status and headers without a body. Five specialty catalogs list
embedding, multimodal embedding, image, music and video generation models.
These checks cover discovery. Inference has its own request and streaming tests.

On signed source `2186ceb`, 311 tests passed across 50 files in 10 minutes
18 seconds. The two Windows-only tests were skipped on Linux. Both native
Windows architectures passed the process checks in [run 47508912395](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47508912395).
The five key-template operations also retain a source-bound receipt for the
create and patch rollback checks. Fresh grouped backend replays also passed
for all eleven new operations. Run the full backend verifier on the final
release candidate.

The next combined run exercised twelve CLI settings reads and combo export
alongside the 251 previously accepted operations. On signed source `de3eaf2`,
324 tests passed across 53 files in 10 minutes 40 seconds. Linux skipped two
Windows-only cases. The native process checks passed on [Windows x64 and
ARM64](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47514961173).
The contract verifier accepted 264 operations, with 18 source-justified
exclusions and 1,044 operations awaiting qualification.
Fresh backend verification exercised all thirteen new operations with the
pinned 3.8.54 fixtures. The CLI probes used inert executables and disposable
settings. Combo export checked the projected model selections, filtered
private fields and recovery from a storage fault.

The three operations added between the eight-platform run and the
221-operation checkpoint were GET requests to
`/api/usage/local-summary`, `/api/settings/banked-reset-auto/history` and
`/api/models/new`. On the published 3.8.54 image, all three returned 401
without credentials, 403 for an unscoped key and 200 for the seeded reads
using the management session. The read checks preserved the final row counts.
The [image observations](../../provenance/qualification/usage-image-result-90153f08f1eebfa2593ceaebd1550e734c1bb8679a9b7e2c07abe390c6e7648f.json)
record the individual results. Both Windows architectures passed the ACP
fixture for the new test source in [run 47486177094](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47486177094).

The inventory also includes 142 source-bound proxy preflights and the
default pricing table.

After the hosted image setup changed, one fresh proxy run reproduced the
results for all 142 preflight operations. The seven other HTTP groups also
matched their reviewed observations. In the shared backend HTTP capture,
only the workflow digest and two measured health timestamps changed. The
health and ping validators accepted the new timestamps. These captures are
inputs to the next combined qualification run.

The [preflight observations](../../provenance/qualification/ingress-ad19bcf8fb7d0cfff7a6e4c96a65bddedd9bc9a22c4c4930b798133eb09ca63a.json)
cover each concrete path with six requests, including allowed and blocked
origins, invalid credentials and shutdown. The proxy answered before the
route handler ran. An unknown path can also return 204, so each operation
has an independent binding to the actual method and route in the signed source.
The [pricing observations](../../provenance/qualification/ingress-02d9acb0c3a9668681f65b8be7ab374c9a8a96d1869956f6e317fb94475d77b9.json)
cover anonymous, invalid-credential and authorized requests. The client
returns pricing fields for the providers and models in the pinned table.

Four settings reads cover auto-disable accounts, combo defaults, system
prompt and payload rules. Each returned 401 anonymously, 403 with invalid
credentials and 200 with authorized access in the HTTP fixture. Cold route
imports initialized SQLite before the handler ran. The client requires
confirmation for that effect and returns only counts for payload rules.
[HTTP observations](../../provenance/qualification/ingress-9b30bd64aadb700858115b5976190f338b8f21eb2858ff8d5264f1fc5824fabf.json) and
[cold and warm database observations](../../provenance/qualification/settings-read-native-ebe4795a104c6567070a46d4584329db93701ca44ad228a47f9a18e7c4b91b11.json).

Three compression settings reads expose bounded configuration, accessibility and
run telemetry. Their separate [HTTP observations](../../provenance/qualification/ingress-2a9fe1e1400c56d6b6795fd486c35599fe39f4ed59e8208ad7b92218fc4afd35.json)
and [cold and warm native observations](../../provenance/qualification/compression-config-native-d6ada3ecbff671c8f9c1504286972ba26ee1d4a94f634de6d67a1f72ea6e9af1.json)
cover authorization and initialization. The fixture records a prewarming request
without executing it; telemetry cannot distinguish an empty store from a failure.

The thinking-budget read now returns its three reviewed fields. The five
management settings reads cover task routing, background degradation, CLI
versions, IP filtering and service tiers. They require confirmation for
cold database initialization. Their response projections expose only the
reviewed fields. [Thinking-budget HTTP cases](../../provenance/qualification/ingress-c6696cac9c74c2645618d6fb90c65fe68ad72f4dd6cd99941e06da3517cb82ef.json), [management HTTP cases](../../provenance/qualification/ingress-5a0f13f404207ec1e8d347d96d6a6198c599bc0eb128891f4651eb628029bb04.json) and [management database effects](../../provenance/qualification/management-read-native-643b61733ce7fd2ff7fe2deed3290ecbf1b2abfa241c2e4be895baea5255e368.json).

The two stored-usage reads return numeric run summaries and model-latency
statistics. The fixtures checked authorization, validation, empty and seeded
data, query limits, and the exclusion of private names from model-visible
output. [Stored-usage HTTP cases](../../provenance/qualification/ingress-8818130b0531fc41aa6522022410eb942c55b62dea5410d5f109610868aedc50.json) and [original handlers with native SQLite](../../provenance/qualification/stored-usage-direct-native-aa428696df29db6d911bd51836f9418f1d230fd34cca4c83e9e7f9a36b586456.json).

The six forwarding methods on `/dashboard/providers/services/{name}/embed/{path}`
rehost an embedded service browser UI through a generic reverse proxy. The
upstream path, request and response belong to that service, so the proxy does
not define a fixed OmniRoute administration operation; it can forward service
API traffic as well as UI assets. A source-bound isolated proxy fixture replaces
operation qualification for these six methods. The pinned dashboard authorization
pipeline answers OPTIONS with an empty 204 at both the embed root and a nested
asset path, before authentication or service dispatch. This preflight still
requires a stock gateway observation for qualification.
Changes to the route, method exports or transitive proxy source closure require
reassessment of this disposition.

The retired POST and PUT methods on `/api/context/combos/default` return 410 after management
authorization. GET on the same route remains functional. Both Windows
architectures passed their ACP cases for the settings changes.
[Windows ACP results](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47441795054)

## Reproduce the release inputs

1. Verify the official OmniRoute 3.8.54 source archive against the release digest and tag commit. Compare its startup behavior to the signed 3.8.53 derivation. If the database probe still touches the production database path, port the existing test-only repair to the new source, test fresh database startup, and verify both the repair commit and detached manifest signatures.
2. Regenerate the handler and OpenAPI inventories. Reconcile added, removed and changed methods, import closures, framework authorization, database migrations and the signed effective source. Record the release input hashes. Inspect changed OMP and gateway functionality against the provider's discovery, setup, inference, streaming, tool continuation and administration entry points.
3. Select OMP 19.4.4 and 19.4.3 for native qualification independently of the 18.12.5 development SDK. Check the release asset names, sizes and checksums for each target. Retain regression coverage for the supported OMP 18 hosts.

On Linux x64, the stock 19.4.4 host recovered from a handshake failure
between discovery and inference. The test gateway received a single user
request. In a separate tool continuation, switching from a Gemini model
to a GLM model restored the read tool's description on the next request.
A strict Chat Completions gateway rejected reasoning fields, accepted
OMP's plain probe, and then received one plain user request. Normal
Responses inference passed. Stock discovery did not trigger the special
Responses reasoning-probe path in these tests.
[OMP 19.4.4 release notes](https://github.com/can1357/oh-my-pi/releases/tag/v19.4.4)

On Linux x64, stock OMP 19.4.4 and 19.4.3 each installed the same package built from
`dac9a2b48d8a5b6e18e7f8806f9ff058bd4f07b8`, discovered a model and
received a streamed response through the published OmniRoute 3.8.54 image.
The package SHA-256 was
`abe86de6a322e39549470c9b7cfa63ab8f30c552eab6e1c62d7bfc2ccfec7375`.
The Linux amd64 image manifest digest was
`sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32`.
Each host ran in a fresh rootless container with its own database and loopback network. Anonymous
model discovery returned 401. After setup, discovery with the disposable
runtime key returned 200. The local provider received the inference request
and OMP displayed its expected reply.
[OmniRoute 3.8.54 release](https://github.com/cheaper-inference/OmniRoute/releases/tag/v3.8.54)

On Windows x64 and ARM64, submitting `/login` with Enter opened the
provider selector. Both runners displayed a selected provider row without
the optional search hint. The setup test now recognizes that row and still
checks the selected provider and the subsequent credential prompts. The
separate cancellation test covers command autocomplete.
[Windows x64 and ARM64 selector output](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47415212474)

The next Windows run reached the branded provider and displayed the question
about switching from environment credentials on both architectures. The compact
dialog displayed the question and keyboard controls. The setup test recognizes
that rendering before typing an affirmative response. Subsequent requests
must still use the expected endpoint and credentials.
[Windows credential-switch observations](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47419721578)

Both Windows runners subsequently echoed the affirmative response. Neither
test observed the endpoint prompt or a gateway request. The diagnostic records
whether the host returned the confirmation and whether the provider requested
the endpoint or secret field. It records only fixed stage names and elapsed
time. Setup acceptance still requires the native UI and the gateway checks.
[Windows endpoint-prompt observations](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47423474025)

On both Windows architectures, the stock host accepted the confirmation and
the provider requested the endpoint within half a second. The captured terminal
output contained no endpoint label, and neither run reached a gateway request.
Interactive login was still unqualified at that checkpoint.
[Windows callback evidence](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47427902054)

The package exporter checks the pinned public pricing table when it encounters
model identifiers in pricing schema keys and required-property lists. It also
checks the exact source of the preflight route-template expression. Credential
values and unknown model identifiers remain subject to scanning.
[Package exporter diagnostic](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47433691858)

On OMP 19.4.4, Windows x64 and ARM64 then completed all seven interactive
login steps. Both runs observed the live endpoint and credential fields in
the dock, a masked key before submission, activation, and successful key
verification and model requests. Administration stopped at its enable prompt
before sending any administrative request. The Windows package checks and
the eight-platform release matrix remain open.
[Windows stock-host login and administration results](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47434895137)

Both Windows runners subsequently confirmed the administration prompt for the
expected endpoint and made two fixture reads. They reached step 6 of 19, then
stopped while waiting for the plan-created notification. Neither runner sent
a POST or DELETE request. The OMP host uses a status notification for plan
creation and a warning containing the redacted preview when applying a plan.
[Windows administration plan observations](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47439803110)

The source exporter identified ten upstream dashboard files with a
directory named `home` in their repository-relative paths in the native settings receipt.
It verifies the exact receipt digest before accepting those paths. Package
verification also checks the settings fixture and its staging patch against
their reviewed hashes. The patch places the fixture beside the pinned
database core for replay.
[Settings receipt export diagnostic](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47444015218)

Both Windows architectures displayed the plan ID, its matching preview, and
the selected confirmation for OMP 19.4.4. Both jobs subsequently failed
during cleanup. Their records do not establish which host version encountered
the cleanup error or whether the administration sequence completed on both
versions. Release qualification still requires successful teardown and the
full native receipts for each host.
[Windows plan confirmation and cleanup results](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47445526241)

On OMP 19.4.4, Windows x64 and ARM64 completed all 19 administration steps.
Each gateway observed seven reads, one creation and one deletion. Subsequent
reads confirmed the effects, and the client reported an unknown outcome for
each mutation whose acknowledgement was interrupted. Both jobs then failed
while removing the smoke workspace and qualification directory. Neither job
advanced to the 19.4.3 regression run.
[Windows administration results](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47448476871)

A second removal attempt using Python identified Windows error 5 on an
ordinary profile file and an ordinary file in the qualification directory.
Both had the read-only attribute cleared. OMP can launch a detached daemon.
The smoke test uses a private daemon directory to test whether stopping that
specific instance releases the files.
[Windows file-lock diagnostics](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47450136585)

With private daemon shutdown, both Windows runners completed the 19.4.4
smoke and its teardown. The parent verifier then rejected the concurrency
fixture digest. Its expected value came from OmniRoute 3.8.53. Recomputing
the digest from the nine reviewed 3.8.54 source files and running the
concurrency fixture independently produced the same new value.
[Windows concurrency verification results](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47452022135)

Both Windows targets passed OMP 19.4.4 validation and started the 19.4.3
regression. Both timed out at the environment-credential switch during
19.4.3 login. Their smoke daemons acknowledged shutdown and exited. The
separate native ACP checks passed on x64 and ARM64 for the new gateway
settings and usage reads. The Windows smoke now reads the live login dialog
again before answering the switch question and checks that its yes/no field
is still empty and bound to the expected fixture.
[Windows regression](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47453312731)
and [native ACP results](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47455696570).

Windows x64 and ARM64 passed the native qualification command for both
OMP 19.4.4 and 19.4.3 using archive SHA-256
`2b52343f306100f0ee9b302c9c59329fe061897c59764b890d8efb285b256ba8`.
The current-host diagnostics retained all seven setup steps and all 19
administration steps. Each runner then completed the previous-host smoke
and validated its result. The eight-target release requires a separate
aggregate receipt for the final archive.
[Passing Windows qualification](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47457283162)

On the hosted Linux runner, the client and walkthrough suites passed, and
the fresh gateway qualification completed. The job reached contract
verification before its 60-minute limit stopped it. The package preparation
job now has 120 minutes for the full sequence, including the additional
database and HTTP replays. Native-target jobs start after package preparation.
[Hosted package preparation timing](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47453316711)

## Qualify the operation inventory

The combined service, CLI, VS Code catalog and health checks exercised 59
direct-test files. On the signed test revision `034eeff`, 378 cases passed
on Linux and two platform-specific cases were skipped there. Both Windows
architectures passed the [native ACP diagnostic](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47522971316).
The generator produced 316 invokable operations and 24 source-justified
exclusions across 1,326 method/path pairs. The production registry exposed
the same 316 operations.

On Linux x64 glibc, OMP 19.4.3 and 19.4.4 both installed and loaded the
archive from signed checkpoint `9b13ba0`. Both runs verified the installed
files against archive SHA-256
`3b381ac23be9fa858a9784c0d50d8dd0067c73e6f4000375c8ef3413a99c0c99`.

Both Linux x64 hosts also installed the archive from signed checkpoint
`abafda8` (SHA-256
`85dfe2a2872a749ad8264a9f944ea3dbb5f1809c9978292f814dfceb63a59dc1`)
and sent a real OMP turn through each of the eight inference routes on the
offline OmniRoute 3.8.54 image. Both returned the expected completed assistant
message and dispatched the user request once for every route. The first turn
also made five recognized OMP thinking-capability probes. The package-wide
release gate still requires the final archive on all eight native targets.

The next batch combines eight inference routes, two OMP settings mutations,
three context and combo reads, three model alias operations and four catalog
reads. On signed source `21c751b`, 423 tests passed across 64 files in
6 minutes 54 seconds. Both Windows-only checks passed on their native targets.
[Windows qualification run](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47553359539)

Fresh backend qualification passed for all 20 additions on OmniRoute 3.8.54.
The production registry exposes 328 administration operations and eight
provider inference routes. The inventory contains 24 source exclusions and
966 operations awaiting qualification. Both OMP versions completed all eight
inference routes against archive SHA-256
`cbe40115a0d8c3f01ff3ceb016f980bd866c2edb6fd8a0d18d43529ce16832b3`
on Linux x64 glibc.

The 381-operation checkpoint adds nine VS Code model views, six management proxy views,
and ten quota reads. The combined runtime check admitted all 25 alongside the
356 previously qualified operations. Both static version endpoints work without
database initialization. The regular source CI check now loads the runtime
registry before backend setup so a rejected receipt cannot silently disable
the module throughout a longer qualification run.

Native and offline stock proxy fixtures exercised registry lookup and usage,
assignment filters, connection resolution, and health-window selection. Public
plans redact lookup IDs. Applying a confirmed resolution may advance rotation
or initiate fallback probes. Listing subscriptions can start the refresh
scheduler. The scheduler check used a synthetic sync boundary. The 79-file Linux run passed 494 tests in seven minutes and ten
seconds. Both platform-specific skips passed on native Windows x64 and ARM64.
[Windows diagnostic](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47572671210)

The package verifier and the Linux backend replay used archive SHA-256
`7739b320605065996aeb6235811cd2b9611b40f4a09207a2ad38a89dbde73afa`.
Fresh verification passed all 25 additions and eight provider routes. Both OMP
19.4.3 and 19.4.4 loaded that archive and completed all eight inference routes
against the isolated OmniRoute 3.8.54 image. A package-scanner correction
required refreshing the test bindings for six proxy operations. Their observed
behavior was unchanged. The generated inventory contains 373 admin operations,
eight provider routes, 28 documented exclusions and 917 operations awaiting
qualification. The final eight-platform release matrix remains outstanding.

The combined update added 20 operations across key groups, usage reporting,
cache health, discovery and credential inventories, evaluation suites, and
teams. On signed source `e2b16dc`, the direct run passed 469 tests in
70 files in 6 minutes 55 seconds. Both Linux skips passed on native Windows
x64 and ARM64. [Windows qualification run](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/47564036462)

Fresh verification passed all 20 additions and eight inference routes on
OmniRoute 3.8.54. On Linux x64, OMP 19.4.3 and 19.4.4 both used candidate
archive SHA-256 `b30a26f31b5fc551c4b303bbc69f049928fa190db6d09f6c5f6622023e3164d9`. The resulting inventory has 348 administration
operations, eight inference routes, 28 source exclusions and 942 operations
awaiting qualification. Final release qualification still requires the same
release archive on all eight native targets.

The native and stock evaluation fixtures distinguish two detail endpoints.
`GET /api/evals/{suiteId}` accepts built-in and custom suites.
`GET /api/evals/suites/{suiteId}` returns 404 for a built-in suite. A missing
identifier can appear in the upstream error body. The client suppresses it.
Team detail reads can advance an expired budget window. Team projections expose
member and key-option counts, and client error handling discards storage
diagnostics. The stock team probe covered dashboard-session success,
anonymous requests, and invalid credentials.

The candidate assembler reads each provider proof from its builder output and
checks its digest, operation and test before it runs backend checks. A signed
change confined to the assembler and its own tests can reuse the original
test run, Windows receipt and builder outputs. The assembly audit records
the tooling revision alongside the tested revision. Runtime or fixture
changes require updated evidence.

At commit `5e186e8`, the previous backend inventory contained 1,292 operations. Of these, 55 had passing evidence, 16 had source-justified exclusions, and 1,221 required qualification. Derive the new work queue from the regenerated 3.8.54 inventory. Previously accepted operations also need current source bindings.

Assign exact method/path IDs by owning handler and shared persistence model. Give each worker exclusive source and test files. Integrate shared registry, authorization, eligibility and generated inventory changes centrally.

For the 221-operation candidate, 230 remaining GET operations directly import
database code. Use those routes as a work queue. Pair each selected method
and path with two independent checks: one worker exercises its pinned handler
against synthetic SQLite data, and the other checks the HTTP response and the
client's projection of it. For each route, record the actual authorization
boundary, empty and seeded results, query validation, observable state changes
and errors. Group cases that can share the same disposable database setup.
Run related lookups in one process. The source reader hashes the manifest bytes
on every lookup. While those bytes remain identical, the generator reuses the
route index and validated ingress context. A changed manifest gets a new index.

The three context-combo reads share one isolated database and one stock gateway
run. The fixture checks listing, detail lookup and assignments, including
denied requests, storage faults and recovery. Their latest native observations
and stock responses matched the previous run. The workflow input changed, so
the candidate uses the fresh receipts and the current core lifecycle capture.

Keep each group as a held candidate against the same signed inventory. Run its
focused direct cases and the backend fixtures that exercise its changed behavior.
A held candidate does not enable an operation or require a separate Windows run.
Keep a family marked `partial-input-variants` in research until its missing
variants have evidence. The batch assembler rejects these records before
combining their operation rows, which would discard the scope marker.

Two held mutation families illustrate when the client must report an unknown
outcome even after an HTTP success. The 16 service auto-start and restart-policy
operations return 204 both after an update and when the service row is missing.
The 24 held CLI configure and reset operations can change multiple files or database
rows, and the Cline fixture observed a partial write. Both families require
confirmation and disable automatic retry. CLI configuration also binds the
destination to the active gateway before resolving a stored key. Each family
uses one isolated stock gateway for its full set of cases. See the
[service toggle fixture](../../test/fixtures/service-toggles/README.md) and
[CLI settings fixture](../../test/fixtures/cli-settings-mutations/README.md).

Codex, Droid and Qwen accounted for the six additional CLI operations. Their
configure and reset tests checked selected credentials, files, backups, database
changes and write failures. The stock image refused both operations for Pi and
Grok Build with HTTP 422 because its home directory was ephemeral. Those four
operations remain unqualified. See the [CLI fixture](../../test/fixtures/cli-settings-extra/README.md).

Seven embedded-service status reads expose state, health, startup policy,
adoption and whether an update is available. The stock gateway returned 401
or 403 for rejected requests and recovered after a simulated storage failure.
The client discards error bodies because the upstream 500 responses included
database details. A direct fixture exercised an available update. External
version lookups and running services were outside the isolated test. The
9router status handler can create a key and needs its own qualification.

After integrating all groups planned for an update, freeze the shared registry,
projectors, generator and test inputs. Before starting backend replay, run
`bun test test/key-template-failure-evidence.test.ts`. The rollback receipt
binds the lockfile, generator, registry, authorization and adapter sources.
The contract verifier checks the retained rollback receipt before starting backend replay.
If a bound source changed, use a checkout with matching operation and eligibility inventories and run `bun test test/key-template-storage-failure.test.ts`
against the pinned backend. Compare the new observations to the retained ones,
then retain the verified receipt and update its pointer. This catches a stale
rollback receipt before the expensive backend replay. When package metadata or registry sources change, run
`bun test test/cli-{seven,masked}-evidence.test.ts test/cli-settings-omp-evidence.test.ts`
before the combined suite. These checks cover the 13 CLI settings reads and
validate the compiled projection inputs without starting a gateway. Check retained receipts against their
complete input hashes. Regenerate affected receipts and run the combined direct
test list once. Collect Windows ACP evidence for the combined source, then run
the batch assembler once. For each supported family, it compares the signed
baseline’s effect and ingress references with the current references. Supply
replacement mappings for every member of each changed family and omit families
whose references still match. A partial family or duplicate operation fails
assembly. The assembler verifies each distinct
lifecycle receipt and its producer files before binding operations and again
before writing the combined result. A changed test, producer or
source binding invalidates affected evidence even if the operation count stays
the same. The final release still requires full fresh backend qualification and
the eight-platform run against one immutable package.

1. Start with supporting reads used by mutations, including collection pagination, keys, proxies, provider configuration and capabilities. Exercise success, denial, validation, errors and projection of sensitive fields against the pinned implementation.
2. Qualify mutations after their prerequisite reads. Use disposable processes and data. Exercise confirmed effects, stale state, credential changes, cancellation, racing plans and lost responses. Verify effects through independent reads where possible. Preserve an unknown outcome when a request may already have taken effect.
3. Cover all remaining operation families, including inference, streaming, sessions, services, tools, OAuth, storage, jobs and settings. Inspect handler and ingress behavior individually. Record a non-invokable exception only when justified by the upstream source. Track every residual unqualified ID.
4. Capture independent expected behavior and fresh observations, bind receipts to the exact inputs and review changes before retaining them. Run the focused suites, qualification freshness, route-corpus check, contract verifier and docs check. Completion requires zero unqualified entries with a verified receipt or justified exception for each ID.

## Qualify the package and publish

1. Finalize metadata, host pins, lockfiles, documentation and release notes before refreshing the final evidence. Run the repository's bounded full test suite, walkthrough, package and marketplace checks. Reconcile final changes with independent review and sign the accepted source.
2. Use the trusted full qualification workflow with the GitHub-only destination. Build one immutable archive. Run the unmodified OMP 19.4.4 and 19.4.3 hosts against the same bytes on Linux glibc x64 and ARM64, Linux musl x64 and ARM64, macOS x64 and ARM64, and Windows x64 and ARM64. Cover installation, activation, native input, credential storage, cancellation, both inference protocols, tool continuation and removal.
   On Linux x64, also run both official hosts with that archive against the
   pinned offline OmniRoute image. For each host, exercise the two canonical
   routes and six VS Code aliases. Require the expected client path, exactly
   one downstream dispatch for the user message, a completed assistant reply and successful
   cleanup. Bind each result to the host binary, image and exported archive
   digests. Store these results with the qualification artifacts so the
   package checksum can be verified independently after the build.
3. Verify the aggregate receipt names all eight successful jobs and binds the exact source revision, workflow run, observations and archive digest. Requalify affected inputs after repairs. Diagnostic runs alone cannot qualify the archive.
4. Verify the signed annotated tag, release notes and approval receipt against the selected revision. Use the protected GitHub release workflow and its required reviewer. Verify the public tag, notes, attachments and checksums against the approved bytes. Reconcile any partial publication before retrying.
