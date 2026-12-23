---
"@envoyos/sdk": minor
---

New manifest sections, modules and service calls for app developers.

- **Manifest.** Declare `settings` (`Manifest.Setting`), account `connections` (`Connections.Requirement`), a Console `dashboard`, agent templates in `agents` (`Agents.Template`), MCP `resources`, `prompts` and `skills` in `mcp`, workspace guest `access`, `outbound` HTTPS origins and a `database` profile. A resource may set an `icon`. `Application.sleeps` says whether the host may stop an idle background app.
- **Errors.** `@envoyos/sdk/Errors` holds one set of typed HTTP errors, each with its status, such as `Unauthorized`, `Forbidden`, `Missing`, `Conflict`, `RateLimited` and `Unavailable`.
- **Bootstrap.** `@envoyos/sdk/Bootstrap` (`bootstrap`) loads a page's signed launch without the typed endpoint client. Build its schema with `Session.bootstrapSchema`.
- **Jobs.** A job can set `retrySafe`, `outbox` to let the backend dispatch its own committed intents, and `recurring` with a cron, interval or one-time rule and a misfire policy.
- **Storage.** `Storage.FileQuery` pages stored files as `Storage.FilePage`. `Storage.Upload` is the full upload request, with `sourceId`, `variant`, `collectionId` and `temporary`. Storage calls fail with `Storage.StorageFailure`.
- **Notifications.** `Notifications.preferences` reads the owner's channels, quiet hours and digest for each category (`Notifications.Preference`).
- **Devices.** Declare `devices.scopes` with the `devices.pair` capability so an extension, mobile app or sync client can pair. Verifying a device's token answers `Devices.Verified`.
- **Connections.** `Connections` gains `account`, `setup`, `status` and `resume`.
- **Sharing.** An app that declares `sharing.documents` answers Core's signed `Sharing.DocumentQuery` at `/envoyos/document` with a `Sharing.DocumentView`, so the owner can share one record through a link.
- **Intelligence.** Requests and results use named schemas: `Prompt` tools are `Intelligence.Tool`, results carry `Proposal` and `TokenUsage`, and a generation may return an `image`.
- `Capability.Availability` has a `Disabled` case. `Telemetry.Measured` reports one timed operation. `Live.LiveResource` lists the resources live updates name.
