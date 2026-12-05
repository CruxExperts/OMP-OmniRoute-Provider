# VS Code inference research fixture

This fixture observes eight pinned inference POST routes: canonical `chat/completions` and
`responses`, plus normal and raw VS Code `chat/completions`,
`v1/chat/completions`, and `responses`. It uses a disposable
SQLite database, a synthetic inference key, and one OpenAI-compatible provider
on isolated loopback. The native fixture invokes the original handlers directly;
the image fixture goes through the published image's HTTP ingress. Both capture
only status, media type, dispatch and marker booleans. The image additionally
checks anonymous and invalid authorization requests and cancellation for every route.

The native and stock stages reuse the pinned offline owners. Run
`scripts/vscode-inference-native-stage.ts` to prepare the native stage, then pass
its native receipt to `scripts/vscode-inference-http-stage.py`. The observation
validator checks both receipts, source and driver identities, image isolation,
per-route dispatch, authentication and cancellation. The shared fixture runner
requires the already approved pinned native tools and image; it does not download
them. Private outputs belong under the existing ignored state directory.

The observations are research, not release eligibility: the native route calls
bypass central HTTP ingress, and the paired seed covers one synthetic provider,
model and tool response. It does not prove all provider protocols, payload fields,
error bodies, authorization alternatives or lifecycle effects. The normal client
transport has separate tests; these observations do not claim an end-to-end OMP
session through the stock image. No secret or raw response is recorded.
