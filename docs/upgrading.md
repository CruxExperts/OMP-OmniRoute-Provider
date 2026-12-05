# Upgrade and removal

Use an exact released GitHub tag when upgrading. Check the release notes and the
[generated compatibility reference](reference/generated.md) first. Preserve your
OMP profile using your normal private backup procedure before a migration.

```text
omp plugin install https://github.com/CruxExperts/OMP-OmniRoute-Provider#v1.0.4
```

Version 1.0.4 requires a supported OMP 18 host. The 1.1.0 candidate fixes the extension load error on OMP 19.4.3 and 19.4.4 and is undergoing release qualification.

Restart OMP, run `/omniroute`, and refresh discovery. The GitHub release does not imply npm publication. The package identity and
`omniroute` provider identity remain stable. A client update does not update your
OmniRoute server. Existing environment variable names and native runtime
credential storage remain the configuration owners.

When upgrading from provider v1.0.4 to a build with OMP 19.4 support,
keep the existing endpoint and native credentials. After restarting OMP,
verify that `/omniroute` is registered and lists your discovered models. If the
extension fails to load with a missing `Input` export, check which provider
version the active profile actually loaded. See [troubleshooting](troubleshooting.md).

An interrupted pending connection remains inactive after restart. Use
`/omniroute recover` in an interactive OMP terminal to confirm and revalidate
the saved native key, or sign in again. A native profile ignores runtime
environment overrides; it does not fall back to them when its key is missing.
Inference now permits bounded fresh attempts for transient failures, defaulting
to five total attempts separated by 30 seconds. Both settings are configurable;
set `reconnectMaxAttempts` to `1` to disable retries. See the
[plugin settings](installation.md#inference-reconnect-settings) for defaults and
limits. Completed tool calls and administration operations are not automatically replayed.
Fresh attempts do not guarantee exactly-once model-server processing.
By default the connector buffers response text until generation succeeds. A
recoverable interrupted stream starts a fresh generation; failed partial output is
discarded and its tool calls are never started. The optional `liveInference` setting
delivers updates as they arrive and stops retries after the first published event.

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
