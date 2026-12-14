/**
 * Send a durable app outbox record through the current owner session.
 * @stability unstable
 * @since 0.0.1
 */
import type { Publication } from "@envoyos/sdk/Events"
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

  return yield* Schema.decodeUnknownEffect(Schema.String.check(Schema.isUUID()))(value)
})
