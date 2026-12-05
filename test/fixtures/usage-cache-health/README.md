# Cache-health qualification candidate

The pinned handler reads local `call_logs` and provides a 24-hour aggregate
cache-health summary. The candidate exposes totals, classifications, verdict,
and truncation, while omitting model names, timestamps, and raw call records.
The optional model filter is supplied by the operator and is not returned.

The native SQLite capture covers a seeded successful call, matching and absent
model filters, invalid range, cold and warm processes, and call-log row count.
The isolated stock gateway independently confirms the bounded observations,
session access, missing and invalid credential rejection, and recovery after a
disposable table rename. Its `rowsUnchanged` field records the call-log row
count only; it does not prove that every database table remained unchanged.
Database initialization remains a lifecycle effect: confirmation is required,
retry is disabled, and an uncertain response stays unknown. These records are
held candidate evidence, not a claim of live deployment or authentication in
other server configurations.

`test/usage-cache-health-ranges.test.ts` executes the hash-checked route and
SQLite-backed source helpers across 1h, 24h, 7d and 30d windows. It covers
boundary-separated rows, unsuccessful and unmeasured rows, alias filtering,
invalid inputs, storage failures and recovery. The matched pinned-native and isolated-stock fixtures also cover these windows,
filter boundaries, invalid inputs, and storage-fault recovery for each range.
