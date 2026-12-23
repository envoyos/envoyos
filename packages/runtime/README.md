# @envoyos/runtime

The Node.js server side of an installed EnvoyOS app. It serves your HTTP API and built web assets, signs the owner in through Core, checks every request against Core's current decision, runs your jobs and gives you clients for the Core services your manifest declares. You declare the app with [`@envoyos/sdk`](../sdk/README.md) and run it with this package.

Every module is server-only. Each export resolves to `null` under the `browser` condition, so a bundler fails instead of shipping the runtime to a page.

## Install

```sh
pnpm add @envoyos/runtime @envoyos/sdk effect
```

`effect` is a peer dependency with the range `>=4.2.1 <4.3.0`. The runtime brings `@effect/platform-node` and `@effect/sql-pg`, and it needs PostgreSQL.

## Run an installed app

`envoyos create app <name>` generates a server like this one in `server/Main.ts`:

```ts
import { NodeRuntime } from "@effect/platform-node"
import { database, verify } from "@envoyos/runtime/Database"
import { installed, InstalledSession } from "@envoyos/runtime/Installed"
import { health, server, web } from "@envoyos/runtime/Server"
import { run } from "@envoyos/runtime/Worker"
import { Effect, Layer, Schema } from "effect"
import { FetchHttpClient, HttpRouter, HttpServerResponse } from "effect/http"

import { application } from "../app.ts"

const steps = [{ version: 1, sql: "CREATE TABLE notes (id uuid PRIMARY KEY, title text NOT NULL)" }]

const routes = HttpRouter.add(
  "GET",
  "/api/me",
  Effect.gen(function*() {
    const session = yield* InstalledSession

    return HttpServerResponse.jsonUnsafe({ actor: session.actor.id })
  })
)

const Lookup = Schema.Struct({ title: Schema.String })

const worker = run(application, {
  "notes.cleanup": (assignment) => Effect.succeed(assignment.input),
  "notes.lookup": (assignment) =>
    Schema.decodeUnknownEffect(Lookup)(assignment.input).pipe(
      Effect.map(({ title }) => ({ id: "n1", title }))
    )
})

const program = Effect.gen(function*() {
  const auth = yield* installed(application)
  const app = Layer.mergeAll(
    health(application, verify(application.id, steps)),
    auth.routes,
    routes.pipe(Layer.provide(auth.protect)),
    web(application, { history: ["/notes"] })
  )
  const serve = HttpRouter.serve(app).pipe(Layer.provide(server), Layer.launch)

  return yield* Effect.all([serve, worker], { concurrency: "unbounded", discard: true })
})

program.pipe(Effect.scoped, Effect.provide([database, FetchHttpClient.layer]), NodeRuntime.runMain)
```

`application` is the manifest from the [SDK README](../sdk/README.md#declare-the-app). Pass the same object to every layer and to the worker.

### Settings

| Variable               | Meaning                                                                                      |
| ---------------------- | -------------------------------------------------------------------------------------------- |
| `ENVOYOS_ISSUER`       | Core's public HTTPS API origin. Never a private address.                                     |
| `ENVOYOS_ORIGIN`       | The app's registered HTTPS origin.                                                           |
| `ENVOYOS_INSTALLATION` | The installation UUID.                                                                       |
| `ENVOYOS_CREDENTIAL`   | The server's enrolled secret.                                                                |
| `ENVOYOS_TRANSPORT`    | `public` (default) or `private`. The managed host sets `private`.                            |
| `ENVOYOS_PROBE_FILE`   | `true` makes the runtime write a private health file for the container check. Default false. |
| `DATABASE_URL`         | The app's own PostgreSQL database.                                                           |
| `DATABASE_POOL_MAX`    | Pool size from 1 to 64. Default 3.                                                           |
| `HOST`, `PORT`         | The listener. Default `127.0.0.1` and `4100`.                                                |

The managed host sets all of them. Preserve the public `Host` header at your proxy, and keep callback query strings and authorization headers out of logs.

## Sign-in and authorization

Acquire `installed(application)` once at startup, in a scope that lives as long as the server. The scope holds the process's one watch stream to Core and its telemetry buffer. It returns:

- `routes`: `/auth/login`, `/auth/callback` and `/auth/session`. Merge them into the router.
- `protect`: middleware for owner-only routes. It checks the session cookie, the host, the origin and the CSRF proof in `x-csrf` on writes.
- `protectWith(scope)`: the same for routes that also admit guests. Pass `{ allowGuests: true }` to `installed` to use it.
- `owner`: an effect that runs the browser check and rejects guests, for a route that also accepts device tokens. Never fall back to a device token after it fails.
- `signals`: the watch's revocations, for `Devices.make(application, signals)`.

Core answers each session with a signed decision that lists every operation the actor may perform. The runtime verifies it with a key derived from `ENVOYOS_CREDENTIAL` and caches it for at most 15 seconds. Core pushes a revocation over the watch when grants, guests or sessions change, and the runtime drops every cached decision. While the watch is down, it retries with backoff up to every 30 seconds, and the 15-second limit bounds how long a revoked decision can live.

Inside a protected route, read `InstalledSession`. Call `session.check(operation, resource)` before each privileged step and go ahead only on `decision === "allow"`. The check is local while the decision is fresh. Core still checks every service call. For a guest, scope every record to `session.grant.workspace`.

`runAuthorized(application, capability, resource, effect)` from `@envoyos/runtime/Session` does the same check against the SDK `Authority` service.

## Call Core

Each module below calls Core over the current `InstalledSession`. Core checks the installation, the actor and the grant on every call.

- `services` from `@envoyos/runtime/Services` provides the SDK `Intelligence`, `Agents` and `Connections` services. Provide it per request: `effect.pipe(Effect.provide(services))`.
- `notifications` from `@envoyos/runtime/Notifications` provides the SDK `Notifications` service.
- `Apps.layer` from `@envoyos/runtime/Apps` provides `Apps`, which calls another app's provided operations. Bind a generated contract to it with `client` from `@envoyos/sdk/Contracts`.
- `@envoyos/runtime/Storage` uploads, reads, lists, shares and hands off files. `read`, `download` and the other per-file calls take the file's `ObjectId`.
- `@envoyos/runtime/Search` projects records into the owner's search, reads backlinks and queries granted kinds.
- `@envoyos/runtime/Events` publishes events, reads the events this app subscribed to, and `catchUp` reads every waiting page from a stored cursor.
- `@envoyos/runtime/Jobs` submits, inspects and cancels jobs, and creates, replaces and cancels schedules, from an owner session.
- `@envoyos/runtime/Intents` asks Core for an intent and sends the owner to Home to pick the app that takes the item.
- `@envoyos/runtime/References` resolves references for the signed-in person. `resolver` answers Core's signed `POST /envoyos/resolve` for your own records, and `routes` serves `POST /api/envoyos/references/resolve` to your frontend.
- `@envoyos/runtime/Sharing` publishes documents and file grants. Merge `documentResolver(resolve)` to answer Core's signed `POST /envoyos/document`.
- `@envoyos/runtime/Processing` runs the host's file processing on an immutable object.
- `observe(operation)` from `@envoyos/runtime/Telemetry` queues a timing for the optional `telemetry.emit` capability. A process buffers up to 512 measurements and sends them in batches of 64, so a response never waits for Core.

## Jobs

`run(application, handlers, slots)` from `@envoyos/runtime/Worker` claims jobs from Core over outbound HTTPS. `slots` defaults to 2. Give one handler per declared job. A handler gets the `Assignment` and returns JSON that matches the job's output schema.

- The same assignment `id` can arrive again with a later `generation`. Commit its receipt in the same transaction as the change.
- Fail with `JobFailed({ message })` to end the run without a retry. The caller, such as an MCP client, sees the first 1 KiB of the message.
- `service(assignment, capability, resource, payload)` publishes an event or sends a notification under the job's lease. `call(assignment, provider, name, version, input, options)` calls another app's operation.
- Provide `services` inside a handler to use a model. Each job runs with its own `InstalledSession`.
- An outage backs off for 2 to 5 seconds and claims again. A refused claim ends `run` with `WorkerError` `Denied`, and a manifest mismatch with `Configuration`. Supervise the worker so those end the process.

`@envoyos/runtime/Outbox` queues job submissions in your database, in the same transaction as the change. Add its `migration` as a step and run `dispatchOutbox(application)` from `@envoyos/runtime/Worker` beside the worker. It delivers an intent committed in the same process at once, and polls once a minute when idle. `@envoyos/runtime/Workflow` gives a job replayable steps with `step`, `external` and `delayUntil`.

## Database

`database` from `@envoyos/runtime/Database` is a PostgreSQL pool with 5-second connect and checkout timeouts, a 60-second idle timeout and a 15-second statement timeout. Run `migrate(application.id, steps)` from a separate migration process with a dedicated role. Steps start at version 1. Append new steps and never edit old ones. Pass `verify(application.id, steps)` to `health`: it reads the migration ledger with `SELECT` only and fails on a missing, changed or extra step.

`@envoyos/runtime/Sync` replicates JSON documents to paired devices. Add its `migration` as one of your steps. `@envoyos/runtime/Portability` packs, plans and restores the app's export archive.

## HTTP

`server` from `@envoyos/runtime/Server` listens on `HOST` and `PORT`. It caps request bodies at 8 MiB (`maxBodySize`) and answers `413` above it. Provide `HttpIncomingMessage.MaxBodySize` around a route that needs another limit. A client has 30 seconds to send headers and 2 minutes for the whole request.

`health(application, verify)` serves `GET /health/live`, which returns 204 while HTTP responds, and `GET /health`, which returns the app's id, version, format and readiness, or 503 when a required check fails. Pass `{ local: true }` to skip the Core check in local development.

`web(application, { history })` serves `dist/web`. It verifies every file against `asset-manifest.json` at start and stops on a missing or mixed build. Only `/`, each `history` root, the manifest icon and `/assets/<name>` are served. Add `assetDelivery()` from `@envoyos/runtime/Server` to your Vite plugins to write that manifest.

## Testing

`@envoyos/testing/Installed` has a fake issuer that answers `installed()` with decisions signed the way Core signs them, and a session value for route tests. See the [testing README](../testing/README.md).

## Entry points

| Import                           | What it holds                                                                                              |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `@envoyos/runtime/Access`        | `authorize`: match an operation's resource scope against the current grants.                               |
| `@envoyos/runtime/Apps`          | The `Apps` service, its `layer`, and `call`, `inspect` and `cancel` for other apps' operations.            |
| `@envoyos/runtime/Cache`         | `make(application, capacity, ttlMs)`: a process-local cache that rechecks access on every hit.             |
| `@envoyos/runtime/Database`      | `database`, `migrate`, `verify` and `MigrationError`.                                                      |
| `@envoyos/runtime/Devices`       | Checks of the clients the app pairs through Core, cached for up to 15 seconds.                             |
| `@envoyos/runtime/Events`        | `publish`, `read` and `catchUp`.                                                                           |
| `@envoyos/runtime/Installed`     | `installed`, `InstalledSession`, `failureStatus` and `IssuerUnavailable`.                                  |
| `@envoyos/runtime/Intents`       | `create`: hand an item to another app through Home.                                                        |
| `@envoyos/runtime/Jobs`          | Job and schedule calls from an owner session.                                                              |
| `@envoyos/runtime/Live`          | `make(application)`: local invalidation hints with `publish` and `subscribe`.                              |
| `@envoyos/runtime/Notifications` | `notifications`, the layer for the SDK `Notifications` service.                                            |
| `@envoyos/runtime/Outbox`        | The durable job outbox: `migration`, `enqueue`, `inspect`, `retry`, `dispatch`, `run`, `once` and `prune`. |
| `@envoyos/runtime/Portability`   | `pack`, `plan` and `restore`.                                                                              |
| `@envoyos/runtime/Processing`    | `run`: process an immutable object with the host's adapter.                                                |
| `@envoyos/runtime/References`    | `resolver`, `resolve` and `routes`.                                                                        |
| `@envoyos/runtime/Search`        | `project`, `backlinks` and `query`.                                                                        |
| `@envoyos/runtime/Server`        | `server`, `health`, `web`, `maxBodySize`, `assetDelivery` and `verifiedAssets`.                            |
| `@envoyos/runtime/Services`      | `services`, the layer for `Intelligence`, `Agents` and `Connections`.                                      |
| `@envoyos/runtime/Session`       | `runAuthorized`.                                                                                           |
| `@envoyos/runtime/Sharing`       | `share`, `revoke`, `publishDocument`, `listDocuments`, `revokeDocument` and `documentResolver`.            |
| `@envoyos/runtime/Storage`       | File transfers, reads, listings, previews, handoffs and adoption.                                          |
| `@envoyos/runtime/Sync`          | `migration`, `enroll`, `pull`, `push`, `devices` and `revoke`.                                             |
| `@envoyos/runtime/Telemetry`     | `observe`.                                                                                                 |
| `@envoyos/runtime/Worker`        | `run`, `service`, `call`, `dispatchOutbox`, `JobFailed` and `WorkerError`.                                 |
| `@envoyos/runtime/Workflow`      | `step`, `deduplicated`, `external`, `delayUntil`, `StepFailure` and `Suspended`.                           |

## Stability

Every API is `@stability unstable` during the beta, and a beta release may break any of them. Update the runtime and the SDK together. Every exchange with Core carries `protocol: 1`.
