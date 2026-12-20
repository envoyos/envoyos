---
"@envoyos/runtime": minor
---

The runtime reads the sdk error body of a refused issuer request and maps it by class. Only a 429, a 503 or a network failure is retried.

- `InstalledSession.invoke`, `stream` and `check` now fail with the new `Refusal` type (`Invalid`, `Missing`, `Conflict`, `UploadRejected`, `StaleRelease`, `PayloadTooLarge`, `QuotaExceeded` or `Budget` from `@envoyos/sdk/Errors`) when the issuer refuses the request for a reason other than access. These were `IssuerUnavailable` before. A 401 or 403 is still `AccessDenied`. A 429 is `IssuerUnavailable`. An installed app answers a `Refusal` with its class's status. `Discovery.lookup` reports a refusal as `Denied`.
- Outbox delivery no longer retries a 400 or a 404. A 400 ends the intent as `Invalid` and a 404 as `Denied`.
- The worker transport maps refusals the same way: a conflict is `LeaseLost`, a limit or an outage is `Unavailable`, any other refusal is `Denied`.
