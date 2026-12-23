/**
 * Operator views with bounded pages and redacted resource references.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { and, desc, eq, exists, inArray, lt, or, sql } from "drizzle-orm"
import { Effect } from "effect"

import * as Cursor from "./Cursor.ts"
import { EventError } from "./Events.ts"
import { attempts, audit, deliveries, outbox, publications, subscribers } from "./Schema.ts"

/**
 * The filters a history read accepts. `before` is the `next` cursor of an earlier page. `published` keeps only the
 * events installed apps published, leaving out the ones Core and database triggers raise.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface HistoryQuery {
  readonly app?: string
  readonly name?: string
  readonly before?: string
  readonly published?: boolean
}

const pageSize = 100

/**
 * Lists up to 100 facts in stable reverse chronological order.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("Events.list")(function*(query: HistoryQuery = {}) {
  return yield* read(query, pageSize)
})

/**
 * Filters like `list`. `next` is the cursor for the following page, or `null` on the last page. It names a position,
 * not an event, so it still pages after retention deletes the last event it read. Fails with `EventError` `Invalid`
 * for a cursor `page` did not make.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const page = Effect.fn("Events.page")(function*(query: HistoryQuery = {}) {
  const rows = yield* read(query, pageSize + 1)
  const items = rows.slice(0, pageSize)
  const last = items.at(-1)

  return { items, next: rows.length > pageSize && last ? Cursor.encode(last.occurred, last.id) : null }
})

const read = Effect.fnUntraced(function*(query: HistoryQuery, limit: number) {
  const db = yield* Database
  const cursor = query.before === undefined ? undefined : yield* Cursor.decode(query.before).pipe(
    Effect.mapError(() => new EventError({ reason: "Invalid" }))
  )
  const rows = yield* db.select().from(outbox).where(
    and(
      query.app ? eq(outbox.app, query.app) : undefined,
      query.name ? eq(outbox.name, query.name) : undefined,
      query.published
        ? exists(db.select({ event: publications.event }).from(publications).where(eq(publications.event, outbox.id)))
        : undefined,
      cursor
        ? or(lt(outbox.occurred, cursor[0]), and(eq(outbox.occurred, cursor[0]), lt(outbox.id, cursor[1])))
        : undefined
    )
  ).orderBy(desc(outbox.occurred), desc(outbox.id)).limit(limit)
  return rows.map((row) => ({ ...row, payload: { id: row.resourceId } }))
})

/**
 * Loads one envelope without disclosing the stored payload.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const inspect = Effect.fn("Events.inspect")(function*(id: string) {
  const db = yield* Database
  const [row] = yield* db.select().from(outbox).where(eq(outbox.id, id))
  if (!row) return yield* new EventError({ reason: "Missing" })
  return { ...row, payload: { id: row.resourceId } }
})

/**
 * Lists a single event's deliveries or up to 100 unresolved failures.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const deliveryHistory = Effect.fn("Events.deliveries")(function*(id?: string) {
  const db = yield* Database
  return yield* db.select().from(deliveries).where(
    id ? eq(deliveries.event, id) : inArray(deliveries.state, ["failed", "unknown", "quarantined"])
  ).orderBy(deliveries.due, deliveries.event, deliveries.subscriber).limit(100)
})

/**
 * Returns the latest attempts first, including abandoned generations.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const history = Effect.fn("Events.attempts")(function*(id: string) {
  const db = yield* Database
  return yield* db.select().from(attempts).where(eq(attempts.event, id)).orderBy(
    desc(attempts.started),
    attempts.subscriber,
    desc(attempts.generation)
  ).limit(100)
})

/**
 * Returns replay decisions or changes to subscriber controls.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const decisions = Effect.fn("Events.audit")(function*(id?: string) {
  const db = yield* Database
  return yield* db.select().from(audit).where(id ? eq(audit.event, id) : undefined).orderBy(
    desc(audit.at),
    desc(audit.id)
  ).limit(100)
})

/**
 * Reports outstanding leases separately so operators can tell when draining is complete. `backlog` counts work the
 * dispatcher will still run. `attention` counts failed, uncertain and quarantined deliveries that need an operator.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const policies = Effect.fn("Events.policies")(function*() {
  const db = yield* Database
  return yield* db.select({
    id: subscribers.id,
    mode: subscribers.mode,
    capacity: subscribers.capacity,
    retries: subscribers.retries,
    active: sql<number>`count(${deliveries.event}) filter(where ${deliveries.state}='claimed')`.mapWith(Number),
    backlog: sql<number>`count(${deliveries.event}) filter(where ${deliveries.state} in ('pending','claimed','retry'))`
      .mapWith(Number),
    attention: sql<
      number
    >`count(${deliveries.event}) filter(where ${deliveries.state} in ('failed','unknown','quarantined'))`
      .mapWith(Number)
  }).from(subscribers).leftJoin(deliveries, eq(deliveries.subscriber, subscribers.id)).groupBy(subscribers.id).orderBy(
    subscribers.id
  )
})
