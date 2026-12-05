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
