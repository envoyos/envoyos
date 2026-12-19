/**
 * Passkey registration and authentication on the Home origin.
 * @stability unstable
 * @since 0.0.1
 */
import { post } from "@envoyos/protocol/Consent"
import { Effect, Schema } from "effect"

const challenge = Schema.Struct({ challenge: Schema.String, options: Schema.Unknown })

/**
 * Complete a single challenge without retaining the credential in the registry. With `expect`, the server refuses a
 * passkey of the other account kind before it signs anyone in.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const authenticate = Effect.fnUntraced(function*(mode: string, secret: string, expect?: "owner" | "guest") {
  const start = yield* post("begin", { mode, secret, expect }).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(challenge))
  )
  const credential = yield* Effect.tryPromise((signal) =>
    mode === "login"
      ? navigator.credentials.get({
        signal,
        publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(
          start.options as PublicKeyCredentialRequestOptionsJSON
        )
      })
      : navigator.credentials.create({
        signal,
        publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(
          start.options as PublicKeyCredentialCreationOptionsJSON
        )
      })
  ).pipe(Effect.mapError(() => "Passkey required"))

  if (!(credential instanceof PublicKeyCredential)) return yield* Effect.fail("Passkey required")
  return yield* post("finish", {
    challenge: start.challenge,
    credential: credential.toJSON(),
    expect
  })
})
