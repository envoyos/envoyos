/**
 * Passkey registration and authentication on the Home origin.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

import { identity } from "./identity.ts"

/**
 * Complete a single challenge without retaining the credential in the registry. With `expect`, the server refuses a
 * passkey of the other account kind before it signs anyone in.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const authenticate = Effect.fnUntraced(
  function*(mode: "guest" | "recover" | "add" | "login", secret: string, expect?: "owner" | "guest") {
    const start = yield* identity((client) =>
      client.identityCeremony.begin({
        payload: { mode, ...(secret ? { secret } : {}), ...(expect ? { expect } : {}) }
      })
    )
    // The options are WebAuthn JSON that the browser parses and validates.
    const credential = yield* Effect.tryPromise((signal) =>
      mode === "login"
        ? navigator.credentials.get({
          signal,
          publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(
            start.options as unknown as PublicKeyCredentialRequestOptionsJSON
          )
        })
        : navigator.credentials.create({
          signal,
          publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(
            start.options as unknown as PublicKeyCredentialCreationOptionsJSON
          )
        })
    ).pipe(Effect.mapError(() => "Passkey required" as const))

    if (!(credential instanceof PublicKeyCredential)) return yield* Effect.fail("Passkey required" as const)
    const response = yield* Schema.decodeUnknownEffect(Schema.Json)(credential.toJSON())

    return yield* identity((client) =>
      client.identityCeremony.finish({
        payload: { challenge: start.challenge, credential: response, ...(expect ? { expect } : {}) }
      })
    )
  }
)
