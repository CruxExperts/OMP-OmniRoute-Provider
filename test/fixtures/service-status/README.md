# Service status observations

The native fixture exercises the pinned service status handlers with disposable
SQLite in cold and warm phases. The isolated stock group checks missing and
seeded service rows, access denial, a storage fault, and recovery without
starting services. Current-workflow observations matched the retained native
and stock results; historical receipts remain available for comparison.

The status projection omits sensitive service details. The stock fault may
expose a synthetic error marker upstream, so the client discards error bodies.
