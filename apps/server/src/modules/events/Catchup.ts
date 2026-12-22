/**
 * Catch-up reads for subscribing apps: the events of other apps the owner granted, from the moment of each grant.
 * @stability unstable
 * @since 0.0.1
 */
import { current } from "@envoyos/applications/Links"
import type { Installation } from "@envoyos/applications/Registry"
import { installations } from "@envoyos/applications/Schema"
import { CurrentTransaction } from "@envoyos/database/Database"
import { outbox, publications } from "@envoyos/events/Schema"
import { CurrentActor } from "@envoyos/identity/Contract"
import { Forbidden, Invalid } from "@envoyos/sdk/Errors"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { type EventDelivery, EventQuery } from "@envoyos/sdk/Operations"
import { and, asc, eq, gte, or, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"

// A cursor is the position of the last event read, by the `event_page` order: occurred time, then id.
const Position = Schema.fromJsonString(Schema.Tuple([Schema.Int, Uuid]))

const encode = (occurred: number, id: string) =>
  Buffer.from(Schema.encodeSync(Position)([occurred, id])).toString("base64url")

const decode = (cursor: string) =>
  Schema.decodeUnknownEffect(Position)(Buffer.from(cursor, "base64url").toString()).pipe(
    Effect.mapError(() => new Invalid({ field: "after" }))
  )

/**
 * The installed `events.read` operation, for the owner only. Pages through the owner's events of each subscription
 * in `topics`, oldest first, from the moment the owner granted it and within the events retention window. Each topic
 * must name a link that stands now: granted, from the pinned publisher of a running provider and allowed by the
 * `apps` kill switch. A paused subscription still reads, since a pause only stops deliveries. Fails `Forbidden` for a
 * guest and for a topic without such a link, and `Invalid` for a malformed query or cursor.
 * @internal
 */
export const installedEvents = Effect.fn("Installed.events")(
  function*(row: Installation, resource: string, payload: Schema.Json) {
    const tx = yield* CurrentTransaction
    const actor = yield* CurrentActor

    if (actor?.kind !== "owner") return yield* new Forbidden()
    if (resource !== "*") return yield* new Invalid({ field: "resource" })
    const query = yield* Schema.decodeUnknownEffect(EventQuery)(payload).pipe(
      Effect.mapError(() => new Invalid({ field: "payload" }))
    )
    const after = query.after === undefined ? undefined : yield* decode(query.after)
    const limit = query.limit ?? 50

    const subscriptions = yield* Effect.forEach(
      query.topics,
      ({ app, topic, version }) => current(row.id, { provider: app, kind: "events", name: topic, version })
    )
    const scopes = []
    for (const found of subscriptions) {
      if (!found || found.link.grantedAt === null) return yield* new Forbidden()

      scopes.push(and(
        eq(outbox.app, found.provider.id),
        eq(outbox.name, found.provider.slug + "." + found.link.name),
        eq(outbox.version, found.link.version),
        gte(outbox.occurred, found.link.grantedAt)
      ))
    }

    const rows = yield* tx.select({ event: outbox, fields: publications.fields, app: installations.slug }).from(outbox)
      .innerJoin(publications, eq(publications.event, outbox.id))
      .innerJoin(installations, sql`${installations.id}::text = ${outbox.app}`)
      .where(and(
        or(...scopes),
        eq(publications.owner, actor.id),
        after && sql`(${outbox.occurred}, ${outbox.id}) > (${after[0]}, ${after[1]}::uuid)`
      ))
      .orderBy(asc(outbox.occurred), asc(outbox.id))
      .limit(limit + 1)

    const page = rows.slice(0, limit)
    const items = page.map(({ event, fields, app }): EventDelivery => ({
      event: event.id,
      app,
      topic: event.name.slice(app.length + 1),
      version: event.version,
      resource: { kind: event.resource, id: event.resourceId, revision: event.revision },
      fields,
      occurred: event.occurred
    }))
    const last = page.at(-1)?.event

    return {
      items,
      next: last ? encode(last.occurred, last.id) : query.after ?? null,
      more: rows.length > limit
    }
  }
)
