/**
 * A Notes app with background jobs and a worker that speaks the installed worker protocol for it.
 */
import { NodeServices } from "@effect/platform-node"
import type { Installation } from "@envoyos/applications/Registry"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { allowedTool } from "@envoyos/mcp/Installed"
import { Command, make } from "@envoyos/sdk/Jobs"
import { Snapshot, WidgetInput } from "@envoyos/sdk/Widgets"
import type { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import type { StorageConfig } from "@envoyos/storage/StorageConfig"
import { exchange } from "@envoyos/workflows/Leases"
import { Clock, Effect, FileSystem, Layer, Schema } from "effect"
import { FetchHttpClient, type HttpClient, HttpRouter } from "effect/http"
import type { ChildProcessSpawner } from "effect/process"
import { randomUUID } from "node:crypto"

import type { IntelligenceSettings } from "../../src/config/IntelligenceSettings.ts"
import type { ProcessingSettings } from "../../src/config/ProcessingSettings.ts"
import { workerRoutes } from "../../src/modules/workflows/Installed.ts"
import { seedInstallation } from "./Installation.ts"
import { asRequest } from "./Request.ts"
import type { Configs } from "./ServerServices.ts"

/** The job most cases submit: two attempts, five minutes, and the capabilities to notify and run jobs. */
export const createDocument = make({
  name: "document.create",
  version: 1,
  timeout: 300000,
  attempts: 2,
  capabilities: ["notifications.send", "jobs.run"],
  concurrency: 1,
  input: Schema.Struct({ title: Schema.String }),
  output: Schema.Struct({ id: Schema.String })
})

export const notesGrants = ["jobs.run", "mcp.tools", "notifications.send", "events.publish", "storage.objects.read"]

type Job = NonNullable<Installation["release"]["manifest"]["jobs"]>[number]

/** A fresh submission of {@link createDocument}. */
export const documentRequest = () => ({
  job: createDocument.name,
  version: 1,
  input: { title: "First" },
  key: randomUUID()
})

/**
 * Seeds a Notes installation whose release declares a live widget, five jobs and two provided operations:
 *
 * - `document.complete` answers the widget's action through the `complete` operation provided to Home.
 * - `document.create` is {@link createDocument}.
 * - `document.export` and `document.restricted` deliver through the outbox; the second needs an ungranted capability.
 * - `document.tool` backs the `create` operation provided to MCP and runs for up to an hour.
 *
 * `jobs` adds to these, and `grants` adds to {@link notesGrants}. A `search.index` grant declares a `note` resource.
 */
export const seedNotes = (jobs: ReadonlyArray<Job> = [], grants: ReadonlyArray<string> = []) =>
  seedInstallation({
    slug: "notes",
    name: "Notes",
    grants: [...notesGrants, ...grants],
    features: ["postgres"],
    manifest: {
      description: "Notes",
      resources: grants.includes("search.index") ? [{ name: "note", label: "Note" }] : [],
      capabilities: { required: [...notesGrants, ...grants], optional: ["telegram.commands"] },
      desktop: {
        widgets: [{
          id: "goal",
          name: "Daily goal",
          path: "/today",
          kind: "live",
          layout: [{ id: "done", kind: "checkbox", action: "complete" }],
          actions: [{ id: "complete", operation: "complete", label: "Complete" }]
        }]
      },
      jobs: [
        make({
          name: "document.complete",
          version: 1,
          timeout: 10000,
          attempts: 1,
          concurrency: 1,
          input: WidgetInput,
          output: Snapshot
        }),
        createDocument,
        { ...createDocument, name: "document.export", outbox: true },
        { ...createDocument, name: "document.restricted", outbox: true, capabilities: ["telegram.commands"] },
        { ...createDocument, name: "document.tool", timeout: 3600000, capabilities: ["mcp.tools"] },
        ...jobs
      ],
      provides: [
        {
          name: "complete",
          version: 1,
          job: "document.complete",
          title: "Complete",
          description: "Complete the daily goal",
          risk: "write",
          audiences: ["home"]
        },
        {
          name: "create",
          version: 1,
          job: "document.tool",
          title: "Create",
          description: "Create",
          risk: "write",
          audiences: ["mcp"]
        }
      ]
    }
  })

export type Operation = typeof Command.Encoded["operation"]

/**
 * One worker of `installation`, authenticated with `token`. `poll` calls the lease service directly and `post` goes
 * through the HTTP route, so a case can check both the decision and its status code.
 */
export const installedWorker = Effect.fnUntraced(function*(installation: Installation, token: string) {
  const db = yield* Database
  const worker = randomUUID()
  const envelope = <O>(operation: O) => ({
    protocol: 1 as const,
    installation: installation.id,
    worker,
    release: installation.release.version,
    application: installation.slug,
    operation
  })

  // Leases come back in wire form, so the worker decodes each operation the way a worker request would be.
  const poll = Effect.fnUntraced(function*(wire: Operation, secret = token) {
    const operation = yield* Schema.decodeUnknownEffect(Command.fields.operation)(wire).pipe(Effect.orDie)
    const now = yield* Clock.currentTimeMillis

    return yield* db.transaction((tx) =>
      exchange(secret, envelope(operation), allowedTool).pipe(
        asRequest({ tx, actor: undefined, origin: "local", traceId: randomUUID(), now, apps: [] })
      )
    )
  })

  const routes = workerRoutes({ domain: "example.org", suffix: "" }).pipe(
    Layer.provideMerge([
      Credentials.optionalLayer.pipe(Layer.provide([FileSystem.layerNoop({}), FetchHttpClient.layer])),
      ReadCache.layer.pipe(Layer.provide(NodeServices.layer))
    ])
  )
  const api = HttpRouter.toWebHandler(routes, { disableLogger: true })
  yield* Effect.addFinalizer(() => Effect.promise(() => api.dispose()))

  const context = yield* Effect.context<
    | Database
    | StorageProvider
    | ChildProcessSpawner.ChildProcessSpawner
    | HttpClient.HttpClient
    | Configs
    | IntelligenceSettings
    | ProcessingSettings
    | StorageConfig
  >()
  const post = (operation: Operation) =>
    Effect.promise(() =>
      api.handler(
        new Request("https://api.example.org/installed/worker", {
          method: "POST",
          headers: { host: "api.example.org", authorization: "Bearer " + token, "content-type": "application/json" },
          body: JSON.stringify(envelope(operation))
        }),
        context
      )
    )

  return { poll, claim: poll({ _tag: "Claim" }), post }
})
