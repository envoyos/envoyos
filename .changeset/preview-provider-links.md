---
"@envoyos/preview": minor
---

`Providers.layer` takes optional `links`, so a preview can show the link rules: a call with no link, or a paused or revoked one, fails with `ServiceError` `Denied`, and a link that asks, or an operation marked `approval: "always"`, holds the run in `waiting_approval` until it is cancelled.
