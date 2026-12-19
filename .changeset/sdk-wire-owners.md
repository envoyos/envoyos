---
"@envoyos/sdk": minor
"@envoyos/runtime": minor
"@envoyos/testing": minor
---

Own each app-facing wire schema once in the SDK. These changes break SDK callers:

- `Identifiers` adds branded `InstallationId`, `PrincipalId`, `RunId`, `BindingId`, `ReceiptId`, `ObjectId`, `ShareId`, `DeviceId`, `AgentId` and `AgentRunId`, plus `Key`. `OperationId` is now `Uuid`.
- `Agents.submit` takes an `AgentId` and a `Submission`. `inspect` and `cancel` take an `AgentRunId`. `cancel` now returns `{ id, status }` instead of a count. `Run.status` and the submit reply use the new `RunStatus` literals.
- `Connections.resume` takes a `BindingId` and a `ReceiptId`. `Binding.id` and the new `Receipt.id` are branded. `Invocation` checks the binding UUID, a positive revision, the operation and key names and the cursor length.
- `Discovery.lookup` takes a `Capability`.
- `Access.Operation` checks `installation`, `app` and `actor` as `Key` and `capability` as a capability name.
- Notification `category`, `dedupe` and `group`, and Telegram `job`, choice `key` and `interaction`, use `Key` instead of `modelName`.
- `Intelligence.Constraint.kind` and `period` are literals. `Generation` and `Chunk` check UUIDs, the provider list and microdollar ranges, and `Generation` may carry `image`. New `Provider`, `Privacy`, `ImageMediaType`, `Tool`, `Proposal` and `TokenUsage` schemas.
- `Intelligence.Chunk` adds the `failed` frame that ends a failed stream, and the new `Failure` schema declares the answer to a failed call. A decoder of `Chunk` must handle `failed`. The runtime fails the stream or call with `ServiceError`, including the charge, receipt and constraint.
- `Storage.Upload` is the full upload request with the host's limits. `Reservation` picks from it. File names reject control characters. `Transfer.partSize` must be positive and `StoredFile.id` is an `ObjectId`.
- `Jobs.Assignment` no longer carries `installationRevision`, `restoreGeneration`, `operationKey` or `inputDigest`. `Batch` carries `Lease` values, which add the installation revision and restore generation. Worker handlers receive only the `Assignment`. `Result.status` uses the new `JobStatus` literals.
- `Sharing.Link.id` is a `ShareId`.
- `Branding` fields are exact optional: omit a field instead of setting it to `undefined`.
- `Installation.Exchange` and `Jobs.Command` carry `protocol: 1`. `Reply` adds `Unsupported`, which the host sends for another protocol version. New `Installation.protocol`, `Protocol` and `Unsupported`.
- The `effect` peer range of `@envoyos/sdk` and `@envoyos/testing` is now `>=4.2.1 <4.3.0`.
- `Client.bootstrap` takes the early request as an `Effect` of `Response | null` instead of a `Promise`, fetches the URL itself when it yields `null`, and needs an `HttpClient`. It fails with the `Errors` classes instead of plain objects. A body that does not decode is `StaleRelease`, not `Unavailable`. `RateLimited` carries `retryAfter` in seconds instead of `retryAt`. The spans are `Client.session` and `Client.bootstrap`.
