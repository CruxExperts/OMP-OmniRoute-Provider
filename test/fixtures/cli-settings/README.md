# CLI settings read research

Thirteen held GET handlers have source-bound status projections. The projection
retains only installation, runnable and OmniRoute-configuration flags; it omits
raw configuration, command text, file paths and credentials. A negative
configuration result becomes unknown for Claude, Cline, Droid, Kilo, OpenClaw
and OMP because their status path can mask a read or parse failure. For the
other seven, an observed missing configuration is distinct from an injected
non-ENOENT read failure in this fixture.

The source tests load hash-checked handler, CLI authentication wrapper and
configuration reader bytes from a private extracted source tree. They use a
synthetic management-auth backend and fake runtime status, never discover or
launch a real CLI, and confine all configuration access to fresh disposable
homes. OMP credentials and the YAML parser are fixture boundaries; the YAML
parser recognizes only the JSON subset used in these cases. The tests record
an anonymous denial, uninstalled and runnable states, absent and seeded config,
and source-specific failures. They do not establish actual management auth,
general YAML handling, a real installed binary, an official-image transport,
or eligibility. No CLI-settings operation is promoted by this fixture.

To run these local cases, place the pinned route, guard and helper sources in a
private source tree under `.agents/state/` and set the absolute
`CLI_SETTINGS_SOURCE_ROOT` to that tree. Every consumed source file is checked
against its expected SHA-256 before evaluation. Without that explicit input,
the source tests skip; projection-only tests remain available offline. The
sanitized research observation is written under `.agents/state/cli-settings-cohort/`.

A separate offline stock-image run used the existing image owner, no host
configuration mounts, and a synthetic tmpfs home. All thirteen routes denied
anonymous and invalid credentials and accepted a synthetic dashboard session.
The image reported all thirteen tools absent; no CLI was installed for the run.
That empty-home observation is separate from the source-seeded fixture cases.
The image checked only the settings table and existence of the listed synthetic
home targets, and no stock-image file failure was induced.

`validateCliSettingsResearch` validates the sanitized source and image receipts;
`replayCliSettingsSource` and `replayCliSettingsImage` repeat each bounded lane.
The source replay requires an explicitly supplied private source tree, verifies
all consumed hashes and launches the test with a disposable home. The stock
replay requires the existing offline rootless Podman wrapper. These records do
not qualify any route; the runtime and generator keep them held until the
remaining evidence and integration are reviewed.

The source observation uses a fixture-local canonical serializer, checked
against the registry serializer for equivalent JSON bytes. Its input binding
covers the source test, fixture, projection, package manifest and lockfile; it
does not depend on unrelated registry or route-manifest changes. The registry
projection and held-contract checks remain separate tests.

The separate OMP detection test runs the pinned source route and `which` using a
private PATH containing an inert, nonfunctional synthetic `omp` file. It also
checks both the `agent.db` and home-bin fallback, denial, configured and
malformed files, and a synthetic file-read error. The home-bin check observes
that upstream checks existence even for a non-executable file. Its management backend and JSON-subset YAML parser
remain fixture boundaries; it does not run or qualify an installed CLI.

The separate `cli-settings-omp` stock image group observes the real image route
with an initially empty disposable home, a synthetic `agent.db`, seeded and
malformed config, and an unreadable-file failure. The evidence preserves its
source capsule, group, driver, and isolated container bindings. Read-only effects
are measured for the settings table and the synthetic home targets on successful
and masked-error reads; the fault case checks the database and status. These
observations do not promote eligibility or prove behavior of installed CLIs.

A follow-up OMP-only image observation restores the unreadable synthetic file
and observes a 200 response with the same conservative projection. Its
content-addressed controller and result replace the prior research reference;
other group descriptors and the shared producer are unchanged. The candidate
exposes `detected`, rather than claiming installation or runnability: the source
can return true for a marker file or a non-executable home-bin entry. A false
configuration finding remains `null` because unreadable or malformed input can
be masked. The runtime requires loopback, a dashboard session and confirmation,
with no automatic retry and unknown settlement.

The OMP-only candidate builder writes private records, and its fresh verifier
replays the existing offline image owner. The direct `which` test uses the
explicit `CLI_SETTINGS_SOURCE_ROOT` when provided; otherwise it uses the
prepared qualification source when available. The synthetic `omp` entry is
inspected by `which` but never executed. Windows-specific `where` and
`LOCALAPPDATA` fallback branches were not observed. No claim is made that an
OMP binary can run, and production eligibility remains unchanged pending the
final combined-source qualification.
