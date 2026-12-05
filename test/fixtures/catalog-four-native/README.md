# Catalog four matched-seed research

The native and isolated stock fixtures create four synthetic restricted models
and compare bounded list, filtered query, missing literal query, found model and
missing model observations. Neither fixture retains response bodies or keys.
Native cold and warm phases and two stock requests are recorded separately;
table changes can overlap background work. Seed equivalence is limited to the
specified synthetic models and key policy, not a complete database comparison.

These observations are research only. They do not establish eligibility, a
successful literal `query` lookup, storage-fault recovery, live provider refresh,
or behavior outside the disposable configuration. Qualification requires the
remaining source-bound fault, authorization and ingress evidence.

The separate storage-fault probes use different mechanisms: native database access
is intercepted, while the disposable stock database temporarily renames its
key-value table. The upstream handlers sometimes return synthetic storage-error
markers; client executor tests verify that 401 and 500 responses do not expose
the marker and are not retried. These cases do not prove live refresh recovery.
