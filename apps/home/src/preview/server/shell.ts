/**
 * The shell groups, served from the world: the owner's search, the operations the palette runs, the activity
 * timeline and reference resolution. Their `OwnerSession` middleware admits only the owner, as in Core.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { Invalid } from "@envoyos/sdk/Errors"
import { RunId } from "@envoyos/sdk/Identifiers"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { runOperation } from "../actions/activity.ts"
import { HomeApi } from "../api.ts"
import type { World } from "../world/World.ts"

const world = Store.read<World>()

const pageSize = 100

const search = HttpApiBuilder.group(HomeApi, "workspaceSearch", (handlers) =>
  handlers.handle(
    "find",
    Effect.fnUntraced(function*({ payload }) {
      const words = payload.query.toLowerCase().split(/\s+/).filter(Boolean)
      const found = (yield* world).shell.records.filter((record) =>
        words.every((word) => (record.title + " " + record.snippet).toLowerCase().includes(word))
      )

      return {
        items: found.slice(0, payload.limit ?? 20).map(({ app, kind, id, title, snippet, link }) => ({
          app,
          kind,
          id,
          title,
          snippet,
          link
        })),
        count: found.length
      }
    })
  ))

const operations = HttpApiBuilder.group(HomeApi, "operations", (handlers) =>
  handlers.handleAll({
    list: Effect.fnUntraced(function*() {
      return (yield* world).shell.operations
    }),
    run: Effect.fnUntraced(function*({ payload }) {
      // The action puts the operation's run first in the feed, so the answer names that run.
      const next = yield* Store.act(runOperation, payload.app, payload.name)

      return { run: RunId.make(next.activity.runs[0]?.id ?? ""), status: "succeeded" as const }
    })
  }))

const activity = HttpApiBuilder.group(HomeApi, "activity", (handlers) =>
  handlers.handle(
    "list",
    Effect.fnUntraced(function*({ query }) {
      const { desktop, shell } = yield* world
      const events = [...shell.events].sort((a, b) => b.occurred - a.occurred)
      const known = query.cursor === undefined ? -1 : events.findIndex((event) => event.id === query.cursor)
      // Core refuses a cursor it cannot read, so an unknown one never serves the first page again.
      if (query.cursor !== undefined && known === -1) return yield* new Invalid({ field: "cursor" })

      const start = known + 1
      const page = events.slice(start, start + pageSize)

      return {
        items: page.map((event) => ({
          id: event.id,
          app: event.app,
          appName: desktop.apps.find((app) => app.id === event.app)?.name ?? event.app,
          name: event.app + "." + event.topic,
          topic: event.topic,
          version: 1,
          reference: { app: event.app, kind: event.kind, id: event.record },
          occurred: event.occurred
        })),
        next: start + pageSize < events.length ? page.at(-1)!.id : null
      }
    })
  ))

const references = HttpApiBuilder.group(HomeApi, "references", (handlers) =>
  handlers.handle(
    "resolve",
    Effect.fnUntraced(function*({ payload }) {
      const { desktop, shell } = yield* world

      return {
        items: payload.references.map((reference) => {
          const record = shell.records.find((item) =>
            item.app === reference.app && item.kind === reference.kind && item.id === reference.id
          )
          const provider = desktop.apps.find((item) => item.id === reference.app)
          const app = { name: provider?.name ?? reference.app }
          const access = record?.stale ? "read" as const : record?.access ?? "write"

          // Core answers `unavailable` for a provider that is not installed or not running.
          if (!provider || provider.state === "failed") {
            return { reference, state: "unavailable" as const, app, access: "none" as const }
          }
          if (!record) return { reference, state: "missing" as const, app, access: "none" as const }
          if (access === "none") return { reference, state: "denied" as const, app, access }

          return {
            reference,
            state: "ok" as const,
            app,
            access,
            title: record.title,
            url: record.link,
            ...record.stale && { stale: true as const }
          }
        })
      }
    })
  ))

/**
 * The shell groups.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const shellRoutes = [search, operations, activity, references] as const
