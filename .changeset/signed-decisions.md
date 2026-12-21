---
"@envoyos/sdk": patch
"@envoyos/runtime": patch
"@envoyos/cli": patch
---

Installed apps now cache a signed access decision from Core for at most 15 seconds and check operations locally. Core pushes revocations over one watch stream per app, so a revoked grant, a removed guest or a signed-out session blocks the next request within about a second. The `Session` and `Check` exchanges are gone: update apps built on earlier betas. `installed()` now needs a scope that lives as long as the server. `observe` no longer waits for Core: measurements go to a background buffer and travel in the new `Telemetry` exchange.
