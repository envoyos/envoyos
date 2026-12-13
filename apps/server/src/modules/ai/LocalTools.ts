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
import { denied, Unauthorized } from "@envoyos/identity/Contract"
import { context } from "@envoyos/integrations/Authority"
import { type LocalCall, LocalTools } from "@envoyos/integrations/providers/envoyos/Provider"
import { ProviderError } from "@envoyos/integrations/providers/Operations"
import * as Inbox from "@envoyos/notifications/Inbox"
import { search } from "@envoyos/search/Documents"
import { readUncached } from "@envoyos/settings/Settings"
import * as Objects from "@envoyos/storage/Objects"
import * as Runs from "@envoyos/workflows/Runs"
import { Clock, Effect, Layer, Schema } from "effect"

import { providers } from "../workspace/Providers.ts"

const execute = Effect.fn("LocalTools.execute")(function*({ actor, app, operation, id, input }: LocalCall) {
  const db = yield* Database
  const owner = actor.owner

  if (!actor.apps.includes(app)) return yield* denied

  switch (operation) {
    case "envoyos.applications.current":
      return { app }

    case "envoyos.storage.list": {
      const now = yield* Clock.currentTimeMillis
      const rows = yield* db.transaction((tx) => Objects.catalog(tx, { app, owner }, now))

      return { items: rows.slice(0, 50) }
    }

    case "envoyos.storage.move": {
      const objectId = String(input.id)
      const collectionId = input.collectionId === null ? null : String(input.collectionId)

      yield* Objects.mutate({ app, owner }, objectId, { collectionId })

      return { id: objectId, collectionId }
    }

    case "envoyos.notifications.create": {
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

    case "envoyos.events.list": {
      const rows = yield* History.list({ app })

      return {
        items: rows.filter((row) => !row.name.startsWith("demo.")).map(({ name, occurred }) => ({ name, occurred }))
      }
    }

    case "envoyos.workflows.list": {
      const rows = yield* Runs.list(app, owner)

      return { items: rows.map(({ id, job, status }) => ({ id, job, status })) }
    }

    case "envoyos.workflows.report": {
      const run = yield* Runs.submit({ app, owner, key: id, job: "report.generate", input })

      return { id: run.id, status: run.status }
    }

    case "envoyos.settings.search":
    case "envoyos.search.find": {
      const enabled = yield* db.transaction((tx) => Effect.gen(function*() {
        const call = yield* context(tx, actor)

        if (yield* blocked(tx, "search", [app])) return false
        return (yield* readUncached(call, app, "agent", "search.enabled")).value === true
      }))

      if (operation === "envoyos.settings.search") return { enabled }
      if (!enabled) return yield* denied

      const sources = providers([app]).filter((source) => source.kind !== "demo" && source.kind !== "public-file")

      return yield* search(
        sources,
        { owner, audience: "owner", environment: "private", grantRevision: "owner" },
        String(input.query),
        { limit: 10, semantic: false }
      )
    }

    default:
      return yield* denied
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

    return (call: LocalCall) =>
      execute(call).pipe(
        Effect.provideService(ReadCache, cache),
        Effect.flatMap(Schema.decodeUnknownEffect(Schema.Json)),
        Effect.mapError((error) => new ProviderError({ reason: error instanceof Unauthorized ? "Denied" : "Unknown" }))
      )
  })
).pipe(Layer.provide(ReadCache.layer))
