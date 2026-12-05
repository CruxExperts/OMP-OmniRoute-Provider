# Model discovery research

This held research group covers the pinned GET handlers for model aliases,
model catalogues, provider models, and pricing models. It is not a release
qualification or proof of framework authentication. The original handler
modules run against a disposable in-memory SQLite fixture, with explicit
synthetic substitutes for storage, authentication, and other imported owners.
No provider calls or credentials are used. The emitted record contains only
bounded model identifiers, route hashes, test-input hashes and fixed summaries.

The tests observe populated and empty responses, two handler-level management
denials before reads, source error responses, and unchanged sampled fixture
rows. The pricing handler deliberately masks some source failures and may
return a successful partial catalogue. The delegated catalog can forward a
non-success body containing a synthetic marker; a future consumer must use the
normal status-only transport boundary. The sanitizer and network-facing
catalogue owner are mocked, so their actual behavior is not established here.
The two unguarded direct handlers do not establish whether framework-level
authentication applies. Alias-specific lookup, hidden-inclusive catalogue,
live provider refresh and actual native database failure remain outside this
fixture. Independent native, ordinary HTTP, and relevant fault observations are
required before any operation is promoted.

The later isolated native and stock-image observations are retained as
content-addressed receipts. The native fixture uses the pinned source and
SQLite core in cold and warm processes. The image fixture uses a fresh rootless
container, stock entrypoint, no network, original CPU and memory limits, and a
synthetic dashboard session. The staged producer is source-bound; its changes
allow an observed state change to be reported and retain a bounded failure
record. The observations do not update release eligibility.

Pricing and provider-models produced matching projections in both native
phases and ordinary HTTP. Their prospective contracts require confirmation,
disable automatic retries, and allow only the observed dashboard session.
Pricing can return a partial catalogue after a suppressed storage failure. Its
anonymous HTTP request coincided with a change in the traffic table, while the
provider-models denial did not in this run; this does not establish which
asynchronous activity caused a particular change. Both authenticated reads
left the sampled HTTP tables unchanged. Native denials left all sampled tables
unchanged. A separate real-core fault lane makes `getDbInstance` fail: both
handlers returned 500 without the synthetic fault marker, then returned 200
with their complete pre-fault projections after recovery. Its table snapshots
did not change during fault or recovery. A normal adapter and executor test
also confirms 500 details are suppressed and no retry occurs. Separately, the
stock HTTP server returned each handler's specific 500 after a disposable
provider-nodes table was temporarily unavailable or a synthetic model row was
malformed. Both cases restored the relevant sampled storage and recovered the
exact prior projection. The HTTP faults are different from the native
`getDbInstance` seam, and pricing's separately observed masked inner-store
failure can instead produce a partial 200 response.

The runtime projection, exact-source contract check, evidence validator, and
fresh replay hook are wired for pricing and provider-models. The candidate
builder creates private operation records only. Combined-source qualification
and independent review are still required before release inventory changes.

Alias is held because its stock HTTP projection differed from both native
phases. Catalog is held because its native handler made SQLite changes in
`proxy_payload_traffic` and its authenticated HTTP observation changed that
table. The isolated catalog also attempted external discovery; network access
was unavailable. No successful live refresh is claimed. Before-and-after
snapshots compare complete rows but only the named tables in the HTTP fixture;
native checks cover all tables present during its isolated run.

The current workflow recapture retains the historical fault and HTTP outcomes.
Its cold native catalog observation counts six `proxy_payload_traffic` changes
instead of seven; the changed table and every projected result remain the same.
The assembler permits only this bounded counter difference and validates the
remaining observations against the retained historical capture.
