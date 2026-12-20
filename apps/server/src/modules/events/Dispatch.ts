/**
 * Sends committed hints and refreshes the current authorized search projection.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { type Polling, repeatPoll } from "@envoyos/database/Polling"
import { type Consumer, dispatch, record } from "@envoyos/events/Dispatch"
import * as Outgoing from "@envoyos/integrations/webhooks/Outgoing"
import * as Inbox from "@envoyos/notifications/Inbox"
import { advance, lockIndex, write } from "@envoyos/search/Indexing"
import { documents } from "@envoyos/search/Schema"
import { reportCause } from "@envoyos/telemetry/errors/Reporter"
import { and, eq } from "drizzle-orm"
import { Effect } from "effect"
import type { LiveUpdates } from "../live/LiveUpdates.ts"
import { providers } from "../workspace/Providers.ts"

/**
 * Reloads the source under the index lock so stale events cannot resurrect deleted rows.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function consumers(apps: ReadonlyArray<string>, live: Pick<LiveUpdates["Service"], "publish">) {
  const sources = providers(apps)
  const project: Consumer = (claim) =>
    record(claim, (tx) => Effect.gen(function*() {
      const { app, resource, resourceId: id } = claim.event
      const provider = sources.find((source) => source.app === app && source.kind === resource)
      if (!provider?.load) return yield* Effect.fail("UnavailableProvider")
      const { active, models } = yield* lockIndex(tx)
      const [current] = yield* provider.load(id)
      const [stored] = yield* tx.select().from(documents).where(
        and(eq(documents.app, app), eq(documents.kind, resource), eq(documents.id, id))
      )
      if (!current && (!stored || stored.deleted)) return
      const row = current ?? { id, owner: stored.owner, title: "", text: "", revision: stored.revision, deleted: true }
      // Retrying cannot repair an invalid key, so the delivery completes and the record stays out of the index.
      const changed = yield* write(tx, provider, row, models).pipe(Effect.catchTag("SearchError", (error) => {
        if (error.reason !== "InvalidRecord") return Effect.fail(error)

        return Effect.logWarning("Skipped an invalid search record", { app, kind: resource, id }).pipe(Effect.as(false))
      }))
      if (changed) yield* advance(tx, active)
    })).pipe(Effect.as("completed" as const))

  const notify: Consumer = ({ event }) =>
    live.publish({
      app: event.app,
      resource: event.resource,
      id: event.resourceId,
      name: event.name,
      revision: event.revision
    }).pipe(Effect.as("completed" as const))
  return new Map<string, Consumer>([
    ["search", project],
    ["search.rebuild", project],
    ["live", notify],
    [
      "webhooks",
      (claim) => record(claim, (tx) => Outgoing.enqueue(tx, claim.event)).pipe(Effect.as("completed" as const))
    ],
    ["inbox", (claim) => record(claim, (tx) => Inbox.enqueue(tx, claim.event)).pipe(Effect.as("completed" as const))]
  ])
}

/**
 * Runs alongside the scheduler without holding the scheduler loop open during subscriber work.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pump = (apps: ReadonlyArray<string>, live: Pick<LiveUpdates["Service"], "publish">, polling?: Polling) => {
  const registered = consumers(apps, live)
  return repeatPoll(
    dispatch(registered).pipe(
      Effect.catchCause((cause) =>
        reportCause(cause).pipe(Effect.andThen(Effect.logError("Event dispatch failed", cause)))
      )
    ),
    500,
    polling
  )
}
