# OMP provider mutation research

The pinned POST and DELETE write the backend host's Oh My Pi provider settings,
official role assignments, and OMP credential database. The provider is fixed by
upstream to `omniroute`; role assignments can select or clear the ten pinned
roles. Other providers and custom role values are preserved. These handlers do
not accept a key ID and do not look up a gateway key.

The runtime validates the selected active gateway destination and role input
before reading the active inference binding. It supplies that inference key only
to the request, excludes inline keys from the plan, checks the binding again
before dispatch, and keeps the management credential separate. The preview
identifies the backend-host writes. Success and failure both remain unknown:
no status read settles all YAML files, backups and the OMP database, and a
single confirmed dispatch is never automatically retried.

Source and stock tests use synthetic homes, keys and OMP SQLite tables. They
observe provider and role preservation, backups and credential insertion/removal;
Both a database fault and a second-file fault leave the first YAML file changed
before the 500 response. The native second-file fault rejects its backup copy;
the stock fixture rejects the later config file write, so their injection points
are distinct even though the observed partial effect matches. Tests recover inside the disposable home. No installed
OMP profile is used. The test does not establish all possible preexisting YAML,
missing-table or host environment states. Evidence is held for later combined
review and is not public qualification.

The release verifier replays POST and DELETE together against a fresh native
fixture and the isolated stock image when these operations enter the inventory.
Running only one sibling fails before the backend starts.
