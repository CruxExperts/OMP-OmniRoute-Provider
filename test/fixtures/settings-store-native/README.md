# Settings-store read research

The fixture runs the original memory, Qdrant and quota-store handlers in
separate cold and warm processes against disposable native SQLite. It seeds
synthetic settings, asserts each handler's source SHA-256, and checks denial,
projected success and unchanged `key_value` contents for each route. Qdrant and
memory use a synthetic dashboard session; quota-store uses a synthetic
forwarded management identity. These observations do not establish actual
HTTP authorization or effects outside the sampled table.

The reviewed stock-image group seeds the same synthetic settings and separately
measures central anonymous and invalid-credential denials and session reads.
It compares each read with both native projections. No HTTP storage failure is
claimed. All three routes stay held until the combined qualification lifecycle
accepts the evidence. Only booleans leave the fixtures; connection information
and credentials remain in disposable storage.

`replaySettingsStoreNative` stages the fixture through the existing SQLite-read
worker; `replaySettingsStoreImage` invokes the shared official-image owner. Both
validate their observations and retain a private workspace if replay fails.
They require the existing approved absolute input paths in the corresponding
`PINNED_INGRESS_*` environment variables. Neither adapter acquires images or
dependencies.

The separate synthetic storage-fault lane invokes all three original handlers
with one counted database-access fault. Each returns 500 and exposes the
synthetic marker in its upstream error body, then recovers its expected
projection with the sampled `key_value` rows unchanged. The client transport
discards non-success bodies; executor tests verify marker redaction and no
automatic retry. The observation does not establish an HTTP storage fault or
changes outside the sampled table.

The current workflow recapture preserves the historical native, fault and stock
HTTP observations. The stock fixture binds the current native capture through its
reviewed driver and group descriptor; historical receipts remain available.
