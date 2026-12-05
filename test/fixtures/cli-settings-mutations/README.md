# CLI settings mutation research

Nine POST and DELETE pairs are exercised against hash-checked pinned handlers,
real backup and SQLite state helpers, a synthetic management guard and key
lookup, and confined disposable files. A separate offline stock image run uses
a synthetic dashboard session and stored key. The retained receipts contain
only bounded status and effect facts, not file contents, credentials or paths.

Source checks use `CLI_SETTINGS_SOURCE_ROOT` under private task state and the
existing `PINNED_INGRESS_DEPENDENCIES` archive. Ordinary tests skip the source
exercise when the source root is not configured. The tests do not run an
installed CLI. They cover existing synthetic files and file faults, not every
possible pre-existing user configuration. The handlers may report success even
when timestamp bookkeeping or a secondary legacy file fails. An unknown key ID
can fall back to a placeholder. Neither a success response nor a status read
settles every file, backup, key or database effect; confirmation and one
unretried dispatch are required, with the final outcome held unknown.

The adapter binds POST destinations to the active gateway using the existing
endpoint policy, rejects inline keys and unsafe or ambiguous URLs before dispatch,
and returns a bounded success projection. Registry and eligibility wiring remain
unqualified pending integration and source-bound review. These receipts are research, not release
qualification.
