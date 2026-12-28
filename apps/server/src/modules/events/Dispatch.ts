/**
 * Event consumers: committed hints, the current authorized search projection and deliveries to subscribing apps. Each
 * runs as its own scheduler task.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { type Consumer, record } from "@envoyos/events/Dispatch"
import * as Outgoing from "@envoyos/integrations/webhooks/Outgoing"
import * as Inbox from "@envoyos/notifications/Inbox"
import { write } from "@envoyos/search/Indexing"
import { documents } from "@envoyos/search/Schema"
import { and, eq } from "drizzle-orm"
import { Effect, Schema } from "effect"

import type { LiveUpdates } from "../live/LiveUpdates.ts"
import { providers } from "../workspace/Providers.ts"
import { deliverToApps } from "./Subscriptions.ts"

/**
 * The search projection could not run: no provider can load the resource of a bundled app's event. The delivery retries.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ProjectionError extends Schema.TaggedError<ProjectionError>()("ProjectionError", {
  reason: Schema.Literals(["UnavailableProvider"])
}) {}

// The Console's run views list every application's runs and approvals, and it listens only on the system stream.
const systemViews: ReadonlyArray<string> = ["run", "approval"]

/**
 * Loads the source before the delivery transaction opens, so no provider read runs inside it. The per-document lock
 * and revision guard in `write` keep a row loaded before a concurrent delete from bringing the document back. The
 * `live` consumer also publishes an application's run and approval hints under the `system` tag.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function consumers(apps: ReadonlyArray<string>, live: Pick<LiveUpdates["Service"], "publish">) {
  const sources = providers(apps)
  const project: Consumer = Effect.fnUntraced(
    function*(claim) {
      const { app, resource, resourceId: id } = claim.event
      // An installed app indexes its own records, so its files and reports have no source here.
      if (!apps.includes(app)) return "completed" as const

      const provider = (yield* sources).find((source) => source.app === app && source.kind === resource)
      if (!provider?.load) return yield* new ProjectionError({ reason: "UnavailableProvider" })
      const [current] = yield* provider.load(id)

      yield* record(claim, (tx) => Effect.gen(function*() {
        const [stored] = yield* tx.select().from(documents).where(
          and(eq(documents.app, app), eq(documents.kind, resource), eq(documents.id, id))
        )
        if (!current && (!stored || stored.deleted)) return
        const row = current ??
          { id, owner: stored.owner, title: "", text: "", revision: stored.revision, deleted: true }
        // Retrying cannot repair an invalid key, so the delivery completes and the record stays out of the index.
        yield* write(tx, provider, row).pipe(Effect.catchTag("SearchError", (error) => {
          if (error.reason !== "InvalidRecord") return Effect.fail(error)

          return Effect.logWarning("Skipped an invalid search record", { app, kind: resource, id })
        }))
      }))
      return "completed" as const
    }
  )

  const notify: Consumer = ({ event }) => {
    const hint = {
      app: event.app,
      resource: event.resource,
      id: event.resourceId,
      name: event.name,
      revision: event.revision
    }
    const hints = event.app !== "system" && systemViews.includes(event.resource)
      ? [hint, { ...hint, app: "system" }]
      : [hint]

    return Effect.forEach(hints, (each) => live.publish(each), { discard: true }).pipe(Effect.as("completed" as const))
  }

  return new Map<string, Consumer>([
    ["search", project],
    ["search.rebuild", project],
    ["live", notify],
    [
      "webhooks",
      (claim) => record(claim, (tx) => Outgoing.enqueue(tx, claim.event)).pipe(Effect.as("completed" as const))
    ],
    ["inbox", (claim) => record(claim, (tx) => Inbox.enqueue(tx, claim.event)).pipe(Effect.as("completed" as const))],
    ["apps", deliverToApps]
  ])
}
