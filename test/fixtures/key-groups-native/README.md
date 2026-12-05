# Key-group read research

This held research lane exercises the four pinned key-group GET handlers over a
disposable native SQLite database and a separate isolated stock-image probe. It
seeds one synthetic group, one permission and one member. The client-facing
projection contains only counts; group names, member IDs and model patterns are
not returned by the projection. Native cold and warm phases also assert the
missing-group response for the three ID routes and compare sampled key-group,
permission and membership rows before and after each batch.

A separate counted native database-access fault tests handler failure and
recovery. The stock probe checks anonymous and invalid-credential denial, an
independent synthetic dashboard session, missing groups, and equality with both
native projections. The first invalid-auth check migrates a synthetic plaintext
API key to encrypted storage; the fixture records that effect before checking
subsequent reads against the migrated baseline. Only the three named tables
and the synthetic key row are compared. These fixtures do not establish production authorization or qualify these routes by themselves.
