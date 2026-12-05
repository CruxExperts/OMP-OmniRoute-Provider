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
fixture. Independent native and ordinary HTTP observations are still required
before any operation is promoted.
