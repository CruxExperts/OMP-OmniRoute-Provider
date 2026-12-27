# Troubleshooting and Recovery

## The provider does not appear

Check that the package is installed and enabled in the OMP profile you actually
started. For development checkout links, restart OMP after changing the link.

## `/omniroute setup` says setup is unavailable

The wizard is interactive-only. Run it in an OMP TUI session, not a headless
job. A non-TUI host can still use the paired environment binding for runtime
discovery.

## Environment binding is rejected

Verify that `OMP_OMNIROUTE_BASE_URL` and `OMP_OMNIROUTE_API_KEY` are both set.
The environment URL must be an absolute HTTP or HTTPS URL; environment values
do not receive the interactive HTTPS default. Userinfo, query strings,
fragments, malformed hosts or ports, path traversal, unsupported schemes, and
unapproved remote HTTP are rejected. A trailing `/v1` is optional. Interactive
setup also accepts a bare domain or IP with an optional port and base path, but
bare input always means HTTPS. IPv6 literals must be enclosed in brackets.
For example, enter `https://llm.example.com` or
`[2001:db8::1]:8443/base`; do not enter a bare `2001:db8::1`.

## HTTPS or HTTP endpoint input

The setup prompt uses `https://llm.example.com` as neutral guidance; it does not
select that server for you. When a scheme is omitted, HTTPS is added. To request
HTTP, type `http://` explicitly. Remote HTTP requires its own confirmation and
is never attempted automatically after an HTTPS failure. If HTTPS reports a
certificate or connection problem, correct the hostname, certificate, port,
or base path instead of removing TLS protection by accident. Query strings,
fragments, embedded credentials, malformed ports, and paths containing `.` or
`..` traversal segments are not valid endpoint input.

## Replace an environment-configured connection

The environment pair remains active until you explicitly choose a native
profile connection. In `/login`, approve the switch prompt, then enter the new
gateway URL and runtime key. In `/omniroute setup`, enter both values and
approve the confirmation showing the target URL. The key prompt is masked; the
existing environment values are left unchanged. After a switch, the saved
profile connection takes precedence. If its native key is missing, sign in
again; the client will not borrow the previous environment key. A partial or
invalid runtime environment pair is ignored after a native switch. If old runtime
environment settings remain, optional metadata/administration environment keys
are used only when their environment endpoint matches the saved connection.
Native profiles with no runtime environment overrides can continue using their
optional environment credentials.

Use `/omniroute` to inspect connection state. The former `/cruxomni`,
`/cruxomni-admin`, and `/cruxomni-pricing` commands still work as aliases.
Status, refresh, and the setup summary identify the selected source and explain
pending activation, missing or ambiguous native credentials, and catalog
failures. A public model catalog can succeed with an invalid key, so catalog
readiness is not independent key verification. A native profile ignores runtime
environment overrides; an environment connection requires both its URL and key.
OMP owns its model picker and JSON output; actionable startup guidance appears
on standard error and does not change either surface.
Headless startup writes actionable diagnostics to standard error; OMP's JSON
model list remains host-owned and may be empty without an explanation. A
headless runtime can use a complete environment pair when that source is
selected; selecting a native profile and confirming recovery require an
interactive OMP session. Native pending recovery is attempted once a session
provides access to its credential store.


## Setup did not activate or remains auth-only

This means the protected key check, live catalog check, native persistence,
readback, or activation did not complete. After restart or refresh, a validated
pending native login can be revalidated automatically using exactly one eligible
saved native key, the pending endpoint, and a live catalog. The profile revision,
endpoint, generation, and credential must remain unchanged. The saved key cannot
prove it was the original candidate. Otherwise, in an interactive OMP terminal,
run `/omniroute recover` to confirm the pending endpoint and generation and
verify the saved key and catalog, or sign in again. Missing, ambiguous, changed,
or rejected credentials require attention before activation. Recovery never uses
environment or legacy credential fallback. A valid empty catalog is accepted as
a connection with no chat models.

For Windows native-login smoke investigations, the identity-bound diagnostic
artifact records bounded configuration, credential, ACL, and staging outcomes
and elapsed times. Persisted inference records its own separate bounded events;
the artifact contains no paths, endpoints, credentials, or raw exceptions.
Configuration ACL reads have their own bounds and do not consume the credential
lookup or live-discovery budgets. An already-aborted credential entry does not
establish that lookup ran. A reported staging failure stops that smoke setup
promptly; it does not weaken ACL checks or change their timeouts.
The administration child records separate bounded enable-entry and
pre-confirmation phases, including ACL callback and child-close observations;
these are retained on failure. Run 43011692946 reached endpoint resolution on
both Windows architectures, then timed out at administration dialogue 1/19.
Terminal-derived event records can omit events; a missing confirmation marker
does not establish a provider hang. The failure artifact also records fixed
selector markers, bounded character distances, and the enable-pattern match
result, without retaining terminal text. Neither platform is qualified by this
diagnostic result.
A one-off reproduction with pinned Bun 1.4.2 showed that
`stripVTControlCharacters` mishandles colon-form SGR and leaves the final `X`
from erase controls: `ESC[38:2::254:188:56mYes ESC[149X ESC[149C│`
(without the illustrative spaces) becomes `:2::254:188:56mYesX│`, while
`No` followed by those controls becomes `NoX│`. This produces the observed
false Yes / true No selector signature with the earlier label boundary. The
smoke parser now removes complete CSI sequences before its usual terminal
normalization, including when a sequence spans output chunks. This local
reproduction alone did not prove the cause of the hosted failures; the later
official acceptance result is recorded below.
Official run 43038502401 at source 9b41346 reached dialogue 9/19 on both
Windows architectures, after the first apply confirmation, without retaining an
unknown-outcome notification. The actual apply notification was not retained,
so plan expiry is not established. Source inspection shows a 60-second plan
lifetime and three Windows configuration reads between plan creation and the
final pre-dispatch expiry check; three reads taking 22 seconds each would exceed
that lifetime, but those durations do not prove the cause of this run's failure.
The existing failure diagnostic now records only a fixed apply-notification
category, capped fixture GET/POST/DELETE counts, and whether the fixture sent an
intentional malformed acknowledgement. It retains no terminal text, plan IDs,
credentials, or raw errors. An explicit terminal apply failure stops the
dialogue without replay; fresh native qualification evidence remains necessary.
Run 43044940211 subsequently reported plan expiry and zero fixture POSTs on both
Windows architectures, with three serial ACL helpers taking about 22 seconds
each. Earlier standalone ACL measurements of 254 and 391 ms do not explain the
actual hosted run. The existing opt-in diagnostic artifact now separates parent
stdin completion, exit, callback and close from child first statement, stdin
read completion, JSON parse completion and ACL checks completion. Child times
use the child monotonic stopwatch; parent elapsed times on child events measure
arrival, not execution. Missing events do not establish a phase's duration.
In run 43050253681, source 2b49685, Windows arm64 recorded stdin read
completion at 20 ms, JSON parse completion at 22,647 ms and ACL checks
completion at 22,686 ms on the child stopwatch; parent startup took 289 ms.
Other calls likewise spent about 23 seconds parsing, and the plan expired.
Windows x64 passed its full native run. The helper now uses the .NET Framework
JSON serializer directly rather than discovering the ConvertFrom-Json command.
Official run 43054655900 at source 8d1a0da passed both unmodified native
Windows x64 and arm64 hosts, including administration I/O. The retained arm64
invocation completed parsing at 77 ms (stdin complete at 24 ms), ACL checks at
121 ms, and parent callback/close at 402 ms. The security checks and 60-second
plan lifetime remain unchanged. This is Windows acceptance for that candidate,
not eight-platform release qualification or publication.




Windows qualification limits the complete smoke to 55 minutes; other native
targets retain 20 minutes. The native qualification and Windows diagnostic jobs
allow 90 minutes for preparation, the bounded smoke, cleanup, and artifact upload.
On timeout or cancellation, native qualification fails rather than reporting
success. Windows cannot safely identify the process tree by a reusable PID. It
requests termination of the live wrapper and waits for its exit, but descendant
termination remains unconfirmed and the temporary workspace is retained. If
the wrapper does not exit within the bounded wait, the error explicitly reports
that its exit is unconfirmed too. A wrapper that exited while descendants still
hold its pipes, or an unsuccessful tree
termination, also leaves the workspace intact. The error identifies the retained
path and warns that processes may still be running. Inspect the runner and stop
the remaining processes before manually removing that workspace. Failed evidence
output is independently removed. Cleanup failures preserve the original error;
cleanup failure alone also fails qualification. This deadline change does not establish Windows
administration qualification; new successful native evidence is still required.

If the key check succeeds but setup reports no compatible chat models, the
credential was verified and the current `/v1/models` response did not yield a
runnable chat model. Check the route prefix and model availability separately;
do not treat that result as a rejected key. While the endpoint is checking,
wait for verification and catalog discovery to finish before selecting a
model. A completed empty catalog is not reported as a ready model list.

## OMP displays generic OAuth wording

The native `/login` selector and its initial progress text belong to OMP; the
host may show “Starting OAuth flow…” even though this provider uses an API key.
That host-owned wording does not mean the plugin opens a browser or requests an
OAuth token. Use `/omniroute setup` for provider-specific API-key prompts and
verification messages.

## Catalog messages after a long run

When OMP becomes idle, it checks the model list again. A failed catalog check
does not mean the completed reply failed. Run `/omniroute` to see the current
state and the reason for a missed check. `catalog ready` means discovery has
recovered. You do not need to repeat the prompt or sign in again for that reason.

If the same connection still has chat models, OMP marks them stale right away.
One missed automatic check followed by a successful check is quiet. A second
consecutive miss produces one warning, followed by a short notice on recovery.
Use `/omniroute refresh` for an immediate report. For HTTP 429, wait before
retrying. For repeated timeouts or HTTP 5xx, check the gateway and network.
The native profile ignores runtime environment overrides by design.

## Models are stale or missing

Run `/omniroute refresh`. A valid empty live catalog removes all package-owned
models. Malformed-only catalogs and conflicting identities are rejected;
mixed valid/malformed catalogs retain valid rows with diagnostics.
HTTP 401/403 removes runnable models and marks the connection unauthorized.
Same-connection network, rate-limit or server failures can retain last-known
models, explicitly marked stale.
If the catalog version changes between pages, discovery retries once from
the first page within the original request limits. If it changes again, a later page
fails, or the gateway reports stale or partial data, retry after the gateway
stabilizes. Partial pages do not activate a connection.
Stale retained chat entries do not authorize guided non-chat tasks.

If a thinking level is missing, compare `/omniroute capabilities <id>` with
the picker. The plugin reads `capabilities.effort_tiers` from `/v1/models` for
direct models and combos. Only levels supported by OMP are selectable. An
explicit denial, empty list or list with no usable levels disables the plugin's
effort menu. Without tier data, a reasoning-capable model may show OMP's generic
menu. That does not verify support on every fallback.

Check `models.yml` and `modelOverrides` if the picker differs. The plugin does
not edit local settings. If an effort was withdrawn, choose a supported level
before retrying. Refreshing does not change the gateway's routing rules.

When a task subagent ends, the parent session retains its own active provider
and connection. Each session's inference binding is isolated; a model retained
from an ended session cannot use another session's credentials.

Changing endpoints, replacing or removing the runtime credential, disabling
the package, or ending the session cancels in-flight work. Cached model objects
cannot authorize a request for an earlier connection. Old native dynamic-model
cache rows are not an availability fallback; do not delete or edit OMP's cache
to repair the connection. Sign in or correct the endpoint, then refresh.

Optional metadata or pricing failures do not make an otherwise valid live
connection offline. Replacing or forgetting a metadata credential cancels only
its pending metadata request; it does not reset the runtime connection. A late
response from that credential is discarded. Run `/omniroute refresh` to retry with
the current credential, and check the separate metadata diagnostics.

## Inference connection interrupted

The provider retries only a refused connection, a failed DNS lookup or a
connection timeout known to precede the response. The default is five total
attempts, 30 seconds apart. Cancellation or a changed connection stops the
retry. HTTP errors, ambiguous disconnects and interrupted responses are not
retried by the provider. Visible text remains, but no pending tool calls are
released. Check the gateway before trying again: the request may have been
processed already.

Set `reconnectMaxAttempts` to `1` to disable retries, or adjust the attempt
count and delay using the [plugin settings](installation.md#inference-reconnect-settings).
After attempts are exhausted, investigate the gateway and connection before
trying again.

## A guided task or usage read is unavailable

Run guided tasks and usage reads in an interactive OMP terminal. Refresh and
check `/omniroute capabilities` if a model-bound action is missing; a
specialty-only catalog can have tasks even when the chat picker is empty.
Availability and permissions are determined by the gateway, not the separate
administration inventory. Usage requires the key's `self:usage` scope when
enabled by the gateway. A denied usage read does not change chat access.
If a task is cancelled or its response is interrupted, the gateway may still
have processed it; check before sending again. The plugin does not retry it.

## An optional catalog is unavailable or its fields are missing

Check **Catalogs (optional)** in setup and inspect `/omniroute` or **Summary**.
`unavailable` means there is no usable snapshot; `stale` means the previous
snapshot expired. A successful download does not make catalog-only models
runnable. Exact owner/ID mismatches, conflicting external fields, and unsupported
modalities remain diagnostics rather than guessed matches.

Run `/omniroute refresh` to revalidate an expired or failed source. Source failures
do not make an otherwise healthy gateway offline. Do not add a runtime/admin key
or raise the size/depth limits to make a public source work. Review the
[source conditions](installation.md#optional-metadata-catalogs) if OpenRouter
rejects anonymous access.

An explicit live `supportsTools: false` wins over optional metadata. Unknown
support is omitted with `tools_unverified`; the host may infer a default, so do
not treat an omitted flag as tested tool support. Missing context/output limits
also carry diagnostics instead of a claim that the fallback is the real limit.

## Administration says an operation is unavailable

Enable administration in the optional setup section and bind a separate
management credential. Then inspect the operation's reason in the UI. The
operation registry is visible for audit, but only entries in
`contracts/release-eligibility.json` with matching pinned-source and behavior
evidence can be read, planned, applied, or dispatched. A valid generic schema
is not sufficient evidence. No retry or gateway request is made for an
unavailable operation.

Management API keys and dashboard sessions remain subject to the server's
permission checks; their names do not prove access. Scoped management tokens
are checked through the qualified current-credential identity operation and
the pinned method/path policy. A null scope or authentication-disabled response
does not prove unrestricted token access. Missing identity-operation evidence
keeps scoped execution unavailable rather than guessing permissions.

Some management routes also have a source-defined disabled-auth branch, subject
to both central and handler policy. That conditional server behavior does not
make the route public, prove a credential's permissions, or enable credential-free
remote management in this client. Always-protected server routes remain gated.

Returned metadata is recursively projected through the qualified schema.
Sensitive fields remain absent even from typed object maps; a source-qualified
identifier map preserves model identifiers without exposing nested credentials.
Exact sensitive target state stays private to approval and drift checks.

Windows qualification run 42992934819 passed native setup and persisted Chat
Completions inference on both architectures, including the exact reply, usage,
single POST, and live model discovery. Administration I/O did not complete in
that run; run 43054655900 subsequently passed it on both architectures. A visible classic PTY
prompt or fixed delay does not prove submission readiness. The smoke dialogue
now starts the official host with a positional `/omniroute-admin status`
command and waits for its enabled or disabled status response before enabling administration;
this readiness barrier does not itself establish qualification.

## Credential or config recovery

Use `/omniroute setup` to forget only the affected optional credential, or use
`/omniroute-admin logout` to clear the administration session. Never edit a key
into `omniroute/config.json`. If the private config file is corrupt or has
loose permissions, repair it while OMP is stopped and restart; the extension
will not silently reset a conflicting or insecure file.

On Windows, private-directory creation and permission verification use Windows
PowerShell's .NET security APIs directly, without loading the `Get-Acl` cmdlet.
Request JSON is decoded with the built-in .NET Framework serializer.
Verification still rejects inherited directory access rules, untrusted owners,
and access grants outside the current user, SYSTEM, and Administrators.
Cancellation is passed to an in-flight Windows permission helper. Configuration
transactions wait for that process to close before releasing their ownership;
a canceled startup preference write cannot continue behind a new setup write.

When reporting a problem, include package/OMP versions, command and sanitized
error code. Remove keys, cookies, authorization headers, account identifiers,
local paths, endpoint hostnames, request bodies, and transcripts first. See
[SECURITY.md](../SECURITY.md) before sharing a reproduction.
