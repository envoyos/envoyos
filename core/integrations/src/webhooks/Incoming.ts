/**
 * Atomic intake for signed provider relays. Store only the delivery reference and digest.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { CurrentTransaction } from "@envoyos/database/Database"
import { publish } from "@envoyos/events/Outbox"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { RelayEvent } from "@envoyos/protocol/Webhooks"
import { and, eq, sql } from "drizzle-orm"
import { Effect, Option, Schema } from "effect"
import { isUtf8 } from "node:buffer"

import { providers } from "../providers/Contract.ts"
import { connections } from "../Schema.ts"
import { endpoints, receipts } from "./Schema.ts"
import { type Message, signingSecret, verifies } from "./Signature.ts"

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(RelayEvent))

/**
 * Acknowledges a committed receipt or its identical retry. Rejections retain only a failure code.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const receive = Effect.fn("Webhooks.receive")(
  function*(name: string, id: string, message: Message, signature: string) {
    const tx = yield* CurrentTransaction
    const { now, traceId } = yield* RequestContext

    const provider = providers.find((item) => item === name)

    if (!provider || message.body.byteLength > 65536) return false

    const [row] = yield* tx.select({ endpoint: endpoints, connection: connections.id }).from(endpoints)
      .innerJoin(
        connections,
        and(
          eq(endpoints.connection, connections.id),
          eq(connections.owner, endpoints.owner),
          eq(connections.provider, endpoints.provider),
          eq(connections.state, "active"),
          eq(connections.revision, endpoints.connectionRevision)
        )
      )
      .where(and(eq(endpoints.id, id), eq(endpoints.provider, provider), eq(endpoints.enabled, true))).for("update")

    if (!row) return false

    const { endpoint, connection } = row
    const reject = (reason: string) =>
      tx.update(endpoints).set({ rejected: sql`${endpoints.rejected}+1`, lastRejected: now, lastFailure: reason })
        .where(eq(endpoints.id, id)).pipe(Effect.as(false))

    const vault = yield* Credentials
    const valid = yield* vault.use(
      endpoint.credential,
      "webhooks",
      id,
      (key) =>
        signingSecret(key).pipe(
          Effect.map((secret) => verifies(message, secret, signature, now) ? "valid" as const : "rejected" as const),
          Effect.orElseSucceed(() => "malformed" as const)
        )
    ).pipe(Effect.provideService(CurrentActor, { id: endpoint.owner, kind: "owner", fresh: false }))

    if (valid === "malformed") return yield* reject("InvalidKey")
    if (valid === "rejected") return yield* reject("SignatureOrTime")

    const content = isUtf8(message.body) ? Option.some(new TextDecoder().decode(message.body)) : Option.none()
    const payload = Option.flatMap(content, decode)

    if (Option.isNone(payload) || !endpoint.events.includes(payload.value.type)) return yield* reject("InvalidEvent")

    const delivery = sha256Hex(message.id)
    const digest = sha256Hex(message.body)

    const [saved] = yield* tx.insert(receipts).values({
      endpoint: id,
      provider,
      connection,
      delivery,
      kind: payload.value.type,
      digest,
      received: now
    })
      .onConflictDoNothing().returning({ id: receipts.id })

    if (!saved) {
      const [previous] = yield* tx.select({ digest: receipts.digest }).from(receipts)
        .where(
          and(eq(receipts.provider, provider), eq(receipts.connection, connection), eq(receipts.delivery, delivery))
        )

      return previous?.digest === digest ? true : yield* reject("ChangedPayload")
    }

    yield* publish(tx, { app: "system", name: "webhook.received", id: saved.id, trace: traceId })

    return true
  }
)
