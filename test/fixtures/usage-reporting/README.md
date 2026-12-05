# Usage reporting observations

These fixtures cover the pinned history and analytics handlers. The projected
`promptUnits` and `completionUnits` are token totals. History reports all
available retained history; analytics reports its default 30-day window.
The server's analytics cache can return a previous successful result without
invoking the producer, even when storage would fail. The cache-enabled source
test demonstrates this behavior; it does not establish stock fault observability.
Native and stock fault and recovery observations use a zero cache TTL so that
each request reaches storage.

The default native and stock fixtures use one synthetic SQLite row and check
that its row count remains unchanged. The direct handler test uses hash-checked route
sources with synthetic data adapters and also observes database writes. Stock
analytics exposes a synthetic storage error in its raw response; the client
executor regression verifies that this body is not returned to callers.

`test/usage-analytics-parameters.test.ts` characterizes the pinned analytics
handler's range, date, API-key and API-key-view dispatch using synthetic data
adapters. It observes parameters passed to the data-source seam; it does not
prove database filtering or stock-image behavior for those inputs. Additional
pinned-native and stock observations cover those input families.

The separate `usage-analytics-variants` probes seed three dated usage records
and two keys in disposable SQLite. Pinned-native and isolated-stock observations
agree on date and key filters, range fallbacks, preset selection, API-key view,
and a flat-rate stored-cost difference. The raw upstream storage-fault response
contains a synthetic marker; the reporting executor test checks client redaction.
The client contract exposes the source-defined query inputs and projects summary,
preset-cost and API-key-view aggregates without returning key identities. Unknown
ranges are projected as `other`; the upstream treats them as all available data.
