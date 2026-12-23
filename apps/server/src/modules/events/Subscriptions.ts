/**
 * Delivers installed-app events to the apps the owner subscribed, and reports how each subscription delivered.
 * @stability unstable
 * @since 0.0.1
 */
import * as Links from "@envoyos/applications/Links"
import { appLinks, installations } from "@envoyos/applications/Schema"
import { CurrentTransaction, Database, type Transaction } from "@envoyos/database/Database"
import type { Claim, Consumer, Result } from "@envoyos/events/Dispatch"
import { publications } from "@envoyos/events/Schema"
import type { InstallationId, OwnerId, RunId } from "@envoyos/sdk/Identifiers"
import type { EventDelivery } from "@envoyos/sdk/Operations"
import { cancelRuns, EventProof, installedKey, submitIn } from "@envoyos/workflows/Installed"
import { runs } from "@envoyos/workflows/Schema"
import { and, desc, eq, inArray, lte, notExists, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { Effect } from "effect"

type Link = typeof appLinks.$inferSelect

// The event as one subscriber receives it, and the owner it runs for. `undefined` for an event no app published.
const published = Effect.fnUntraced(function*(claim: Claim) {
  const db = yield* Database
  const { event } = claim

  const [row] = yield* db.select({ publication: publications, provider: installations }).from(publications)
    .innerJoin(installations, sql`${installations.id}::text = ${event.app}`)
    .where(eq(publications.event, event.id))
  if (!row || !event.name.startsWith(row.provider.slug + ".")) return undefined

  const topic = event.name.slice(row.provider.slug.length + 1)
  const delivery: EventDelivery = {
    event: event.id,
    app: row.provider.slug,
    topic,
    version: event.version,
    resource: { kind: event.resource, id: event.resourceId, revision: event.revision },
    fields: row.publication.fields,
    occurred: event.occurred
  }

  return { delivery, owner: row.publication.owner, provider: row.provider, chain: row.publication.chain }
})

// Submits the subscriber's job for one link, after checking the grant again under a share lock. The key names the
// event and the link, so a retried delivery joins the job it already submitted. A job submitted under an earlier
// release of the subscriber or an earlier revision of the link never runs again, so the delivery cancels it and
// submits the job under the current ones, unless the earlier job already completed or is running.
const submit = Effect.fnUntraced(function*(
  delivery: EventDelivery,
  owner: OwnerId,
  provider: string,
  chain: ReadonlyArray<InstallationId>,
  link: Link
) {
  const tx = yield* CurrentTransaction

  const found = yield* Links.current(link.caller, link)
  if (
    !found || found.link.id !== link.id || found.link.mode !== "allow" || found.provider.id !== provider ||
    found.link.grantedAt === null || found.link.grantedAt > delivery.occurred
  ) return

  const [caller] = yield* tx.select().from(installations).where(eq(installations.id, link.caller))
  const subscription = caller?.release.manifest.uses?.find((use) => use.app === link.provider)?.events?.find((item) =>
    item.topic === link.name && item.version === link.version
  )
  const job = subscription && caller.release.manifest.jobs?.find((item) => item.name === subscription.job)
  if (!job || !caller.grants.includes("events.subscribe")) return

  const key = "event:" + delivery.event + ":" + link.id
  const proof = EventProof.make({ link: link.id, linkRevision: found.link.revision, event: delivery.event, chain })
  const request = (key: string) => ({ job: job.name, version: job.version, key, input: delivery })

  yield* submitIn(tx, caller.id, owner, request(key), undefined, proof).pipe(
    Effect.catchTag("JobError", (error) =>
      Effect.gen(function*() {
        if (error.reason !== "Conflict") return yield* error

        const [prior] = yield* tx.select().from(runs).where(and(
          eq(runs.app, caller.id),
          eq(runs.principal, owner),
          eq(runs.job, job.name),
          eq(runs.key, installedKey(key))
        ))
        if (!prior) return yield* error
        if (["completed", "running", "cancelling", "reconciling"].includes(prior.status)) return

        yield* cancelRuns(tx, [prior.id], "events")
        yield* submitIn(
          tx,
          caller.id,
          owner,
          request(key + ":" + caller.revision + ":" + caller.restoreGeneration + ":" + found.link.revision),
          undefined,
          proof
        )
      }))
  )
})

/**
 * The `apps` consumer. Submits one job in each subscribing app whose link the owner granted before the event
 * occurred and has not paused, each in its own transaction, so one busy app never holds back another. A subscriber
 * at capacity, or whose worker is stopped or draining, defers the delivery, which retries without using up its
 * retries. The other refusals are final for that link: a grant that no longer stands, a job the release dropped or an
 * input the job rejects.
 * @internal
 */
export const deliverToApps: Consumer = Effect.fnUntraced(function*(claim) {
  const db = yield* Database

  const event = yield* published(claim)
  if (!event) return "quarantined" satisfies Result

  const { delivery, owner, provider } = event
  const links = yield* db.select().from(appLinks).where(and(
    eq(appLinks.provider, delivery.app),
    eq(appLinks.kind, "events"),
    eq(appLinks.name, delivery.topic),
    eq(appLinks.version, delivery.version),
    eq(appLinks.state, "granted"),
    eq(appLinks.mode, "allow"),
    lte(appLinks.grantedAt, delivery.occurred)
  ))

  let busy = false
  for (const link of links) {
    yield* db.transaction((tx) =>
      submit(delivery, owner, provider.id, event.chain, link).pipe(Effect.provideService(CurrentTransaction, tx))
    ).pipe(
      Effect.catchTag("JobError", (error) => {
        if (error.reason === "Busy") {
          busy = true
          return Effect.void
        }

        return Effect.logWarning("Skipped an event delivery", { link: link.id, reason: error.reason })
      })
    )
  }

  return busy ? "deferred" : "completed"
})

/**
 * How one event subscription delivered: the jobs that completed, and the failed runs the owner has not retried yet,
 * newest first and at most 20.
 * @internal
 */
export interface Deliveries {
  readonly delivered: number
  readonly failed: ReadonlyArray<{ readonly run: RunId; readonly at: number }>
}

/**
 * The deliveries of each event link `caller` holds, keyed by link id. A link without a delivery is absent.
 * @internal
 */
export const deliveries = Effect.fnUntraced(function*(tx: Transaction, caller: string) {
  const link = sql<string>`${runs.checkpoint}->>'link'`
  const proven = and(eq(runs.app, caller), sql`${runs.checkpoint}->>'_tag' = 'EventProof'`)
  const retried = alias(runs, "retried")

  const counts = yield* tx.select({ link, delivered: sql<number>`count(*)::int` }).from(runs)
    .where(and(proven, eq(runs.status, "completed"))).groupBy(link)
  const failed = yield* tx.select({ link, run: runs.id, at: runs.updated }).from(runs).where(and(
    proven,
    inArray(runs.status, ["failed", "timed_out"]),
    notExists(tx.select({ id: retried.id }).from(retried).where(eq(retried.parent, runs.id)))
  )).orderBy(desc(runs.updated)).limit(200)

  const found = new Map<string, Deliveries>()

  for (const row of counts) found.set(row.link, { delivered: row.delivered, failed: [] })
  for (const row of failed) {
    const item = found.get(row.link) ?? { delivered: 0, failed: [] }
    if (item.failed.length < 20) {
      found.set(row.link, { ...item, failed: [...item.failed, { run: row.run, at: row.at }] })
    }
  }

  return found
})
