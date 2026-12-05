# SQLite read research fixture

This fixture invokes six original pinned handlers against a disposable native
SQLite database in separate cold and warm processes. It uses the existing
isolated ingress worker and emits only counts, flags, and case statuses. It is
research evidence, not HTTP ingress or release qualification. The forwarded
management identity is synthetic; utilization relies on the central auth
pipeline, which this fixture does not execute. Database settings use a synthetic
local session. The projection pass binds the companion source projection as a
separate fixture input. In the isolated staging copy, place
`src/admin/source-sqlite-settings-usage-reads.ts` at
`test/fixtures/pinned-ingress/sqlite-read-projection.ts` before applying the owner
patch; also stage `lifecycle.mjs` as `sqlite-read-native-lifecycle.mjs`.

The scenarios follow the source behavior exercised by upstream's
`tests/unit/db-provider-daily-usage-4009.test.ts`,
`tests/unit/call-logs-filter-options.test.ts`,
`tests/unit/utilization-route-import-10939.test.ts`,
`tests/unit/codex-wakeups-route.test.ts`, and
`tests/unit/pii-settings-route.test.ts`. These names describe source grounding;
the fixture does not claim to run those upstream tests.

Model aliases are excluded because a GET can hydrate mutable process state.
External services, secret-bearing bodies, and unverified mutation paths remain
outside this fixture. The saved first-pass evidence used empty usage and quota
rows; the projection pass seeds synthetic usage and quota rows.

The measured cold projection contained one quota row; warm startup left none.
The fixture checks for writes during each read batch but does not attribute the
between-process change. The fault lane uses a source-hash-checked, synthetic `getDbInstance` seam in a
separate disposable process. It compares only the listed route-related tables
before the fault, after the fault, and after recovery. It records status,
fixed-error classification and marker leakage without retaining response bodies.
The provider-date route exposed the synthetic error marker; do not treat its
error output as sanitized. The other five did not expose the marker in the
first observed run.

One auth-settings read fault was caught by the upstream authentication guard,
which defaulted to requiring authentication. This fallback is a masked storage
failure, not a successful settings read; details stayed in the private log.

`scripts/sqlite-read-native-replay.ts` provides `replaySqliteReadNative(root)`
for acceptance. It uses the absolute `PINNED_INGRESS_NODE`,
`PINNED_INGRESS_ARCHIVE`, `PINNED_INGRESS_DEPENDENCIES`, and
`PINNED_INGRESS_BWRAP` inputs with the existing isolated owner. Native and fault
lanes are staged and run sequentially because their source closures differ.
The adapter checks the staged hashes, route identities, and bounded observations,
then removes the disposable workspace and returns both receipts. A failure is
sanitized and preserves its private workspace for diagnosis; its path is available
as the error's non-enumerable `workspace` property. The caller must still compare
receipts with its reviewed, content-addressed references.
