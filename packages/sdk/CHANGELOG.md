# @envoyos/sdk

## 0.1.0-beta.6

No changes in this release.

## 0.1.0-beta.5

No changes in this release.

## 0.1.0-beta.4

No changes in this release.

## 0.1.0-beta.3

### Minor Changes

- 92ed51c: Apps can now work with each other. The owner grants each link at install, and Core checks it on every call.
  
  - **Provide operations.** `Operations.make` declares an operation and its job from one pair of schemas. Add `job` to `jobs` and `provided` to `provides`. Each operation names its `audiences` (`apps`, `mcp`, `agents`, `automations`, `home`), its `risk`, and optionally `approval: "always"`, a `resource` and `deprecated` with a `replacement`. A published `name@version` keeps its shape: publish a new version instead. `Operations.current` picks the newest version an audience sees.
  - **Use operations.** List each provider in `uses` by manifest id, with the `operations` you call. A call is an `Operations.AppCall` (`call`, `inspect` or `cancel`) and answers an `AppCallReply` with a `status` such as `waiting_approval` or `succeeded`.
  - **Typed clients.** `envoyos app contract` generates a provider's contract. `Contracts.client` binds it to an `apps.call` channel, so each call encodes its input and decodes its output. `Contracts.fake` and `Contracts.simulate` answer calls in tests and previews without Core.
  - **References.** `Resource.format` and `Resource.parse` read and write the `envoyos://<app>/<kind>/<id>` form. Resolve up to 50 references with `References.ResolveRequest`, which answers `ok`, `missing`, `denied` or `unavailable` for each. Serve your frontend through the `References.references` group. A provider declares `resolve` on a resource and answers `References.ResolveQuery` at `/envoyos/resolve`.
  - **Search and backlinks.** `Search.Query` searches the kinds another app granted you (`Search.Scope`) and returns `Search.Hits`. A projection can carry `links`, and `links.read` with `Search.BacklinkQuery` pages the records that link to yours.
  - **Events.** Subscribe in `uses[].events` with one of your jobs, which receives an `Operations.EventDelivery`. Read missed events with `events.read`, `Operations.EventQuery` and `Operations.EventPage`.
  - **Intents.** Declare `handles` (`Intents.Handler`) to open, edit, share or capture another app's records, text or files. Send an `Intents.IntentRequest` with `intents.create` and send the owner to the returned `url`, where Home lets them pick an app. A share or capture handler's job receives an `Intents.Delivery`.
  - **Files.** `storage.objects.handoff` with `Storage.Handoff` gives a file to another app and returns a `Storage.HandoffToken`.
  - **Live widgets.** A `desktop` widget of kind `live` (`Widgets.Definition`) lays out blocks and gets fresh values and actions from operations offered to `home`.
- 92ed51c: Breaking: the manifest, references, ids and service errors moved or changed shape.
  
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
- 92ed51c: New manifest sections, modules and service calls for app developers.
  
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

### Patch Changes

- 33b261d: Automation rules name apps by manifest id and steps by id, and event deliveries keep the provider's revision.
  
  - `Automation.Rule.source` and an `operation` step's `app` are manifest ids, not installation ids. Saving a rule pins each app's publisher, so a reinstall keeps the rule and another publisher's app with the same id never matches it.
  - Every step has an `id`. A later step reads an earlier step's output as `<id>.<field>`, so reordering steps keeps what each reference names.
  - An `approval` step notifies the owner. Its window bounds when the rest of the rule may start.
  - An event delivery's `resource.revision` is the revision the provider published. Deliveries can arrive in any order and more than once, so deduplicate by `event`.
- 7182f2b: Core now signs decisions, document requests and reference requests with a proof key derived from the app credential (`proofKeyDomain` in `@envoyos/sdk/Installation`) instead of the credential digest it stores, so a copy of Core's database can no longer sign them. Update `@envoyos/runtime` and redeploy each app so Core enrolls it again. App restores send the derived key as `proofKey`.
- ef9fe72: An event delivery now carries the revision the provider published, unchanged, and a subscriber stopped or at capacity gets the event once it can take work instead of losing it.
- 1ea5f24: A job can fail with a reason its caller sees: fail the handler with `JobFailed` from `@envoyos/runtime/Worker`, and an MCP client receives the first 1 KiB of the message as a tool error, without a retry. The worker `Fail` command carries it as `message` (`Jobs.FailureMessage`).
- b298b8b: `credentials` now also lives in `@envoyos/sdk/Credentials`, which holds no API definition, so a page that only sends requests no longer loads `HttpApiClient`. Home's landing is about 7 KB smaller.
- b0f96d1: Apps receive files over a `files` link they declare with `uses[].files`, and adopt an intent's file by intent id instead of a token.
  
  Affected: `@envoyos/sdk/Manifest#Manifest`, `@envoyos/sdk/Operations#Use`, `@envoyos/sdk/Storage#Adoption`, `@envoyos/sdk/Intents#Delivery`.
- 0132a93: Freeze the formats apps sign, hash and store, and let jobs call the same services as sessions.
  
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

## 0.1.0-beta.2

### Patch Changes

- 347b790: Keep recovery objects isolated, preserve app grants and owner alerts, and process agent events that commit out of order. Bound worker retries by the confirmed lease. Fix Home shortcuts, Console links, Share upload recovery, CLI subdomain checks and scheduled update retries.
  
  Separate request budgets by client and traffic type. Keep background failures identifiable in exported logs, make device revocation safe to repeat, and page through access and audit records in time order.
  
  Keep Console signed in after refused actions and return Google consent to Accounts. Retry Telegram registration in the background, pause stale agent triggers and keep other telemetry panels running if one fails. Limit file processing retries, render PDFs before OCR and handle disabled scanning consistently. Select the latest recovery point for scheduled verification and rehearsals.
  
  Respect per-file Google Drive grants. Rediscover existing Drive targets to refresh their permissions. Restore encrypted host settings on startup and serve the same Home branding with the matching web image.
  
  Keep Home preferences visible during refresh failures and reconnect live updates after transient outages. Preserve sessions during app health changes. Isolate refused worker leases and report invalid job outputs with the new Rejected worker error.
  
  Release expired storage reservations and wait for external search deletions before purging apps. Send an alert when a budget blocks a request. Retry agent turns only after failures classified as uncharged. Stop automatic updates from repeatedly trying the same failed version.
  
  Group repeated integration failures while an alert is unread. Retry webhooks when the connection fails before delivery. Telegram now shows counts on /home in place of /brief and accepts one choice per message. MCP audit records preserve the outcome of work already started.
- 8f26505: Fix Axiom queries and metric labels. Show live process health, error counts and external recovery evidence in Console. Reduce idle CPU with lightweight readiness checks and adaptive queue polling.
- 96cd927: Restore signed-in Home layouts across sessions, preserve pending edits through reloads and accept larger preferences. Show a launch screen while the desktop loads and reuse cached branding images.
- dd4c97f: Allow deployment defaults for Home, Console and Share. Make production request logging, HTTP limits, execution settings and host resources configurable.

## 0.1.0-beta.1

No changes in this release.

## 0.1.0-beta.0

### Minor Changes

- 74a4032: Web applications can declare desktop shortcuts, search commands and text widgets in their signed release. Home lists these links while the installation is active and healthy.
- 6ed9021: Web apps can publish metrics, trends, lists and groups of shortcuts alongside text widgets. Home renders signed widget content and opens links at the app's registered origin.
- 13e6993: Declare versioned jobs, events, tools, notification categories and Telegram commands. Run workers over authenticated outbound leases. Generate Journal with durable event publication and idempotent job receipts.
- 3fc9b7c: Generate a standalone Journal with a PostgreSQL API and optional React interface. Separate the app libraries from private host features and verify them in an isolated install.
- 9d222e8: Run installed migrations separately from the application. Add versioned object, sharing, processing, search, cache, offline sync and archive contracts. Generate a Journal application and verify an isolated application restore.
- ec2c03d: Sign and review application releases, deploy them independently and authorize each request against current installation grants. Use Home for passkey sign-in and Console for access, naming and audit history.
- 19f3531: Distribute five version-matched libraries with compiled exports, declarations and npm provenance. Verify signed archive integrity before promoting a release channel.
- cb33b7e: Declare model roles, use scoped accounts and run approved agents through an installed session. Generate Journal with optional writing tools and a GitHub issue reader.
- 21c934b: Use signed installations for all applications. Declare periodic jobs and optional worker permissions. Support owner-scoped background operations and split Drizzle migrations at statement boundaries.
