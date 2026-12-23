/**
 * Bind platform operations at the server boundary so core integrations never import applications.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { ReadCache } from "@envoyos/cache/ReadCache"
import { blocked } from "@envoyos/database/Capabilities"
import { Database } from "@envoyos/database/Database"
import * as History from "@envoyos/events/History"
import { authority } from "@envoyos/integrations/Authority"
import { ProviderError } from "@envoyos/integrations/providers/Operations"
import { type LocalCall, LocalTools } from "@envoyos/integrations/providers/workspace/Provider"
import * as Inbox from "@envoyos/notifications/Inbox"
import { Unauthorized } from "@envoyos/sdk/Errors"
import { ObjectId } from "@envoyos/sdk/Identifiers"
import { search } from "@envoyos/search/Documents"
import { SearchConfig } from "@envoyos/search/SearchConfig"
import { readUncached } from "@envoyos/settings/Settings"
import { UploadError } from "@envoyos/storage/Contract"
import * as Objects from "@envoyos/storage/Objects"
import { StorageConfig } from "@envoyos/storage/StorageConfig"
import * as Runs from "@envoyos/workflows/Runs"
import { Clock, Effect, Layer, Schema } from "effect"
import { HttpClient } from "effect/http"

import { providers } from "../workspace/Providers.ts"

const execute = Effect.fn("LocalTools.execute")(function*({ actor, app, operation, id, input }: LocalCall) {
  const db = yield* Database
  const owner = actor.owner

  if (!actor.apps.includes(app)) return yield* new ProviderError({ reason: "Denied" })

  switch (operation) {
    case "workspace.applications.current":
      return { app }

    case "workspace.storage.list": {
      const now = yield* Clock.currentTimeMillis
      const { items } = yield* db.transaction((tx) =>
        Objects.page(tx, { app, owner }, now, { filter: undefined, limit: 50 })
      )

      return { items }
    }

    case "workspace.storage.move": {
      const objectId = String(input.id)
      if (!Schema.is(ObjectId)(objectId)) return yield* new ProviderError({ reason: "Invalid" })
      const collectionId = input.collectionId === null ? null : String(input.collectionId)

      yield* Objects.mutate({ app, owner }, objectId, { collectionId })

      return { id: objectId, collectionId }
    }

    case "workspace.notifications.create": {
      yield* db.transaction((tx) => Inbox.send(tx, owner, {
        app,
        dedupe: id,
        category: "agent",
        urgency: "normal",
        title: String(input.title),
        summary: String(input.summary)
      }))

      return { accepted: true }
    }

    case "workspace.events.list": {
      const rows = yield* History.list({ app })

      return {
        items: rows.filter((row) => !row.name.startsWith("demo.")).map(({ name, occurred }) => ({ name, occurred }))
      }
    }

    case "workspace.workflows.list": {
      const rows = yield* Runs.list(app, owner)

      return { items: rows.map(({ id, job, status }) => ({ id, job, status })) }
    }

    case "workspace.workflows.report": {
      const run = yield* Runs.submit({ app, owner, key: id, job: "report.generate", input })

      return { id: run.id, status: run.status }
    }

    case "workspace.settings.search":
    case "workspace.search.find": {
      const enabled = yield* db.transaction((tx) => Effect.gen(function*() {
        const now = yield* Clock.currentTimeMillis
        const asPrincipal = authority(tx, actor, now)

        if (yield* blocked(tx, "search", [app])) return false
        return (yield* asPrincipal(readUncached(app, "agent", "search.enabled"))).value === true
      }))

      if (operation === "workspace.settings.search") return { enabled }
      if (!enabled) return yield* new ProviderError({ reason: "Denied" })

      if (!Schema.is(Schema.Struct({ query: Schema.String }))(input)) {
        return yield* new ProviderError({ reason: "Invalid" })
      }

      const sources = (yield* providers([app])).filter((source) =>
        source.kind !== "demo" && source.kind !== "public-file"
      )

      return yield* search(
        sources,
        { owner, audience: "owner", environment: "private", grantRevision: "owner" },
        input.query,
        { limit: 10, semantic: false }
      )
    }

    default:
      return yield* new ProviderError({ reason: "Denied" })
  }
})

/**
 * The same adapter serves interactive calls, scheduled reads, MCP clients and agents.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const localTools = Layer.effect(
  LocalTools,
  Effect.gen(function*() {
    const cache = yield* ReadCache
    // Platform operations that call out use the runtime's outbound client.
    const client = yield* HttpClient.HttpClient
    const search = yield* SearchConfig
    const storage = yield* StorageConfig

    return (call: LocalCall) =>
      execute(call).pipe(
        Effect.provideService(ReadCache, cache),
        Effect.provideService(HttpClient.HttpClient, client),
        Effect.provideService(SearchConfig, search),
        Effect.provideService(StorageConfig, storage),
        Effect.flatMap(Schema.decodeUnknownEffect(Schema.Json)),
        Effect.mapError((error) => {
          if (error instanceof ProviderError) return error
          if (error instanceof Unauthorized) return new ProviderError({ reason: "Denied" })

          // A move refused by the target collection's policy is a definite refusal, not an unknown outcome.
          if (error instanceof UploadError && error.reason === "Invalid") {
            return new ProviderError({ reason: "Invalid" })
          }
          if (error instanceof UploadError && error.reason === "QuotaExceeded") {
            return new ProviderError({ reason: "Rejected" })
          }
          return new ProviderError({ reason: "Unknown" })
        })
      )
  })
)
