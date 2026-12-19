/**
 * Outbox delivery over the installed backend transport.
 * @stability unstable
 * @since 0.0.1
 */
import type { Manifest } from "@envoyos/sdk/Application"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { protocol } from "@envoyos/sdk/Installation"
import { Config, Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { issuerClient } from "./IssuerTransport.ts"
import { type Intent, OutboxError, run } from "./Outbox.ts"

/**
 * Build the sender for Outbox.dispatch. The configured credential stays outside the app transaction.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const sender = Effect.fn("Outbox.sender")(function*(manifest: Manifest) {
  const issuer = yield* Config.schema(Schema.NonEmptyString, "ENVOYOS_ISSUER")
  const installation = yield* Config.schema(Uuid, "ENVOYOS_INSTALLATION")
  const credential = yield* Config.Redacted("ENVOYOS_CREDENTIAL")
  if (!URL.canParse(issuer) || new URL(issuer).origin !== issuer || !issuer.startsWith("https://api.")) {
    return yield* new OutboxError({ reason: "Invalid" })
  }

  const post = yield* issuerClient(issuer, credential)
  const worker = randomUUID()
  const deliver = Effect.fnUntraced(
    function*(intent: Intent) {
      if (intent.installation !== installation) return yield* new OutboxError({ reason: "Denied" })
      const response = yield* post("worker", {
        protocol,
        installation,
        worker,
        application: manifest.id,
        release: manifest.version,
        operation: { _tag: "Deliver", owner: intent.owner, revision: intent.revision, request: intent.request }
      })
      if (response.status !== 200) {
        return yield* new OutboxError({
          reason: response.status === 409 ? "Conflict" : response.status === 429 ?
            "Limited" :
            response.status === 422
            ? "Invalid"
            : response.status === 401 || response.status === 403
            ? "Denied"
            : "Unavailable"
        })
      }
      return yield* Schema.decodeUnknownEffect(Uuid)(yield* response.json)
    },
    Effect.timeout("18 seconds"),
    Effect.mapError((error) => error instanceof OutboxError ? error : new OutboxError({ reason: "Unavailable" }))
  )

  return { installation, deliver }
})

/**
 * Run one bounded dispatcher beside the installed worker, after verifying migrations.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const dispatchOutbox = Effect.fn("Worker.dispatchOutbox")(function*(manifest: Manifest) {
  const { installation, deliver } = yield* sender(manifest)
  return yield* run(installation, deliver)
})
