# SQLite read research group

This group covers six pinned settings and usage GET handlers. The retained
artifacts are research evidence; they do not, by themselves, grant release
eligibility or prove production behavior.

- `provenance/qualification/sqlite-read-native-1a42ed417bebfce6d7050a9eb4f5a65ebe2ccfea0e83450919c4bc45cf38a07a.json`
  is the separate cold/warm native capsule. Cold and warm used synthetic
  forwarded identity, not the HTTP authorization boundary.
- `provenance/qualification/sqlite-read-native-failure-76f0bf963cb5acf48ea4d638ad3cc57a88f65a22bfb4f4126277cd77f6e0bc58.json`
  records controlled native storage faults and status-only recovery. The
  provider-date 500 exposed the synthetic marker; client error handling must
  keep that body private. Authentication also had a fail-closed settings
  fallback in the private fault log.
- `provenance/qualification/ingress-d87e5b9eb57867cf23e86166b11821350350ec6ea650221e951c4177dd2670ca.json`
  binds the independently retained official-image controller, sanitized HTTP
  result, and native fault artifact. `http-driver.mjs` records no raw HTTP
  bodies or credentials. `scenarios.json` contains source-derived expectations,
  not observations.

The candidate contracts admit only the observed dashboard session, the `all`
provider-date range and the `24h` utilization range. Other credentials, query
values and date filters remain outside this evidence.

The HTTP run used fresh synthetic data, checked denial, empty and populated
responses, and rejected an invalid utilization range. The filters case seeded
before the first populated query, then observed the pre-expiry cache after an
in-place synthetic update and restored it. Per-route before/after comparisons
cover the listed SQLite tables' full contents, including updates; transient
writes restored before a snapshot, in-memory state and other tables remain
outside that check. The filter's raw HTTP response contained synthetic private
values; the model-visible projection excluded them.

Warm native startup removed the seeded quota row. The HTTP utilization result
matches the cold native result; no warm equivalence is claimed. Native fault
recovery records status 200 only, not full response recovery. No controlled
storage failure was induced over HTTP. Model aliases are excluded because the
GET can hydrate process-global state.

The held candidate builder checks a signed baseline and emits six records and
outcomes only into private task state. A combined-source acceptance must retain
these content-addressed artifacts, merge reviewed records into the separately
rebound inventory, and run the existing contract generator and fresh
qualification verifier. The fresh family verifier stages separate native and
fault lanes, then invokes the fixed offline `sqlite-read` image profile with
its reviewed `projections` group. The profile binds the exact driver, native
capsule and source identity, requires the preloaded image, disables network,
uses a disposable database and verifies container removal.

The image producer is shared with existing usage evidence. Changing its source
invalidates prior producer-hash bindings: recapture and review affected usage
controller evidence after the final combined source is frozen; never substitute
a new digest into an older observation. Publication and release qualification
remain separate decisions.
# Current workflow capture

The current native, storage-failure and isolated stock observations match the
retained outcomes. The projection driver and its group descriptor bind the
current native receipt. Warm utilization remains outside the stock comparison,
and the retained evidence does not assert that all storage failures are covered.
