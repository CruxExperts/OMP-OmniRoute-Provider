# SQLite read research group

This group covers six pinned settings and usage GET handlers. The retained
artifacts are research evidence; they do not, by themselves, grant release
eligibility or prove production behavior.

- `provenance/qualification/sqlite-read-native-a2a12f8b1c45a98759b615b95fd29afccb26b06c4926e4ecd641a9ac4c8a76f0.json`
  is the separate cold/warm native capsule. Cold and warm used synthetic
  forwarded identity, not the HTTP authorization boundary.
- `provenance/qualification/sqlite-read-native-failure-832eef6ad4f6582a3fd68fa4ff86f791c6f8e88932f6d5a94a0337a46c301f58.json`
  records controlled native storage faults and status-only recovery. The
  provider-date 500 exposed the synthetic marker; client error handling must
  keep that body private. Authentication also had a fail-closed settings
  fallback in the private fault log.
- `provenance/qualification/ingress-705a9c90642d5e7937c38ee6cdeea439dc0214309dce40a920746b2d87afae2e.json`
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
