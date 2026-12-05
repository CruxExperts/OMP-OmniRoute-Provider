# DB inventory fixtures

These fixtures exercise pinned discovery, registered-key and relay-token GET
handlers against disposable SQLite. They use synthetic rows, capture only counts
and flags, and compare database contents before and after each read. The fault
lane records that discovery handlers expose the synthetic error marker, while
registered-key detail and relay handlers throw. The client transport tests cover
suppression of upstream error text and disabled retry.

The stock driver runs against the isolated official image and records anonymous
and invalid-credential responses, provider and account filters, missing or invalid
identifiers, and whether upstream credential hashes were present. No raw values
are retained in observations. Discovery routes remain loopback-only.
