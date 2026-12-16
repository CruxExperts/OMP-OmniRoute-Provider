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

Use `/omniroute` to check the connection. After server-side model or combo
changes, refresh OmniRoute from OMP’s model picker or run `/omniroute refresh`.
The refreshed list uses the gateway’s current catalog; no restart is needed.
If OmniRoute has no models to select in the picker, run `/omniroute refresh`
to retry discovery.
Status and setup summary identify whether the native profile, environment, or
legacy profile supplies the runtime connection. A successful catalog request
alone does not independently verify the runtime key; some gateways expose the
catalog publicly. OMP owns its model picker and JSON output; actionable startup
diagnostics are written to standard error instead.
Optional catalogs enrich that list; they cannot add runnable models or download
model weights. Unknown prices remain unknown rather than becoming a zero-cost
claim. Inspect pricing with `/omniroute-pricing`.

OMP checks the catalog before an OmniRoute prompt and every 30 seconds while
the interactive terminal is idle. Only a complete live catalog, including all
pages when pagination is used, becomes a fresh snapshot. A reported flag does
not add a new OMP control.

For example, if the primary supports `max` but a fallback only supports up to
`high`, the gateway may publish a shorter list for the combo. OMP uses that
list, not the union of member capabilities. It cannot see unpublished changes
or guarantee which backend serves a request.

The native OMP `/login` selector is host-owned and may display OMP's generic
“Starting OAuth flow…” status for this API-key provider. The `/omniroute setup`
wizard uses API-key wording and gives the provider-specific check result.

The earlier `/cruxomni`, `/cruxomni-admin`, and `/cruxomni-pricing` commands
remain available as compatibility aliases.

Administration is optional. Read the [administration guide](administration.md)
before enabling it. If setup fails, start with the
[troubleshooting guide](troubleshooting.md); avoid pasting keys or cookies into an
issue or conversation.

## Inspect capabilities and run a task

Use `/omniroute capabilities` for a summary and a searchable model list, or
`/omniroute capabilities <exact ID>` for one model. This reads the current
catalog without making a network request. Reported audio, video and file
inputs are not automatically available to OMP chat. A catalog with no chat
models can still offer other tasks.

In an interactive OMP terminal, run `/omniroute run` to see available actions.
For example, `/omniroute run embed` asks for a model and text. Check the
selection, destination and possible charges before confirming. Prompts and
absolute file paths belong in the dialogs, not on the command line. Tasks
use the runtime key, never an administration session. Some services check
availability only when selected.

The plugin sends a confirmed task once. Escape or `/omniroute cancel` stops
waiting, but the gateway may still process and charge for the request.
Results stay out of chat. The result dialog shows the private directory
under `omniroute/results/` in this profile. Media links are saved, not opened.
Token estimates appear directly in the terminal.

Use `/omniroute usage 7d` to read this key's totals if the gateway permits the
`self:usage` scope. Choose `1d`, `7d`, `30d` (default) or `90d`. Retention can
shorten the period. Reported cost and list price do not replace local seller
prices. These commands also work under `/cruxomni`.
