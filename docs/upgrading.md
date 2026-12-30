# Upgrade and removal

Use an exact released GitHub tag when upgrading. Check the release notes and the
[generated compatibility reference](reference/generated.md) first. Preserve your
OMP profile using your normal private backup procedure before a migration.

For OMP 19.9.x, use provider 1.3.3. The previously supported OMP lines remain
supported. Patch updates within a supported line ordinarily do not require a
provider update; check the compatibility reference before switching feature lines.

[OMP 19.9.0](https://github.com/can1357/oh-my-pi/releases/tag/v19.9.0) removes
the host's `generate_image` and `tts` tools. If your own workflows call them,
migrate to `media.image.gen`, `media.image.edit`, or `media.speech.speak` in
OMP's `eval` tool as appropriate. Check the host's `media.enabled` setting and
media approval rules. The plugin's `/omniroute` commands do not use the removed
tools and do not need this migration.

Version 1.2.0 reads thinking levels from OmniRoute for both direct models and
combos. If you added local entries to supply missing levels, compare
`/omniroute capabilities` with the picker after upgrading. Remove only redundant
capability overrides. Preserve connection settings and intentional routing rules.

```text
omp plugin install https://github.com/CruxExperts/OMP-OmniRoute-Provider#v1.3.3
```

Restart OMP, run `/omniroute`, and refresh discovery. The GitHub release does not imply npm publication. The package identity and
`omniroute` provider identity remain stable. A client update does not update your
OmniRoute server. Existing environment variable names and native runtime
credential storage remain the configuration owners.

An interrupted pending connection remains inactive after restart. Use
`/omniroute recover` in an interactive OMP terminal to confirm and revalidate
the saved native key, or sign in again. A native profile ignores runtime
environment overrides; it does not fall back to them when its key is missing.
Chat text and reasoning stream as they arrive. The connector retries only
recognized connection failures known to occur before a response; it does not
replay HTTP failures or interrupted responses. Visible partial text remains and
pending tool calls are withheld. The gateway may have processed an interrupted
request, so check before trying again. See the
[plugin settings](installation.md#inference-reconnect-settings) for retry
limits. Guided non-chat tasks are sent once after confirmation and can incur
charges. Their results are kept out of chat; see
[everyday use](first-use.md#inspect-capabilities-and-run-a-task).

The plugin display name is **OMP OmniRoute Provider**; OMP's `/login` provider
selector labels the entry **Crux OmniRoute Provider**. The provider ID remains
`omniroute`, and this label change does not reset stored credentials or OMP
profile configuration.

The primary commands are now `/omniroute`, `/omniroute-admin`, and
`/omniroute-pricing`. The earlier `/cruxomni`, `/cruxomni-admin`, and
`/cruxomni-pricing` forms remain available as aliases; no command migration is
required.

If reverting to `1.0.0`, reconcile the environment connection before starting
that version. `1.0.0` does not recognize the native-source preference added in
`1.0.1`, so existing runtime environment variables can select their endpoint
and key again. Confirm that the older version's environment-selected connection
is the intended target; do not assume the `1.0.1` native selection carries back.

If an upgrade fails, install the previously qualified exact package version and
restart OMP. Check release notes for configuration migrations before reverting a
profile. Do not overwrite a working profile with another machine's credentials.

To remove the package, disable administration first and use OMP's native package
management interface. Consult `omp --help` for your installed host's removal
command. Restart OMP and confirm the extension is absent. Uninstalling the client
does not revoke server keys: revoke unused credentials through OmniRoute and
remove any environment variables you supplied separately. Keep shared OMP
credentials until you confirm other extensions do not use them.
