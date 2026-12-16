# Security policy

Copyright (c) 2026 Crux Experts LLC. This policy applies to the standalone
`@cruxexperts/cruxomni-omp-client` package and its published documentation.

## Reporting a vulnerability

Do **not** open a public issue, paste a credential into a ticket, or disclose a
working exploit in a pull request. Use the repository host's private security
advisory/reporting channel shown on the project's **Security** page. If that
channel is unavailable, use the project's current verified maintainer contact
listed there and request a private exchange before sending details. This
repository intentionally does not embed a personal email address or private
infrastructure URL in the package.

Include, when safe:

- package version, OMP host version, and the affected OmniRoute HTTP capability;
- affected command, operation ID, route category, or file;
- a concise impact statement and attacker prerequisites;
- a minimal reproduction that uses placeholders and disposable loopback data;
- whether a runtime key, metadata key, admin key/cookie, model data, prompt,
  export, or other sensitive value may have been exposed; and
- logs or traces after removing keys, cookies, authorization headers, account
  identifiers, local paths, hostnames, request bodies, and transcripts.

The maintainer will acknowledge a private report when the reporting channel
supports acknowledgement, reproduce it in an isolated disposable profile, and
coordinate a fix, release note, and disclosure date with the reporter. Do not
assume that a report is accepted until a maintainer confirms receipt through
the same private channel.

## Supported security surface

Security fixes target the currently documented package release, OMP hosts in
the declared `>=18.12.2 <19` range, and the functional OmniRoute HTTP boundary it
consumes. The minimum and latest stable OMP hosts receive lifecycle smoke
coverage; a new major version remains unsupported until that evidence passes.
The declared minimum is OMP 18.12.2. Release acceptance requires fresh native
credential and lifecycle evidence; a declared range alone is not test evidence. A changed OmniRoute
descriptor source snapshot requires contract regeneration, but the extension
does not install, build, or pin OmniRoute's application dependency graph.

## Threat model

The extension handles three intentionally separate credential domains:

1. **Runtime inference** — the native OMP key or the atomic pair
   `OMP_OMNIROUTE_API_KEY` plus `OMP_OMNIROUTE_BASE_URL`, used only for
   protected key verification, live catalog discovery, runtime inference,
   guided tasks, and the explicitly requested key-scoped usage read.
2. **Metadata** — `OMP_OMNIROUTE_METADATA_API_KEY`, used only for optional
   same-deployment catalog enrichment.
3. **Administration** — a separate API key or cookie kept in memory for the
   current OMP session, deliberately remembered through OMP AuthStorage, or
   supplied through `OMP_OMNIROUTE_ADMIN_API_KEY` /
   `OMP_OMNIROUTE_ADMIN_COOKIE`, used only for allowlisted management operations.

For retention choices, see [What is stored](docs/installation.md#what-is-stored).
The [administration guide](docs/administration.md) and
[operation inventory](docs/reference/generated.md#operation-inventory)
describe the available management actions and their limits.

A runtime key is never promoted to management authority, a metadata key is not
used as a runtime fallback, and an admin secret is never persisted as a value in
plugin configuration. A remembered metadata or admin secret is stored through
OMP AuthStorage; the private profile stores only an opaque reference. Session-only
optional secrets remain in memory, and environment-supplied values remain in the
process environment. Endpoint and credential generation are one binding:
changing one invalidates the other and cancels in-flight work.

The principal threats and controls are:

- **Credential leakage:** native runtime keys and remembered optional credentials
  use OMP AuthStorage; session-only metadata and administration values stay in
  memory, and environment-supplied values remain in the process environment. The
  private config is `0700`/`0600` and contains only non-secret state and opaque
  credential references, never secret values; notifications, tool output, logs,
  and error details are redacted.
- **Endpoint confusion or credential forwarding:** endpoint URLs reject
  userinfo, query, fragments, unsupported schemes, and authenticated redirects;
  redirects use `redirect: error`; conflicting environment URLs fail closed;
  remote HTTP needs an explicit interactive warning.
- **Malicious or oversized gateway data:** JSON is bounded to eight MiB and
  depth 24; malformed live data cannot become an empty success; route identity
  comes only from authenticated `/v1/models`.
- **Unauthorized administration:** the operation registry uses closed IDs and
  strict validators; the read tool exposes only ordinary safe reads; mutation
  and sensitive reads require human plan/apply, target re-read, drift checks,
  and a fresh short-lived plan. Every route requires an enabled exact binding and its source-qualified
  authorization domain. Runtime and metadata credentials are never promoted to
  management authority; upstream-public routes do not imply management privilege.
- **Write replay or ambiguous outcomes:** writes are not automatically retried;
  uncertain outcomes are reconciled once and remain explicitly unknown; plans
  cannot be applied after expiry, endpoint/credential changes, or drift.
- **Inference replay and selector cache:** the provider retries only recognized
  pre-response connection failures; HTTP failures and interrupted responses are
  not replayed. Guided task POSTs are sent once. Host selector caching and
  independent host retries remain outside the extension invocation boundary,
  so session-wide no-replay is not claimed.
  Binding guards still prevent stale rows from dispatching after endpoint,
  credential, generation, or shutdown changes.
- **Guided task disclosure:** uploads are explicitly selected and confirmed;
  results are private local files or terminal readouts, not automatic chat
  attachments. Cancellation cannot undo work already accepted by the gateway.
- **Path and artifact disclosure:** imports/exports use validated paths,
  restricted permissions, size/type checks, and no symlink overwrite. Raw
  backups, prompts, cookies, account identifiers, and key material stay
  human-only.
- **Stale economics:** source-backed pricing carries expiry, snapshot hashes,
  exact seller/product/native-ID joins, and an explicit state. Unknown,
  conditional, or stale prices never become current cash prices or selectable
  model identities.

## Out of scope

This extension cannot make a compromised OmniRoute server trustworthy, repair a
provider's account, guarantee upstream billing correctness, protect a host
already controlled by malware, or replace OMP's own credential storage and
permission model. Report those concerns to the affected upstream or host
project as well as privately here when the extension contributes to the impact.

## Safe handling for maintainers

Use disposable loopback fixtures and an isolated OMP profile. Never use
production mounts, paid credentials, public listeners, tunnels, real account
cookies, or copied model databases for a reproduction. Keep security fixes
small and reviewable; update the relevant contract/provenance record without
publishing exploit details or secret-bearing fixtures.
