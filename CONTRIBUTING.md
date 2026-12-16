# Contributing to OMP OmniRoute Provider

Thank you for improving `@cruxexperts/cruxomni-omp-client`. Contributions should
keep the extension standalone, public-safe, OMP-versioned, and disabled in
production unless a separate explicit authorization changes that policy.

## Scope and boundaries

The package owns its provider/setup/recovery implementation, typed transport,
model projection, pricing inspection, administration registry/executor/UI,
contracts, provenance, fixtures, scripts, and package documentation. It must
remain exportable as a standalone checkout without a runtime dependency on
LocalSetup, Envman, a local database, or a private service.

Preserve the public `OMP OmniRoute Provider` display name and the protocol-facing
`omniroute` provider ID unless a reviewed contract change explicitly says
otherwise. Lead with `/omniroute setup` and `/omniroute refresh`. The earlier
`/cruxomni setup` and `/cruxomni refresh` commands remain compatibility aliases.

Do not add:

- private hostnames, filesystem paths, account identifiers, credentials,
  cookies, prompts, transcripts, copied databases, or production snapshots;
- a second OMP runtime, an arbitrary HTTP/path administration tool, automatic
  server repair, credential guessing, provider rerouting, or silent retries of
  writes/inference;
- an extension enablement change in a consuming installation's production configuration; or
- a dependency whose install hook fetches mutable source.

Original graphics in `assets/` are reserved Crux Experts LLC assets. Do not
replace them with downloaded logos or third-party art. The documented
[real-use walkthrough](docs/visual-walkthrough.md) uses authentic, user-supplied
interface captures and sanitized derivatives. Remove credentials, personal
identities, workspace and session metadata, private gateway addresses, and request
activity before publication; never publish the unredacted originals. Follow the
[branding and naming policy](docs/branding.md) and preserve required attribution.

Keep disposable fixture illustrations separate from real-use captures and label
them clearly. Fixtures must contain no credentials, account identifiers, private
hostnames, or real model data. Existing asset-license restrictions still apply;
see [ASSET_LICENSE.md](ASSET_LICENSE.md).

## Before opening a change

Read [README.md](README.md) and [SECURITY.md](SECURITY.md). Establish which
release pair the change targets from [`provenance/upstreams.json`](provenance/upstreams.json).
Build checks verify the recorded immutable tags, commits, and source hashes.
GitHub Latest is a maintenance observation, not a mutable build dependency. A
new host needs reviewed compatibility evidence; changing an immutable source
pin also requires refreshed contracts, qualification, and notices. See the
[maintenance guide](docs/reference/maintenance.md) for the recorded decision to
retain an SDK source pin while testing a newer compatible host.
The optional `bun run check:upstreams --runtime` compares the reviewed runtime
surface with current upstream; it does not update the source pin or qualify
administration operations. Treat drift and unavailable observations as review
findings, not as permission to add routes automatically.

Use a disposable checkout/profile and fixture credentials only. Do not put
secrets in environment-capture files, shell history, test output, screenshots,
fixtures, or commits. Security-sensitive changes should be reported privately
before public discussion; see [SECURITY.md](SECURITY.md).

## Change workflow

1. Keep one behavioral concern per change and describe the user-visible
   contract in the pull request.
2. Reuse existing module boundaries: setup/auth in `src/auth.ts`, non-secret
   profile state in `src/config.ts`, bounded requests in `src/transport.ts`,
   live identity/capability projection in `src/catalog.ts`, health/recovery in
   `src/health.ts`, pricing in `src/pricing.ts`, and administration in
   `src/admin/`.
3. For a new upstream operation, update the typed descriptor and its validator,
   adapter, projection, risk/confirmation/retry metadata, source hash, and
   deterministic fixture together. A GET that triggers a process action,
   token refresh, download, or other effect is not automatically read-only.
4. Regenerate the operation inventory only from its recorded source corpus.
   Keep source behavior authoritative when OpenAPI text disagrees, and record
   the discrepancy instead of guessing. The corpus version is descriptor
   provenance, not a runtime dependency on OmniRoute's application packages.
5. Update provenance when host selectors, descriptor source snapshots, release
   artifacts, or package hashes change. Never replace immutable evidence with
   a moving branch or npm `latest`.
6. Update public docs and third-party notices when a user-visible contract,
   credential flow, compatibility claim, or dependency changes.
7. Add a release-eligibility record only when exact pinned source bytes and
   behavior evidence support the operation. Generic schema validity is not
   evidence; unsupported operations remain visible with an unavailable reason.

## Focused checks

Run from this package root after dependencies are already available. These
commands are intentionally explicit; they do not publish, create a remote, or
enable production. Package verification uses `npm pack`; make an existing Node.js
and npm installation available on `PATH` before running package or release checks:

```bash
bun run check:upstreams
bun run prepare:upstream
bun run verify:contracts
bun run typecheck
bun run docs:check
bun test
bun run verify:package
bun run smoke
OMP_BINARY_PATH="$(command -v omp)" bun run smoke:installed
```

Use an isolated OMP profile and disposable loopback fixtures for behavior
checks. Both smoke lanes remove inherited runtime/admin credentials. The
release-asset lane requires its verified absolute artifact; the installed-CLI
lane resolves the provided path, validates the OMP package identity and declared
range, and records its digest. Test the minimum supported OMP version and the
latest stable release whenever the compatibility range changes. Do not install
or build OmniRoute's web application as an extension compatibility prerequisite.

Useful focused areas include:

- native sign-in cancellation, masked prompts, pending persistence, validated
  restart revalidation, interactive recovery when needed, and explicit
  `/omniroute refresh` (`/cruxomni refresh` remains an alias);
- endpoint and credential generation changes, offline recovery, bounded body
  and JSON depth handling, redirect rejection, and notification transitions;
- exact `/v1/models` identity, endpoint/modality mapping, empty-versus-failed
  discovery, stale same-generation rows, and source-backed pricing states;
- operation validation, allowlisted projections, secret redaction, plan expiry,
  drift, denial/headless behavior, duplicate apply, and lost-response
  reconciliation; and
- package extraction/imports, public-safe file contents, and provenance/hash
  drift.

Do not run a formatter or broad repository gate solely to make an unrelated
change appear clean. Match the surrounding style and keep generated files
regenerated by their owning script.

## Generated documentation and commits

Install the repository hook with `bun run hooks:install` after installing locked
dependencies. The hook generates the command, capability, compatibility, and
documentation-index tables from the proposed Git index. It stages only its owned
generated files and preserves unstaged source and documentation edits. Run
`bun run docs:generate` to refresh the working tree, and `bun run docs:check` for
the same read-only stale-output check used in CI. Explanatory prose remains
reviewed source; commits do not rewrite it or access the network.

## Pull requests

A pull request should state:

- the exact behavior changed and the release pair used;
- files/contracts/provenance affected;
- focused checks run and their observable result;
- any acceptance evidence that remains unavailable; and
- whether documentation, compatibility claims, security notes, or third-party
  notices were updated.

Keep commits reviewable. Do not squash away provenance evidence, generated
contract diffs, or a security fix's rationale. Reviewers may request a
throwaway reproduction instead of a permanent test when the behavior is not a
stable public contract.

## Licensing

By contributing, you agree that your contribution is provided under the
project's [MIT License](LICENSE). Contributions must be original or clearly
compatible with that license, and copied upstream material must retain its
required notices and remain outside the package unless expressly permitted.
