/**
 * Send a durable app outbox record through the current owner session, and read the events of other apps this app
 * subscribed to.
 * @stability unstable
 * @since 0.0.1
 */
import type { Publication } from "@envoyos/sdk/Events"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { EventPage, type EventQuery } from "@envoyos/sdk/Operations"
import { Effect, Schema } from "effect"

import { InstalledSession } from "./Installed.ts"

/**
 * Acknowledge the app outbox only when the issuer returns an event ID.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const publish = Effect.fn("Events.publish")(function*(record: typeof Publication.Type) {
  const session = yield* InstalledSession
  const value = yield* session.invoke("events.publish", record.name, record)

  return yield* Schema.decodeUnknownEffect(Uuid)(value)
})

/**
 * Reads one page of the owner's events from other apps, oldest first, for catching up on missed deliveries. Each
 * topic must be a subscription the owner granted, and only events from the moment of the grant are returned, within
 * the events retention window. Pass the page's `next` as `after` to read on. Needs the `events.subscribe` capability
 * and the owner's session, and fails `AccessDenied` without the grant, for a guest and for a topic the owner did not
 * grant.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const read = Effect.fn("Events.read")(function*(query: typeof EventQuery.Type) {
  const session = yield* InstalledSession
  const value = yield* session.invoke("events.read", "*", query)

  return yield* Schema.decodeUnknownEffect(EventPage)(value)
})

/**
 * Reads every waiting page of the owner's events from other apps, from `after` to the end, and passes each page to
 * `handle` in order. A paused or missed subscription drops pushes, so a subscriber calls this on resume. Store each
 * page's `next` with what `handle` writes, in one transaction, and pass it as `after` next time, so a crash replays
 * at most one page. Returns the last `next`, or `after` when no event is waiting. Fails as `read` does.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const catchUp = Effect.fn("Events.catchUp")(function*<E, R>(
  query: Omit<typeof EventQuery.Type, "after">,
  after: string | undefined,
  handle: (page: typeof EventPage.Type) => Effect.Effect<void, E, R>
) {
  let cursor = after
  while (true) {
    const page = yield* read(cursor === undefined ? query : { ...query, after: cursor })
    if (page.items.length) yield* handle(page)
    cursor = page.next ?? cursor
    if (!page.more || page.next === null) return cursor
  }
})
