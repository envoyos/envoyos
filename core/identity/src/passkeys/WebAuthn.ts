/**
 * WebAuthn verification against the configured relying party.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Invalid, Unauthorized } from "@envoyos/sdk/Errors"
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse
} from "@simplewebauthn/server"
import { eq } from "drizzle-orm"
import { Config, Effect, Schema } from "effect"

import type { Call } from "../Contract.ts"
import { credentials } from "./Schema.ts"

const fields = {
  id: Schema.NonEmptyString,
  rawId: Schema.NonEmptyString,
  type: Schema.Literal("public-key")
}

const Registration = Schema.Struct({
  ...fields,
  response: Schema.Struct({
    clientDataJSON: Schema.NonEmptyString,
    attestationObject: Schema.NonEmptyString
  })
})

const Assertion = Schema.Struct({
  ...fields,
  response: Schema.Struct({
    clientDataJSON: Schema.NonEmptyString,
    authenticatorData: Schema.NonEmptyString,
    signature: Schema.NonEmptyString,
    userHandle: Schema.NonEmptyString
  })
})

const verification = (origin: string, challenge: string) => ({
  expectedChallenge: challenge,
  expectedOrigin: origin,
  expectedRPID: new URL(origin).hostname,
  requireUserVerification: true,
  requireUserPresence: true
})

/**
 * Creates WebAuthn options for the requested subject and ceremony.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const optionsFor = Effect.fnUntraced(
  function*(call: Call, subject: string | null, guest: boolean, name: string) {
    const rpID = new URL(call.origin).hostname
    if (!subject) {
      return yield* Effect.tryPromise(() => generateAuthenticationOptions({ rpID, userVerification: "required" })).pipe(
        Effect.orDie
      )
    }

    const installation = yield* Config.NonEmptyString("OS_NAME").pipe(Config.withDefault(rpID), Effect.orDie)
    const rpName = yield* Config.NonEmptyString("AUTH_PASSKEY_NAME").pipe(
      Config.withDefault(installation),
      Effect.orDie
    )
    const excludeCredentials = yield* call.tx.select({ id: credentials.id }).from(credentials)
      .where(eq(credentials.subject, subject))

    return yield* Effect.tryPromise(() =>
      generateRegistrationOptions({
        rpID,
        rpName,
        userName: guest ? "Guest " + subject.slice(0, 8) : name,
        userID: new TextEncoder().encode(subject),
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
        attestationType: "none",
        excludeCredentials
      })
    ).pipe(Effect.orDie)
  }
)

/**
 * Verifies a registration response against the issued challenge and expected origin.
 *
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export const registration = Effect.fnUntraced(function*(call: Call, challenge: string, input: unknown) {
  const credential = yield* Schema.decodeUnknownEffect(Registration)(input).pipe(Effect.mapError(() => new Invalid()))

  const result = yield* Effect.tryPromise(() =>
    verifyRegistrationResponse({
      ...verification(call.origin, challenge),
      response: { ...credential, clientExtensionResults: {} }
    })
  ).pipe(Effect.mapError(() => new Unauthorized()))

  if (!result.verified || result.registrationInfo.credential.id !== credential.id) return yield* new Unauthorized()
  const { counter, id, publicKey } = result.registrationInfo.credential

  return { id, publicKey: Buffer.from(publicKey).toString("base64url"), counter }
})

/**
 * Checks a passkey assertion against its stored public key and signature counter.
 *
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export const authenticate = Effect.fnUntraced(function*(call: Call, challenge: string, input: unknown) {
  const credential = yield* Schema.decodeUnknownEffect(Assertion)(input).pipe(Effect.mapError(() => new Invalid()))
  const [key] = yield* call.tx.select().from(credentials).where(eq(credentials.id, credential.id)).for("update")

  if (!key || Buffer.from(key.subject).toString("base64url") !== credential.response.userHandle) {
    return yield* new Unauthorized()
  }

  const result = yield* Effect.tryPromise(() =>
    verifyAuthenticationResponse({
      ...verification(call.origin, challenge),
      response: { ...credential, clientExtensionResults: {} },
      credential: { id: key.id, publicKey: Buffer.from(key.publicKey, "base64url"), counter: key.counter }
    })
  ).pipe(Effect.mapError(() => new Unauthorized()))

  if (!result.verified) return yield* new Unauthorized()

  yield* call.tx.update(credentials).set({ counter: result.authenticationInfo.newCounter })
    .where(eq(credentials.id, key.id))

  return key.subject
})
