---
"@envoyos/sdk": minor
---

Breaking: the manifest, references, ids and service errors moved or changed shape.

- `Application.Manifest` is now `Manifest` in `@envoyos/sdk/Manifest`. `Application.Desktop` and `Application.DesktopWidget` moved to `@envoyos/sdk/Desktop`, and `Application.displayName` to `@envoyos/sdk/Identifiers`. `Application` keeps `make` and `discover`, which takes an optional `resource`.
- `@envoyos/sdk/Tools` and the manifest `tools` key are removed. Declare the tool with `Operations.make`, offer it to the `mcp` audience and list it in `provides`.
- Every profile has its own rules. `static` serves only `web` and declares no database, jobs or capabilities. `data` needs `api` and a `database` profile. `background` adds `worker` and at least one job.
- `Session.sessionEndpoint` and `Session.sessionGroup` moved to `@envoyos/sdk/Client`. A guest without a grant for the app now fails `Forbidden`.
- `Resource.Reference` is `{ app, kind, id }`, keyed by the app's manifest id. It no longer has `installation`, `revision` or `sensitivity`. Use `Resource.Pin` where you need a revision: `Cache.Key.resource` and the `Portability` origins and link targets are pins. The `Portability` manifest no longer has `installation`, and `Report.destination` is a manifest id.
- Ids are branded. `@envoyos/sdk/Identifiers` adds `Uuid`, `InstallationId`, `PrincipalId`, `OwnerId`, `GuestId`, `RunId`, `BindingId`, `ReceiptId`, `ObjectId`, `ShareId`, `DeviceId`, `AgentId` and `AgentRunId`. `Storage.StoredFile.id`, `Sharing.Link.id`, `Sharing.Grant.guestId` and `Connections.Binding.id` use them. `Agents.submit` takes an `AgentId`, and `inspect` and `cancel` take an `AgentRunId`. `cancel` returns the run's `id` and `status` instead of a count.
- `ServiceError` takes its reason as a type parameter, and each service names the reasons it fails with: `IntelligenceReason`, `ConnectionReason`, `AgentReason`, `NotificationReason` and `JobReason`. It also carries `charge`, `receipt` and `detail`. Its `constraint` is `Errors.BudgetConstraint`.
- `Intelligence.Generation` has no `vector`. Read embeddings with `embed`, and pass `testLayer` a second `vectors` argument. A generation now names its `model` and `charge`, and its `provider` is an `Intelligence.Provider`.
- `Notifications.send` returns a `Receipt` with `occurrence` and `recordedAt`.
- `Sync.Changes` comes in pages and has a `next` field. While `next` is set, repeat the pull with `page` set to the response's generation and `next`, and store the cursor of the last page.
- `Branding` has `passkeys` and `origins.uikit`. The `alpine` wallpaper is gone. Use `still`, `garden`, `orbit` or `horizon`.
- `effect` is a peer dependency with the range `>=4.2.1 <4.3.0`.

Affected: `@envoyos/sdk/Application#Manifest`, `@envoyos/sdk/Application#Desktop`, `@envoyos/sdk/Application#DesktopWidget`, `@envoyos/sdk/Application#displayName`, `@envoyos/sdk/Tools#Tools`, `@envoyos/sdk/Session#sessionEndpoint`, `@envoyos/sdk/Session#sessionGroup`, `@envoyos/sdk/Resource#Reference`, `@envoyos/sdk/Cache#Key`, `@envoyos/sdk/Portability#Manifest`, `@envoyos/sdk/Portability#Report`, `@envoyos/sdk/Agents#Agents`, `@envoyos/sdk/Intelligence#ServiceError`, `@envoyos/sdk/Intelligence#Generation`, `@envoyos/sdk/Intelligence#testLayer`, `@envoyos/sdk/Notifications#Notifications`, `@envoyos/sdk/Sync#Changes`, `@envoyos/sdk/Branding#Branding`.
