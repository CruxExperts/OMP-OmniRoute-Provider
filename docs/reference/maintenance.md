# Repository maintenance

Maintenance reporting is enabled through the repository variable
`CRUXOMNI_MAINTENANCE_ENABLED=true`. The issue labels, Copilot review ruleset,
signed-commit protection, corrected required checks, and immutable Actions
references are configured. Instructions describe the intended behavior; the
execution records below establish what was actually verified.

## Daily observations

The maintenance workflow runs daily at **07:17 UTC**, on manual dispatch, and
after a trusted default-branch CI failure. Set
`CRUXOMNI_MAINTENANCE_ENABLED=false` in repository variables to stop future
reporting. Existing in-flight runs need separate inspection before cancellation.
It checks upstream versions, dependencies, and generated
documentation. It also reports failed trusted default-branch runs. OmniRoute release
observations use the validated canonical repository `cheaper-inference/OmniRoute`,
while the original repository and immutable source pin remain recorded in
`provenance/upstreams.json`. A failed source observation does not prevent other
sources or documentation from being checked; successful independent findings can
still be reconciled, and the run reports incomplete with a nonzero exit status.
Dependency audit diagnostics remain private and are never copied into public issues.

## Trusted package validation sandbox

Full package validation stages the existing checksum-pinned ingress runtime and
temporary helper-specific AppArmor profile on a disposable GitHub-hosted Ubuntu
runner. Trusted pushes are limited to this repository's `main` and
`release/windows-recovery-20261110` branches and require the exact
`PINNED_INGRESS_PUSH_CONSENT` recipe identifier. Manual dispatch retains explicit
runtime-digest and temporary-profile approval inputs. Cleanup is always attempted
after staging, including partial failures.

Pull-request, fork, and other branch code never receives this sandbox permission.
Its nonprivileged source checks run first, but absent full qualification remains
a failed check, not a passing exception. Validate an accepted candidate through
its trusted push before integration; this does not weaken required checks or
authorize persistent host changes.

## Upstream integrity checks

`bun run check:upstreams` is the deterministic integrity check used by CI. It
validates each recorded release tag and release identity, resolves the pinned tag
ref to its expected tag object and commit, checks the recorded source blob/tree
hashes at that commit, and verifies the package source SHA-256 hashes. GitHub API
errors and any tag, source, or local package drift fail the check. It does not
query GitHub Latest or follow a release-selector URL, so a newer release or a
canonical repository redirect does not change the result for an unchanged pin.

For a maintainer observation of current Latest releases, run
`bun run check:upstreams --latest`. That explicit mode compares each moving
release selector and `/releases/latest` response with the recorded pin; a newer
release is reported as drift for review. The latest observation remains separate
from the deterministic CI integrity check.

### Resumed worker API registration

Each connection instance registers a distinct guarded inference API. A worker
resumed after its old instance shuts down can retain that instance's model API
identifier after the streaming callback has been removed. The native dispatcher
then reports `Unhandled API in mapOptionsForApi` before sending a request.
At session start and before a turn, the connector rebinds only an OmniRoute
model still present in the current validated live catalog to the active API.
It retains the model identity and thinking level, does not change global role
settings, and never restores a retired callback or bypasses connection checks.
Source changes require a package reload before an already-running client can
use the correction.


Each identifiable public finding has a stable marker and one owned issue, labeled
`maintenance` and `automation`. Duplicate events reuse that issue. A lost create
response is reconciled by reading server state once; the script does not blindly
repeat publication. All issue writers share a concurrency group. Rate limits and
uncertain outcomes stop with an error for a maintainer to investigate. Incoming
issue text never becomes executable input.

The `1.0.0` milestone backlog is prepared in `.github/1.0.0-backlog.json`, with
separate work items and acceptance criteria. It has not been imported into GitHub.
Import must reuse matching issues and milestone entries rather than duplicate them.

## Reviews and branch settings

The description, topics, and social-preview asset are recorded in
`.github/repository-settings.json`. The Copilot review ruleset and branch protection
are active; required contexts reflect the successful package and both host-smoke
matrix jobs, with strict checks and signed commits enabled. No new human-approval
requirement was imposed; an independent human reviewer has not been verified.
Copilot review is advisory and is not automatic merge authority.

Copilot review guidance lives in `.github/copilot-instructions.md`. The implemented
setup workflow prepares locked dependencies and runs focused validation with
read-only contents permission. It does not provide issue-writing access. The
enabled ruleset requests reviews on new pull requests and subsequent pushes through
`review_on_push`. This requires the author's applicable Copilot access and credits;
see [GitHub's rules API](https://docs.github.com/en/rest/repos/rules).
A Copilot request is not proof that a review ran, and it does not authorize a merge.

Use GitHub Actions for this public repository. GitHub's separate
[Copilot Automations feature](https://docs.github.com/en/copilot/concepts/agent-capabilities/agent-powered-workflows-and-operations/about-automations)
has separate availability limits. Verify current entitlement and results before
claiming either feature is active.

## Verified activation: 2026-10-23

- [Copilot setup run](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/39916985136)
  passed using the pinned Bun 1.4.2 workflow, locked dependencies, fixture
  preparation, typechecking, documentation checks, and maintenance tests.
- [First maintenance dispatch](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/39917021638)
  and [repeat dispatch](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/39917572624)
  passed. The repeat retained the same two bot-owned issues, with no duplicates:
  [OMP compatibility evidence](https://github.com/CruxExperts/OMP-OmniRoute-Provider/issues/2)
  and [default-branch validation](https://github.com/CruxExperts/OMP-OmniRoute-Provider/issues/4).
- [Documentation task #3](https://github.com/CruxExperts/OMP-OmniRoute-Provider/issues/3)
  was assigned to native Copilot, which produced
  [pull request #5](https://github.com/CruxExperts/OMP-OmniRoute-Provider/pull/5).
  This verifies task assignment and agent work; it does not establish merge or
  release acceptance.
- The full local suite passed 349 tests, plus four Python capture-safety tests.
  At activation, the upstream-latest gate reported OMP 18.12.6 versus the pinned
  18.12.5 and the OmniRoute repository redirect. Those facts are tracked for
  reviewed compatibility maintenance; pins and qualification gates were not
  weakened to clear CI.

Automatic review requests reached Copilot on pull requests #5 and #6 during
verification, but Copilot reported that the requester had reached the review quota
limit. The trigger is configured; no completed Copilot semantic review is claimed.
Further automated reviews require available quota. No billing or additional-usage
setting was changed.

GitHub may require a maintainer to approve workflows on Copilot-authored pull
requests. That platform approval remains in force. The agent's default read-only
GitHub tools do not independently grant issue creation: automatic observations
use the Actions issue writer; other agent discoveries use an authorized issue tool
or a sanitized follow-up draft in the pull request. No additional publishing
credential, paid-usage setting, automatic assignment loop, merge, or release was
enabled.

## Release authority

Implementation and local checks do not authorize publication. Prepare the exact
source, artifacts, notes, checksums, and release receipt described in the
[release guide](release.md), then obtain approval for that payload. A tag push alone
does not publish. Reconcile any partial npm or GitHub publication before retrying.

## OMP 19.3.0 compatibility review

The Linux x64 glibc OMP 19.3.0 release asset and checksum file matched the
GitHub release API digests and the checksum entry. The release tag points at
commit `828ffec8b1250c7da95df78d6ce27857ae9a8df7`. The disposable native smoke
passed against 19.3.0 in a disposable WSL2 Ubuntu glibc environment using the
verified release asset and an intermediate package archive, SHA-256
`6a5614bea89b3bf1f7013ec5187ba26f275500a48b4fd2a1fef96e7943e846b7`,
packed from this working tree's staged snapshot. It exercised guided setup,
masked input, live discovery, streaming inference, the model-combo-mappings
administration fixture, and plugin install, disable, enable, and uninstall
lifecycle operations. The two injected uncertain administration outcomes
remain unverified. This review does not qualify the final archive, the
earliest declared host on this platform, or other platforms.

The guarded inference follow-up keeps the outer host's concurrency permit and
reports billable discarded attempts to hosts that support that callback. The
Linux x64 glibc host matrix installs the exact same exported archive in every
job. Its first-time wizard test uses a fresh profile and a prefilled loopback
URL, then verifies the persisted key through inference after restart. The
separate `/login` lifecycle and the eight-target qualification gate remain.

OMP 19.3.0 breaking changes were reviewed against this client's imported SDK
surface: the removed `/fast` argument forms, the `providers.fetch: local`
replacement, the RPC `logout` `disconnect` removal, and the removed other-agent
configuration discovery do not touch the provider registration, inference,
prompt, credentials, or administration paths. The pi-tui 19.3.0 breaking
changes (`MarkdownLook.linkUrls`, spinner interval options) target renderer
hosts, not the host-provided `ui.input`/`ui.editor` context helpers this
client calls. No source change was required for 19.3.0. The 18.12.5 source
and development SDK pins remain unchanged. The open-ended host range permits
future versions but does not constitute evidence that they work; new releases
still require review.

## OMP 19.2.1 compatibility review

The Linux x64 glibc OMP 19.2.1 release asset and checksum file matched the
GitHub release API digests and the checksum entry. The disposable native smoke
passed against both 19.2.1 and the earliest declared host, 18.12.2, using the
same intermediate package archive, SHA-256
`869b34a011520882a850cf284349b486ffb44b275c2a03ae29e33d5100b2362f`.
It exercised setup and cancellation, masked input, persistence, live discovery,
streaming inference, tool continuation, the model-combo-mappings administration
fixture, and plugin lifecycle. The two injected uncertain administration
outcomes remain unverified. These checks do not qualify the final source or
archive, other administration operations, or eight platforms.

OMP 19.2.1 no longer exports the legacy TUI Input component. The wizard and
administration prompts use its native secret-capable input dialog when that
component is unavailable; existing non-secret values use the native editor.
The 18.12.5 source and development SDK pins
remain unchanged. The open-ended host range permits future versions but does
not constitute evidence that they work; new releases still require review. The
latest-release monitoring record remains at 18.21.0 until operation
qualification evidence is refreshed for an updated provenance manifest.

The Linux x64 glibc release assets for 19.0.0 and 19.1.0 also passed the
disposable native smoke after their release API digests, checksum-file digests,
and binary checksum entries matched. Both exercised the same intermediate
archive, SHA-256
`d9e4181b7a506715c772fce0e754676f776d87725a6030f129c583d4073ab385`.
This verifies the earlier 19.x hosts on that platform only; it does not
qualify the final archive or other platforms and operations.

OMP 19.0.1, 19.1.1, and 19.2.0 each passed the Linux x64 glibc disposable
smoke on a single intermediate package archive, SHA-256
`c72105621d6d43abc504b41671540c548b931379fa7c1522c3b08124d2c5ce56`.
Each tag commit, release binary digest, and checksum file digest was checked
against GitHub's metadata and the downloaded checksum entry. This closes those
three historical host gaps for the intermediate archive; it is not a final
archive or release qualification receipt.

## OMP 18.21.0 compatibility review

The disposable native smoke reported `verified` for the Linux x64 glibc OMP
18.21.0 release asset, SHA-256
`b00bd7ecdf7ad24d103ea56850969c9a8cc050527e1b9db64c25bbbf13fbedcc`.
The release API digest, checksum-file digest, and binary checksum entry matched.
The smoke installed the existing packed 1.0.5 archive, SHA-256
`33555c223d434bdbbbd3f97875a3b878a2df671e1035d0963d9c1b17ade8360e`,
through a credential-free loopback fixture registry. The runner used source
checkpoint `fc723bf` plus the uncommitted host-matrix metadata for this review.

It observed guided setup and cancellation, masked input and persistence,
streaming inference, tool continuation, rejection of an unavailable cached model,
and install, disable, enable, and uninstall lifecycle operations. Administration
was limited to the model-combo-mappings fixture; uncertain outcomes remain
unverified. The disposable profile bypassed the host's first-run onboarding.
This is intermediate host-compatibility evidence, not source/archive equivalence,
eight-platform qualification, or acceptance of the final release archive.

The immutable source and SDK pins remain at 18.12.5. Exact-version OSV, GitHub
Advisory Database, and deps.dev queries found no entries for the five OMP peer
packages at 18.21.0; those queries do not establish the compiled host's complete
transitive dependency exposure. A new Latest host still produces a maintenance
finding and requires another bounded compatibility review.

## OMP 18.20.2 compatibility review

The disposable native smoke reported `verified` for the Linux x64 glibc OMP
18.20.2 release asset, SHA-256
`f34cfa57311ed67a45f01bb1a21519cad4d74875d181316f00fa0cd6a4abcaaa`,
with host range `>=18.12.2 <19`. It installed the packed 1.0.5 package through
a credential-free fixture registry; the package archive SHA-256 was
`37ea3845a1b95583ca786c29ad40c7d4f358bce6e810d982d0fe4c2d01b9a4ef`.
The run used candidate source HEAD `6fe7402` plus the then-current integrated
working bytes, including the disposable setup version correction. It is not
evidence for an exact final commit or archive; the final main candidate still
requires CI and the applicable release qualification.

The fixture observed guided setup and cancellation, masked input and persistence,
streaming inference, tool continuation, rejection of an unavailable legacy
cached model, and install, disable, enable, and uninstall lifecycle operations.
The administration exercise was limited to the model-combo-mappings fixture;
its two injected uncertain outcomes have unverified durability. The disposable
profile uses the host's current setup version so the host's first-run wizard
does not consume the provider's `/login` command. This does not qualify the
host's first-run onboarding or other platforms and administration operations.

The immutable source and SDK pins remain at 18.12.5 and the existing host
matrix entries remain in place. The compatibility review binds this exact source
pin and latest host to the tested release-asset record; a different latest or
source binding remains a maintenance finding. The 18.16.0 advisory caveat below
is not removed by this smoke, which makes no general safety claim.

## OMP 18.16.0 compatibility review

The Linux x64 glibc release asset for OMP 18.16.0 passed the disposable native
smoke after its binary digest, checksum-file digest, and checksum entry were
verified. The run exercised the packed package's installation, setup, inference,
administration, and plugin lifecycle. It used source commit `db0cdaa` plus the
root SDK import correction and provisional host metadata; the tested package
archive SHA-256 was `8a5b9e5a170b17b356927349e1961342380347dc5ad3915547d6dd73ed7d0445`.
This intermediate evidence does not replace final-commit CI and final-archive
smoke receipts. The source and SDK pins remain at 18.12.5, and the host matrix
adds 18.16.0 without removing the prior versions.

The provider imports its custom API registry functions from the host's
`@oh-my-pi/pi-ai` root entry. The 18.16.0 prebuilt host does not expose the
`api-registry` wildcard subpath to installed extensions; using that subpath
prevented package activation in the isolated fixture.

The 18.16.0 npm package requires Bun 1.4.4 or newer. This check used the
prebuilt host and local Bun 1.4.4; it does not qualify the 18.16.0 npm CLI on
the CI toolchain's Bun 1.4.2. The host dependency graph includes Zod 3.25.76
through Chromium BiDi, affected by [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5).
An [upstream maintainer analysis](https://github.com/can1357/oh-my-pi/issues/17190)
describes the vulnerable parser as BiDi-only and the OMP browser path as CDP.
This isolated smoke did not invoke a browser or BiDi; that bounded observation
does not establish safety for other uses or remove the transitive advisory.

## OMP 18.12.6 compatibility review

Issue [#2](https://github.com/CruxExperts/OMP-OmniRoute-Provider/issues/2) is
addressed by adding OMP 18.12.6 to the requested host matrix alongside 18.12.2
and 18.12.5. Its Linux x64 release binary and checksum file were checked against
GitHub's recorded SHA-256 digests and the checksum entry. The existing native
smoke passed against that exact binary on Linux x64 with glibc, including
package installation, guided setup, inference, administration confirmation, and
plugin lifecycle checks in a disposable profile. This is development evidence;
release acceptance still requires smoke evidence for the final candidate archive.

The immutable OMP source snapshot and development SDK remain at 18.12.5. This
review extends host compatibility evidence without asserting that the SDK or
source snapshot was upgraded. An explicit compatibility review in upstream
provenance binds the retained source tag to this reviewed latest host. Maintenance
accepts that exact decision only while its source binding, tested matrix, and
release-asset provenance remain valid; a newer host still produces a finding.
The three-version CI matrix preserves the two configured required host checks;
the new 18.12.6 job is also required for this release's acceptance, but branch
protection has not been changed to require it. No additional platform
qualification or administration operation coverage is claimed.

## Maintenance release 1.0.3

The manually dispatched [maintenance run](https://github.com/CruxExperts/OMP-OmniRoute-Provider/actions/runs/39925730141)
passed before this maintenance batch. Issue [#4](https://github.com/CruxExperts/OMP-OmniRoute-Provider/issues/4)
was traced to latest-release drift being treated as build integrity failure.
The immutable checker and its regression tests now preserve source verification
while leaving latest observations to maintenance. Issue
[#3](https://github.com/CruxExperts/OMP-OmniRoute-Provider/issues/3) updates the
contributor commands, compatibility aliases, and sanitized screenshot guidance.
Each issue has a separate documented, signed source commit.

The release refresh aligns the install tag and badge, changelog, installation and
upgrade guides, administration limits, compatibility reference, and documentation
index. Historical screenshots, source pins, release records, and qualification
limits remain identified as historical or limited evidence. Final release
acceptance requires successful CI for the final commit, all three host smoke
jobs, and checksummed publication of the exact prepared assets. The GitHub-only
release does not publish to npm or assert eight-platform qualification.
