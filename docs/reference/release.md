# Release preparation and approval

`VERSION` is the canonical package version. `bun run scripts/version.ts check`
checks it against `package.json` and `.omp-plugin/marketplace.json`, and
`bun run scripts/version.ts set X.Y.Z` updates all three files together.

`bun run scripts/version.ts plan` plans from the latest `vX.Y.Z` tag, or from
all commits when no release tag exists. It rejects an empty batch. Commits
without a `Release-Type` trailer default to a patch bump. `Release-Type: none`
contributes no bump; merge commits and version-only synchronization commits are
excluded. A revert cancels its target only when a single-parent raw Git diff
proves the exact inverse and no intervening commit changed the same paths.
Ambiguous reverts remain in the plan as ordinary commits. A breaking marker
requires `Release-Type: major`. The bump base is the validated `VERSION` at the
latest reachable release tag, or the root commit's `VERSION` before the first
tag. Setting and committing a proposed version does not count the same changes
again as an extra bump on the next plan.

## Testing consecutive updates

Push the update branch for quick feedback. Source changes run typechecking and
focused provider, transport, versioning, and workflow tests. Documentation-only
pushes check documentation and marketplace metadata. Every pull request verifies
the package and tests the two OMP versions required by branch protection plus
the newest version in the package manifest. Overlapping versions run once. Trusted
full validation checks the packed files before staging the backend or running
the full suite. It retains that package report and uses the complete host list
from the package manifest. Pull requests, trusted builds and the OMP 19
qualification branch also check retained test input hashes. A stale hash lists
the affected test files and stops CI before backend setup. The dependency-graph test reads the manifest and
locked dependencies directly. The package and archive checks exercise the
packed files.

Pushes to `qualification/*` also build and verify the actual npm archive. This catches missing packaged fixture files, unresolved imports and flagged literals before a full backend run. Ordinary development branches retain their focused checks.

For a local update, `bun scripts/qualify-update.ts --changed-tests` compares
qualified operations with the current test source closures and prints JSON. It
groups affected operations by test file and supplies deterministic commands for
focused checks. This report is read-only and does not contact GitHub. It is a
work-selection aid; final release qualification still requires the complete
existing checks and fresh evidence, including for unchanged tests.

On the prepared Linux fixture host, use
`python3 scripts/run-qualification-tests.py RUN_NAME --add-test test/NEW.test.ts`
for a combined direct run. It includes every test in the eligibility inventory
and runs each file once. Repeat `--add-test` for other new test files. Use
`--list` to preview the selection, or `--workers N` to share CPU capacity
with another job. Run on the clean signed candidate with the fixture environment
configured. The command writes the file list, log and exit code under
`.agents/state/RUN_NAME/` for the candidate assembler. An existing run
directory is preserved.

After assembling the candidate, run
`bun scripts/verify-qualification.ts --check-inputs` from the prepared checkout.
It compares local direct-test outcomes with the reviewed evidence and reports
the first stale or missing input before you start backend replays. To check a
single operation, append `--operation 'METHOD /path'`. The release command
continues to replay the complete inventory.

For an existing inference provider group, pass `--refresh` as the last
argument of `build-provider-inference-candidate.ts`. It checks both OMP
host receipts and rebuilds the eight proofs using current direct observations.
The assembler accepts this refresh when the production inputs, fixture drivers,
backend behavior and route contracts match the signed baseline. The verifier
dispatch file and the test source references may advance together.

Before starting release qualification, run `bun scripts/qualify-update.ts` from
the candidate checkout. To select its workflow branch and revision explicitly, pass `--ref BRANCH` and
`--revision FULL_COMMIT_SHA`. The command reads existing GitHub Actions results.
A verified match lets you reuse the package and native platform results for
that exact revision and destination. If no result qualifies, check for an
ongoing run before dispatching the release qualification workflow. Changed
source and expired artifacts require fresh evidence. Automatic reuse accepts a
successful first attempt. Review rerun attempts separately.

Fresh ingress cohort profiles run in at most two independent lanes when the
available CPU affinity contains four identified physical cores and permits at
least six CPUs. Each lane inherits a separate two-core affinity; smaller or
unidentified topologies run sequentially. Every selected result is still
compared with its retained evidence before qualification can pass. Failed or
cancelled runs retain their private workspace for cleanup after the owning
processes have stopped.

The exporter stages the bytes it compared against Git. The graphics ZIP uses
the assets and notices from that same source snapshot.

Platform qualification is one input to release approval. Check operation
coverage and the release gate before publishing.

## 1.0.x GitHub distribution

Versions `1.0.0`, `1.0.1`, `1.0.2`, and `1.0.3` are distributed through GitHub Releases and signed
GitHub source tags. These releases do not publish to npm or claim complete operation and
eight-platform qualification. The original `v1.0.0` tag and its release assets
are immutable. Version `1.0.1` changes the OMP `/login` provider selector label
to **Crux OmniRoute Provider**, supports an explicit profile-scoped switch from
runtime environment variables to a newly entered native endpoint and key, and
makes `/omniroute`, `/omniroute-admin`, and `/omniroute-pricing` the primary
commands while keeping the former names as aliases. Model names and native
credentials continue to use provider ID `omniroute`.

Version `1.0.2` validates API keys through the protected authentication route,
accepts guided endpoint input for local and remote hosts, and separates initial
checking and verified catalogs without compatible chat models from failures.

Version `1.0.3` separates immutable upstream integrity checks from latest-release
monitoring, adds OMP 18.12.6 to the host smoke matrix, and refreshes contributor
and installation guidance. Its OMP source and development SDK pins remain at
18.12.5; compatibility testing does not assert a source upgrade. The reviewed
maintenance decision remains valid only for that exact host/source pair and its
supporting artifact record. The 1.0.3 release required the package job and all
three host-smoke jobs, including 18.12.6, to pass for its final source commit.
The additional job has not been added to branch protection's required contexts.

Version `1.0.4` adds explicit pending-connection recovery, session-safe
inference bindings, source and catalog diagnostics, and OMP 18.16.0 host
coverage while retaining the 18.12.5 source and SDK pins. The package job and
all four host-smoke jobs must pass against the final source commit, and the
final archive must receive its own verification before release. Publication
requires those final receipts; the intermediate 18.16.0 smoke does not satisfy
them. Distribution uses GitHub only, with no npm publication or global
OMP installation. No inference or administration write is automatically
replayed after an uncertain outcome.

The 1.0.x release notes disclose the limited qualified operation set and
platform evidence. Versions `1.0.2` and `1.0.3` carry no eight-platform qualification
receipt: evidence for earlier source and package archives does not qualify a new
archive. Version `1.0.4` likewise has no eight-platform qualification
receipt. The operation eligibility guards stay enabled, and the current coverage
limits must remain visible in release notes.

These GitHub-only releases use the existing clean-source exporter, reviewed
notes, signed source commit and annotated tag, exact-archive verification, native
smoke, and public download checksum checks. The export manifest remains a
preparation record: its `github-release-and-npm` target is not a receipt for npm
publication. The GitHub Release and public asset hashes establish what was
actually published.

The exporter compares each tracked file with its committed Git bytes using a
streamed SHA-256 digest. Large generated contracts do not require buffering a
second full copy of each Git blob or raising subprocess output limits. A
failed Git read or mismatched digest still rejects the export.
Package verification measures decoded TypeScript and JavaScript string literals
when checking entropy, so an escaped NUL delimiter is not mistaken for random
credential material. Escaped high-entropy values remain rejected. The key-import schema's exact public
regular expression is recognized in the generated operation and source documents.
The discovery and catalog receipts name ten files in OmniRoute’s dashboard.
Their paths and hashes were checked against the pinned release archive. The
exporter recognizes those paths only in the reviewed receipt bytes. It also
recognizes the synthetic invalid model ID used by the discovery rejection test
only when that test matches its reviewed digest.

Relocated native test imports are accepted only for exact reviewed fixtures and
producer inputs, with their signed core and source hashes checked. Two staging
inputs omitted from the package are checked against the source checkout. Exact
public syntax and synthetic fixture values are recognized by file digest and
literal; all other content remains subject to credential scanning.
The package includes the active signed gateway repair capsule. Earlier repair
capsules remain available in Git for their corresponding source releases.
Isolated ingress failures export only bounded categories for missing modules,
read-only output, denied permissions, compiler panic, configuration loading,
type errors, or process creation. Unknown failures remain unclassified; raw
compiler messages and private paths are not uploaded.

The stricter fully qualified npm/GitHub workflow below remains unchanged. Do not
rerun that workflow against the already published `v1.0.0` tag or replace its
immutable version with different bytes. Later publications use a new version
and the applicable qualification requirements.

## 1.1.0 release candidate

The version planner selects 1.1.0 for the OMP 19.4.3 host repair and current-key
usage and session commands. Use the GitHub-only qualification and publication
workflow below. The existing v1.0.4 release remains the published installation
target until the candidate passes the operation inventory and eight-platform
requirements. The bounded Linux host checks are recorded in
[maintenance](maintenance.md#omp-1943-compatibility-review).

## 1.0.5 release candidate

Version `1.0.5` adds buffered inference recovery with five total attempts and a
30-second delay by default. Both settings are configurable. Incoming events are
drained independently of the response consumer; failed partial generations and
their speculative tool calls are discarded before a fresh attempt.

Successful buffered messages publish their content lifecycle before the terminal
event. A terminal-only tool message can be interpreted as an empty response by
the host's replay-safe wrapper. Qualification must observe a real read result in
the subsequent request, not merely the presence of a tool call in the final model
message. Linux x64 glibc smoke against the pinned OMP `18.12.5` release asset
observed that read and continuation after this repair; other platforms still
require their own native results for the final archive.

An isolated Linux x64 check using the official `18.12.5` host and the source
extension observed a dropped response, a refused connection while the fixture
gateway was down, and recovery after a 30.032-second default retry wait. The
original user prompt was unchanged, failed-attempt text remained hidden, and
one native file read supplied its real result to the continuation request.
This is source-extension evidence, not qualification of the final package
archive or of another operating system.

Archive verification compares canonical package-directory identities rather than
lexical path spellings. This preserves destination and symlink checks while
handling macOS temporary-directory aliases and native Windows normalization.

Windows profile configuration requires a protected native access-control list,
not POSIX file-mode bits. Only the current user, SYSTEM, and Administrators are
trusted; inherited broad access and symbolic links remain rejected. Native
Windows smoke must exercise this protection and the real login lifecycle.

The login smoke completes `/login` with Tab and waits for the rendered argument
hint before sending Enter. Native Windows observations showed that Enter on the
open command completion changed `/login` to `/login ` without opening provider
selection. Completing the command explicitly avoids treating that transition as
submission; no extra Enter is sent blindly.
The research trace localized a pending startup wait to saving the optional setup
invitation preference; it did not identify the particular filesystem or Windows
access-control subprocess responsible. This informational save now runs outside
startup. Configuration-consuming commands cancel it and wait for transaction
cleanup before reading configuration; a stuck transaction remains unavailable,
not bypassed. Official, unmodified Windows x64 and arm64 qualification remains
required for the corrected source.
The setup smoke recognizes the explicit `yes/no` hint when a native terminal
redraw places its erase marker and box border directly after the word `no`.
It still requires the full environment-to-native confirmation and fail-closed
credential warning before sending the fixture's affirmative response.
The native ACL diagnostic subsequently localized a failure to loading `Get-Acl`
inside Windows PowerShell. Permission reads now use the framework APIs directly;
the actual creation and verification helpers passed on x64 and arm64. An official
login run still found the canceled invitation transaction settling. Cancellation
now reaches each ACL child, and configuration ownership remains held until that
process closes, including when its abort callback precedes process exit. These
diagnostics establish the corrected boundaries, not final native acceptance.
The arm64 runtime comparison passed the same ACL helper from PowerShell, including
under the Bun test runner, but timed out under Bun tests launched from Git Bash.
The native configuration test step therefore uses PowerShell without removing
tests or increasing their timeout. The official x64 login subsequently reached
API-key validation but did not finish setup. The bounded diagnostic now records
fixture verification/model-request completion and closure during that setup;
these observations do not establish a cause or replace native acceptance.
Both official Windows architectures subsequently completed the fixture's key
verification and model-list HTTP responses, while setup still timed out. The
research-only scenario now exercises that setup path and captures progress and
activation-refresh entry/completion markers before stopping its owned terminal.
Missing completion can also mean rejection; completed fixture responses do not
alone establish that validation, configuration persistence, or activation finished.
The provider overlay is restricted to three disposable installed sources, as described below.
The host-side research sink accepts the added setup markers 41–44 explicitly;
an actual patched-module probe rejected adjacent unsupported markers, strings,
and fractional values. This fixes trace delivery, not the Windows setup stall.
The baseline gate accepts either the original submission failure or the observed
setup timeout after both fixture validation responses completed. A successful
setup, another dialogue stage, or missing validation responses does not satisfy
the setup-failure gate; the selected reproduction is recorded before tracing.
Both the builder and instrumented-scenario wrapper enforce that same setup
reproduction boundary. A wrapper mismatch previously prevented instrumentation
from starting; that failure was not evidence of an instrumented-host crash.
Research command failures retain only their exit/timeout classification, not raw
output; a bounded scenario record is written before checking host startup.

The Windows native setup smoke retains its 75-second UI and network allowance
and budgets up to 28 sequential private-ACL helpers at 30 seconds each, for
915 seconds total. The original 15 cover setup through the pre-persistence
refresh. After native credential persistence, activation can require 11 more:
two binding reads, one recovery read, one commit read, six write checks, and
one post-commit read. A separately executed manual refresh can add two reads.
Individual helper limits, security checks, and other platforms' deadlines do
not change.

Host login success reports credential persistence, not completed activation.
The smoke sends one manual refresh and waits for the provider's native-profile
`catalog ready` notification with nonzero chat-model and live-row counts before
stopping the owned terminal. Pending, unavailable, or environment-sourced
readiness is not completion. The provider's binding synchronization compares
the saved native key with the staged candidate, validates the live catalog,
commits the pending configuration, and reloads it before native readiness can
report this state. If completion is not observed, the smoke fails at its outer
deadline; there is no timed success or extra login Enter.

Official run `42981036057` completed setup on both Windows architectures but
the subsequent persisted Chat Completions command reached its 20-second outer
deadline. Its login diagnostic records completed setup requests, not the cause
of that later timeout. A successful persisted-profile startup can perform five
sequential configuration reads: one at registration, two around credential
resolution in the startup refresh, and two in the session refresh. Each read
checks the directory and file together in one Windows ACL child, bounded at 30
seconds. The startup credential lookup has its own 10-second cancellation;
that signal does not bound the configuration reads. The persisted inference
smoke therefore retains its 20-second command allowance and adds `5 * 30`
seconds on Windows only, for 170 seconds. This is an outer allowance, not a
change to ACL limits, credential validation, or security checks. Environment
inference and other platforms retain their existing deadlines. These source
bounds do not prove the observed timeout's cause or qualify either platform.

In run `42982723874` at `a29a9cf`, both Windows architectures reached host
login success but the later persisted inference exited with activation pending
and the model unavailable, rather than timing out. The former six-second stop
after sending refresh could interrupt activation, but that run alone does not
prove the interruption caused its failure. The completion gate above must be
exercised on the unmodified official hosts and exact final archive; this change
is not platform qualification.


In the instrumented Windows research run `42974498638`, helper 1 ran from
5,773 to 31,221 ms and helper 2 from 31,223 to 53,722 ms, both within their
individual limits. Helper 3 started at 53,723 ms and was still pending at
74,845 ms, shortly before the 75,001 ms outer expiry. No dropped or overflowed
observations were reported. This supports cumulative outer-budget clipping,
not a demonstrated deadlock or a reason to increase production helper limits.
The observation does not establish that the remaining helpers complete: only
successful official native Windows jobs for the final archive can supply that
qualification evidence.

Official [diagnostic run `43054655900`](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/43054655900)
subsequently completed both `windows-x64` and `windows-arm64` target qualifiers.
Their terminal results report `target-passed` for source
`8d1a0da3be91584b451e42243005eec387f55b5b` and package SHA-256
`4ac403aa455cb649a8dfd11d22c593f2007e2b16f62daee386c0af87d25ccd91`.
The earlier incomplete diagnostic snapshots are not evidence of a continuing
login failure. These results qualify those tested Windows inputs only; the final
integrated source and archive still require fresh results for all eight targets.

When native Windows login stalls after command rendering, manually run
`windows-input-diagnostic.yml` to compare terminal transport with the pinned host.
The transport jobs send only fixture `/login` text and one carriage return to an
owned raw-mode console child, then upload bounded hexadecimal input and decoded
key fields. The child restores its input mode before exiting. Missing input,
timeout, or truncation fails the transport diagnostic. Separate native-host jobs
use the existing package exporter and target preparation. The package job stages
the verified source archive, signed derived tree and receipt, and only the pinned
Bottleneck test archive; native jobs reverify those inputs and the same-run
package before downloading the provenance-pinned OMP host. The diagnostic export
is marked `github-only` and does not authorize publication.
`OMP_SMOKE_LOGIN_DIAGNOSTIC_PATH` enables read-only observations around the real
terminal Enter. Only allowlisted state is uploaded; raw editor values are not.
Neither diagnostic replaces any native qualification result.

The diagnostic's `acl_only` input runs a bounded PowerShell input/EOF handshake
and the actual private-directory and file ACL helpers on both Windows
architectures. It records phase status and duration only, not paths, ACL contents,
or credentials. This isolates persistence failures without repeating the full
login smoke and never supplies qualification evidence.
With `acl_only`, the same helper also runs in isolated Bun CLI and Bun test
processes under both Bash and PowerShell. Each comparison writes only bounded
phase, timing, and fixed-stage failure fields. This distinguishes shell/runtime
transport failures without increasing the helper's timeout or changing ACL rules.

The native-host packet is initialized after host and archive verification and
before native interaction. It retains bounded run and source identifiers, the
archive SHA-256, verified host SHA-256 and version, and native architecture.
An interrupted run may retain only initial unavailable observations; the packet
is not evidence of readiness or qualification.

Successful transport delivery alone does not prove that the host editor accepted
or submitted the command. Actual-host diagnostics must retain real terminal input
and distinguish editor focus and draft changes from submission readiness. The
optional `OMP_TUI_DEBUG` interface can expose component state when supported by
the exact host binary; an absent interface is an unavailable observation, not a
passing result. Editor text and cursor observations do not establish that the
host's startup submission gate is open. Never substitute injected debug keys or
an instrumented replacement host for native release qualification.

Diagnostic editor matching uses the returned state fields rather than compiled
class names. A later read-only sample allows the host to process the single Enter;
it does not send another key or prove that submission is enabled. Diagnostic
sampling can perturb timing and must not be used as a qualification result.
Draft observations expose only a fixed category, length, and line count, not raw
text, distinguishing an emptied draft from a completed command with whitespace.

The manual `windows-login-research.yml` workflow builds the pinned OMP 18.12.5
source on a disposable GitHub-hosted Windows x64 runner with experimental Bun
1.4.2. It checks the source archive, native addon, compiler template and
instrumentation patch digests, installs only the three filtered upstream
workspaces with the frozen lockfile and lifecycle scripts disabled, and builds
the unmodified and instrumented hosts serially. The filtered dependency graph
contains accepted high-severity advisories in sharp, zod and adm-zip; this
research use is not a release approval. The hosted runner is not a Linux
namespace sandbox and the install uses network access.
Source acquisition closes the downloaded temporary file before its verified
atomic rename, including on Windows where an open handle otherwise prevents
the rename. Cached archives still require the pinned digest before extraction.
The Linux export job supplies the same-run checkout-matched provider archive
to the native runner. Source and installed dependency hashes stay fixed across
each build; only the coding-agent binaries and the pinned stats compiler's
`packages/stats/dist/client` output are excluded from the input-tree digest.
Unexpected input changes stop research and retain a bounded changed-path list.
The bounded native input trace distinguishes terminal receipt, decoded Enter,
focused editor dispatch, autocomplete handling and the bootstrap submit gate.
Startup checkpoints distinguish stream-publisher, extension-hook and session
reconciliation waits; the trace never opens the gate or substitutes a passing
result when initialization remains incomplete.
Raw transport samples omit ESC-only traffic; CR/LF categories, decoded Enter,
and semantic setup checkpoints remain observable. This avoids exhausting the
256-event buffer with terminal-control traffic before setup completes. The
32-KiB bound and overflow reporting remain unchanged; filtering is diagnostic
only and does not change terminal input or provider execution.
The research-only provider overlay is applied only after the disposable installed
package matches every archive file. Only `src/index.ts`, `src/config.ts`, and
`src/private-path.ts` may change; each original and resulting hash, plus the
combined patch hash, is recorded separately from the archive digest.
The baseline installation remains unchanged. A host-owned global sink records
integer await markers without importing a second trace module. Its provider-entry
sentinel must be observed before a missing later marker can identify a pending
await. Missing sentinels, invalid or overflowing samples, and nonreproducing
runs remain inconclusive. One trace client retains its cursor across the early
sample and a bounded final sample before timeout termination; cleanup still runs
if that sample fails. Neither the single Enter nor the dialogue deadline changes.
For a terminal staging error, research records only the fixed-schema diagnostic
and takes a final trace sample before terminating the owned process. Observation
and cleanup are bounded; an unavailable sample is not evidence of success.
A baseline staging error qualifies as a reproduction only after the same seven
dialogue steps and both completed, closed, successful validation responses as a
setup timeout. Archive and binary identity checks remain mandatory.
Configuration and Windows ACL markers are armed immediately before native login
and cleared when its promise settles, covering pre-prompt configuration loading,
persistence, and activation refresh without recording paths, values, or output.
The preceding invitation settlement remains outside that window.
These markers locate the remaining wait; they do not establish its cause until
the exact dependency and its outcome have been inspected.
For ACL markers 80–85, `id` identifies the invocation (1–256; later
invocations are not recorded), `a` is the marker, and `b`, `c`, `d` encode
elapsed whole milliseconds as a big-endian 24-bit integer from the instrumented
host trace initialization, saturating at 16,777,215 ms. Marker 80 precedes
`execFile`; 83 precedes awaiting its callback promise; 81 marks the callback;
82 marks child close; 84 enters the close-wait finally; and 85 leaves it. The
order of callback, close and finally is observed, not assumed. Marker 86 is
emitted in the host when each trace read is handled and uses the same clock;
the timeout sample's marker provides the upper observation boundary, not the
exact host termination time. The smoke process separately records
`timeoutElapsedMs` from its own monotonic timer arm to callback; its clock epoch
must not be compared directly with the host clock. Setup uses the existing
75-second smoke deadline and the ACL helper retains its 30-second deadline.
Timing differences can distinguish a helper started shortly before the outer
cutoff from one already pending much longer; missing, saturated or overflowing
trace remains inconclusive and neither marker completion nor callback proves
success. No paths, values or subprocess output are added to the trace.
The source exporter treats archive output names as local paths, so Windows drive
letters are not interpreted as remote tar destinations.
Package scanning recognizes validated Python digest/integrity assignments and
immutable schema-field references without exempting their assigned values;
opaque credential-like values remain blocked in both Python and TypeScript.


The provider fixture uses the checkout-matched exported package. The real
fixture runs against the baseline first; the instrumented dialogue runs only
when the baseline reports the same submission failure. The seven-day artifact
contains bounded observations and source, package and binary hashes, not host
binaries, upstream archives or raw logs. A missing platform dependency, build
failure, incomplete observation, or baseline that does not reproduce stops the
research; none is a passing result. These experimental hosts and observations
cannot replace official, unmodified Windows qualification.

The candidate uses the protected publication workflow below. The selected
destination for 1.0.5 is `github-only`; npm publication is postponed. Prepared
source, local checks, and refreshed operation evidence are not a publication
receipt. Complete operation coverage, eight native results for the same archive,
verified signatures, and the protected `release` environment with its required
reviewer remain mandatory. GitHub-only does not relax these qualification gates.

The current source inventory is pinned to OmniRoute v3.8.53. Earlier eligibility
is retained as history, not carried forward as active acceptance. The
[generated inventory](generated.md#operation-inventory) owns the current operation
counts. Every unqualified operation blocks protected publication.

### Remaining qualification pipeline

Generated unknown authorization and side-effect attributes identify missing client
qualification, not missing server access controls. Packets begin at actual source
route files and retain explicit operation membership; shared persistence or
lifecycle ownership determines any merge. Reads and dependent writes can be
accepted separately without losing residual blocked IDs.

Process one source-owned route family at a time:

1. Review its pinned handlers, imports, framework behavior, authorization, and
   request/response contracts, including response redaction.
2. Implement the client adapter and isolated backend fixtures, with explicit
   side effects, mutation preflight, cancellation, and uncertain-outcome handling.
3. Independently observe successful and denied requests, errors, target drift,
   and mutation reconciliation against the pinned implementation. Expected
   outcomes must not come from the helper generating the observed result.
4. Review and bind the actual outcome to exact source and test bytes, regenerate
   contracts, then run qualification freshness and contract verification.

Advance only operations with that evidence. Do not substitute generated default
attributes, broad route exclusions, or successful catalog reads for qualification.

For a local development check, first run the owning direct tests against the
current source so their fresh observations exist. Then select existing verified
operations by their exact inventory IDs, repeating the option as needed:

```sh
bun scripts/verify-qualification.ts \
  --operation 'GET /healthz' \
  --operation 'GET /readyz'
```

The command checks each selected direct outcome against its reviewed result and
runs its existing owning fresh verifiers. Select every operation required by an
owning family or cohort; an incomplete group fails. The JSON result identifies
itself as `development-subset` and lists the exact IDs. It does not establish
that unselected backends were replayed, and it is not release qualification or
publication evidence. With no options, the command retains the full
qualification behavior and output.

The protected environment must also allow the selected source branch or release
tag. With self-review prevented, the account dispatching the publication cannot
approve its own deployment; use a distinct authorized initiating account or a
separately authorized reviewer. Only the optional `github-and-npm` destination
requires `NPM_TOKEN`, provisioned through GitHub environment secrets rather than
release notes, issues, or committed configuration.

## Export a reviewed source snapshot

Release preparation requires the pinned Bun toolchain, an existing Node.js/npm
installation for `npm pack`, and `tar` and `zip` on `PATH`. It does not install a
missing package manager automatically.

`bun run scripts/export-release.ts` requires a clean Git worktree, tracked
release inputs, and bytes matching the current `HEAD`. The manifest records the
full source commit. The exporter builds in a fresh sibling directory, verifies
that the output contains exactly the five manifest artifacts plus
`SHA256SUMS.txt` and `release-manifest.json`, then replaces the output directory
atomically. A failed build leaves an existing output directory in place.

The fifth artifact, `OMP-OmniRoute-Provider-v<VERSION>-release-notes.md`, is an
exact byte copy of the reviewed `CHANGELOG.md`. Its hash is part of the release
manifest and approval receipt. The release workflow uses this exact file as the
GitHub Release description when it creates the draft and resets the description
from the same file immediately before publishing.

Package verification applies a portable tar member preflight before extracting
an archive. It rejects traversal, links, duplicate and Windows-ambiguous names,
special files, entries outside the package allowlist, and Python interpreter
cache or bytecode paths. The npm package excludes those local Python artifacts;
archive verification also rejects them before creating an extraction directory.
Cross-platform smoke
jobs receive the one prepared `.tgz` archive together with its expected SHA-256;
the verifier hashes and stages those exact bytes without modifying the caller's
archive. Packed package name and version must match the reviewed source manifest.

The release manifest says the assets are `prepared` for GitHub Releases and
npm. It is not a publication receipt. The workflow does not run on tag pushes;
an existing signed tag alone cannot publish a release.

## Qualification receipt

For a full manual qualification of OmniRoute 3.8.54, set the workflow input
`approved_official_image_sha256` to
`2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32`
when the hosted image pull is approved. The Linux package job pulls that
manifest once into a private rootless Podman store. The backend tests use
that store with disabled network access and disposable data. The preflight
and ingress-only modes leave the image unstaged.

Finalize version and host-matrix edits before refreshing operation qualification.
The test-source fingerprint includes the package manifest and lockfiles, so even
a version-only manifest change makes the previous operation receipts stale.
Follow the [source-bound qualification procedure](contracts.md#qualify-behavior-independently):
rerun the active suites, compare fresh observations and bindings with their
reviewed references, and only then write new content-addressed receipts and
regenerate the inventory. Do not remove manifest binding or bypass the freshness
check to clear release CI. This refresh preserves the qualified operation set;
it does not qualify additional operations or platforms.

Before manual publication, prepare a reviewed JSON qualification receipt with
this shape:

```json
{
  "schemaVersion": 1,
  "release": {
    "version": "<VERSION>",
    "sourceRevision": "<40-character commit SHA>"
  },
  "producer": {
    "repository": "<owner/repository>",
    "runId": "<GitHub workflow run ID>",
    "workflowPath": ".github/workflows/qualification.yml",
    "workflowName": "release-qualification",
    "workflowSha256": "<SHA-256 of the workflow file at sourceRevision>"
  },
  "packageArchiveSha256": "<SHA-256 of the manifest .tgz artifact>",
  "targets": [
    {
      "id": "linux-x64-glibc",
      "status": "passed",
      "version": "<VERSION>",
      "sourceRevision": "<same 40-character commit SHA>",
      "archiveSha256": "<same package archive SHA-256>",
      "evidenceRef": "evidence/linux-x64-glibc.json",
      "evidenceSha256": "<SHA-256 of that target evidence>"
    }
  ]
}
```

The `targets` array must contain exactly these eight IDs: `linux-x64-glibc`,
`linux-arm64-glibc`, `linux-x64-musl`, `linux-arm64-musl`, `darwin-x64`,
`darwin-arm64`, `windows-x64`, and `windows-arm64`. Every target must report
`passed`, the manifest version and source commit, and the exact same npm archive
hash as the release manifest. Each target must provide a safe relative path to
a regular JSON evidence file beside the receipt, plus the SHA-256 of its actual
bytes. Evidence files are limited to 1 MiB and must repeat the target ID,
`passed` status, version, source commit, and archive hash. Evidence paths cannot
contain symlinks or leave the qualification bundle.

Each evidence file is a JSON object with `schemaVersion: 1`,
`recordKind: "omniroute-target-qualification"`, and the same `id`, `status`,
`version`, `sourceRevision`, and `archiveSha256` fields as its receipt entry.
It also records the producer repository, run ID, workflow path and name, the
workflow-file digest, and the exact target job name. `host` must identify the
expected native OS, architecture, and Linux libc. `smoke` contains the exact
command naming the package archive, exit code zero, captured non-empty output
and its digest, plus `install-package` and `package-smoke` checks with passed
status, captured output, and matching output digests. The target-specific run
must retain the native outputs so the receipt can be checked against their
actual bytes. Each target also includes `regressionSmoke`, a separate successful
OMP 19.4.3 run with its output and SHA-256. Both aggregation and the standalone
release gate verify its pinned host identity, native target, and exact same npm
archive against the OMP 19.4.4 primary run. Missing or altered regression output
fails qualification.

Every native smoke run must also complete a confirmed administration cycle
against disposable model-combo-mapping data: read the absent collection baseline,
create one mapping through the installed OMP interface, read its exact runtime
row and capture its ID, confirm deletion using that ID, and read the cleaned
collection. Both changes require typed confirmation and each is dispatched once.
The fixture injects acknowledgement loss after each state change by returning an
incomplete JSON body; HTTP status and headers may arrive, and the HTTP response
finishes, but no valid acknowledgement is received. Both outcomes remain unknown.
Runtime reads do not establish durability. The proof
binds authorization, exact create and bodyless delete requests, the item preflight,
and absence of unexpected administration requests. The target collector and
standalone release gate apply the same complete native-output validator; labels
and output hashes alone cannot qualify a target.

The two Linux musl evidence files also require a strict `runtime` binding.
It binds the source revision and package archive to the exact runtime-provenance
file, architecture-specific base digest, built image ID, signature-check
count, installed APK database hash, and canonical package inventory. The
standalone release gate and the workflow aggregator use the same validator;
missing, extra, mismatched, or incomplete runtime fields block approval.

The qualification bundle is uploaded as the exact artifact
`cruxomni-release-qualification` from the successful same-repository
`release-qualification` workflow at `.github/workflows/qualification.yml` for
the same source commit. GitHub Actions must report exactly one completed,
successful job named for each supported target. The release workflow checks the
run name, workflow path, event, repository, source commit, job conclusions,
artifact owner, and producer metadata before downloading the bundle. It contains
`qualification-receipt.json` and the referenced `evidence/*.json` files. The
files must retain those paths in the artifact. The release gate verifies each
evidence file's bytes against the receipt and checks the native smoke fields.

The `release-qualification` workflow is manual-only. It prepares the package
once, runs source, contract, and documentation checks, then downloads and tests
that exact archive on native glibc Linux, macOS, and Windows x64/arm64 hosts.
Each target downloads the pinned OMP 19.4.4 and 19.4.3 binaries and checksum
files recorded in provenance, checks their digests and checksum entries, and
retains separate actual smoke output for each host and the same archive. The aggregate step validates the output bytes and identity before it
writes the receipt and evidence bundle. The release gate also checks the
successful workflow run and all eight native job names.
In full mode, the package job also runs the Linux x64 target after export and
uses its two verified OMP binaries and the staged stock image for the single
fresh qualification replay. The target evidence retains both provider host
observations for the exported archive. Release 1.1.0 and later require all eight
registered provider routes and both validated host receipts at approval and
qualification reuse; preflight, ingress-only, and incomplete provider runs do
not establish this proof. Earlier releases retain their original requirements.
Choose the publication destination when dispatching qualification; it is recorded
in the prepared manifest and must match the later release workflow destination.
Changing the destination requires a new qualified archive and approval receipt.

For the separate Windows ACP owned-process investigation, run
`bun run scripts/release-gate.ts verify-native-acp <run-id> <signed-revision> <private-output-directory>`
from a clean checkout at the exact signed source revision with `GH_TOKEN` set.
The existing output directory must be private. The collector authenticates GitHub
Actions metadata, requires both Windows architectures in the same successful
first-attempt run, verifies artifact archive digests and source/test bindings,
and writes a content-addressed proof for review without printing credentials or
private paths. After review, retain those exact bytes as
`provenance/qualification/native-acp-<sha256>.json` in a signed descendant
commit. The ACP eligibility record must name it in `nativeEvidence` as
`{ "artifact": "provenance/qualification/native-acp-<sha256>.json", "sha256": "<sha256>" }`.
The generator verifies the signed producer and retention commits, ancestry,
retained bytes, both target summaries and current tested input identities. The
test source closure must not change after the native run, even temporarily.
The proof is not release approval: separate current Linux ingress, handler and
database lifecycle observations remain mandatory. The owned fixture does not
establish confinement of arbitrary production executables. Historical native
observations cannot substitute for evidence bound to current source and test bytes.

The thinking-budget settings read uses the same shared cold/warm native replay
as the other reviewed settings reads. Its hosted replay applies a hash-checked,
process-terminating boundary to the model-capabilities functions that the GET
must not call. The handler and its management authorization remain upstream
source. Any call across that boundary fails the sandbox run. Changes to the
cohort catalog or producer require fresh ingress captures for every affected
profile before the qualification records can be updated. The five management
configuration reads also require a separate shared cold/warm native replay;
their matched HTTP profile stages an exact, read-only fixture patch for the tier
configuration query and source closure. Their public responses contain bounded
counts and flags rather than model names, patterns, version overrides or IPs.

The Windows parent smoke deadline is 55 minutes, covering the sequential setup,
persisted inference, and administration allowances; other native targets retain
20 minutes. Each target runs both host versions sequentially. Native
qualification jobs and the Windows host diagnostic have a 150-minute job
limit to leave time for both runs, preparation and teardown. On interruption,
timeout, or output overflow the collector fails. It does not use a reusable
Windows PID to terminate a tree: it requests termination of the live wrapper and
waits for exit, but unconfirmed descendant termination retains the workspace and
reports potentially running descendants. A wrapper that fails to exit within the
bounded wait is also reported. The same fail-closed behavior applies if the wrapper
already exited with pipes held or tree termination fails. Partial
evidence is removed; cancellation is checked through evidence writing and cleanup.
Cleanup errors remain failures and do not replace the original subprocess details.
These bounds do not qualify Windows administration or replace successful evidence
from the final archive.

The two musl jobs rebuild the runtime from the immutable architecture-specific
Bun 1.4.2 Alpine child-image digests and the frozen package list in
`provenance/musl-runtime.json`. If the recorded Alpine URL returns HTTP 404,
the job requests the same architecture and package filename from the Huawei
Cloud Alpine mirror, which retains older package revisions. This mirror is not
an immutable archive and availability is not guaranteed. Either source must
match the recorded size and SHA-256; `apk verify` checks every package signature
against the key in that exact base image. Image construction and package installation have
network access disabled; package scripts are disabled and no repositories are
configured. Before starting a runtime container, the job copies its installed
APK database from a created, unstarted container and requires the exact
41-package name, version, and architecture inventory recorded in provenance.
Runner, Docker daemon, and image architecture must all be native and agree.

Only after those checks does the job run the existing target qualification in
the rebuilt image against the same archive prepared by the workflow. The
qualifier fetches the exact manifest source commit into a fresh shallow
repository, validates its Git tree bytes against that commit, and confirms the
snapshot has no links, remotes, alternates, private Git configuration, ignored
state, or additional files. After validation it adds one empty `node_modules`
mount point for a writable temporary dependency filesystem. It mounts this
isolated snapshot and the release archive read-only; package dependencies,
temporary files, and target output use separate writable mounts. It never
mounts the live runner checkout. The smoke
container has a unique task name, owner label, and cidfile. Cleanup verifies
those identities, stops or escalates the owned container, removes it before
releasing mounted paths, and removes only its unique image tag. If Docker cannot
confirm removal, the mounted paths stay in place for safe recovery. The
container receives only the source revision and workflow identity needed by
the existing qualifier, with no GitHub token or Docker socket. The smoke
container uses ordinary job networking to install the frozen Bun dependencies
and download the pinned public OMP binary. This workflow does not claim a
network-isolated smoke.

The advisory review is bounded to the recorded Alpine runtime inventory and
the source snapshots named in provenance; those sources have different
coverage and do not establish the absence of every vulnerability. A verified
runtime build is only a prerequisite. It does not qualify either platform by
itself. An initial local x64 attempt failed because Docker's temporary
filesystem blocked loading OMP's embedded native addon. Offline probes using
the exact pinned musl binary loaded that addon successfully when the temporary
mount explicitly allowed execution; the qualifier now uses that mount option.
The loader's `releases/latest` URL was a manual recovery hint, not an automatic
download. A local x64 development smoke passed against source revision
`570b0c1c0072cebeefb726031abd7ecece50241e` using a package archive packed from
that same snapshot (`de76624e73e355e44a47cbfa1ce4c7a6e90f26c86be2de99cc7cb6b576f14923`).
The run verified the musl platform, installed package bytes, and plugin lifecycle;
its detailed output remains in the private task record. This development run is
not a trusted platform receipt. There has been no local arm64 runtime run.
Trusted platform qualification still requires the same-archive workflow and its
validated receipt.

Operation coverage is read from `contracts/operations.json` and
`contracts/release-eligibility.json`, not inferred from a short list in the
receipt. Every invokable operation needs its verified, source-bound evidence.
Every non-invokable operation needs a source file, source hashes, and a reason.
Any operation whose coverage remains `unqualified`, or whose invokable evidence
is missing, blocks approval. A receipt for only the currently verified
operation subset does not satisfy the full operation inventory.

On a clean checkout of the tagged commit, create release assets and calculate
the exact approval receipt:

```sh
bun run scripts/export-release.ts --publication-target github-only
bun run scripts/release-gate.ts receipt release /path/to/qualification-receipt.json github-only
```

The command prints `approvalReceiptSha256`, which binds the exact bytes of both
`release-manifest.json` and the qualification receipt; the manifest in turn
binds the versioned release notes to `CHANGELOG.md`. To verify the digest
before dispatching the workflow:

```sh
bun run scripts/release-gate.ts approve release /path/to/qualification-receipt.json <approvalReceiptSha256> github-only
```

The gate checks all artifact hashes, rejects stale or unmanifested files, binds
the receipt to the clean tagged commit, checks all eight targets against the
same npm archive, and blocks on unqualified operation coverage. It reports
`ready-for-protected-approval`; this is a pre-publication result, not evidence
that anything has been published.

## Compare development performance

Use a separate baseline checkout with the same installed SDKs and toolchain:

```sh
bun scripts/benchmark.ts <baseline-checkout> <report.json>
```

The report binds both source trees, records five isolated-process samples after
one warmup, and compares medians for module startup, administration registry
loading, process memory, fixture discovery, and package size. Discovery projects
1,000 local fixture models and excludes network latency; module imports do not
measure interactive startup. Keep the report with release evidence, record the
baseline revision, and investigate regressions rather than treating noisy local
timings as platform qualification.

## Manual publication

Run `signed-release` with the existing signed tag, the exact
`approvalReceiptSha256`, the successful qualification workflow run ID, and an
explicit destination. `github-only` is the default for 1.0.5. It never reads an
npm credential, queries npm, or publishes an npm package. It reads and verifies
the exact GitHub tag, notes and assets, creates a draft only after confirmed
absence, and publishes only a matching draft. An already exact published release
requires no mutation. Each effect is followed by a fresh GitHub read; uncertain
or mismatched state stops without replay.

Both destinations retain tag and source signature validation, the producer's
exact package and manifest, complete operation coverage, all eight named native
jobs, and the approved receipt. The publish job repeats these checks after
environment approval. The optional `github-and-npm` path additionally reads both
destinations, verifies npm archive integrity, and requires the matching npm package
before publishing GitHub. GitHub-only makes no claim about npm publication.

Publication readback streams each asset with the approved file's exact byte
length as its limit and compares its bytes. The combined destination also verifies
the npm archive SHA-256 and disables npm transport retries. Metadata responses
are limited to 8 MiB; larger or incomplete readbacks stop reconciliation.

The repository must configure the `release` environment with at least one
required reviewer. Both release jobs query the actual GitHub environment API and
validate its `name` and `protection_rules`; the publish job repeats that check
after approval. Only `github-and-npm` additionally requires a non-empty
`NPM_TOKEN` environment secret before any publication. These protections are
repository settings and cannot be established by the workflow file alone.
See GitHub's [deployment environments API](https://docs.github.com/en/rest/deployments/environments#get-an-environment).
If a publication operation or readback fails, its outcome may be uncertain. Stop
and reconcile every selected destination before authorizing another protected
workflow run; failed effects are not automatically repeated. Missing or extra
assets, changed notes, mismatched tags or selected npm bytes, unavailable required
credentials, and inconsistent states block further mutation. No asset overwrite, unpublish, version
bump, or bypass of the protected environment is part of recovery. Evidence
archives created by this workflow are reproducible; an older draft whose evidence
archive differs must be investigated rather than overwritten.

After successful npm authentication, a package-wide registry 404 is treated as
absent for the protected first-publication path. Existing package metadata must
still match the exact package identity and version inventory; other registry
errors stop reconciliation. Successful `whoami` authenticates the read but does
not prove scope ownership or publish entitlement. The protected token must have
the required permission; a rejected or uncertain publish stops without replay.
Do not create a package outside the protected workflow to bypass its controls.

No receipt in this document or in the release automation qualifies version
`1.0.0` by itself. Qualification requires the matching external target evidence
and complete operation coverage described above.

A private batch candidate can be assembled after the exact direct test run,
family builders and signed Windows ACP proof finish. Keep the manifest and output
under `.agents/state/`, and run:

```sh
bun scripts/assemble-qualification-candidate.ts /absolute/private/manifest.json /absolute/private/new-output
```

The UTF-8 JSON manifest has `schemaVersion: 1`, `baselineRevision`,
`testedRevision`, `evidenceRevision`, `acpSha256`, and `exitCode: 0`. Supply
absolute private paths in `log` and `files`, their byte digests in `logSha256`
and `filesSha256`, and an array `builders` of absolute paths to the completed
family `candidate.json` files. `newOperations` is an array of objects with the
exact `operationId` and its full passing test name in `passName`; `allowedSkips`
contains only the exact names of applicable skipped tests. The direct log must
start with `Source <testedRevision> files <count>`, include every listed test
file and finish with the successful Bun summary. The assembler checks each
required test name under its owning file, including when multiple files use
the same test name. The builder cases must remain
beside each `candidate.json` in its `cases` directory.

The assembler requires signed baseline, tested and evidence revisions, with only
the signed ACP artifact added after testing. It compares old and new direct
observations and source bindings, checks lifecycle inputs, and writes a held
candidate to the fresh private output directory. It does not promote eligibility
or replace the existing generator, fresh backend checks, or release qualification.

When stale CLI settings families have reviewed replacement captures, the
manifest may include `evidenceReplacements` with signed `previousRevision`,
`sourceRevision`, and `operations`. The previous revision binds the historical
source inputs and must precede the baseline; the source revision binds the new
receipts and must precede the tested revision. Enumerate every read in each
stale masked, seven, or OMP family once, with `operationId`, `oldEffect`, `oldIngress`, `newEffect`,
`newIngress`, `oldTest`, and `newTest`. The assembler verifies signed input
bytes, permits only the reviewed registry or package input change or the
reviewed reduction to the CLI family projection, checks the stock observations
and owning validators, and matches the current direct test outcome. The reduced
producer binds the complete rebuilt bundle graph; direct tests compare its
projection with the registry, including malformed and secret-bearing inputs.
Missing or substituted mappings fail closed.

Contract verification first parses every staged eligibility record with the same
strict runtime parser. A rejected receipt family or duplicate stops validation
before source generation and backend replay.
The separate trusted packed-runtime regression runs with
`RUN_PACKED_RUNTIME=1 bun test test/runtime-eligibility-coverage.test.ts`.
The package verifier keeps caller-supplied archive contents read-only.

When the native evidence for settings reads, management reads, or stored usage
reads is stale, provide `effectOnlyReplacements` with a signed `sourceRevision`
and `operations`. Each operation supplies `operationId`, `oldEffect`,
`newEffect`, `oldTest`, and `newTest`. Include every operation in each stale
family and no current families. The assembler verifies signed old and new
receipts, unchanged observations and non-workflow inputs, each owning native
validator, and the independently computed direct outcome. Ingress remains
bound through its separately validated ingress captures.

For stale compression-config, usage-model, or VS Code catalog evidence, provide
`additionalReplacements` with a signed `sourceRevision` and a complete mapping
of each stale family. Each row has `operationId`, `oldEffect`, `oldIngress`,
`newEffect`, `newIngress`, `oldTest`, and `newTest`. Signed source and ingress
captures, owning validators, fresh outcomes and previous target observations
must agree. The current VS Code stock capture covers its four routes; unrelated
shared-catalog cases are outside that probe. Its native comparison permits only
bounded traffic attribution in four named non-target cold cases.

The held VS Code views candidate covers the remaining nine root, tags,
version, combo and optional combo-slug reads. Requests use a fixed placeholder
in the path and the runtime key in the authorization header; redirects are
rejected, and results expose only a bounded count or version. The stock image
returned redirects whose location included a real path credential, and some
path-token requests also embedded it in the response. Those paths must not be
used as credential transport. The combo slug handler returns a list for an
arbitrary slug, with special version and tags forms; it is not a detail lookup.
The new offline stock evidence uses synthetic data and records different
conflicting-credential behavior for version and combo-list routes. The two version handlers share an identical pinned source file: their GET
returns the fixed compatibility version and has no database import. The
central ingress still requires a runtime key. The other seven handlers were
exercised with a SQLite fault and recovered after it was removed. Five of the
source errors included the synthetic fault marker; the client suppresses those
error bodies and headers. Their private candidate remains
held pending combined-source qualification and acceptance.

The held management proxy views cover the v1 proxy list, assignments, health,
subscription list, subscription detail and stored node summary. Results expose
only counts, page metadata, a presence flag or a resolved flag; proxy addresses,
credentials, subscription URLs, node details and source errors are suppressed.
Registry ID lookup and `where_used` return bounded presence or usage counts.
Assignments support proxy, scope and scope-ID selectors and connection resolution;
the latter can advance rotation or invoke upstream fallback probes. Query values
are redacted from public plans while exact values remain bound to dispatch.
Health accepts the upstream string form of `hours`; invalid or infinite values
produce a null displayed window in the observed source behavior.

The subscription list can start the upstream refresh scheduler. Confirmation
is required and retries are disabled. The native fixture disables timers; the
stock capture uses disabled synthetic subscriptions and an offline container.
A source-extracted scheduler test uses a synthetic loopback sync boundary to
check the timer and due-selection logic; it does not execute the upstream sync
implementation or prove production refresh behavior. Each of the six native
handlers returned an error under a counted SQLite failure and recovered after
the fault was removed. Captures compare the proxy registry, assignment and
subscription tables; other application state is outside that comparison.
Production release requires combined-source replay and review.

The combo-export projection proof binds the complete rebuilt client bundle
graph, its descriptor, and the independently captured native and offline stock
observations. Changes to a bundled source require a fresh projection capture;
prior receipts remain available for comparison.

The held service-status candidate covers the bifrost, cliproxy, dario,
llmlingua, mux, openwa and singbox status routes. It exposes only bounded
state, health, adoption and automatic-start flags and the update-available
boolean. Runtime status checks may initialize storage, invoke a local version
probe or access a version registry; confirmation is required and retries are
disabled. The isolated stock proof blocks network access and uses synthetic
rows, so it does not establish successful external lookups or running-service
behavior. The 9router status route remains outside this group because it can
create a service key. Raw upstream errors and version strings are discarded.

The held compression-combo reads expose default and UUIDv4 identifiers for
selection, bounded mode flags and pipeline counts. Unsupported identifiers in
lists are omitted and counted; known custom IDs using bounded safe URL-segment
characters can still be supplied for detail and assignment reads. Free-form
names, descriptions and pipeline content are excluded. These reads may create
tables, seed a default or upgrade a legacy default, so they require confirmation
and do not retry. The isolated proof uses synthetic rows and a storage fault;
concurrent writes and other failures remain outside that proof.

The held discovery-results, registered-key and relay-token reads expose only
bounded counts. Discovery is loopback-only; relay reads require credentials even
when login is disabled. The upstream registered-key responses include hashed
key material and relay-token detail includes a token hash, which the client
projection removes. Discovery storage errors can include upstream error text;
the client suppresses it and does not retry. Their isolated proof covers both
storage recovery and the documented list filters using synthetic rows.

The held evaluation reads expose only counts. The general suite detail route
accepts built-in and custom suites; the custom-suite detail route accepts only
custom suites. Reads can initialize or update the evaluation tables. Upstream
error text and suite inputs are excluded from client results; the isolated
proof covers missing identifiers, built-in lookup and storage recovery.

The held settings cluster binds 12 bounded writes and the model-alias read to
individual pinned sources and a shared isolated store proof. It keeps raw
errors, credentials, prompt text and configuration values outside the public
projection. Selected inputs cover toggles, one CLI version override, SQLite
quota mode, bounded payload rules, complete prefix/suffix prompts, thinking
mode and safe model aliases. Payload-rule writes replace all four arrays and
require the caller to supply each one; send an empty array to clear that group.
System-prompt writes replace the complete enabled, prefix and suffix fields;
supply existing text explicitly to retain it, or empty strings to clear it.
Prompt text and payload-rule input are redacted from previews and outputs.
Quota-store writes replace any stored Redis URL,
and alias PUT replaces the custom map. Thinking-budget writes reset unspecified
runtime values. A failed write can still alter in-memory state; confirmation is
required, settlement is unknown and automatic retry is disabled. The stock proof
uses synthetic settings and no external network or live services.

This settings candidate is partial coverage of the upstream operations, not a
complete settings interface. It does not yet expose auto-disable threshold or
scope, degradation maps and patterns, Codex version overrides or clearing,
most memory settings, Qdrant connection settings, Redis quota configuration,
legacy single-field prompts, task-routing maps and patterns, or
numeric thinking budgets and effort levels. Model-alias deletion and names
outside the bounded identifier policy also remain unqualified. Expanding these
inputs requires source-bound schemas and per-field effect evidence. Payload
rule values currently support only bounded JSON scalars, not nested objects or
arrays; parameter paths use bounded dot-separated alphanumeric, underscore or
hyphen segments with numeric indices no greater than 1000. Legacy `default-raw` spelling is excluded in favor of `defaultRaw`.

Source updates check the normal runtime registry and scan the management proxy fixtures before backend setup. The fast check compares operation IDs with the release inventory and catches a registry that silently loads empty.
