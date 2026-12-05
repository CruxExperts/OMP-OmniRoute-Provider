# Service setting toggle candidates

The sixteen POST operations cover `auto-start` and `auto-restart-adopted` for
eight named services. They update only `version_manager` flags and do not start
or stop services. The client accepts a closed `{ "enabled": boolean }` body,
requires a dashboard-session-authorized confirmation, and does not retry.

The pinned handler returns 204 both when an existing row changes and when the
row does not exist. Accordingly no successful response settles the mutation;
the executor reports an unknown outcome and does not repeat it. A qualified
read that can settle missing-row behavior is not established. Source validation
rejects invalid input and the storage helper rejects an unknown field.

The isolated native fixture exercised all sixteen actual handlers and the real
SQLite core in cold and warm processes, including missing and seeded rows,
invalid JSON and field values, on/off updates, a rejected unknown storage field,
and a table-rename fault and recovery. The fresh offline stock group additionally
checked anonymous and invalid credential denial. It used synthetic database rows,
no network and disabled background services; it never started a service. The
stock fault response exposed a synthetic SQL error marker for all sixteen
routes. The source-bound client discards error bodies and response headers and
redacts transport causes. A table rename is one fault mechanism, not proof of
all failures or of behavior with running services.

`native-stage.ts` and `http-stage.py` stage the existing isolated fixture owners.
`service-toggles-evidence.ts` binds their retained results to source, and the
fresh verifier replays the stock group once. `build-service-toggles-candidate.ts`
creates a private held overlay after the direct test emits its sixteen outcomes;
production eligibility requires controller integration and final review.

Current-workflow native and stock observations matched the retained results.
The refreshed receipts keep the original confirmation and retry controls.
