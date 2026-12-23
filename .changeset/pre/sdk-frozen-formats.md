---
"@envoyos/sdk": patch
---

Freeze the formats apps sign, hash and store, and let jobs call the same services as sessions.

Contracts and manifests:

- `contractDigest(job, operation)` takes the provided operation's `risk` and `approval`. The digest hashes `envoyos:contract:1:` and the canonical JSON of the input and output schemas without titles, descriptions or other annotations, the risk and the approval. Regenerate checked-in contracts with `envoyos app contract <app>`.
- `Jobs.make` and `Operations.make` accept schemas with patterns, such as `Uuid` and `Intents.Delivery`. Contracts keep every check except `pattern`.
- A manifest must name its `profile`. Decode one with `Manifest.decode`, which refuses unknown keys and fails `UnsupportedFormat` for a `format` it does not read. Every refusal names the path of the bad field.
- An operation offered only to `agents` is refused. Offer it to `apps` too. A manifest may declare 128 jobs.
- A resource that answers references declares `resolve: 1`, not `resolve: true`.
- New: `@envoyos/sdk/Canonical` (`canonical`), `Manifest.manifestDigest`, `Portability.archiveDigest`, `References.resolveProtocol`, `References.resolveTags` and `Sharing.documentTags`. Each is pinned by a test value.
- `@envoyos/sdk/Mcp` is exported, and the package is marked `sideEffects: false`.

Records and ids:

- `Resource.localId` is now `Resource.RecordId`, the one id grammar for references, search projections, events and archives.
- `Search.Projection.path` accepts any same-origin path with a query, such as `/files/report.pdf`, and refuses `//`, backslashes and schemes.
- `Session.Actor.id` is a `PrincipalId`, and `BrowserSession.grant.id` is a `Uuid`, not an `InstallationId`.
- `EventDelivery.event` is a `Uuid`.
- `CallTarget` versions have at most nine digits. `Operations.versioned` and `Operations.parseCallTarget` build and split `name@version` targets. `Identifiers.reserved` is read-only.

Capabilities:

- `Capability.requiredCapability` names the capability an operation needs, and `Capability.jobOperations` lists what a job may call. Jobs may now call `search.index`, `search.query`, `links.read`, `events.read`, `notifications.preferences` and `references.resolve`.
- `Intelligence.stream` yields `Intelligence.Frame`, which has no `failed` case. The service fails the stream instead.
- `Contracts.bind` and `Intelligence.generateObject` put the schema issue in the error's `detail`. `bootstrap` reads a body that is not JSON as `StaleRelease`.

Affected: `@envoyos/sdk/Operations#contractDigest`, `@envoyos/sdk/Operations#violation`, `@envoyos/sdk/Manifest#Manifest`, `@envoyos/sdk/Resource#localId`, `@envoyos/sdk/Storage#capabilityOf`, `@envoyos/sdk/Notifications#capabilityOf`, `@envoyos/sdk/Events#capabilityOf`, `@envoyos/sdk/Session#Actor`, `@envoyos/sdk/Installation#BrowserSession`, `@envoyos/sdk/Intelligence#Intelligence`, `@envoyos/sdk/Jobs#Command`, `@envoyos/sdk/Operations#CallTarget`.
