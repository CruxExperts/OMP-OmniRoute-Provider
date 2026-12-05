# Team read evidence

The pinned-native and isolated stock probes seed one active team, one archived
team, a synthetic member and a usage row. They exercise the four GET handlers,
list flags, date filtering and invalid dates, missing teams, session access,
anonymous and invalid credentials, and storage faults followed by recovery.
The detail GET advances an expired budget window; it is a lifecycle effect.

The native and stock records retain bounded counts and flags only. Their row
count checks do not establish a byte-for-byte database comparison. The direct
handler tests execute hash-checked route files over a synthetic SQLite adapter
seam. Client projections expose team names and identifiers and aggregate
membership/key-option counts, but never credential fields or per-key identities.
The observed authentication success is a dashboard session; other management
credential forms are not claimed by this candidate.
