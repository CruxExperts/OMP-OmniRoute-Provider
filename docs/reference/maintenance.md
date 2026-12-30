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

## OMP feature-line maintenance

Set the active feature line and its bounded host range in `package.json`.
The active line is `>=19.9.0 <19.10.0`. Keep the 19.8, 19.7, 19.6, 19.4 and OMP 18
ranges separate. The fixed test matrix includes 18.12.2, 18.12.5, 18.21.0,
19.4.0, 19.6.0, 19.7.0, 19.8.0 and 19.9.0.
The development SDK and native platform baseline remain pinned at 18.12.5.

The scheduled and manual maintenance runs use a read-only Linux x64 job to
install the checkout's packed provider on the latest stable OMP release and
check guided setup, discovery, and a streamed reply. The job records the host
version and digest it used. An in-range patch produces no version-drift issue.
An out-of-range stable tag updates the existing OMP maintenance issue, and a
failed smoke appears in Actions. Successful smoke runs require no source edit
or release.

If a new feature line needs support, reproduce the failed step on the new host,
update the host compatibility code if needed, and qualify its floor and latest
stable patch. Update the declared range and feature line together, synchronize
marketplace metadata and peer ranges, then run the normal release workflow.

## Candidate validation

The package job checks documentation and marketplace metadata for every change.
Source changes also run typechecking and focused tests. Full release qualification
owns the pinned ingress sandbox, complete suite, release export, host-version
matrix, and native platform jobs. Its manual dispatch requires the existing
runtime digest and temporary AppArmor approval. The protected publication job
checks the approved run and archive before publishing.

The required contexts are `package`, `host-smoke (18.12.2)`, and
`host-smoke (18.12.5)`. The moving patch belongs to the release qualification
aggregate so its version can change without renaming a required branch check.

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

`bun run check:upstreams --runtime` is a separate, opt-in read-only drift
observation against the reviewed OmniRoute runtime surface. It compares the
canonical Latest release identity and watched source trees with the reviewed
baseline. Drift or an unavailable check needs review; neither changes runtime
allowlists, the pinned inventory, or release qualification. Unchanged source
is not proof of a deployed gateway's behavior.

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
transitive dependency exposure. This was the exact-version policy before
[feature-line maintenance](#omp-feature-line-maintenance).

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
