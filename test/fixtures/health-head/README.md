# Model-health HEAD candidate

This candidate covers only `HEAD /api/v1/models/health` in OmniRoute 3.8.54.
The real handler returned a bodyless 200 and did not call its GET dependencies.
The native fixture loaded the original route and real SQLite core in separate
cold and warm processes. It observed no changes to the existing SQLite tables
or `total_changes()` across the handler call; import and initialization can
create storage. The stock image evidence covers API-key enforcement with valid,
invalid and missing synthetic credentials, and a single disposable key-value
storage fault followed by restoration. Only two stock tables were monitored,
and background services were disabled. Startup-time requests, draining and
other auth modes were not tested. Confirmation remains required and retry is
disabled to account for unsettled initialization and telemetry effects.

`native-stage.ts` stages the existing isolated core owner and `native-lifecycle.mjs`
selects this route; the retained native receipt and stock reference are checked
by `scripts/health-head-evidence.ts`. The fresh qualification hook uses the
current-workflow held-bodyless stock replay, staged by `http-stage.py`, which also probes A2A OPTIONS; it does not
change A2A eligibility. `scripts/build-health-head-candidate.ts` creates a private
single-operation overlay after its direct test has emitted the local outcome.
It requires a clean signed commit and leaves final promotion to the controller.

The current native and stock observations matched their historical results.
Both historical receipts and their distinct controller bindings are retained.
