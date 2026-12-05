# Combo export candidate

This candidate covers only `GET /api/combos/export`. It uses the source-bound
management guard and a bounded JSON projection. The projection retains reviewed
portable fields and removes credentials and local connection identifiers; it can
omit unreviewed configuration fields, so it is not a full-fidelity backup.

The native and stock-image fixtures use two disposable synthetic combo records.
Both observe the attachment response, exclusion of the hidden record and
credential marker, and the free-model result when paid models are hidden. The
stock image also observes anonymous and invalid-credential denial. The separate
native fault fixture injects a failure at the SQLite access seam, observes the
handler's safe 500 and unchanged combo/settings tables, then verifies a later
successful response. It does not claim stock-image fault injection.

Reads may initialize storage or settings. The candidate therefore requires
confirmation, disables automatic retry and uses unknown settlement. Import and
mutation routes remain outside this candidate. The evidence is research until
combined-source eligibility and release verification accept it.

The native and stock HTTP receipts retain sanitized observations of the export.
The client projection test uses a synthetic response. Passing that test alone
does not verify how the client projects the actual export body.

A separate projection observation applies the bundled, source-bound production
client projector to the actual native and stock handler bodies in both filter
states. Only counts and boolean facts leave the isolated fixtures. The fresh
release verifier repeats that comparison; the retained older receipts remain
historical.

The CLI settings additions changed the projection build's input graph. A
rebuild with the captured Bun 1.4.4 compiler reproduced the bundle, operation
descriptor, native fixture and stock HTTP driver byte for byte. The earlier
input manifest records the compiler inputs for that graph.

The current-workflow capture refreshed the native success, storage-fault and
stock bindings. The fault and stock outcomes match the earlier captures. A new
projection capture used Bun 1.4.2+744846f84 and the current client source graph;
its projected native cases and stock result also match the previous capture.
Changing a recorded projection input requires a new capture.
