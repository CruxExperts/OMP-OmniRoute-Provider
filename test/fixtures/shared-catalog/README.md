# Shared catalog research fixture

This group covers the twelve existing v1 catalog operations, four additional
catalog reads, thirteen VS Code reads and three metadata POSTs. It does not send
inference requests. Stage the native lane with
`scripts/shared-catalog-native-stage.ts` and run the staged `pinned-ingress.py`
with the previously qualified isolated inputs. Stage the stock lane with
`scripts/shared-catalog-http-stage.py` and the resulting native receipt; run its
staged official-image owner with group `shared-catalog`. Both owners retain their
private run and cleanup records. The stock owner uses the pinned image with no
network and no image pull.

The common scenario creates an unrestricted synthetic key and one synthetic
combo, with no provider connections and the same catalog settings. The image
fixture writes one setting directly because the settings endpoint drops it. Each lane
records bounded status, count and table-change observations, never response bodies
or keys. The stock lane also probes path and header credentials and management
session access. The native lane invokes source handlers directly and does not
exercise central ingress. `scripts/shared-catalog-fault-stage.ts` uses the existing
scoped SQLite fault seam with these handlers and a synthetic refresh failure. Warm native runs retain their database and create a
second key, so they must not be compared as an identical cold seed. Table changes
can overlap asynchronous work; the stock probe watches only two tables.

`comparison.ts` provides a closed inventory and comparison for already bounded
observations. `scripts/shared-catalog-compare.ts` compares a native receipt and
stock result, checks the selected seed counts, and separately reports native
table effects outside the stock probe’s observed tables. A matching declared seed digest is only an input guard; it does not
prove equivalent complete database state or authenticate a capture. All outcomes
remain held, including matches. A native fault observation returned 401 for the model list and 500 for five
other handlers; four response bodies included the synthetic storage-error marker.
A stock observation renamed the disposable key-value table and produced six 500
responses, five containing a storage-error marker. Both probes returned 200 on
all six handlers after restoration. These are different fault mechanisms, not
equivalent injections. A synthetic native refresh failure returned 200, but the
next request made no refresh attempt, so refresh recovery is not proven. In one
stock visibility check, hiding a selected catalog model removed it from the public
list while the management view marked it hidden; restoring it made it visible
again. Other visibility cases, stock refresh failure, authentication modes,
lifecycle recovery and independent ingress/effect evidence remain unproven. The fixtures and observations do not
promote eligibility or prove behavior with installed providers or live services.

The four normal/raw model-list and `/v1/models` reexport candidates use a fixed
nonsecret path segment with a runtime key in the authorization header. Their
client projection is a bounded model count; upstream rows, URLs, headers, error
bodies and error causes are not exposed. Source-bound native and isolated image
observations cover each route's status, JSON media type, normal/raw counts,
valid/invalid/missing key cases, path-token precedence, one visibility change,
and synthetic storage-fault recovery. The native fault intercepts database
access; the image fault temporarily renames one table. Neither establishes a
live provider refresh or complete database equivalence. Traffic and refresh
settlement remain unknown, confirmation is required, and retries are disabled.
The separate four-route fresh image group does not run the earlier HEAD cases.

The shared projector also affects the CLI and combo fixtures. Their refreshed
native and stock captures retain the previous case results and bind the changed
bundles to their source inputs.
