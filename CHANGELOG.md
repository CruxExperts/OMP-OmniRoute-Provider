# Changelog

All notable changes to OMP OmniRoute Provider are recorded here.

## 1.1.0 (unreleased)

- Set `liveInference` to see text and tool calls as they arrive. Once OMP
  displays an update, the provider will report a failure without retrying
  that request. Closing the stream cancels the upstream request.
- Select a VS Code Chat Completions or Responses path with
  `vscodeInferenceAlias`. The default remains `canonical`. The six aliases
  use a fixed placeholder in the URL and send the runtime key in headers.
- Configure or reset twelve CLI tools on the gateway host after confirmation.
  Read status for seven managed services and set auto-start and restart policy
  for eight. If the backend cannot confirm the change, OMP reports the
  outcome as unknown.
- List models through the four VS Code catalog paths and check the model
  health endpoint with a bodyless HEAD request.
- Read installation, runnability and configuration status for twelve supported
  CLI tools through authenticated OmniRoute settings routes. Status fields can
  be unknown when the backend cannot distinguish an absent or unreadable file.
- Preview combo names and model selections from a bounded export after
  confirmation. Private configuration fields are filtered from the result.
- Report local OMP detection and configuration status without exposing settings
  contents. Detection leaves runnability unknown. Reading the local settings
  requires confirmation and a dashboard session.
- Support authenticated, bodyless HEAD checks on the model list, model query
  and individual model routes. Pricing and provider-model discovery return
  bounded model identifiers. A pricing response can be partial when OmniRoute
  suppresses an internal storage error.
- List models for embeddings, multimodal embeddings, image generation, music
  generation and video generation through the five specialty catalog reads.

- Restore extension loading on OMP 19.4.3 and 19.4.4 and use native dialogs for
  guided setup and administration. Keep credential entry in the interactive
  terminal and retain the OMP 18 input widget on hosts that provide it.
- Retry interrupted TLS handshakes during inference within the configured
  reconnect limit, using the same HTTPS gateway and active credentials.
- Allow OMP's reasoning-capability checks to finish when a gateway rejects
  reasoning fields. OMP can then send the user's Chat Completions request
  without those fields. The provider checks the destination and active
  credentials on every request and caps the host's synthetic checks at 40 per
  turn across reconnects. These checks can incur gateway usage charges.
- Add `/omniroute usage [page]` for the active key's usage and limits on
  gateways that expose the self-service status route. Page through the limits
  when the full list would exceed OMP's notification length.
- Add `/omniroute sessions [page]` to list the active key's gateway sessions
  ten at a time. Use `/omniroute session <id> [page]` to inspect the most recent
  50 requests in a session, including request outcome, latency and token counts.
- Preserve unknown and partial cache-usage counters and the gateway's
  settings-storage failure flag in the corresponding administration responses.
- Recognize new OmniRoute 3.8.54 provider IDs, including `empiriolabs` and
  `minimax-code`. Provider aliases use the same credential and search-engine
  requirements as their canonical provider when creating a connection.
- Pin the administration source inventory to OmniRoute 3.8.54 and package
  its signed startup repair capsule. The inventory tracks which operations
  have passed qualification for this source.

## 1.0.5 — 2026-11-10

- Retain the native qualification workspace unless a bounded process-group
  probe confirms termination after the owned POSIX tree is signalled. A timeout
  or uncertain probe does not establish that descendants have exited.
- Require each native qualification target to observe the pinned concurrency
  manager and semaphore lifecycle using the separately staged, verified
  Bottleneck fixture. The package job verifies the signed source derivation;
  targets independently verify the transported source tree and receipt.
  The release gate independently requires those identities and matching fixture
  inventories across all eight target evidence records.
  Neither fixture artifact is part of the client package or release manifest.
- Qualify bounded concurrency snapshots through pinned limiter and semaphore
  owners, independent management HTTP and native lifecycle observations.
  Private map identities remain withheld; initialization requires confirmation,
  unknown settlement and no replay. Final archive platform checks remain required.

- Qualify the bounded dashboard CSRF issuance view through exact management
  HTTP and independent native cold/warm observations. Tokens, expiry and session
  credentials remain withheld, including private target views. Authentication
  initialization requires confirmation, unknown settlement and no replay.
  Keep CSRF lifecycle and ingress proof requirements explicit in both contract
  schemas, separate from deprecated-provider sweep evidence. The issuer test
  executes authenticated pinned modules in a narrow child rather than rebuilding
  the full fixture graph on hosted runners.
- Require pinned metrics contracts, semantic paired outcomes, independent
  management HTTP, and separately reproduced native lifecycle evidence before
  admitting combo metrics reads or resets. Process-local counters are distinct
  from durable combo rows; public reads cannot establish the absence of
  hidden-only counters or prototype-key entries. Qualification and publication
  remain separate controller decisions.
- Keep combo-metrics and cache-metrics HTTP witnesses separate; reject a
  cross-family or malformed witness before exporting qualification evidence.
- Keep policy-only ingress fixtures from certifying metrics handlers; require
  their exact source binding and specialized HTTP witness.

- Construct synthetic private-path sanitizer test data at runtime so release
  exports retain the regression without embedding private-looking paths.
- Add a research-only candidate for local OIDC login and callback observations
  against a controlled loopback issuer and disposable settings. This candidate
  requires focused validation before it establishes any observed result.
  Redirect/session client transport, external identity-provider interoperability,
  and release qualification remain separate requirements; no authorization URL,
  cookie, token, issuer URL, or secret is projected.
  The candidate drives same-process JWKS rotation after the dependency's normal
  cooldown using fresh flows rather than replaying an uncertain callback.
  Setup-completion catalog scheduling is recorded at a disposable boundary;
  catalog revalidation itself is not executed by this observation.

- Qualify bounded compression analytics through exact SQL, management HTTP and
  independently replayed native lifecycle evidence, including lazy compatibility
  schema alterations. Initialization effects require confirmation, unknown
  settlement and no replay; private grouping labels remain withheld.

- Qualify bounded diversity analytics through the pinned successful-request
  producer, independent management HTTP and native cold/warm observations.
  Provider maps and caught error details remain withheld. Initialization
  effects require confirmation, unknown settlement and no replay.

- Recognize explicitly synthetic cookie pairs in package secret scanning while
  continuing to reject real or mixed cookie values, including escaped literals,
  and other credentials.
- Qualify bounded proxy-pool visibility with independent management HTTP and
  native process-memory/database observations. Expiry cleanup and cold
  initialization require confirmation, unknown settlement and no replay;
  credentials, private endpoints and refusal details remain withheld.

- Verify OMP 18.21.0 on Linux x64 with the disposable packed-package lifecycle
  smoke and add its exact release asset to the compatibility matrix. Keep the
  18.12.5 source and SDK pins; final-archive release qualification remains required.
- Keep the marketplace's tested-host metadata aligned with the package's OMP
  compatibility matrix; mismatched manifests remain a failing release check.
- Qualify auto-routing analytics through exact SQL, management HTTP and native
  cold/warm lifecycle observations. Caught aggregation failure returns the same
  zero-shaped HTTP 200 as empty data and does not establish health. Possible
  initialization effects retain confirmation, unknown settlement and no replay.

- Qualify the bounded management A2A status view through independent HTTP and
  native cold/warm task-manager observations. Settings initialization, task expiry
  persistence and scheduled history cleanup retain confirmation, uncertain
  settlement and no replay; private task and gateway fields remain withheld.

- Qualify bounded persisted A2A history with exact owner authorization, real SQL
  pagination and independent current-source HTTP and cold/warm lifecycle evidence.
  Task inputs, outputs and reflected backend errors remain private; possible
  initialization effects retain confirmation, unknown settlement and no replay.
  This does not qualify live task collection or detail routes.

- Qualify the bounded public login-settings discovery view through exact source,
  independent HTTP and persisted cold/warm lifecycle observations. Dispatch stays
  anonymous; initialization and onboarding effects remain uncertain without replay.
- Show only executor-projected lifecycle responses alongside the unchanged
  unknown-outcome warning, so discovery output is visible without implying success.

- Qualify the bounded public SSO discovery view with fail-closed metadata
  projection, anonymous dispatch, and independently joined current-source HTTP
  and cold/warm lifecycle evidence. Possible initialization effects retain
  confirmation, unknown settlement, and no replay.
- Qualify the restricted MFA status read with management authorization and a
  boolean/count projection, bound to source, actual ingress, and independent
  native lifecycle observations. Possible initialization writes require
  confirmation and unknown settlement without retry.
- Preserve exact provenance bytes on Windows checkouts and isolate signature
  verification from platform-specific absolute-path handling. Signature failures
  expose only bounded diagnostic categories, never local paths or raw key output.
- Add exact-source optional dashboard-session binding for the unavailable
  authentication-status candidate. Reuse endpoint-bound management credentials
  and cancellation; keep all other public requests credential-free and retain
  human confirmation and no replay for possible onboarding writes.
- Characterize authentication status as a lifecycle candidate: an authenticated
  settings cache miss can complete headless onboarding. Independent isolated
  ingress and native cold/warm research observe the settings and cache boundaries;
  confirmation and uncertain settlement remain, and qualification is not implied.
- Exercise deprecated-provider inventory through its actual handler and isolated
  framework ingress. Bind separate fresh-database encryption success and caught
  failure observations; keep possible first-read migration human-confirmed and
  its settlement unknown, without retry or claims that backup completion was
  established. Qualification still requires the exact joined evidence.

- Qualify both public agent-discovery card GETs with actual anonymous Next.js
  requests outside the pinned proxy matcher, distinct source handlers and cache
  headers. Keep the client view filtered and distinguish advertised protocol
  security from inbound authorization.

- Qualify the filtered reasoning-routing-rules read against actual handler,
  framework authentication and empty HTTP 500 behavior, plus independent database
  lifecycle evidence. Preserve cache-staleness and filtered-output limitations.
- Preserve safely projected successful response data when confirmed operation
  effects remain unknown, without declaring completion or allowing replay.

- Revalidate interrupted native activation on startup or refresh using the sole
  eligible saved credential, exact endpoint and generation, protected key
  verification, and a current catalog. Keep uncertain activation unavailable even
  when credential rotation queues another refresh; never replay administration or
  inference requests to recover it.
- Explain saved versus verified authentication, pending activation, rejected
  credentials, empty catalogs, and stale discovery with supported recovery actions.
- Add verified Linux x64 glibc host compatibility for OMP 18.20.2 while retaining
  the 18.12.5 SDK and source pins. Initialize the disposable host onboarding marker
  separately from the provider's actual login and setup lifecycle.
- Integrate the historical screenshot-led social composition with its original
  capture caveats, embedded attribution, and the existing local media exporter;
  no unsigned automated commit or repository-setting change is introduced.

- Align scoped authorization with the pinned 3.8.53 key, reveal, and settings
  policy. Exercise key and proxy lifecycles with private target bindings, exact
  complete-list proofs, cancellation, credential rotation, and no replay after
  uncertain writes; these synthetic tests do not grant release eligibility.
- Qualify the isolated native handler dependency closure without adding client
  runtime dependencies or browser downloads. Preserve disclosed dependency risk
  and separate cold/warm observations from operation receipts.
- Query native-architecture libraries explicitly during helper staging so
  multiarch package installations cannot concatenate incompatible status records.
- Restrict Bun discovery to the client test directory; portable upstream startup
  regressions retain their separate Node and native database qualification path.
  Keep maintenance repository-routing checks independent of the current pin.
- Disclose the all-provider effect of the reserved parameter-filter identifier
  `__global__`. Exercise the upstream recovery branch for two providers, reject
  changed global-row previews, and keep lost mutation responses unknown without
  replaying them.
- Restore current-source provider-node and provider-alias reads only after joining
  their independently observed handlers to exact ingress and cold/warm database
  evidence. Provider collection writes remain unavailable pending their complete
  cross-store effect and settlement proofs.
- Produce source-bound key inventory and proxy assignment read observations with
  current response and query provenance. Distinguish missing-table empty success
  from ordinary storage errors, and disclose that structural response completeness
  does not independently establish healthy storage or successful cascading cleanup.
- Share the actual SQLite store across combo, key, and assignment source fixtures
  so deletion previews observe real dependent rows and reject changed grants or
  assignments. Keep deletion held while its observable cloud-state dependency
  cannot be safely read without potential onboarding writes.
- Exercise actual settings GET initialization writes and reject malformed cloud
  flags rather than coercing them. Expand isolated policy observations to exact
  settings and proxy collection GET routes; policy reachability is not handler
  or operation qualification.
- Give source-backed fixture tests a bounded 20-second default so cold graph
  authentication and SQLite migrations do not trigger the five-second unit-test
  deadline and cancel otherwise valid administration scenarios.
- Recognize JSON response media through bounded local header factories without
  guessing dynamic header keys or content types. Reject case-insensitive duplicate
  content-type keys, whose actual Headers values would be combined rather than
  overwritten. Source corpus refresh remains a separate exact-input operation.
- Bind health ping and both cache-metrics methods to their exact independent
  ingress observations, rejecting duplicate, wrong-method, altered, or mismatched
  source evidence. The deprecated cache-metrics DELETE delegates to the getter
  and leaves usage history unchanged; classify its observed behavior, not its verb.
- Exercise fallback-chain mutations against the pinned SQLite persistence owner,
  including a swallowed initial load, runtime/persisted-state divergence, and
  one-shot unknown outcomes. Confirmations disclose that a cached empty runtime
  map cannot establish persisted absence.
- Add source-backed discovery usage-counter observations, preserving the upstream
  behavior that database failures appear as successful zero counters rather than
  claiming those zeros establish healthy storage.

- Expand isolated management-policy observations to 39 exact family method/path
  cases with independent read/write/admin token outcomes. Keep policy controls,
  native cold/warm family persistence observations, and operation qualification
  receipts separate; no additional operation is qualified by this change alone.
- Bind portable combo import confirmation to complete private row digests before
  public projection, including hidden and passthrough state without displaying it.
  Preserve required dependency reads and unknown settlement for unproven effects.
- Validate complete native lifecycle observations before writing any success
  export. Keep synthetic test authority bound to the current derived source and
  isolated from release qualification.

- Add a signed portable startup-repair capsule with exact official-base and
  before/after file identities. Clean preparation verifies the owner signature
  without a private repair checkout and preserves the official extraction.
  Historical repair-commit linkage is an explicit owner attestation, not an
  independently fetched Git tree or an official upstream release.

- Support explicit source-proven empty-body HEAD response variants and a qualified
  transport that preserves headers without downloading an entity. Unresolved
  return branches cannot establish empty-body evidence; resolved re-exports retain
  their evidence. HEAD qualification still requires separate handler and ingress
  observations rather than borrowing GET results.

- Qualify HEAD `/livez` with separate pinned-handler outcomes and fresh isolated
  framework ingress for anonymous, invalid-credential, and session requests.
  Refresh affected existing receipts from newly executed handler observations.
  This brings qualified operations to 20; other operations retain their gates.

- Extend separately source-bound ingress policy observations to fallback-chain,
  provider-node, and provider cc-alias reads. These reachability controls do not
  establish real handler authorization, persistence, or cold database lifecycle.

- Qualify the fallback-chain read with separate pinned-handler and hosted policy
  observations. An empty process-local map does not establish empty durable
  storage after a swallowed initial load failure; fallback writes remain unavailable.

- Permit authenticated npm package absence during protected first publication;
  preserve registry-error stops and uncertain-publication reconciliation without
  replay. Authentication does not establish publish entitlement.

- Permit explicit private source derivation for repair research with pinned base,
  commit, and file digest checks. Prior signature evidence is recorded, not freshly
  verified; derived startup results do not qualify the official source.

- Qualify the model-capability-overrides read with an independent pinned-handler
  observation and separately retained ingress policy evidence. Capability writes
  remain unavailable; the fixture does not establish cold database initialization.

- Retain fresh hosted ingress policy evidence alongside independent pinned-handler
  outcomes for five combo reads and metrics reset. The candidate now has 18
  qualified operations, 16 source-evidenced exceptions, and 1,258 unqualified
  operations out of 1,292. This does not establish cold database initialization
  or qualify the remaining combo mutations.

- Bind six combo method/path policy observations to their original route digests,
  keeping framework reachability separate from actual handler evidence. Reject
  incomplete or mismatched method, path, policy, and source records.

- Demonstrate the pinned auto-combo read/duplicate capability difference with
  actual source handlers. Unchanged GET output cannot certify an unchanged
  capability-resolved duplicate target; no operation is newly qualified.

- Exercise pinned raw skill Markdown reads against disposable files, including
  response headers and sanitized errors. External fallback and ingress evidence
  remain required before this operation can become available.

- Give startup credential lookup and live discovery their own bounded budgets,
  independent of configuration ACL reads. Capture separate, sanitized Windows
  diagnostics for persisted-inference startup when diagnostics are enabled.

- Add configurable bounded fresh inference attempts for transient failures,
  including gateway restarts. Cancellation and connection changes stop retries;
  completed tool calls and administration operations are not replayed. The default is
  five total attempts with a 30-second delay; both are configurable, and setting
  `reconnectMaxAttempts` to `1` disables retries.
  The connector holds response text until successful generation instead of
  streaming live tokens. Failed partial output is discarded, and tool calls
  from failed attempts are never started.
- Drain incoming response events independently of the host consumer, retaining
  the native response accumulator without a duplicate per-token event queue.
  Deliver successful output once; reject truncated streams before retrying.
- Preserve pinned Alpine runtime hashes when the original package URL is gone:
  use a retained mirror only after an HTTP 404, and reject any byte or signature
  mismatch. Align the release gate with eligibility schema 3 without relaxing
  operation or platform qualification.
- Canonicalize the native smoke temporary root before checking profile
  containment, including systems whose default temporary path is a symlink.
- Publish a complete native content lifecycle only after a buffered generation
  succeeds. This prevents the host's empty-response recovery from discarding a
  successful tool call and preserves the actual tool result in continuation.
- Compare native canonical extraction paths across Python and JavaScript so
  equivalent macOS temporary paths and Windows path spellings are accepted.
  Wrong destinations and symlinked extracted package directories remain rejected.
- Use native private Windows access-control lists for profile configuration,
  retaining owner/trustee checks and file-identity checks instead of treating
  Windows file modes as proof of privacy.
- Complete the native login command with Tab, wait for its argument hint, then
  submit with Enter. This distinguishes command completion from submission on
  the pinned Windows host. Real provider selection and cancellation remain
  required acceptance evidence.
- Add bounded UTF-8 text transport for explicitly qualified bodyless
  administration reads with finite response projections. Error bodies and
  arbitrary raw output are not exposed; no additional operation is qualified.
- Preserve bounded source, run, archive and verified-host identity before native
  Windows login diagnostics, including when the dialogue is interrupted.
- Rebind a resumed worker's retired OmniRoute API identifier to its active
  connection before inference. Preserve the selected model and thinking level;
  models absent from the current live catalog remain blocked.
- Bind explicitly declared subprocess and dynamic fixture inputs into qualification
  test fingerprints; reject private, duplicate, missing, linked, or escaping inputs.
- Align pinned combo fixtures with current account-label imports and the source's
  fallback-request and skips-per-request metrics without promoting eligibility.
- Sample the research host's bounded trace before timeout termination and bind a
  disposable provider overlay separately from the verified package archive.
  Missing bridge sentinels or incomplete traces remain inconclusive, not Windows
  qualification.
- Keep saving the optional setup-invitation preference outside the native startup
  gate, report persistence failures, and cancel pending writes before commit when
  the session shuts down. This does not bypass setup or credential validation.
- Bound publication readback streams by approved asset lengths and metadata size;
  disable npm publication transport retries so uncertain writes require explicit
  reconciliation instead of automatic replay.
- Refresh the pinned OmniRoute source inventory to 3.8.53 and retire prior active
  operation receipts into immutable history. Changed handlers, framework inputs,
  and test closures require fresh qualification; historical passes do not grant
  candidate administration access.

## 1.0.4 — 2026-11-05

- Keep parent and task-subagent inference bindings isolated, and restore the
  surviving provider when a shared session ends. Inference requests are not
  automatically replayed after an uncertain outcome.
- Recover an interrupted pending native connection only through explicit
  interactive confirmation, protected key validation, and a fresh live catalog
  check. Missing or ambiguous credentials require a fresh sign-in.
- Add OMP 18.16.0 to the Linux x64 host test matrix while retaining the 18.12.5
  source and SDK pins. This does not install or upgrade OMP globally.
- Report the selected runtime source, pending activation, credential ambiguity,
  and catalog readiness in status and setup. A public catalog response alone
  does not prove a runtime key was accepted. OMP retains control of its model
  picker and JSON output.
- This GitHub-only patch does not publish
  to npm, add administration operation qualification, or claim eight-platform
  qualification. Administration writes are not automatically replayed after an
  uncertain outcome.

```text
omp plugin install https://github.com/CruxExperts/OMP-OmniRoute-Provider#v1.0.4
```

## 1.0.3 — 2026-10-23

- Verify immutable upstream release tags, commits, and source hashes independently
  of GitHub Latest movement and canonical repository redirects. Latest monitoring
  remains available through maintenance and the explicit `--latest` check.
- Add exact OMP 18.12.6 Linux x64 release provenance and host lifecycle coverage
  alongside 18.12.2 and 18.12.5. Retain the reviewed 18.12.5 SDK/source pin with an
  explicit compatibility decision; future upstream releases still raise findings.
- Align contributor setup and refresh commands, sanitized real-use captures,
  fixture labeling, installation links, and current release documentation.
- Refresh manifest-bound operation receipts from fresh qualification tests,
  preserving the reviewed observations, source bindings, and qualified scope.
- This GitHub-only patch adds no administration operation qualification, publishes
  nothing to npm, and carries no eight-platform qualification receipt. The
  operation and platform limits documented below still apply.

```text
omp plugin install https://github.com/CruxExperts/OMP-OmniRoute-Provider#v1.0.3
```

- Introduce the screenshot-led GitHub homepage, guided reader journey, visual
  walkthrough, official company endorsement, and dark/light marketing artwork.
- Document the brand identity and reusable copy; preserve native screenshot
  geometry, existing runtime identities, historical artwork, and license split.


## 1.0.2 — 2026-10-21

- Guided setup and native sign-in use a neutral `https://llm.example.com`
  example. Interactive gateway addresses accept an omitted HTTPS scheme,
  local names, IP addresses, ports, and base paths; existing profile URLs
  appear only as clearly labeled prefilled values.
- Runtime API keys are verified through OmniRoute's protected cloud-auth route
  before the live model catalog is checked or any pending profile state is
  staged. Rejected keys, unavailable verification, malformed responses, failed
  catalogs, and cancelled checks leave the previous connection in place. A
  verified key may still connect when its valid live catalog has no
  chat-compatible models, which is reported separately from the live row count.
- Connection health shows `checking` during initial discovery and `no-models`
  for a verified connection without selectable chat models. It reports live
  rows separately from selectable chat models. A delayed healthy gateway
  no longer emits an initial degraded/error transition.
- OMP may still display its host-owned “Starting OAuth flow…” line in native
  sign-in. This plugin uses an API key; `/omniroute setup` uses API-key wording.
- This GitHub-only patch retains the operation and platform limits disclosed
  below. It does not publish to npm or claim full administration coverage or
  eight-platform qualification.

```text
omp plugin install https://github.com/CruxExperts/OMP-OmniRoute-Provider#v1.0.2
```

## 1.0.1 — 2026-10-21

- The OMP `/login` provider selector now labels this entry **Crux OmniRoute
  Provider**. The model provider ID and native credential identity remain
  `omniroute`; existing profiles and saved credentials need no migration.
- Setup and `/login` can explicitly switch a profile from a runtime
  environment binding to a newly entered native endpoint and masked key. The
  native source choice is persisted atomically with the pending connection;
  environment variables remain unchanged, and a missing native key never falls
  back to the environment key.
- `/omniroute`, `/omniroute-admin`, and `/omniroute-pricing` are the primary
  commands. The former `/cruxomni` command names remain aliases.
- A [branding policy](https://github.com/CruxExperts/OMP-OmniRoute-Provider/blob/v1.0.1/docs/branding.md) defines the names, command aliases,
  visual identity, and compatibility identifiers maintained by this project.
- This remains a GitHub-only release with no npm publication. It carries the
  operation and platform limits documented for 1.0.0 and does not claim full
  administration coverage or eight-platform qualification.

Install the tagged source through OMP's native plugin installer:

```text
omp plugin install https://github.com/CruxExperts/OMP-OmniRoute-Provider#v1.0.1
```

## 1.0.0 — 2026-10-21

Bring your OmniRoute gateway into Oh My Pi with guided setup, live model
selection, and an optional administration workspace.

### Highlights

- **Guided setup:** configure the gateway and optional services in OMP, with
  masked prompts and native credential storage.
- **Live models:** discover the models your gateway actually serves; optional
  catalogs enrich metadata without inventing runnable model identities.
- **Streaming inference:** use Responses and Chat Completions, including tool
  continuation and cancellation tied to the active connection.
- **Reviewed administration:** inspect source-backed operations, preview the
  affected target, and confirm supported changes. Uncertain outcomes are
  reported honestly and are never automatically replayed.
- **Clear pricing:** distinguish known, unknown, conditional, and stale fields.
- **A refreshed identity:** coordinated SVG/PNG graphics, practical guides,
  generated command references, and accessible historical interface examples.

### Install from GitHub

```text
omp plugin install https://github.com/CruxExperts/OMP-OmniRoute-Provider#v1.0.0
```

Restart OMP, then run `/cruxomni setup`. The existing package identity,
`/cruxomni` commands, `omniroute` provider ID, environment variables, and native
credential configuration remain compatible.

### Distribution and verification

This is a **GitHub release**, with a package archive, source archive, versioned
media ZIP, CycloneDX dependency inventory, release manifest, and SHA-256 checksums.
The GitHub-tag install command uses the tagged source. This release does **not**
publish the package to the npm registry; the manifest's npm target describes
prepared artifacts, not npm publication.

Administration is intentionally limited to **25 qualified operations**;
**1,193 remain blocked**, with **16 source-evidenced exceptions**. The inventory
is not a claim of complete OmniRoute administration coverage. Some confirmed
mutations retain an unknown outcome where upstream persistence cannot be proven.

The declared OMP range is `>=18.12.2 <19`, with source contracts pinned to
OMP `18.12.5` and OmniRoute `3.8.52`. Native release verification covers
**Linux x64 with glibc and OMP 18.12.5**. The other seven platform targets
have **not** been qualified for this release. Existing screenshots are clearly
labeled historical captures. See the generated compatibility and capability
references for precise boundaries.

Source code and documentation use the MIT License. Visual assets retain their
separate project-reference display grant and ownership notices.

## 0.1.0 — 2026-09-20

- Established `@cruxexperts/cruxomni-omp-client` as the initial public package
  with the protocol-facing `omniroute` provider ID.
- Added the interactive `/cruxomni setup` wizard for runtime, metadata,
  administration, and pricing configuration.
- Added transactional optional-credential references backed by OMP's native
  credential storage, with session-only storage as the default.
- Restricted administration to operations with exact release evidence; other
  catalog entries remain visible but unavailable.
- Added standalone packaging, compatibility, security, and migration guidance.
