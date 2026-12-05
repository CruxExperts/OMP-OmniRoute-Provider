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
