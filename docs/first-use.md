# First use and everyday work

Install the published version with the command in the
[installation guide](installation.md), restart OMP, then run:

```text
/omniroute setup
```

Enter your OmniRoute endpoint and runtime API key in the setup prompts. The key
prompt is masked. You can enter a domain, single-label host, IPv4 address, or
bracketed IPv6 address, with an optional port and base path. For example,
`llm.example.com`, `localhost:20128`, or `[2001:db8::1]:8443/base`. The neutral
prompt example `https://llm.example.com` is guidance, not a selected gateway. Omitted
schemes default to HTTPS; use an explicit `http://` only when you intend HTTP
and accept its separate warning. The client never falls back to HTTP when
HTTPS fails, and normalizes a trailing `/v1`.

Before saving the connection, setup verifies the runtime key against
OmniRoute's protected authentication endpoint and checks the live model
catalog. If the key is accepted but no compatible chat model is available,
setup reports the informational `no-models` state separately from invalid
credentials. An offline or unverified connection is not saved. Once those checks succeed, the client
stores the runtime credential through OMP's native credential storage.

If an interrupted setup remains pending, run `/omniroute recover` in an
interactive terminal to confirm the pending endpoint and revalidate the saved
native key, or sign in again. Recovery never assumes the saved key was the
original candidate.

With a confirmed runtime connection, `/omniroute usage` reads today's and this
week's UTC usage, the key's budget, and up to eight limits per page. Use
`/omniroute usage 2` to read the next page. Each page uses the active runtime
key. OmniRoute v3.8.54 exposes this information at `GET /v1/me/status`.
Older gateways that lack the route report that usage is unavailable.
`/omniroute sessions` reads the current key's ten most recent sessions on
compatible gateways, showing last-seen times, request and error counts, token
totals, costs, and counts of unpriced requests. Use `/omniroute sessions 2` for
the next ten sessions. Session identifiers, project paths, and provider details are
not displayed. With a session ID from OmniRoute, use `/omniroute session <id>`
to see its recent request times, outcomes, token counts and latency. Each page
shows up to ten requests. Use `/omniroute session <id> 2` for the next ten.
OmniRoute returns at most 50 recent requests per session. These commands
require the key's self-usage permission.

Use `/omniroute` to check the connection and `/omniroute refresh` after server-side
model changes. The live server model list determines which models can run.
Status and setup summary identify whether the native profile, environment, or
legacy profile supplies the runtime connection. A successful catalog request
alone does not independently verify the runtime key; some gateways expose the
catalog publicly. OMP owns its model picker and JSON output; actionable startup
diagnostics are written to standard error instead.
Optional catalogs enrich that list; they cannot add runnable models or download
model weights. Unknown prices remain unknown rather than becoming a zero-cost
claim. Inspect pricing with `/omniroute-pricing`.

The native OMP `/login` selector is host-owned and may display OMP's generic
“Starting OAuth flow…” status for this API-key provider. The `/omniroute setup`
wizard uses API-key wording and gives the provider-specific check result.

The earlier `/cruxomni`, `/cruxomni-admin`, and `/cruxomni-pricing` commands
remain available as compatibility aliases.

Administration is optional. Read the [administration guide](administration.md)
before enabling it. If setup fails, start with the
[troubleshooting guide](troubleshooting.md); avoid pasting keys or cookies into an
issue or conversation.
