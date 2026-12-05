# V1 catalog research

The twelve candidate operations cover the models list, query and single-model
handlers and the embedding, multimodal embedding, image, music and video
specialty lists. Their proposed response projection returns only a bounded count
or a found flag; HEAD has no body. Contracts retain the existing unresolved
auth policy, require lifecycle confirmation and disable retry. These proposals
do not promote any operation.

`v1-catalog-source.test.ts` loads hash-checked route and helper bytes from the
explicit `V1_CATALOG_SOURCE_ROOT`. Its catalog, auth backend and refresh
scheduler are synthetic. It verifies handler dispatch, filters, invalid input,
missing models, denied requests, specialty selection and bodyless HEAD. GET
`/models/query` retrieves the literal model ID `query`; its observed 404 means
that model was absent, and the fixture separately verifies the found case. It is
not a test of the live catalog, authentication or networking.

The grouped native fixture uses the original handlers, an isolated pinned
SQLite source, a synthetic scoped API key and a controlled provider refresh.
It records cold and warm status and bounded per-call table changes. The grouped
stock-image fixture uses ordinary HTTP in the existing network-isolated image;
its private staging copy relaxes only the shared producer's assumption that
rows cannot change and captures failures without exposing raw bodies. Effects
are limited to the tables named in each observation and do not prove that
asynchronous changes were caused by a particular request. The native and stock
seeds differ. No installed provider or live remote refresh is qualified.

A separate stock-image authorization probe sends both anonymous and invalid-key
requests to each of the twelve methods with authentication required. All twelve
returned 401; HEAD bodies were empty. The observation is configuration-specific.
The shared catalog is still held for untested runtime and refresh-failure paths.

Eligibility remains unavailable for every method. The admission hooks require
both independent ingress and effect evidence for any future qualification.
The retained native and HTTP observations are research records, not those
qualification receipts. Provider refresh failure, storage fault and recovery,
other authentication configurations, and equivalent seeded HTTP/native views
remain unproven; prior direct tests do not fill those gaps.

The three HEAD methods have a narrower private candidate. Their source handlers
return a bodyless 200 without calling the catalog. Separate stock runs measured
200 with a synthetic runtime key and dashboard session, 401 with missing or
invalid credentials while API-key enforcement was enabled, and 200 with missing
or invalid credentials when that enforcement and the initial password were both
disabled. The candidate uses the runtime-key contract supported by the client;
other modes are observations, not a promise that the client selects them. The
native HEAD measurements did not change tables; some stock samples overlapped
traffic-table changes whose cause was not established. The candidate stays held
until the combined source and qualification records are reviewed and accepted.

Release verification reruns the complete three-route runtime-key image group and
compares its bodyless status and media type with the retained observation. It
checks the image, group, native capsule, driver and isolation bindings. Traffic
table timing is bounded but is not required to reproduce byte-for-byte.
