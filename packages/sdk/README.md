# @envoyos/sdk

The contracts an EnvoyOS app is written against. You declare your app's manifest, jobs and provided operations with it. Its schemas and service tags are shared by your app, the CLI and Core. The SDK has no Node.js dependencies, so the server and the browser import the same `app.ts`.

The server side of an installed app, which signs in to Core, serves HTTP and runs jobs, is in [`@envoyos/runtime`](../runtime/README.md). Test fixtures are in [`@envoyos/testing`](../testing/README.md).

## Install

```sh
pnpm add @envoyos/sdk effect
```

`effect` is a peer dependency with the range `>=4.2.1 <4.3.0`. Effect minor releases can change `Schema` and `Context` identities, so the range allows patch releases only.

## Declare the app

Put the manifest in `app.ts`. `Application.make` adds `format: 1`, validates the declaration and throws on the first broken rule. The error names the path of the bad field, for example `["provides", 0, "job"]`.

```ts
import { Application } from "@envoyos/sdk/Application"
import * as Jobs from "@envoyos/sdk/Jobs"
import * as Operations from "@envoyos/sdk/Operations"
import { Schema } from "effect"

// A job that only this app submits.
const cleanup = Jobs.make({
  name: "notes.cleanup",
  version: 1,
  input: Schema.Struct({ id: Schema.String }),
  output: Schema.Struct({ id: Schema.String }),
  timeout: 60_000,
  attempts: 3,
  concurrency: 1
})

// An operation that other apps and the owner's MCP clients call. It declares its job.
const lookup = Operations.make({
  name: "note_lookup",
  version: 1,
  title: "Look up a note",
  description: "Find a note by its title.",
  risk: "read",
  audiences: ["apps", "mcp"],
  input: Schema.Struct({ title: Schema.String }),
  output: Schema.Struct({ id: Schema.String, title: Schema.String }),
  job: { name: "notes.lookup", version: 1, timeout: 30_000, attempts: 3, concurrency: 2 }
})

export const application = Application.make({
  id: "notes",
  name: "Notes",
  version: "1.0.0",
  description: "Private notes.",
  profile: "background",
  surfaces: ["web", "api", "worker"],
  database: { minimum: 3, recommended: 4, listeners: 0, workflows: 0, requiresIssuer: true },
  capabilities: { required: ["jobs.run"], optional: ["mcp.tools", "intelligence.use"] },
  intelligence: [{ role: "summary", title: "Summarize", modes: ["text"], streaming: false, tools: false }],
  jobs: [cleanup, lookup.job],
  provides: [lookup.provided]
})
```

`envoyos create app <name>` generates a complete app with this file, a server and a web client. See the [CLI README](../../apps/cli/README.md).

### Profiles

Every manifest names a `profile`. An installation cannot switch between `static` and a server profile.

- `static` serves the `web` surface only. It declares no database, settings, jobs, operations or capabilities, and it has no Core session.
- `data` needs the `api` surface and a `database` profile. Add `web` for a browser UI. It cannot run jobs.
- `background` adds the `worker` surface, at least one job and the `jobs.run` capability. Only a background app can provide operations.

`database.minimum` must be above `listeners + workflows`, so at least one connection stays free for requests. Set `requiresIssuer` when the first request needs Core.

### Capabilities

Put a capability in `capabilities.required` when the app cannot start without it, and in `capabilities.optional` when the feature can be off. The owner grants each one at install. A manifest section that uses a capability must declare it: `jobs` needs `jobs.run`, `events` needs `events.publish`, `notifications` needs `notifications.send`, and an operation offered to `mcp` needs `mcp.tools`. A job lists the capabilities it uses in `capabilities` and `optionalCapabilities`, and each must also be on the app.

Use `discover(application, capability, resource)` from `@envoyos/sdk/Application` to ask whether an optional capability is usable now. It answers `Denied` for a name the manifest does not declare, so an untrusted name fails closed. The installed runtime supplies the `Discovery` service it reads. Discovery only explains why a feature is off. Core still authorizes every call.

## Jobs

`Jobs.make` converts the Effect input and output schemas to JSON Schema draft 2020-12, which Core imports before it accepts work. The contract keeps every check except `pattern`, because Core never runs an app's regular expressions. Decode the input again inside the worker.

- `name` is namespaced with a dot, such as `notes.cleanup`. `version` is a positive integer.
- `timeout` is 1,000 to 86,400,000 milliseconds, `attempts` is 1 to 10 and `concurrency` is 1 to 32.
- Set `intervalMinutes` or `recurring` for scheduled work. Its input must accept `{}`.
- A manifest declares at most 128 jobs.

Run the jobs with `run(application, handlers)` from `@envoyos/runtime/Worker`.

## Provided operations

A provided operation is the public face of one on-demand job. `Operations.make` declares both from one pair of schemas, so they cannot drift. Add `job` to `jobs` and `provided` to `provides`.

- `name` has no dot, because MCP clients see it as `<app>.<name>`. It matches `^[a-z][a-z0-9_]{0,47}$`.
- `audiences` is any of `apps`, `mcp`, `agents`, `automations` and `home`. An operation for `agents` must also list `apps`.
- `risk` is `read` or `write`. `approval: "always"` asks the owner on every call.
- A published `(name, version)` never changes shape. Publish a new version and mark the old one `deprecated`.

`contractDigest(job, provided)` is the SHA-256 Core pins when the owner grants a link. It covers the input and output schemas without their annotations, the risk and the approval. Core refuses a provider update that changes the digest of a version it already published.

### Use another app

Declare each provider in `uses` with its manifest id, a `purpose` and what you use from it. Each section needs a capability:

| Section      | Capability              |
| ------------ | ----------------------- |
| `operations` | `apps.call`             |
| `events`     | `events.subscribe`      |
| `search`     | `search.query`          |
| `references` | `references.resolve`    |
| `files`      | `storage.objects.write` |

Generate a typed contract from the provider's signed release:

```sh
envoyos app contract notes --from ./release.json
```

It writes `src/contracts/notes.gen.ts`, which exports `contract`. Bind it to the `Apps` service with `client` from `@envoyos/sdk/Contracts`:

```ts
import * as Apps from "@envoyos/runtime/Apps"
import { client } from "@envoyos/sdk/Contracts"
import { Effect } from "effect"

import { contract } from "./contracts/notes.gen.ts"

const findPlan = Effect.gen(function*() {
  const notes = client(contract, yield* Apps.Apps)
  const run = yield* notes.note_lookup.v1.call({ title: "Plan" }, { key: "find-plan" })

  return run.status === "succeeded" ? run.output : undefined
}).pipe(Effect.provide(Apps.layer))
```

`key` makes the call idempotent. Core waits up to 25 seconds for the run by default. Core checks the owner's link, the pinned digest and the kill switch on every call. Test callers against `fake` from `@envoyos/sdk/Contracts` or `provider` from `@envoyos/testing/Fixtures`.

## Call Core from the server

The SDK defines the service tags. `@envoyos/runtime` implements them over the installed session. Inside a protected route, check the operation locally, then provide `services` and call the SDK service:

```ts
import { InstalledSession } from "@envoyos/runtime/Installed"
import { services } from "@envoyos/runtime/Services"
import { Intelligence } from "@envoyos/sdk/Intelligence"
import { Effect } from "effect"
import { HttpServerResponse } from "effect/http"

const summarize = Effect.gen(function*() {
  const session = yield* InstalledSession
  const check = yield* session.check("intelligence.use", "summary")
  if (check.decision !== "allow") return HttpServerResponse.empty({ status: 403 })

  const intelligence = yield* Intelligence
  const result = yield* intelligence.generate({
    role: "summary",
    key: "summary-1",
    input: "Summarize my notes.",
    privacy: "private"
  })

  return HttpServerResponse.jsonUnsafe({ text: result.text })
}).pipe(Effect.provide(services))
```

`services` supplies `Intelligence`, `Agents` and `Connections`. `notifications` from `@envoyos/runtime/Notifications` supplies `Notifications`. Core checks the installation, the actor and the grant on every call. The services fail with `ServiceError` from `@envoyos/sdk/Intelligence`. Handle its `reason`, such as `Denied`, `Limited` or `Unavailable`, where the feature can degrade. See the [runtime README](../runtime/README.md) for the server, the worker and the other Core calls.

## Open a signed-in page

Serve your own bootstrap endpoint and decode it in the browser with the same schema:

```ts
import { bootstrap } from "@envoyos/sdk/Bootstrap"
import { bootstrapSchema } from "@envoyos/sdk/Session"
import { Effect, Schema } from "effect"
import { FetchHttpClient } from "effect/http"

const Launch = bootstrapSchema(Schema.Struct({ notes: Schema.Int }))

const launch = bootstrap(Launch, "/api/bootstrap").pipe(
  Effect.map((session) => session.summary),
  Effect.provide(FetchHttpClient.layer)
)
```

When `bootstrap` fetches the URL itself, it sends cookies and refuses redirects. To reuse a request the page started while it loaded, pass it as the third argument: an `Effect` of the `Response`, or of `null` to fetch. A status maps to an error from `@envoyos/sdk/Errors`:

- 401 fails `Unauthorized`. Send the user to sign in.
- 403 fails `Forbidden`. Show a refusal.
- 409 and a body that is not JSON or does not decode fail `StaleRelease`. Offer a reload.
- 429 fails `RateLimited`, with `retryAfter` in seconds when the server sent one.
- Any other failure, a network error or a 10-second timeout fails `Unavailable`. Offer a retry.

Keep the CSRF proof in memory, never in a URL or serialized page state. `Client.session(baseUrl)` reads the current session from `<baseUrl>/session`. `credentials` from `@envoyos/sdk/Credentials` makes an `HttpClient` send cookies to a trusted origin without loading `HttpApiClient`.

## Entry points

Each module is a separate export. There is no root import.

| Import                       | What it holds                                                                                                           |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `@envoyos/sdk/Access`        | `Authority` and `AccessDenied`: exact app, principal, operation and resource identities, with no wildcards.             |
| `@envoyos/sdk/Agents`        | The `Agents` service and agent templates. Review a policy, then submit a task to its exact revision.                    |
| `@envoyos/sdk/Application`   | `Application.make`, `discover` and `sleeps`.                                                                            |
| `@envoyos/sdk/Bootstrap`     | `bootstrap`, the launch read for a signed-in page.                                                                      |
| `@envoyos/sdk/Branding`      | The public deployment identity a document or browser may receive.                                                       |
| `@envoyos/sdk/Cache`         | Revision-bound cache keys.                                                                                              |
| `@envoyos/sdk/Canonical`     | `canonical`, the sorted-key JSON form that contract, manifest and archive digests hash.                                 |
| `@envoyos/sdk/Capability`    | Capability names, `Availability`, the `Discovery` service, `requiredCapability` and `jobOperations`.                    |
| `@envoyos/sdk/Client`        | `session`, `sessionEndpoint`, `sessionGroup` and `credentials` for an app's own HTTP API.                               |
| `@envoyos/sdk/Connections`   | The `Connections` service: list account bindings, preview, then execute against the reviewed revision.                  |
| `@envoyos/sdk/Contracts`     | `client`, `fake` and `simulate` for another app's generated contract.                                                   |
| `@envoyos/sdk/Credentials`   | `credentials`, an `HttpClient` transform that sends cookies to a trusted origin.                                        |
| `@envoyos/sdk/Desktop`       | Home shortcuts, commands and widgets: up to 8 widgets of kind `text`, `metric`, `trend`, `list`, `shortcuts` or `live`. |
| `@envoyos/sdk/Devices`       | Device scopes an app asks the owner to grant when its extension, mobile app or sync client pairs.                       |
| `@envoyos/sdk/Errors`        | The HTTP errors every endpoint shares, each with its status, such as `Missing` (404) and `StaleRelease` (409).          |
| `@envoyos/sdk/Events`        | Versioned event topics an app publishes.                                                                                |
| `@envoyos/sdk/Identifiers`   | Branded ids and names: `applicationId`, `operationName`, `modelName`, `Uuid`, `RunId` and others.                       |
| `@envoyos/sdk/Installation`  | The server-to-server exchange with Core: `protocol`, `Exchange`, `Decision`, `BrowserSession`.                          |
| `@envoyos/sdk/Intelligence`  | The `Intelligence` service, `generateObject`, `embedMany`, `evaluate`, `testLayer` and `ServiceError`.                  |
| `@envoyos/sdk/Intents`       | Intent handlers: open, edit, receive or capture another app's item through Home.                                        |
| `@envoyos/sdk/Jobs`          | `make`, job declarations and the worker wire: `Assignment`, `Command`, `Result`, schedules and timers.                  |
| `@envoyos/sdk/Live`          | Server-sent invalidation hints. Fetch the value through the authorized API.                                             |
| `@envoyos/sdk/Manifest`      | `Manifest`, `decode`, `manifestDigest`, `UnsupportedFormat`, `Profile`, `Setting` and `DatabaseProfile`.                |
| `@envoyos/sdk/Mcp`           | Signed, read-only MCP resources, prompts and skills.                                                                    |
| `@envoyos/sdk/Notifications` | The `Notifications` service and notification categories. Destinations stay private.                                     |
| `@envoyos/sdk/Operations`    | `make`, `Provided`, `Use`, `contractDigest`, `current`, `callTarget`, `AppCall` and `EventDelivery`.                    |
| `@envoyos/sdk/Portability`   | The versioned export archive, its checksummed objects, `archiveDigest` and the import report.                           |
| `@envoyos/sdk/Processing`    | File processing jobs on immutable object versions.                                                                      |
| `@envoyos/sdk/References`    | Reference resolution: the signed batch Core sends to `/envoyos/resolve` and the answer a caller gets.                   |
| `@envoyos/sdk/Resource`      | Portable references to app records, and `RecordId`. A reference grants no access.                                       |
| `@envoyos/sdk/Search`        | Search projections, backlinks and the search query an app may run.                                                      |
| `@envoyos/sdk/Session`       | `Actor`, `Session` and `bootstrapSchema`.                                                                               |
| `@envoyos/sdk/Sharing`       | Owner grants for published object versions, document images and `documentTags`.                                         |
| `@envoyos/sdk/Storage`       | Versioned object contracts. Core derives storage keys and scope.                                                        |
| `@envoyos/sdk/Sync`          | Device-scoped, revision-checked JSON document replication. `null` is a tombstone.                                       |
| `@envoyos/sdk/Telegram`      | Telegram chat commands. Each dispatches one job the app declares.                                                       |
| `@envoyos/sdk/Telemetry`     | `Operation` and `Measurement`: fixed operation names, elapsed milliseconds and outcomes, with no free text.             |
| `@envoyos/sdk/Widgets`       | Live widget layouts and the `WidgetInput` and `Snapshot` contract of the operations that fill them.                     |

## Compatibility

Every API is `@stability unstable` during the beta. A beta release may break any of them. The changelog lists each release's changes.

Three versions are fixed on the wire:

- The manifest carries `format: 1`. `Manifest.decode` reads `format` first and fails `UnsupportedFormat` for any other value. It refuses unknown keys.
- Every exchange between an app and Core carries `protocol: 1` (`Installation.protocol`). Core answers `Unsupported` with the versions it reads.
- Each contract, decision and reference proof hashes a versioned tag, such as `envoyos:contract:1:`. A change to what a digest covers changes its tag.

In this repository, `pnpm test:consumer` packs the published packages, serves them from a local registry and builds, checks and dry-runs the release of a generated app of each profile against them in Docker.
