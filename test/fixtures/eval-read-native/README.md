# Evaluation read fixtures

These fixtures invoke the pinned evaluation GET handlers with synthetic custom
suite rows in disposable SQLite. The general detail route resolves built-in and
custom suites; the custom-only detail route does not resolve built-ins. The
stock driver tests those distinctions, authorization and missing identifiers.
Only counts and redaction flags enter retained observations.

The counted fault lane records that all three handlers expose the synthetic
storage-error marker in their source responses. Client transport tests verify
that the error text is suppressed and that no automatic retry occurs.
