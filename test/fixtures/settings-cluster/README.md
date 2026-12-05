# Settings cluster research

The settings-cluster candidate remains held for incomplete input coverage. Its
existing native and stock-image observations cover one bounded input per
operation; they do not qualify all supported upstream request variants.

`test/settings-cluster-alias-hydration.test.ts` exercises the pinned alias GET
handler with synthetic dependencies. It checks that an empty in-memory alias
map is hydrated from stored settings, that a populated map avoids the storage
read, that the client projection omits a secret-shaped alias, and that a storage
read failure is swallowed by the handler. This is direct mock evidence, not a
native SQLite or stock-image observation, and does not make the held candidate
eligible for promotion.

The alias-only fixture runs PUT, POST and GET against pinned source with
disposable SQLite in cold and warm phases, then against the isolated stock
image. It checks hydration after clearing the runtime map, replacement,
authentication failures, malformed inputs, storage faults and recovery. Both
mutation fault cases observed in-memory changes before persistence failed;
confirmation and disabled automatic retry therefore remain required.

The content-addressed native, stock and controller receipts are bound by the
alias ingress receipt. The alias candidate remains marked
`pending-current-v1-catalog`: the shared V1 native receipt's recorded
qualification workflow does not match the current workflow. Recapture and
rebind that shared evidence before assembling this subset. The remaining ten
settings operations remain `partial-input-variants`.
