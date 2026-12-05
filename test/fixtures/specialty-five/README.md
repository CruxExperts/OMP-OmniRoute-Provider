# Specialty catalog candidate

The candidate covers the embedding, multimodal embedding, image, music and
video GET routes. Each uses the pinned shared catalog and returns a count-only
projection. The client contract selects the tested runtime API-key mode;
qualification requires confirmation, disables automatic retry and records
settlement as unknown because the catalog can initialize storage and update
metrics or refresh provider state.

The isolated native fixture uses one synthetic active provider, four synthetic
model types and a restricted synthetic key. For each route in cold and warm
phases, it forces a provider-refresh transport failure after the stale window,
records the actual 200 response with the expected model, and then observes a
200 response after transport recovery. Separate source-handler tests verify
that an injected 503 catalog response propagates and a later response recovers;
that synthetic 503 is not a stock-image storage-fault claim.

The network-isolated stock image uses its own API to create and activate a
synthetic provider after the offline auto-test, add the same four model types,
and create a restricted synthetic key. First and warm HTTP projections match
the native seeded projection for each route. Prior stock observations supply
per-route anonymous and invalid-key denials. SQLite effect snapshots cover the
listed tables; asynchronous metrics activity can overlap requests. No raw keys,
model labels or response bodies enter the receipts. A grouped fresh verifier
reruns both the native fault/recovery lane and matched stock HTTP lane; the
operations remain held until the combined candidate is accepted.

The current-workflow native and stock captures retain the same response and
fault observations. Asynchronous traffic writes can appear in different phases.
The prior receipts remain available for comparison.
