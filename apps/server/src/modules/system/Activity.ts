/**
 * The owner's activity timeline: the events installed apps published, newest first, each naming the record it is
 * about. Events Core raises for itself stay out. Home resolves each record's title through the owner reference route.
 * @stability unstable
 * @since 0.0.1
 */
import { activity, type ActivityEvent } from "@envoyos/api/Activity"
import { type Installation, visible } from "@envoyos/applications/Registry"
import { installations } from "@envoyos/applications/Schema"
import { Database } from "@envoyos/database/Database"
import * as History from "@envoyos/events/History"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { Reference } from "@envoyos/sdk/Resource"
import { inArray } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import * as Failure from "../../platform/http/Failure.ts"
import { currentOwner } from "../../platform/http/Request.ts"
import * as WorkflowsFailure from "../workflows/Failure.ts"

/**
 * One page of the timeline after `cursor`, an event ID from the previous page. An event whose app was removed, or
 * whose record ID is not a valid reference, is left out, so a page may hold fewer than 100 events while `next` still
 * points past them. Fails with `Forbidden` for anyone but the owner.
 * @internal
 */
export const activityPage = Effect.fn("Home.activity")(function*(cursor?: string) {
  yield* currentOwner

  const db = yield* Database
  const page = yield* History.page({ published: true, ...cursor ? { before: cursor } : {} })
  const ids = [...new Set(page.items.map((item) => item.app))].filter(Schema.is(InstallationId))
  const rows = ids.length ? yield* db.select().from(installations).where(inArray(installations.id, ids)) : []
  const apps = new Map<string, Installation>(rows.map((row) => [row.id, row]))

  const items = page.items.flatMap((item): Array<ActivityEvent> => {
    const app = apps.get(item.app)
    const reference = app && { app: app.slug, kind: item.resource, id: item.resourceId }
    if (!app || !Schema.is(Reference)(reference)) return []

    return [{
      id: item.id,
      app: app.slug,
      appName: visible(app).name,
      name: item.name,
      topic: item.name.startsWith(app.slug + ".") ? item.name.slice(app.slug.length + 1) : item.name,
      version: item.version,
      reference,
      occurred: item.occurred
    }]
  })

  return { items, next: page.next }
})

/**
 * The owner's activity route. History reads run outside a transaction, as the event routes do.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const activityRoutes = () => {
  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(activity),
    "activity",
    (handlers) =>
      handlers.handle("list", ({ query }) => activityPage(query.cursor).pipe(Failure.declare(WorkflowsFailure.job)))
  )

  return { group: activity, layer }
}
